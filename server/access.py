"""Contas e autorização do painel. As permissões são verificadas em cada requisição."""
import hashlib
import json
import secrets
import time

import click
from flask import Blueprint, abort, g, request
from werkzeug.security import check_password_hash, generate_password_hash

from .storage import database, encode, limit, require

accounts = Blueprint("accounts", __name__)
MODULES = {
    "clientes": "Clientes",
    "briefing": "Obras e briefings",
    "equipe": "Equipe",
    "gantt": "Gantt da equipe",
    "pessoal": "Atividades pessoais",
}
COLLECTION_MODULE = {
    "clients": "clientes", "projects": "briefing", "submissions": "briefing",
    "team": "equipe", "weekly": "gantt", "activities": "pessoal",
}
ADMIN_ONLY = {"panel.backup", "panel.import_backup", "panel.add_examples",
              "accounts.list_users", "accounts.manage_user"}
BRIEFING_FILES = {"briefings.download", "briefings.export_submission"}


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def permissions(row):
    if row["role"] == "admin":
        return dict.fromkeys(MODULES, "edit")
    allowed = json.loads(row["permissions"])
    return {key: value for key, value in allowed.items() if key in MODULES and value in ("view", "edit")}


def can(module, edit=False):
    level = g.permissions.get(module)
    return level == "edit" or (not edit and level == "view")


def enforce(module, edit=False):
    if not can(module, edit):
        abort(403, "Seu perfil não permite esta operação.")


def authorize_account(row):
    g.username = row["name"]
    g.role = row["role"]
    g.permissions = permissions(row)
    if request.endpoint in ADMIN_ONLY and g.role != "admin":
        abort(403, "Apenas administradores podem executar esta operação.")
    if request.endpoint in BRIEFING_FILES:
        enforce("briefing")
    if request.endpoint == "briefings.import_submission":
        enforce("briefing", edit=True)


def user_details(row):
    return {"name": row["name"], "role": row["role"], "active": bool(row["active"]),
            "permissions": permissions(row), "revision": row["revision"]}


def valid_name(name):
    return isinstance(name, str) and 1 <= len(name.strip()) <= 80 and name.isprintable()


def valid_password(password):
    return isinstance(password, str) and 12 <= len(password) <= 256 and bool(password.strip())


def check_identity(name, password):
    require(valid_name(name), "Informe um usuário com até 80 caracteres.")
    require(valid_password(password), "A senha deve ter entre 12 e 256 caracteres.")


def revoke(db, name):
    db.execute("DELETE FROM sessions WHERE username=?", (name,))


def has_admin(db):
    return db.execute("SELECT 1 FROM users WHERE role='admin' AND active=1 LIMIT 1").fetchone() is not None


@accounts.get("/api/users")
def list_users():
    rows = database().execute(
        "SELECT name,role,active,permissions,revision FROM users ORDER BY active DESC, name COLLATE NOCASE")
    return {"users": [user_details(row) for row in rows], "modules": MODULES}


@accounts.route("/api/users", methods=["POST", "PATCH"])
def manage_user():
    body = request.json
    require(isinstance(body, dict))
    creating = request.method == "POST"
    name, role = body.get("name"), body.get("role")
    active, access = body.get("active"), body.get("permissions")
    password = body.get("password", "")
    require(valid_name(name) and role in ("admin", "team") and isinstance(active, bool))
    require(isinstance(access, dict) and access.keys() <= MODULES.keys()
            and all(value in ("view", "edit") for value in access.values()), "Permissões inválidas.")
    name = name.strip()
    if creating or password != "":
        check_identity(name, password)
    if name == g.username and not creating:
        abort(403, "Sua própria conta não pode ser alterada aqui. Use Minha conta para mudar a senha.")
    if role == "admin":
        access = {}
    password_hash = generate_password_hash(password) if password else None
    db = database()
    with db:
        db.execute("BEGIN IMMEDIATE")
        if creating:
            if db.execute("SELECT 1 FROM users WHERE name=? COLLATE NOCASE", (name,)).fetchone():
                abort(409, "Este nome de usuário já está em uso.")
            db.execute("INSERT INTO users(name,password,role,active,permissions) VALUES(?,?,?,?,?)",
                       (name, password_hash, role, active, encode(access)))
        else:
            require(type(body.get("revision")) is int)
            result = db.execute(
                "UPDATE users SET role=?, active=?, permissions=?, password=COALESCE(?,password), "
                "revision=revision+1 WHERE name=? AND revision=?",
                (role, active, encode(access), password_hash, name, body["revision"]))
            if not result.rowcount:
                abort(409, "A conta foi alterada. Atualize a lista e tente de novo.")
            if not has_admin(db):
                abort(409, "É preciso manter ao menos um administrador ativo.")
            revoke(db, name)
        saved = db.execute(
            "SELECT name,role,active,permissions,revision FROM users WHERE name=?", (name,)).fetchone()
        return user_details(saved), 201 if creating else 200


@accounts.get("/api/session")
def session():
    return {"name": g.username, "role": g.role, "permissions": g.permissions}


@accounts.post("/api/password")
def change_password():
    limit("password:" + g.username, 10, 600)
    body = request.json
    require(isinstance(body, dict) and isinstance(body.get("current"), str))
    check_identity(g.username, body.get("password"))
    db = database()
    user = db.execute("SELECT password FROM users WHERE name=?", (g.username,)).fetchone()
    require(check_password_hash(user["password"], body["current"]), "A senha atual está incorreta.")
    password_hash = generate_password_hash(body["password"])
    with db:
        changed = db.execute("UPDATE users SET password=?, revision=revision+1 WHERE name=? AND password=?",
                             (password_hash, g.username, user["password"]))
        if not changed.rowcount:
            abort(409, "A senha foi alterada. Entre novamente.")
        revoke(db, g.username)
    return {"ok": True}


@accounts.route("/api/activation", methods=["GET", "POST"])
def activate():
    db = database()
    if request.method == "GET":
        valid = db.execute("SELECT 1 FROM activation WHERE expires>?", (time.time(),)).fetchone()
        return {"available": bool(valid) and not has_admin(db)}
    limit("activate:" + request.remote_addr, 10, 600)
    body = request.json
    require(isinstance(body, dict) and isinstance(body.get("code"), str))
    check_identity(body.get("user"), body.get("password"))
    name = body["user"].strip()
    with db:
        db.execute("BEGIN IMMEDIATE")
        valid = db.execute("SELECT 1 FROM activation WHERE digest=? AND expires>?",
                           (digest(body["code"].strip()), time.time())).fetchone()
        if not valid or has_admin(db):
            abort(403, "Código de ativação inválido ou expirado.")
        if db.execute("SELECT 1 FROM users WHERE name=? COLLATE NOCASE", (name,)).fetchone():
            abort(409, "Este nome de usuário já está em uso.")
        db.execute("INSERT INTO users(name,password,role) VALUES(?,?,'admin')",
                   (name, generate_password_hash(body["password"])))
        db.execute("DELETE FROM activation")
    return {"ok": True}, 201


def register_commands(app):
    @app.cli.command("ativacao")
    def create_activation():
        """Emite um código de uso único para o primeiro administrador."""
        db = database()
        code = secrets.token_urlsafe(32)
        with db:
            db.execute("BEGIN IMMEDIATE")
            if has_admin(db):
                raise click.ClickException("Já existe um administrador ativo.")
            db.execute("INSERT OR REPLACE INTO activation VALUES(1,?,?)", (digest(code), int(time.time()) + 86400))
        click.echo(code)

    @app.cli.command("usuario")
    @click.argument("name")
    @click.option("--admin", is_flag=True, help="Conceder acesso administrativo.")
    @click.password_option(prompt="Senha")
    def create_user(name, admin, password):
        if not valid_name(name) or not valid_password(password):
            raise click.ClickException("Informe usuário e uma senha entre 12 e 256 caracteres.")
        name = name.strip()
        db = database()
        with db:
            db.execute("BEGIN IMMEDIATE")
            had_admin = has_admin(db)
            db.execute(
                "INSERT INTO users(name,password,role) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET "
                "password=excluded.password, role=excluded.role, active=1, revision=revision+1, "
                "permissions=CASE WHEN users.role=excluded.role THEN users.permissions ELSE '{}' END",
                (name, generate_password_hash(password), "admin" if admin else "team"))
            if admin:
                db.execute("DELETE FROM activation")
            elif had_admin and not has_admin(db):
                raise click.ClickException("Crie outro administrador antes de remover o último.")
            revoke(db, name)
        click.echo("Conta salva. Sessões anteriores encerradas.")
