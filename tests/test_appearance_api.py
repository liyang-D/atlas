"""Shared display settings use an isolated file and the normal session boundary."""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest

from app import make_server


PROJECT = Path(__file__).resolve().parents[1]


class AppearanceAPITests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='atlas-appearance-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.path = self.root / 'shared' / 'appearance.json'
        self.data = self.root / 'data'
        config = self.root / 'config.json'
        config.write_text(json.dumps({'sources': []}), encoding="utf-8")
        self.server = make_server(PROJECT, data_dir=self.data, config_path=config, appearance_path=self.path)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={'poll_interval': .01})
        self.thread.start()
        self.addCleanup(self.close)
        self.origin = 'http://127.0.0.1:' + str(self.server.server_port)
        self.token = self.request('GET', '/api/session')[1]['token']

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        self.assertFalse(self.thread.is_alive())

    def request(self, method, path='/api/appearance', value=None, headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        try:
            connection.request(method, path, body=json.dumps(value) if value is not None else None, headers=headers or {})
            response = connection.getresponse()
            raw = response.read()
            mime = response.getheader('Content-Type')
            return response.status, json.loads(raw) if 'application/json' in mime else raw, mime
        finally:
            connection.close()

    def auth(self, **changes):
        return {'Content-Type': 'application/json', 'X-Atlas-Token': self.token, 'Origin': self.origin, **changes}

    def test_absent_read_and_patch_preserve_records_and_other_settings(self):
        status, initial, _ = self.request('GET')
        self.assertEqual(200, status)
        self.assertTrue(initial['ok'])
        self.assertEqual(1, initial['settings']['version'])
        self.assertFalse(self.path.parent.exists())
        self.assertFalse(self.data.exists())
        status, saved, _ = self.request('PUT', value={'ui_scale': 1.1, 'density': 'compact'}, headers=self.auth())
        self.assertEqual(200, status)
        self.assertEqual(1.1, saved['settings']['ui_scale'])
        self.assertGreater(saved['settings']['revision'], initial['settings']['revision'])
        status, updated, _ = self.request('PUT', value={'reading_font': 'serif'}, headers=self.auth())
        self.assertEqual(200, status)
        self.assertEqual(1.1, updated['settings']['ui_scale'])
        self.assertEqual('compact', updated['settings']['density'])
        self.assertEqual('serif', updated['settings']['reading_font'])
        self.assertFalse(self.data.exists(), 'appearance never creates Atlas records, reviews or layout preferences')

    def test_auth_validation_corruption_and_fixed_asset_allowlist(self):
        for headers in ({}, self.auth(Origin='http://evil.example'), self.auth(**{'X-Atlas-Token': 'bad'}), self.auth(Host='evil.example')):
            self.assertEqual(403, self.request('PUT', value={'ui_scale': 1.1}, headers=headers)[0])
        self.assertFalse(self.path.parent.exists())
        for value in ({'ui_scale': 2}, {'reading_font': 'remote-font'}, {'density': 'tiny'}, {'version': 2}, {'extra': True}):
            self.assertEqual(400, self.request('PUT', value=value, headers=self.auth())[0])
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_bytes(b'{broken')
        self.assertEqual(400, self.request('GET')[0])
        self.assertEqual(400, self.request('PUT', value={'ui_scale': 1.1}, headers=self.auth())[0])
        self.assertEqual(b'{broken', self.path.read_bytes())
        for name, expected in [('appearance.js', 'javascript'), ('appearance.css', 'text/css'), ('tag-input.js', 'javascript'), ('tag-input.css', 'text/css'), ('search.js', 'javascript')]:
            status, raw, mime = self.request('GET', '/shared-ui/' + name)
            self.assertEqual(200, status)
            self.assertTrue(raw)
            self.assertIn(expected, mime)
        for name in ('appearance.json', '../appearance.json', 'other.js'):
            self.assertEqual(404, self.request('GET', '/shared-ui/' + name)[0])
