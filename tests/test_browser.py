"""Fluxos da equipe e do cliente em perfis separados do Chromium."""
import base64
import json
import logging
import secrets
import shutil
import tempfile
import threading
import unittest
import zipfile

from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server

from server import create_app


class PortalTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        app = create_app(directory.name + "/test.db")
        self.password = secrets.token_urlsafe()
        result = app.test_cli_runner().invoke(
            args=["usuario", "teste", "--admin"], input=(self.password + "\n") * 2)
        self.assertEqual(result.exit_code, 0)
        logging.getLogger("werkzeug").setLevel(logging.ERROR)
        server = make_server("127.0.0.1", 0, app, threaded=True)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.url = "http://127.0.0.1:" + str(server.server_port)
        pw = sync_playwright().start()
        self.addCleanup(pw.stop)
        self.browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        self.addCleanup(self.browser.close)
        self.errors = []
        self.admin = self.page("/admin.html")
        self.admin.locator("[name=user]").fill("teste")
        self.admin.locator("[name=password]").fill(self.password)
        self.admin.locator("button[type=submit]").click()
        expect(self.admin.locator('#adminMount .module-card[href="#/briefing"]')).to_be_visible()

    def page(self, path):
        page = self.browser.new_page(reduced_motion="reduce")
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.set_default_timeout(8000)
        page.goto(self.url + path)
        if page.locator('[data-motion-answer="later"]').is_visible():
            page.locator('[data-motion-answer="later"]').click()
        return page

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def test_delivery(self):
        admin = self.admin
        admin.locator('a[href="#/briefing"]').first.click()
        links = admin.locator(".admin-open-link")
        first, second = (links.nth(index).get_attribute("href") for index in range(2))
        customer = self.page("/briefing/")
        customer.goto(first)
        customer.locator("#btnConfirmProject").click()
        fields = {"fResp": "Teste", "fRespTel": "11999999999", "fRespEmail": "teste@example.org",
                  "fEnd": "Rua Um, 5", "fProp": "Empresa", "fCid": "São Paulo / SP"}
        for field, value in fields.items():
            customer.locator("#" + field).fill(value)
        customer.locator("#fTipo").select_option(label="Condomínio de Prédios")
        for field in ["numTorres", "numPavimentos", "numSubsolos", "elevadoresPorTorre"]:
            customer.locator("#fp_" + field).fill("2")
        customer.locator('[data-seg="obra.faseado"][data-value="1 fase"]').click()
        kmz = b"<kml><Document>Teste</Document></kml>"
        pdf = b"%PDF-1.4 simulated"
        customer.locator("#kmzInput").set_input_files(
            {"name": "terreno.kml", "mimeType": "application/xml", "buffer": kmz})
        customer.locator("#arqInput").set_input_files(
            {"name": "planta.pdf", "mimeType": "application/pdf", "buffer": pdf})
        expect(customer.locator("#saveIndicator")).to_have_text("Rascunho salvo")
        customer.goto(second)
        customer.locator("#btnConfirmProject").click()
        expect(customer.locator("#fRespEmail")).to_have_value("")
        expect(customer.locator(".file-name")).to_have_count(0)
        customer.goto(first)
        expect(customer.locator("#fRespEmail")).to_have_value(fields["fRespEmail"])
        expect(customer.locator(".file-name")).to_have_count(2)
        customer.locator('[data-step-pill="3"]').click()
        customer.locator("#fAreaComumNome").fill("Salão")
        customer.locator("#fAreaComumNome").press("Enter")
        customer.locator("#btnAddAnexo").click()
        customer.locator("#anx0Nome").fill("Clube")
        customer.locator('label.ios-switch:has(input[data-id="cm_sauna"])').click()
        customer.locator('[data-step-pill="4"]').click()
        customer.route("**/api/briefings", lambda route: route.abort(), times=1)
        send = customer.locator("#btnSubmitBriefing")
        send.click()
        expect(customer.locator(".submit-error")).to_contain_text("Sem conexão")
        send.click()
        expect(customer.locator(".submit-banner")).to_contain_text("recebidos")
        with customer.expect_download() as download:
            customer.locator("#btnDownloadJson").click()
        response = json.loads(download.value.path().read_text())
        self.assertEqual(base64.b64decode(response["obra"]["kmz"]["conteudo"]), kmz)
        admin.locator("#refreshBriefings").click()
        expect(admin.locator(".impact-pill")).to_have_text("1 carga crítica")
        admin.locator("[data-view-sub]").click()
        with admin.expect_download() as attachment:
            admin.get_by_role("link", name="planta.pdf").click()
        self.assertEqual(attachment.value.path().read_bytes(), pdf)
        admin.locator("#btnCloseDetail").click()
        admin.locator("#importJsonInput").set_input_files(download.value.path())
        expect(admin.locator("#toastPill")).to_have_text("Esta ficha já foi importada.")
        admin.goto(self.url + "/admin.html#/config/dados")
        with admin.expect_download() as backup:
            admin.locator("#btnExportBackup").click()
        with zipfile.ZipFile(backup.value.path()) as archive:
            self.assertEqual(len(archive.namelist()), 3)
            snapshot = json.loads(archive.read("dados.json"))
            self.assertEqual(len(snapshot["submissions"]), 1)
            self.assertGreater(len(snapshot["weekly"]["tree"]), 0)

    def test_create_and_update(self):
        admin = self.admin
        admin.goto(self.url + "/admin.html#/clientes")
        admin.get_by_role("button", name="Novo cliente").click()
        admin.locator("#clientName").fill("Empresa do teste")
        admin.get_by_role("button", name="Salvar cliente").click()
        expect(admin.get_by_text("Empresa do teste", exact=True)).to_be_visible()
        admin.goto(self.url + "/admin.html#/briefing")
        admin.locator("#btnOpenNewProj").click()
        admin.locator("#npClient").select_option(label="Empresa do teste")
        admin.locator("#npEmp").fill("Obra do teste")
        admin.locator("#btnSaveNewProj").click()
        row = admin.locator(".admin-row").filter(has_text="Obra do teste")
        link = row.locator(".admin-open-link").get_attribute("href")
        self.assertIn("#convite=", link)
        visitor = self.page("/briefing/")
        visitor.locator("#btnStartFree").click()
        visitor.locator("#fEmp").fill("Rascunho livre")
        expect(visitor.locator("#saveIndicator")).to_have_text("Rascunho salvo")
        visitor.goto(link)
        visitor.locator("#btnConfirmProject").click()
        expect(visitor.locator("#fEmp")).to_have_value("Obra do teste")
        expect(visitor.locator("#fProp")).to_have_value("Empresa do teste")
        visitor.goto(self.url + "/briefing/")
        expect(visitor.locator("#fEmp")).to_have_value("Rascunho livre")
        admin.goto(self.url + "/admin.html#/equipe")
        admin.locator("[name=person]").fill("Pessoa de teste")
        admin.locator("[name=person]").press("Enter")
        expect(admin.get_by_text("Pessoa de teste", exact=True)).to_be_visible()
        admin.reload()
        expect(admin.get_by_text("Pessoa de teste", exact=True)).to_be_visible()

    def test_account_without_modules_and_password_change(self):
        resp = self.admin.request.post(self.url + "/api/users", headers={"X-Escala": "1"}, data={
            "name": "novo", "password": self.password, "role": "team", "active": True, "permissions": {}
        })
        self.assertEqual(resp.status, 201)
        member = self.page("/login.html")

        def login(password):
            member.locator("[name=user]").fill("novo")
            member.locator("[name=password]").fill(password)
            member.locator("#loginForm [type=submit]").click()

        login(self.password)
        expect(member.locator("h1")).to_have_text("Nenhum módulo liberado")
        expect(member.locator(".module-card")).to_have_count(0)
        member.get_by_role("link", name="Minha conta").click()
        new_password = secrets.token_urlsafe()
        member.locator("[name=current]").fill(self.password)
        member.locator("[name=password]").fill(new_password)
        member.locator("[name=confirmation]").fill(new_password)
        member.locator("#passwordForm [type=submit]").click()
        expect(member.locator("#loginForm")).to_be_visible()
        login(new_password)
        expect(member.locator("h1")).to_have_text("Nenhum módulo liberado")

    def test_admin_assigns_permissions(self):
        admin = self.admin
        admin.locator("#navAccess").click()
        admin.locator("#newAccount").click()
        dialog = admin.locator(".access-dialog")
        dialog.locator("[name=username]").fill("colaborador")
        dialog.locator("[name=password]").fill(self.password)
        expect(dialog.locator('[type=radio][value=""]:checked')).to_have_count(5)
        dialog.locator('[name=clientes][value=view]').check()
        dialog.locator('[name=equipe][value=edit]').check()
        dialog.locator('[type=submit]').click()
        edit = admin.get_by_role("button", name="Editar acessos de colaborador")
        expect(edit).to_be_visible()
        member = self.page("/admin.html")

        def login():
            member.locator("[name=user]").fill("colaborador")
            member.locator("[name=password]").fill(self.password)
            member.locator("button[type=submit]").click()

        login()
        expect(member.locator('.module-card[href="#/equipe"]')).to_be_visible()
        expect(member.locator(".module-card")).to_have_count(2)
        expect(member.locator("#navAccess")).to_be_hidden()
        member.locator("#navClients").click()
        expect(member.locator(".client-row").first).to_be_visible()
        expect(member.locator(".access-readonly")).to_be_visible()
        expect(member.locator("#btnNewClient, [data-edit-client], .client-work")).to_have_count(0)
        for path in ["config/acessos", "config/dados", "briefing", "empreendimento/1", "gantt/gantt"]:
            member.goto(self.url + "/admin.html#/" + path)
            expect(member.locator("h1")).to_have_text("Acesso restrito")
        member.goto(self.url + "/admin.html#/equipe")
        member.locator("[name=person]").fill("Nome temporário")
        member.locator("[name=person]").press("Enter")
        expect(member.get_by_text("Nome temporário", exact=True)).to_be_visible()
        edit.click()
        expect(dialog.locator('[name=clientes][value=view]')).to_be_checked()
        dialog.locator('[name=clientes][value=""]').check()
        dialog.locator('[name=equipe][value=""]').check()
        for key in ["briefing", "gantt", "pessoal"]:
            dialog.locator('[name=' + key + '][value=view]').check()
        dialog.locator('[type=submit]').click()
        expect(dialog).to_have_count(0)
        self.assertEqual(member.request.get(self.url + "/api/session").status, 401)
        member.goto(self.url + "/admin.html")
        login()
        expect(member.locator('.module-card[href="#/briefing"]')).to_be_visible()
        member.locator('.module-card[href="#/briefing"]').click()
        expect(member.locator(".admin-row").first).to_be_visible()
        expect(member.locator("#btnOpenNewProj, #importJsonInput, .admin-open-link, [data-del-proj]")).to_have_count(0)
        member.locator(".project-name-link").first.click()
        expect(member.locator(".project-overview")).to_be_visible()
        expect(member.locator("[data-link-client]")).to_have_count(0)
        member.goto(self.url + "/admin.html#/gantt/gantt")
        member.locator("#wBtnPerson").click()
        frame = member.frame_locator(".gantt-team-frame")
        expect(frame.locator(".w-task-row .chk-btn").first).to_be_disabled()
        expect(frame.locator(".w-edit-cell")).to_have_count(0)
        member.goto(self.url + "/admin.html#/gantt/pessoal")
        expect(member.locator("[data-g-status]").first).to_be_disabled()
        expect(member.locator("[data-g-del], [data-g-detail], #btnToggleAddGantt")).to_have_count(0)
        edit.click()
        dialog.locator("[name=active]").uncheck()
        dialog.locator('[type=submit]').click()
        expect(admin.locator(".account-state.inactive")).to_be_visible()
        member.goto(self.url + "/admin.html")
        login()
        expect(member.locator("[role=alert]")).to_contain_text("inválidos")

    def test_legacy_export(self):
        user = self.page("/migrar.html")
        expect(user.locator("#download")).to_be_disabled()
        user.evaluate("""() => {
            localStorage.setItem('escala_equipe_v1', JSON.stringify([{id:'pessoa', name:'Pessoa'}]));
            localStorage.setItem('escala_briefing_eletrico_v1', 'rascunho');
        }""")
        user.reload()
        with user.expect_download() as download:
            user.locator("#download").click()
        saved = json.loads(download.value.path().read_text())
        self.assertEqual(saved, {"format": "ESCALA-LOCAL-1", "team": [{"id": "pessoa", "name": "Pessoa"}]})

    def test_draft_storage_failure(self):
        visitor = self.page("/briefing/")
        visitor.evaluate("""() => {
            IDBObjectStore.prototype.put = () => {
                throw new DOMException("Armazenamento cheio", "QuotaExceededError");
            };
        }""")
        visitor.locator("#inputProjectKey").fill("ESC-2026-01")
        visitor.locator("#btnValidateKey").click()
        visitor.locator("#btnConfirmProject").click()
        expect(visitor.locator("#fEmp")).to_have_value("")
        visitor.locator("#fEmp").fill("Obra digitada")
        expect(visitor.locator("#saveIndicator")).to_contain_text("Falha ao salvar")
        expect(visitor.locator("#fEmp")).to_have_value("Obra digitada")

    def test_progress_and_logout(self):
        admin = self.admin
        admin.goto(self.url + "/admin.html#/gantt/gantt")
        admin.locator("#wBtnPerson").click()
        first = admin.frame_locator(".gantt-team-frame").locator('.w-task-row [data-field="pct"]').first
        first.click()
        first.locator("input").fill("47")
        with admin.expect_response("**/api/state") as response:
            first.locator("input").press("Enter")
        self.assertTrue(response.value.ok, response.value.text()[:300])
        expect(first).to_have_text("47%")
        admin.reload()
        admin.locator("#wBtnPerson").click()
        expect(first).to_have_text("47%")
        admin.locator("#btnLogout").click()
        expect(admin.locator("#loginForm")).to_be_visible()
        self.assertEqual(admin.request.get(self.url + "/api/state").status, 401)


if __name__ == "__main__":
    unittest.main()
