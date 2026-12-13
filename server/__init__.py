import os
import secrets
import sqlite3
import time

from flask import Flask, abort, g, jsonify, redirect, request, send_from_directory
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash

from .access import accounts, authorize_account, can, digest, enforce, register_commands
from .briefings import briefings
from .panel import panel
from .storage import ROOT, close_database, database, initialize, limit, require

PUBLIC = {
    "index.html", "styles.css", "home.js", "app.js", "briefing/index.html",
    "core/fonte.js", "core/motion.js", "core/splash.js", "core/tensao.js",
    "core/dialogs.js", "core/equipment.js", "core/form-controls.js", "core/briefing.js", "core/drafts.js", "core/api.js",
    "login.html", "core/login.js", "migrar.html", "core/migrate.js",
}
OPEN_ENDPOINTS = {"login", "accounts.activate", "briefings.invite", "briefings.submit"}
SESSION_SECONDS = 8 * 60 * 60


def create_app(database_path=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(
        DATABASE=database_path or os.environ.get("ESCALA_DB", ROOT / "instance/escala.sqlite3"),
        MAX_CONTENT_LENGTH=1024 * 1024 * 1024,
        MAX_FORM_MEMORY_SIZE=2 * 1024 * 1024,
        MAX_FORM_PARTS=35,
    )
    initialize(app.config["DATABASE"])
    app.teardown_appcontext(close_database)
    app.register_blueprint(briefings)
    app.register_blueprint(panel)

    app.register_blueprint(accounts)
    register_commands(app)

    @app.before_request
    def authorize():
        if request.blueprint == "accounts" or request.endpoint in {"login", "briefings.invite"}:
            request.max_content_length = 16 * 1024
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            if request.headers.get("X-Escala") != "1" or request.headers.get("Sec-Fetch-Site") == "cross-site":
                abort(403, "Origem inválida.")
        if request.endpoint in OPEN_ENDPOINTS or request.endpoint == "site":
            return
        if request.endpoint is None:
            return
        token = request.cookies.get("escala_session", "")
        row = database().execute(
            "SELECT name,role,permissions FROM users JOIN sessions ON users.name=sessions.username "
            "WHERE digest=? AND expires>? AND active=1", (digest(token), time.time())).fetchone()
        if not row:
            if request.endpoint == "private" and request.path.endswith(".html"):
                return redirect("/login.html")
            abort(401, "Entre novamente no painel.")
        authorize_account(row)

    @app.after_request
    def headers(response):
        response.headers["Cache-Control"] = "private, no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.errorhandler(HTTPException)
    def request_error(error):
        return jsonify(error=error.description), error.code

    @app.errorhandler(sqlite3.Error)
    def database_error(error):
        app.logger.exception("Erro de armazenamento")
        return jsonify(error="Falha no banco de dados. Tente novamente."), 503

    @app.post("/api/login")
    def login():
        limit("login:" + request.remote_addr, 20, 600)
        credentials = request.json
        require(isinstance(credentials, dict))
        user = credentials.get("user")
        password = credentials.get("password")
        require(isinstance(user, str) and isinstance(password, str))
        db = database()
        row = db.execute("SELECT password FROM users WHERE name=? AND active=1", (user.strip(),)).fetchone()
        if row is None or not check_password_hash(row["password"], password):
            abort(401, "Usuário ou senha inválidos.")
        token = secrets.token_urlsafe(32)
        now = int(time.time())
        with db:
            db.execute("DELETE FROM sessions WHERE expires<=?", (now,))
            inserted = db.execute(
                "INSERT INTO sessions SELECT ?,name,? FROM users WHERE name=? AND active=1 AND password=?",
                (digest(token), now + SESSION_SECONDS, user.strip(), row["password"]))
            if not inserted.rowcount:
                abort(401, "Usuário ou senha inválidos.")
        response = jsonify(ok=True)
        response.set_cookie("escala_session", token, httponly=True, samesite="Lax",
                            secure=request.is_secure or os.environ.get("ESCALA_HTTPS") == "1",
                            max_age=SESSION_SECONDS)
        return response

    @app.post("/api/logout")
    def logout():
        db = database()
        with db:
            db.execute("DELETE FROM sessions WHERE digest=?", (digest(request.cookies["escala_session"]),))
        response = jsonify(ok=True)
        response.delete_cookie("escala_session")
        return response

    @app.get("/", defaults={"path": "index.html"})
    @app.get("/briefing/", defaults={"path": "briefing/index.html"})
    @app.get("/<path:path>")
    def site(path):
        if path not in PUBLIC and not (path.startswith("assets/") and path.endswith(".png")):
            abort(404)
        return send_from_directory(ROOT, path)

    @app.get("/admin.html", defaults={"path": "admin.html"})
    @app.get("/admin.js", defaults={"path": "admin.js"})
    @app.get("/core/store.js", defaults={"path": "core/store.js"})
    @app.get("/core/workspace.js", defaults={"path": "core/workspace.js"})
    @app.get("/core/aniversario.js", defaults={"path": "core/aniversario.js"})
    @app.get("/modules/<path:module>")
    def private(path=None, module=None):
        if module:
            if module.startswith("accounts/") and g.role != "admin":
                abort(403)
            if module.startswith("privado/"):
                if module in {"privado/gantt-semanal.html", "privado/gantt-semanal.js",
                              "privado/iniciar-gantt.js", "privado/gantt-dados.js"}:
                    enforce("gantt")
                if module == "privado/equipe-dados.js" and not (can("gantt") or can("equipe")):
                    abort(403)
            if module == "privado/gantt-dados.js":
                data = (ROOT / "server/gantt.json").read_text(encoding="utf8")
                return app.response_class("const BASE_DATA = window.EscalaGanttBase = " + data + ";",
                                          mimetype="text/javascript")
            return send_from_directory(ROOT / "modules", module)
        return send_from_directory(ROOT, path)

    return app
