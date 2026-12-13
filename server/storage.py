"""Dados do painel e anexos compartilham a mesma transação SQLite."""
import json
import secrets
import sqlite3
import time
from pathlib import Path

from flask import abort, current_app, g

ROOT = Path(__file__).resolve().parent.parent
COLLECTIONS = ("clients", "projects", "submissions", "team", "activities", "weekly")


def connect(path):
    connection = sqlite3.connect(path, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def database():
    if "db" not in g:
        g.db = connect(current_app.config["DATABASE"])
    return g.db


def close_database(error):
    connection = g.pop("db", None)
    if connection is not None:
        connection.close()


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


def initialize(path):
    Path(path).parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = connect(path)
    try:
        db.executescript("""
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS collections (
                name TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS files (
                id TEXT PRIMARY KEY, submission TEXT NOT NULL, name TEXT NOT NULL, content BLOB NOT NULL);
            CREATE INDEX IF NOT EXISTS by_submission ON files(submission);
            CREATE TABLE IF NOT EXISTS users (
                name TEXT PRIMARY KEY, password TEXT NOT NULL, role TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS activation (
                id INTEGER PRIMARY KEY CHECK (id=1), digest TEXT NOT NULL, expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS sessions (
                digest TEXT PRIMARY KEY, username TEXT NOT NULL, expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS limits (
                scope TEXT PRIMARY KEY, started INTEGER NOT NULL, count INTEGER NOT NULL);
        """)
        with db:
            db.execute("BEGIN IMMEDIATE")
            # Bancos criados antes do controle por módulo têm apenas nome, senha e perfil.
            columns = {row["name"] for row in db.execute("PRAGMA table_info(users)")}
            for field, definition in (
                ("active", "INTEGER NOT NULL DEFAULT 1"),
                ("permissions", "TEXT NOT NULL DEFAULT '{}'"),
                ("revision", "INTEGER NOT NULL DEFAULT 1"),
            ):
                if field not in columns:
                    db.execute(f"ALTER TABLE users ADD COLUMN {field} {definition}")
            if not db.execute("SELECT 1 FROM collections").fetchone():
                seed = json.loads((ROOT / "server/catalog.json").read_text(encoding="utf8"))
                seed["weekly"] = json.loads((ROOT / "server/gantt.json").read_text(encoding="utf8"))
                for project in seed["projects"]:
                    project["invite"] = secrets.token_urlsafe(32)
                db.executemany("INSERT INTO collections VALUES (?, 1, ?)",
                               [(key, encode(seed[key])) for key in COLLECTIONS])
    finally:
        db.close()


def get(name):
    row = database().execute("SELECT data FROM collections WHERE name=?", (name,)).fetchone()
    return json.loads(row["data"])


def versions():
    return dict(database().execute("SELECT name, version FROM collections"))


def put(name, data):
    database().execute("UPDATE collections SET data=?, version=version+1 WHERE name=?",
                       (encode(data), name))


def check_versions(expected, keys):
    current = versions()
    if not isinstance(expected, dict) or any(expected.get(k) != current[k] for k in keys):
        abort(409, "Outra pessoa alterou os dados. Recarregue o painel antes de editar novamente.")


def require(condition, message="Dados inválidos. Confira o arquivo e tente novamente."):
    if not condition:
        abort(400, message)


def has_text(value):
    return isinstance(value, str) and bool(value.strip())


def records(items, field="id"):
    require(isinstance(items, list))
    ids = set()
    for item in items:
        require(isinstance(item, dict) and has_text(item.get(field)))
        require(item[field] not in ids, "O arquivo contém identificadores repetidos.")
        ids.add(item[field])


def validate_submission(item):
    require(isinstance(item, dict) and has_text(item.get("id")))
    require(isinstance(item.get("obra"), dict) and has_text(item["obra"].get("empreendimento")))
    require(isinstance(item.get("acesso", {}), dict))
    require(isinstance(item.get("voltagem", {}), dict))
    common = item.get("areaComum", {})
    require(isinstance(common, dict))
    for group in (item.get("unidades", []), common.get("anexosLista", []), [common]):
        require(isinstance(group, list))
        for area in group:
            require(isinstance(area, dict) and isinstance(area.get("equipments", {}), dict))
            require(all(isinstance(v, dict) for v in area.get("equipments", {}).values()))
    for meta in attachments(item):
        require(isinstance(meta, dict) and has_text(meta.get("name")))
        require(isinstance(meta.get("size"), int) and meta["size"] >= 0)


def attachments(item):
    work = item["obra"]
    plans = work.get("arquitetura") or []
    require(isinstance(plans, list))
    return ([work["kmz"]] if work.get("kmz") else []) + plans


def validate_weekly(data):
    require(isinstance(data, dict) and has_text(data.get("today")))
    records(data.get("tree"), "uid")
    require(isinstance(data.get("sections"), list))
    parents = {}
    for node in data["tree"]:
        require(isinstance(node.get("name"), str))
        require(not node.get("pid") or isinstance(node["pid"], str))
        parents[node["uid"]] = node.get("pid")
    for uid in parents:
        visited = set()
        while uid:
            require(uid not in visited and uid in parents, "Hierarquia inválida no Gantt.")
            visited.add(uid)
            uid = parents[uid]
    for section in data["sections"]:
        require(isinstance(section, dict) and has_text(section.get("person")))
        records(section.get("items"), "uid")
        require(all(isinstance(item.get("label"), str) for item in section["items"]))


def validate(name, data):
    if name == "weekly":
        validate_weekly(data)
        return
    records(data)
    if name == "projects":
        keys = set()
        invitations = set()
        for project in data:
            require(has_text(project.get("chave")) and has_text(project.get("empreendimento")))
            key = project["chave"].strip().upper()
            require(key not in keys, "Chave de empreendimento repetida.")
            keys.add(key)
            token = project.setdefault("invite", secrets.token_urlsafe(32))
            require(isinstance(token, str) and len(token) >= 32 and token not in invitations)
            invitations.add(token)
    elif name == "submissions":
        for item in data:
            validate_submission(item)
    else:
        field = {"clients": "nome", "team": "name", "activities": "title"}[name]
        require(all(has_text(item.get(field)) for item in data))
        if name == "activities":
            require(all(has_text(item.get("start")) and has_text(item.get("end")) for item in data))


def limit(scope, maximum, seconds):
    now = int(time.time())
    db = database()
    with db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("DELETE FROM limits WHERE started < ?", (now - 3600,))
        record = db.execute("SELECT * FROM limits WHERE scope=?", (scope,)).fetchone()
        if record and record["started"] > now - seconds:
            if record["count"] >= maximum:
                abort(429, "Muitas tentativas. Aguarde alguns minutos.")
            db.execute("UPDATE limits SET count=count+1 WHERE scope=?", (scope,))
        else:
            db.execute("INSERT OR REPLACE INTO limits VALUES (?, ?, 1)", (scope, now))
