import base64
import hashlib
import io
import json
import re
import secrets
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path

from flask import Blueprint, abort, jsonify, request, send_file

from .storage import (attachments, database, encode, get, has_text, limit, put,
                      require, validate_submission)

briefings = Blueprint("briefings", __name__)
PLAN_TYPES = {".pdf", ".dwg", ".dxf", ".rvt", ".ifc", ".zip", ".jpg", ".jpeg", ".png"}
MAX_FILES = 30
MAX_BYTES = 100 * 1024 * 1024


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def invited_project(token, projects):
    if not isinstance(token, str) or len(token) < 32:
        return None
    return next((p for p in projects if p.get("invite") == token), None)


@briefings.post("/api/invite")
def invite():
    limit("invite:" + request.remote_addr, 120, 600)
    require(isinstance(request.json, dict))
    project = invited_project(request.json.get("token"), get("projects"))
    if project is None:
        abort(404, "Convite inválido ou expirado. Solicite um novo link à equipe.")
    return {key: project.get(key, "") for key in ("chave", "empreendimento", "proprietario", "cidadeUf")}


def prepare_files(item, importing):
    files = request.files.getlist("attachments")
    metadata = attachments(item)
    require(len(metadata) <= MAX_FILES, "Envie até 30 arquivos por ficha.")
    if not importing:
        require(item["obra"].get("kmz") and item["obra"].get("arquitetura") and len(files) == len(metadata),
                "Selecione novamente o arquivo do terreno e os arquivos de arquitetura.")
    size = 0
    result = []
    for index, meta in enumerate(metadata):
        name = meta["name"]
        meta.pop("fileId", None)
        meta.pop("file", None)
        embedded = meta.pop("conteudo", None)
        if importing:
            if embedded is None:
                continue  # Fichas antigas guardavam apenas os nomes dos arquivos.
            try:
                content = base64.b64decode(embedded, validate=True)
            except (ValueError, TypeError):
                abort(400, "Arquivo incorporado inválido.")
        else:
            require(files[index].filename == name, "Arquivo diferente do selecionado.")
            content = files[index].read(MAX_BYTES + 1)
        allowed = {".kmz", ".kml"} if meta is item["obra"].get("kmz") else PLAN_TYPES
        require(Path(name).suffix.lower() in allowed and not re.search(r"[\\/\x00-\x1f]", name),
                "Nome ou tipo de arquivo inválido.")
        size += len(content)
        require(0 < len(content) == meta["size"] and size <= MAX_BYTES,
                "Confira os arquivos. O limite por ficha é 100 MB.")
        meta["fileId"] = secrets.token_hex(16)
        result.append((meta["fileId"], item["id"], name, content))
    return result


def comparable(record):
    # O servidor pode redefinir a hora e o vínculo. Cada importação gera novos IDs de anexo.
    result = deepcopy(record)
    result.pop("acesso", None)
    result.pop("geradoEm", None)
    for file in attachments(result):
        file.pop("fileId", None)
    return result


def receive(item, importing=False):
    require(isinstance(item, dict))
    if not item.get("id"):
        canonical = json.dumps(item, sort_keys=True, ensure_ascii=False).encode()
        item["id"] = "SUB-" + hashlib.sha256(canonical).hexdigest()
    validate_submission(item)
    if not importing:
        work = item["obra"]
        fields = ("proprietario", "responsavel", "responsavelEmail", "responsavelTelefone",
                  "cidadeUf", "endereco", "tipoConstrucao", "faseado")
        require(all(has_text(work.get(key)) for key in fields) and has_text(item.get("areaComum", {}).get("nome")),
                "Preencha os campos obrigatórios da obra e da área comum.")
        require(re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", work["responsavelEmail"].strip()),
                "Informe um e-mail válido.")
        require(work["faseado"] in ("1 fase", "2 fases", "3 fases ou mais")
                and (work["faseado"] == "1 fase" or has_text(work.get("fasesDetalhes"))),
                "Confira as fases da obra.")
        require(all(has_text(a.get("nome")) for a in item["areaComum"].get("anexosLista", [])),
                "Preencha o nome de cada anexo.")
    incoming = prepare_files(item, importing)
    db = database()
    with db:
        db.execute("BEGIN IMMEDIATE")
        submissions = get("submissions")
        projects = get("projects")
        project = None
        if importing:
            key = str(item.get("acesso", {}).get("chave", "")).strip().upper()
            project = next((p for p in projects if p["chave"].strip().upper() == key), None)
        else:
            token = request.form.get("token")
            if token:
                project = invited_project(token, projects)
                require(project, "Convite inválido ou expirado. Peça um novo link.")
            # Uma chave digitada ou um link antigo não autoriza alterações em uma obra.
            reported = str(item["acesso"].get("chave", "")) if item.get("acesso") else ""
            item["acesso"] = {"chave": project["chave"] if project else "",
                              "confirmado": bool(project), "chaveInformada": "" if project else reported}
        previous = next((s for s in submissions if s["id"] == item["id"]), None)
        if previous:
            saved_files = db.execute("SELECT name,content FROM files WHERE submission=? ORDER BY rowid",
                                     (item["id"],)).fetchall()
            matches = [(row["name"], row["content"]) for row in saved_files] == [
                (name, content) for _, _, name, content in incoming
            ]
            if not matches or comparable(previous) != comparable(item):
                abort(409, "Já existe uma ficha diferente com esse identificador.")
            return jsonify(id=item["id"], duplicate=True)
        if not importing or not has_text(item.get("geradoEm")):
            item["geradoEm"] = now()
        db.executemany("INSERT INTO files VALUES (?, ?, ?, ?)", incoming)
        put("submissions", [item, *submissions])
        if project and project.get("status") == "Aguardando":
            project.update(status="Recebido", updatedAt=now())
            put("projects", projects)
        return jsonify(id=item["id"], duplicate=False), 201


@briefings.post("/api/briefings")
def submit():
    limit("submit:" + request.remote_addr, 30, 3600)
    require(request.content_length and request.content_length <= MAX_BYTES + 2 * 1024 * 1024,
            "A ficha pode conter até 100 MB de anexos.")
    try:
        item = json.loads(request.form["data"])
    except ValueError:
        abort(400, "Ficha inválida.")
    require(isinstance(item, dict) and re.fullmatch(r"SUB-[a-f0-9-]{36}", str(item.get("id"))))
    return receive(item)


@briefings.post("/api/import")
def import_submission():
    return receive(request.json, importing=True)


@briefings.get("/api/attachments/<file_id>")
def download(file_id):
    row = database().execute("SELECT * FROM files WHERE id=?", (file_id,)).fetchone()
    if not row:
        abort(404)
    return send_file(io.BytesIO(row["content"]), as_attachment=True, download_name=row["name"],
                     mimetype="application/octet-stream")


@briefings.get("/api/briefings/<submission_id>/json")
def export_submission(submission_id):
    db = database()
    db.execute("BEGIN")
    item = next((s for s in get("submissions") if s["id"] == submission_id), None)
    if not item:
        abort(404)
    for meta in attachments(item):
        file_id = meta.pop("fileId", None)
        if file_id:
            row = db.execute("SELECT content FROM files WHERE id=? AND submission=?", (file_id, submission_id)).fetchone()
            if not row:
                abort(409, "Anexo indisponível.")
            meta["conteudo"] = base64.b64encode(row["content"]).decode()
    return send_file(io.BytesIO(encode(item).encode()), as_attachment=True,
                     download_name="briefing.json", mimetype="application/json")
