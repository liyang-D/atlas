"""Preferences HTTP boundary uses the same loopback/session checks as records."""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest

from app import make_server


PROJECT = Path(__file__).resolve().parents[1]


class PreferencesAPITests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="atlas-preferences-api-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.data = self.root / "data"
        self.project_preferences = PROJECT / "data" / "ui-preferences.json"
        self.original_preferences = self.project_preferences.read_bytes() if self.project_preferences.exists() else None
        config = self.root / "config.json"
        config.write_text(json.dumps({"sources": []}), encoding="utf-8")
        self.server = make_server(PROJECT, data_dir=self.data, config_path=config)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .01})
        self.thread.start()
        self.addCleanup(self.close)
        self.origin = "http://127.0.0.1:" + str(self.server.server_port)
        self.token = self.request("GET", "/api/session")[1]["token"]

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        self.assertFalse(self.thread.is_alive())

    def request(self, method, path="/api/preferences", value=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        try:
            connection.request(method, path, body=json.dumps(value) if value is not None else None, headers=headers or {})
            response = connection.getresponse()
            body = response.read()
            return response.status, json.loads(body) if "application/json" in response.getheader("Content-Type") else body
        finally:
            connection.close()

    def auth(self, **changes):
        return {"Content-Type": "application/json", "X-Atlas-Token": self.token, "Origin": self.origin, **changes}

    def test_default_read_save_validation_and_isolation(self):
        self.assertEqual((200, {"sidebarWidth": 305, "collectionColumnWidth": 260, "language": "zh"}), self.request("GET"))
        self.assertFalse(self.data.exists())
        self.assertEqual((200, {"sidebarWidth": 305, "collectionColumnWidth": 410, "language": "zh"}), self.request("PUT", value={"collectionColumnWidth": 410}, headers=self.auth()))
        self.assertEqual((200, {"sidebarWidth": 350, "collectionColumnWidth": 410, "language": "zh"}), self.request("PUT", value={"sidebarWidth": 350}, headers=self.auth()))
        self.assertEqual((200, {"sidebarWidth": 350, "collectionColumnWidth": 410, "language": "zh"}), self.request("GET"))
        self.assertEqual((200, {"sidebarWidth": 350, "collectionColumnWidth": 520, "language": "zh"}), self.request("PUT", value={"collectionColumnWidth": 520}, headers=self.auth()))
        self.assertEqual((200, {"sidebarWidth": 220, "collectionColumnWidth": 220, "language": "zh"}), self.request("PUT", value={"sidebarWidth": 220, "collectionColumnWidth": 220}, headers=self.auth()))
        raw = (self.data / "ui-preferences.json").read_bytes()
        for value in ({}, {"sidebarWidth": False}, {"sidebarWidth": 450}, {"sidebarWidth": 300, "extra": 1},
                      {"collectionColumnWidth": False}, {"collectionColumnWidth": 219},
                      {"collectionColumnWidth": 521}, {"collectionColumnWidth": 300.0},
                      {"collectionColumnWidth": "300"}, {"collectionColumnWidth": 300, "extra": 1}):
            self.assertEqual(400, self.request("PUT", value=value, headers=self.auth())[0])
            self.assertEqual(raw, (self.data / "ui-preferences.json").read_bytes())
        self.assertFalse((self.data / "atlas.json").exists())
        self.assertFalse((self.data / "reviews.json").exists())
        self.assertEqual(self.original_preferences, self.project_preferences.read_bytes() if self.project_preferences.exists() else None)

    def test_legacy_read_does_not_write_and_partial_save_keeps_sidebar(self):
        self.data.mkdir()
        path = self.data / "ui-preferences.json"
        raw = b'{"sidebarWidth": 345}\n'
        path.write_bytes(raw)
        modified = path.stat().st_mtime_ns
        self.assertEqual((200, {"sidebarWidth": 345, "collectionColumnWidth": 260, "language": "zh"}), self.request("GET"))
        self.assertEqual(raw, path.read_bytes())
        self.assertEqual(modified, path.stat().st_mtime_ns)
        self.assertEqual(["ui-preferences.json"], [entry.name for entry in self.data.iterdir()])
        self.assertEqual((200, {"sidebarWidth": 345, "collectionColumnWidth": 475, "language": "zh"}), self.request("PUT", value={"collectionColumnWidth": 475}, headers=self.auth()))
        self.assertEqual({"sidebarWidth": 345, "collectionColumnWidth": 475, "language": "zh"}, json.loads(path.read_text(encoding="utf-8")))

    def test_host_origin_and_token_are_required(self):
        self.assertEqual(403, self.request("GET", headers={"Host": "evil.example"})[0])
        for headers in ({}, self.auth(Origin="http://evil.example"), self.auth(**{"X-Atlas-Token": "bad"}), self.auth(Host="evil.example")):
            self.assertEqual(403, self.request("PUT", value={"sidebarWidth": 350}, headers=headers)[0])
        self.assertFalse(self.data.exists())

    def test_corrupt_preferences_remain_unchanged_and_assets_are_served(self):
        self.data.mkdir()
        path = self.data / "ui-preferences.json"
        path.write_bytes(b"broken")
        self.assertEqual(400, self.request("GET")[0])
        self.assertEqual(400, self.request("PUT", value={"sidebarWidth": 350}, headers=self.auth())[0])
        self.assertEqual(b"broken", path.read_bytes())
        status, page = self.request("GET", "/")
        self.assertEqual(200, status, "invalid preferences must not prevent opening the application")
        self.assertIn(b'<html lang="zh-CN">', page)
        self.assertEqual(b"broken", path.read_bytes())
        for asset in ("pane-layout.js", "pane-layout.css", "collection-layout.js", "collection-layout.css"):
            self.assertEqual(200, self.request("GET", "/static/" + asset)[0])


    def test_language_changes_html_without_changing_record_data(self):
        status, page = self.request("GET", "/")
        self.assertEqual(200, status)
        self.assertIn(b'<html lang="zh-CN">', page)
        self.assertFalse(self.data.exists(), "rendering the default language is read-only")
        status, saved = self.request("PUT", value={"language": "en"}, headers=self.auth())
        self.assertEqual(200, status)
        self.assertEqual("en", saved["language"])
        path = self.data / "ui-preferences.json"
        raw = path.read_bytes()
        stamp = path.stat().st_mtime_ns
        status, page = self.request("GET", "/")
        self.assertEqual(200, status)
        self.assertIn(b'<html lang="en">', page)
        self.assertEqual(raw, path.read_bytes())
        self.assertEqual(stamp, path.stat().st_mtime_ns)
        self.assertEqual("en", self.request("PUT", value={"sidebarWidth": 340}, headers=self.auth())[1]["language"])
        for language in ("fr", "en-GB", True, None):
            self.assertEqual(400, self.request("PUT", value={"language": language}, headers=self.auth())[0])
            self.assertEqual("en", self.request("GET")[1]["language"])
        for name in ("atlas.json", "reviews.json", "notes.json", "references.json"):
            self.assertFalse((self.data / name).exists())
        self.request("PUT", value={"language": "zh"}, headers=self.auth())
        self.assertIn(b'<html lang="zh-CN">', self.request("GET", "/")[1])

if __name__ == "__main__":
    unittest.main()
