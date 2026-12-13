"""Publica somente a entrada pública. O servidor autenticado usa a raiz de um domínio HTTPS."""
import html
import json
import os
import shutil
from pathlib import Path
from urllib.parse import urlsplit


def build(output, origin):
    output.mkdir()
    (output / "briefing").mkdir()
    (output / "core").mkdir()
    for file in ("migrar.html", "core/migrate.js", "styles.css"):
        shutil.copyfile(file, output / file)
    if origin:
        parts = urlsplit(origin)
        if (parts.scheme != "https" or not parts.hostname or parts.username or parts.password
                or parts.path or parts.query or parts.fragment):
            raise ValueError("ESCALA_APP_URL deve ser a origem HTTPS da aplicação")
        for page, route in (("index.html", "/"), ("briefing/index.html", "/briefing/"), ("admin.html", "/admin.html")):
            target = origin + route
            (output / page).write_text(
                '<!doctype html><html lang="pt-BR"><meta charset="utf-8">'
                '<meta name="referrer" content="no-referrer"><title>Escala Engenharia</title>'
                '<script>location.replace(' + json.dumps(target).replace("<", "\\u003c") +
                ' + location.search + location.hash)</script>'
                '<a href="' + html.escape(target) + '">Abrir portal da Escala</a></html>', encoding="utf8")
        return

    # Sem servidor configurado, o formulário permite preencher e baixar o arquivo.
    for file in ("index.html", "home.js", "app.js", "core/api.js", "core/briefing.js",
                 "core/drafts.js", "core/equipment.js", "core/form-controls.js", "core/dialogs.js", "core/fonte.js",
                 "core/motion.js", "core/splash.js", "core/tensao.js"):
        shutil.copyfile(file, output / file)
    (output / "assets").mkdir()
    for logo in ("engenharia-word.png", "escala-icon.png", "escala-logo.png", "escala-word.png"):
        shutil.copyfile(Path("assets") / logo, output / "assets" / logo)
    form = Path("briefing/index.html").read_text(encoding="utf8")
    (output / "briefing/index.html").write_text(form.replace('<html lang="pt-BR"', '<html data-offline lang="pt-BR"'), encoding="utf8")
    (output / "admin.html").write_text(
        '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Painel da equipe</title>'
        '<link rel="stylesheet" href="styles.css"><main class="main-shell">'
        '<h1>Painel da equipe</h1><p>O painel precisa do servidor da Escala. Solicite o endereço ao administrador.</p>'
        '<a href="./">Voltar ao portal</a></main></html>', encoding="utf8")


if __name__ == "__main__":
    build(Path("public-site"), os.getenv("ESCALA_APP_URL", "").strip().rstrip("/"))
