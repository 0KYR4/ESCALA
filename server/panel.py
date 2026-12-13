import hashlib
import json
import re
from tempfile import TemporaryFile
from zipfile import BadZipFile, ZipFile

from flask import Blueprint, abort, g, jsonify, request, send_file

from .access import COLLECTION_MODULE, can, enforce
from .briefings import MAX_BYTES, now
from .storage import (COLLECTIONS, attachments, check_versions, database, encode, get,
                      put, require, validate, versions)

panel = Blueprint("panel", __name__)


@panel.get("/api/state")
def state():
    database().execute("BEGIN")
    data = {name: get(name) for name in COLLECTIONS if can(COLLECTION_MODULE[name])}
    if "projects" in data and not can("briefing", edit=True):
        for project in data["projects"]:
            project.pop("invite", None)
    visible_versions = {key: value for key, value in versions().items() if key in data}
    return jsonify(data=data, versions=visible_versions, role=g.role, name=g.username, permissions=g.permissions)


def check_submissions(items):
    original = {s["id"]: s for s in get("submissions")}
    for item in items:
        previous = original.pop(item["id"], None)
        require(previous, "Use a importação de fichas para adicionar briefings.")
        # O painel pode mudar o vínculo, mas não o conteúdo recebido.
        if "acesso" in item:
            previous["acesso"] = item["acesso"]
        require(previous == item, "A ficha recebida não pode ser alterada.")
    for submission_id in original:
        database().execute("DELETE FROM files WHERE submission=?", (submission_id,))


@panel.patch("/api/state")
def update():
    body = request.json
    require(isinstance(body, dict))
    changes = body.get("data")
    require(isinstance(changes, dict) and changes and changes.keys() <= set(COLLECTIONS))
    for name in changes:
        enforce(COLLECTION_MODULE[name], edit=True)
    db = database()
    with db:
        db.execute("BEGIN IMMEDIATE")
        check_versions(body.get("versions"), changes)
        for name, data in changes.items():
            validate(name, data)
            if name == "submissions":
                check_submissions(data)
            put(name, data)
        return jsonify(versions={k: v for k, v in versions().items() if k in changes},
                       projects=changes.get("projects"))


@panel.get("/api/backup")
def backup():
    db = database()
    db.execute("BEGIN")
    snapshot = {name: get(name) for name in COLLECTIONS}
    snapshot.update(format="ESCALA-2", exportedAt=now())
    archive = TemporaryFile()
    with ZipFile(archive, "w") as output:
        for item in snapshot["submissions"]:
            for meta in attachments(item):
                if "fileId" not in meta:
                    continue
                row = db.execute("SELECT content FROM files WHERE submission=? AND id=?",
                                 (item["id"], meta["fileId"])).fetchone()
                if not row:
                    abort(409, "Anexo ausente no banco.")
                meta["sha256"] = hashlib.sha256(row["content"]).hexdigest()
                output.writestr("files/" + meta["fileId"], row["content"])
        output.writestr("dados.json", encode(snapshot))
    archive.seek(0)
    return send_file(archive, mimetype="application/zip", as_attachment=True,
                     download_name="escala-backup.zip")


def restore_files(archive, items):
    db = database()
    db.execute("DELETE FROM files")
    seen = set()
    for item in items:
        for meta in attachments(item):
            file_id = meta.get("fileId")
            if "fileId" not in meta:
                require("sha256" not in meta)
                continue
            require(archive is not None and isinstance(file_id, str) and file_id not in seen)
            require(re.fullmatch("[a-f0-9]{32}", file_id))
            seen.add(file_id)
            entry = archive.getinfo("files/" + file_id)
            require(0 < entry.file_size == meta["size"] <= MAX_BYTES)
            content = archive.read(entry)
            require(hashlib.sha256(content).hexdigest() == meta.pop("sha256", None), "Anexo corrompido.")
            db.execute("INSERT INTO files VALUES (?, ?, ?, ?)", (file_id, item["id"], meta["name"], content))
    if archive:
        expected = {"dados.json"} | {"files/" + file_id for file_id in seen}
        require(set(archive.namelist()) == expected and len(archive.namelist()) == len(expected),
                "A lista de arquivos do backup não confere.")


def restore(snapshot, expected, archive=None):
    require(isinstance(snapshot, dict))
    if archive:
        require(snapshot.get("format") == "ESCALA-2" and all(k in snapshot for k in COLLECTIONS))
    elif snapshot.get("format") == "ESCALA-LOCAL-1":
        require(any(snapshot.get(k) for k in COLLECTIONS), "O arquivo não contém dados do painel antigo.")
    else:
        # O backup antigo continha apenas os cadastros e os briefings.
        require("projects" in snapshot and "submissions" in snapshot and "format" not in snapshot)
        require(snapshot["projects"] or snapshot["submissions"] or snapshot.get("clients"),
                "O arquivo não contém cadastros ou fichas.")
    changes = {key: snapshot[key] for key in COLLECTIONS if key in snapshot}
    for name, data in changes.items():
        validate(name, data)
    db = database()
    with db:
        db.execute("BEGIN IMMEDIATE")
        check_versions(expected, COLLECTIONS)
        if not archive and "submissions" in changes and db.execute("SELECT 1 FROM files LIMIT 1").fetchone():
            abort(409, "O backup antigo não contém anexos. Importe as fichas individualmente para preservar os arquivos atuais.")
        if not archive and "projects" in changes:
            tokens = {(p["id"], p["chave"]): p["invite"] for p in get("projects")}
            for project in changes["projects"]:
                project["invite"] = tokens.get((project["id"], project["chave"]), project["invite"])
        if "submissions" in changes:
            restore_files(archive, changes["submissions"])
        for name, data in changes.items():
            put(name, data)
    return {"restored": True}


@panel.post("/api/backup")
def import_backup():
    upload = request.files["backup"]
    try:
        expected = json.loads(request.form["versions"])
        if upload.filename.lower().endswith(".zip"):
            with ZipFile(upload.stream) as archive:
                require(archive.namelist().count("dados.json") == 1)
                require(archive.getinfo("dados.json").file_size <= 64 * 1024 * 1024)
                return restore(json.loads(archive.read("dados.json")), expected, archive)
        return restore(json.load(upload.stream), expected)
    except (BadZipFile, ValueError, KeyError, TypeError, RuntimeError, RecursionError):
        abort(400, "Backup inválido. Confira o formato e os anexos.")


@panel.post("/api/examples")
def add_examples():
    db = database()
    with db:
        db.execute("BEGIN IMMEDIATE")
        projects = get("projects")
        if any(p["chave"].upper() == "ESC-DEMO" for p in projects):
            return {"duplicate": True}
        projects.append(dict(id="example-residencial", chave="ESC-DEMO", empreendimento="Residencial Exemplo",
                             proprietario="Construtora Exemplo", cidadeUf="Ribeirão Preto / SP",
                             status="Aguardando", updatedAt=now()))
        validate("projects", projects)
        put("projects", projects)
    return {"duplicate": False}
