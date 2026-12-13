import tempfile
import unittest
from pathlib import Path

from scripts.pages import build


class PagesTest(unittest.TestCase):
    def build_site(self, origin=""):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        site = Path(directory.name) / "site"
        build(site, origin)
        files = {path.relative_to(site).as_posix() for path in site.rglob("*") if path.is_file()}
        self.assertFalse(any(path.startswith(("server/", "instance/", "modules/")) for path in files))
        self.assertFalse(any(path.endswith((".sqlite3", ".json", ".py")) for path in files))
        self.assertFalse({"admin.js", "core/store.js", "core/dados-publicados.js"} & files)
        self.assertTrue({"migrar.html", "core/migrate.js"} <= files)
        return site

    def test_static_form(self):
        site = self.build_site()
        self.assertIn("data-offline", (site / "briefing/index.html").read_text())
        self.assertIn("servidor", (site / "admin.html").read_text())

    def test_redirect_preserves_invite(self):
        site = self.build_site("https://app.example.org")
        form = (site / "briefing/index.html").read_text()
        self.assertIn("https://app.example.org/briefing/", form)
        self.assertIn("location.search + location.hash", form)
        with self.assertRaises(ValueError):
            self.build_site("http://app.example.org")
