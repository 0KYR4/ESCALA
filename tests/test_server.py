import io
import json
import secrets
import sqlite3
import tempfile
import unittest
import uuid
import zipfile
from unittest.mock import patch

from server import create_app

HEADERS = {"X-Escala": "1"}


class ServerTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.app = create_app(directory.name + "/test.db")
        self.password = secrets.token_urlsafe()
        for user, options in (("admin", ["--admin"]), ("equipe", [])):
            result = self.app.test_cli_runner().invoke(
                args=["usuario", user, *options], input=(self.password + "\n") * 2)
            self.assertEqual(result.exit_code, 0)
        self.admin = self.login("admin")
        self.guest = self.app.test_client()

    def login(self, name):
        client = self.app.test_client()
        response = client.post("/api/login", headers=HEADERS, json={"user": name, "password": self.password})
        self.assertEqual(response.status_code, 200)
        return client

    def state(self):
        return self.admin.get("/api/state").get_json()

    def restore(self, content, filename="backup.zip"):
        response = self.admin.post("/api/backup", headers=HEADERS, data={
            "backup": (io.BytesIO(content), filename), "versions": json.dumps(self.state()["versions"])
        })
        response.request.environ["wsgi.input"].close()
        return response

    def deliver(self, payload, token=""):
        return self.guest.post("/api/briefings", headers=HEADERS, data={
            "token": token, "data": json.dumps(payload),
            "attachments": [(io.BytesIO(b"terreno"), "parte.kml"), (io.BytesIO(b"planta"), "planta.pdf")]
        })

    def payload(self):
        return {
            "id": "SUB-" + str(uuid.uuid4()), "areaComum": {"nome": "Clube"},
            "obra": {"proprietario": "Empresa", "responsavel": "Contato", "responsavelTelefone": "1100000000",
                     "responsavelEmail": "teste@example.org", "cidadeUf": "São Paulo / SP", "endereco": "Rua Um",
                     "empreendimento": "Teste", "tipoConstrucao": "Condomínio de Prédios", "faseado": "1 fase",
                     "kmz": {"name": "parte.kml", "size": 7},
                     "arquitetura": [{"name": "planta.pdf", "size": 6}]}
        }

    def test_permissions(self):
        for path in ["/api/state", "/api/backup", "/api/attachments/1", "/modules/privado/gantt-dados.js"]:
            self.assertEqual(self.guest.get(path).status_code, 401)
        for path in ["/server/catalog.json", "/server/gantt.json", "/core/dados-publicados.js"]:
            self.assertEqual(self.guest.get(path).status_code, 404)
        team = self.login("equipe")
        self.assertEqual(team.get("/api/state").status_code, 200)
        self.assertEqual(team.get("/api/backup").status_code, 403)
        self.assertEqual(team.post("/api/examples", headers=HEADERS).status_code, 403)
        self.assertEqual(self.admin.post("/api/examples").status_code, 403)

    def test_users_and_grants(self):
        creator = self.admin
        account = {"name": "consulta", "role": "team", "active": True, "password": self.password,
                   "permissions": {"clientes":"view", "equipe":"edit"}}
        created = creator.post("/api/users", headers=HEADERS, json=account)
        self.assertEqual(created.status_code, 201)
        self.assertNotIn("password", created.json)
        self.assertEqual(creator.post("/api/users", headers=HEADERS, json=account).status_code, 409)
        self.assertEqual(creator.post("/api/users", headers=HEADERS, json={
            **account, "name": "outro", "permissions": {"backup": "edit"}
        }).status_code, 400)
        self.assertEqual(creator.patch("/api/users", headers=HEADERS, json={
            **created.json, "role": "team", "name": "admin", "active": False
        }).status_code, 403)

        user = self.login("consulta")
        snapshot = user.get("/api/state").json
        self.assertEqual(set(snapshot["data"]), {"clients", "team"})
        self.assertEqual(set(snapshot["versions"]), {"clients", "team"})
        for url in ["/api/users", "/api/backup", "/modules/accounts/accounts.js",
                    "/modules/privado/gantt-dados.js", "/modules/privado/gantt-semanal.html"]:
            self.assertEqual(user.get(url).status_code, 403, url)
        self.assertEqual(user.post("/api/users", headers=HEADERS, json=account).status_code, 403)
        self.assertEqual(user.patch("/api/users", headers=HEADERS, json=created.json).status_code, 403)
        initial = self.state()
        data = {"team": [{"id":"teste", "name":"Teste"}], "clients":[]}
        body = {"data": data, "versions": initial["versions"]}
        self.assertEqual(user.patch("/api/state", headers=HEADERS, json=body).status_code, 403)
        self.assertEqual(self.state(), initial)
        data.pop("clients")
        self.assertEqual(user.patch("/api/state", headers=HEADERS, json=body).status_code, 200)
        self.assertEqual(self.state()["data"]["team"], data["team"])

        updated = creator.patch("/api/users", headers=HEADERS, json={**created.json, "permissions": {}})
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(user.get("/api/state").status_code, 401)
        self.assertEqual(self.login("consulta").get("/api/state").json["data"], {})
        self.assertEqual(creator.patch("/api/users", headers=HEADERS, json=created.json).status_code, 409)
        response = creator.patch("/api/users", headers=HEADERS, json={**updated.json, "active": False})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(user.post("/api/login", headers=HEADERS, json={
            "user": "consulta", "password": self.password
        }).status_code, 401)
        promoted = creator.patch("/api/users", headers=HEADERS, json={
            **response.json, "active": True, "role": "admin"
        })
        self.assertEqual(promoted.status_code, 200)
        self.assertEqual(self.login("consulta").get("/api/users").status_code, 200)

    def test_briefing_rights(self):
        item = self.payload()
        self.assertEqual(self.deliver(item).status_code, 201)
        file_id = self.state()["data"]["submissions"][0]["obra"]["kmz"]["fileId"]
        paths = ["/api/attachments/" + file_id, "/api/briefings/" + item["id"] + "/json"]
        user = self.login("equipe")
        for path in paths:
            self.assertEqual(user.get(path).status_code, 403)
        info = next(u for u in self.admin.get("/api/users").json["users"] if u["name"] == "equipe")
        self.assertEqual(self.admin.patch("/api/users", headers=HEADERS, json={
            **info, "permissions": {"briefing": "view"}
        }).status_code, 200)
        user = self.login("equipe")
        snapshot = user.get("/api/state").json["data"]
        self.assertEqual(set(snapshot), {"projects", "submissions"})
        self.assertFalse(any("invite" in work for work in snapshot["projects"]))
        for path in paths:
            self.assertEqual(user.get(path).status_code, 200)
        self.assertEqual(user.post("/api/import", headers=HEADERS, json=item).status_code, 403)
        self.assertEqual(user.patch("/api/state", headers=HEADERS, json={
            "data": {"projects": []}, "versions": self.state()["versions"]
        }).status_code, 403)

    def test_password_reset(self):
        user = self.login("equipe")
        other = self.login("equipe")
        password = secrets.token_urlsafe()
        change = {"current": self.password, "password": password}
        self.assertEqual(user.post("/api/password", headers=HEADERS, json=change).status_code, 200)
        for client in (user, other):
            self.assertEqual(client.get("/api/session").status_code, 401)
        info = next(u for u in self.admin.get("/api/users").json["users"] if u["name"] == "equipe")
        self.assertEqual(self.admin.patch("/api/users", headers=HEADERS, json={
            **info, "password": self.password
        }).status_code, 200)
        self.assertEqual(self.login("equipe").get("/api/session").status_code, 200)

    def test_repeated_import_and_examples(self):
        item = {"obra": {"empreendimento": "Exemplo antigo"}}
        for duplicate in [False, True]:
            result = self.admin.post("/api/import", headers=HEADERS, json=item)
            self.assertEqual(result.json["duplicate"], duplicate)
        initial = self.state()
        real_projects = [p for p in initial["data"]["projects"] if p["chave"] != "ESC-DEMO"]
        response = self.admin.patch("/api/state", headers=HEADERS, json={
            "versions": initial["versions"], "data": {"projects": real_projects}
        })
        self.assertEqual(response.status_code, 200)
        prior = self.state()["data"]
        for _ in range(2):
            self.assertEqual(self.admin.post("/api/examples", headers=HEADERS).status_code, 200)
        after = self.state()["data"]
        self.assertEqual(prior["submissions"], after["submissions"])
        self.assertEqual(after["projects"][:len(prior["projects"])], prior["projects"])
        self.assertEqual(len(after["projects"]), len(prior["projects"]) + 1)

    def test_atomic_submission(self):
        initial = self.state()
        work = initial["data"]["projects"][1]
        item = self.payload()
        with patch("server.briefings.put", side_effect=sqlite3.OperationalError("simulação")):
            with self.assertLogs(self.app.logger, level="ERROR"):
                self.assertEqual(self.deliver(item, work["invite"]).status_code, 503)
        self.assertEqual(initial["versions"], self.state()["versions"])
        with sqlite3.connect(self.app.config["DATABASE"]) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM files WHERE submission=?", (item["id"],)).fetchone()[0], 0)
        self.assertEqual(self.deliver(item, work["invite"]).status_code, 201)
        self.assertTrue(self.deliver(item, work["invite"]).json["duplicate"])
        saved = self.state()["data"]
        self.assertEqual(saved["projects"][1]["status"], "Recebido")
        self.assertEqual(saved["submissions"][0]["acesso"]["chave"], work["chave"])
        self.assertEqual(len(saved["submissions"]), len(initial["data"]["submissions"]) + 1)

    def test_local_migration(self):
        self.assertEqual(self.deliver(self.payload()).status_code, 201)
        original = self.state()["data"]
        partial = {"format": "ESCALA-LOCAL-1", "team": [{"id": "pessoa", "name": "Pessoa"}]}
        self.assertEqual(self.restore(json.dumps(partial).encode(), "local.json").status_code, 200)
        current = self.state()["data"]
        self.assertEqual(current["team"], partial["team"])
        self.assertEqual(original["projects"], current["projects"])
        self.assertEqual(original["submissions"], current["submissions"])
        legacy = {"projects": original["projects"], "submissions": []}
        self.assertEqual(self.restore(json.dumps(legacy).encode(), "old.json").status_code, 409)
        self.assertEqual(self.state()["data"], current)

    def test_invalid_backup_and_stale_changes(self):
        initial = self.state()
        self.assertEqual(self.restore(b"{}", "backup.json").status_code, 400)
        self.assertEqual(self.restore(b"invalid").status_code, 400)
        self.assertEqual(initial["versions"], self.state()["versions"])
        body = {"versions": initial["versions"], "data": {"team": initial["data"]["team"]}}
        body["data"]["team"].append({"id": "teste", "name": "Teste"})
        self.assertEqual(self.admin.patch("/api/state", headers=HEADERS, json=body).status_code, 200)
        body["data"]["team"].pop()
        self.assertEqual(self.admin.patch("/api/state", headers=HEADERS, json=body).status_code, 409)
        self.assertEqual(self.state()["data"]["team"][-1]["name"], "Teste")

    def test_round_trip_with_files(self):
        item = self.payload()
        self.assertEqual(self.deliver(item).status_code, 201)
        original = self.state()
        response = self.admin.get("/api/backup")
        content = response.data
        response.close()
        body = {"versions": original["versions"], "data": {
            "submissions": original["data"]["submissions"][1:],
            "activities": [], "team": [], "projects": []
        }}
        self.assertEqual(self.admin.patch("/api/state", headers=HEADERS, json=body).status_code, 200)
        damaged = io.BytesIO()
        with zipfile.ZipFile(io.BytesIO(content)) as source, zipfile.ZipFile(damaged, "w") as dest:
            for name in source.namelist():
                dest.writestr(name, source.read(name) if name == "dados.json" else b"invalid")
        self.assertEqual(self.restore(damaged.getvalue()).status_code, 400)
        self.assertEqual(self.state()["data"]["team"], [])
        self.assertEqual(self.restore(content).status_code, 200)
        self.assertEqual(self.state()["data"], original["data"])
        file_id = original["data"]["submissions"][0]["obra"]["kmz"]["fileId"]
        file_url = "/api/attachments/" + file_id
        self.assertEqual(self.admin.get(file_url).data, b"terreno")
        self.assertEqual(self.guest.get(file_url).status_code, 401)


class SetupTest(unittest.TestCase):
    def test_first_access_and_migration(self):
        with tempfile.TemporaryDirectory() as directory:
            path = directory + "/test.db"
            db = sqlite3.connect(path)
            db.execute("CREATE TABLE users (name TEXT PRIMARY KEY, password TEXT NOT NULL, role TEXT NOT NULL)")
            db.execute("INSERT INTO users VALUES ('antigo', 'unused', 'team')")
            db.commit()
            db.close()
            app = create_app(path)
            app = create_app(path)
            guest = app.test_client()
            runner = app.test_cli_runner()
            invitation = runner.invoke(args=["ativacao"])
            self.assertEqual(invitation.exit_code, 0)
            self.assertTrue(guest.get("/api/activation").json["available"])
            payload = {"code": "incorreto", "user": "dono", "password": secrets.token_urlsafe()}
            self.assertEqual(guest.post("/api/activation", json=payload, headers=HEADERS).status_code, 403)
            payload["code"] = invitation.output.strip()
            self.assertEqual(guest.post("/api/activation", json=payload, headers=HEADERS).status_code, 201)
            self.assertFalse(guest.get("/api/activation").json["available"])
            self.assertEqual(guest.post("/api/activation", json=payload, headers=HEADERS).status_code, 403)
            self.assertNotEqual(runner.invoke(args=["ativacao"]).exit_code, 0)
            self.assertEqual(guest.post("/api/login", json=payload, headers=HEADERS).status_code, 200)
            users = guest.get("/api/users").json["users"]
            self.assertEqual({u["name"] for u in users}, {"antigo", "dono"})
            self.assertEqual(next(u for u in users if u["name"] == "antigo")["permissions"], {})
