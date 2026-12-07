"""Batch import HTTP/CLI integration against isolated user data."""
import http.client
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import unittest
import uuid

from app import make_server

PROJECT = Path(__file__).resolve().parents[1]


class ImportAPITests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='atlas-import-api-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.data = self.root / 'data'
        self.config = self.root / 'config.json'
        self.config.write_text('{"sources":[]}', encoding="utf-8")
        self.server = make_server(PROJECT, data_dir=self.data, config_path=self.config)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={'poll_interval': .01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.close)
        self.origin = 'http://127.0.0.1:' + str(self.server.server_port)
        self.token = self.request('GET', '/api/session')[1]['token']

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(2)

    def request(self, method, path, payload=None, headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        values = {'Content-Type': 'application/json'}
        if method != 'GET':
            values.update({'X-Atlas-Token': self.token, 'Origin': self.origin})
        values.update(headers or {})
        try:
            connection.request(method, path, json.dumps(payload).encode() if payload is not None else None, values)
            response = connection.getresponse()
            return response.status, json.loads(response.read())
        finally:
            connection.close()

    def document(self, entity='journal'):
        item = {"domains": ["日常"], 'id': str(uuid.uuid4()), 'title': '隔离导入示例'}
        if entity == 'journal':
            item.update(date='2026-11-29', text='只写临时测试目录', durationMinutes=90)
        return {'schema': 'atlas-import/v1', 'entity': entity, 'items': [item]}

    def test_preview_commit_retry_and_stale_revision(self):
        document = self.document()
        status, preview = self.request('POST', '/api/import/preview', {'document': document, 'entity': 'journal'})
        self.assertEqual(200, status)
        self.assertTrue(preview['canImport'])
        self.assertFalse(self.data.exists())
        status, imported = self.request('POST', '/api/import', {'document': document, 'revision': preview['revision']})
        self.assertEqual(200, status)
        self.assertEqual({'imported': 1, 'skipped': 0}, imported['counts'])
        original = (self.data / 'atlas.json').read_bytes()
        status, retry = self.request('POST', '/api/import', {'document': document, 'revision': imported['revision']})
        self.assertEqual(200, status)
        self.assertEqual({'imported': 0, 'skipped': 1}, retry['counts'])
        self.assertEqual(original, (self.data / 'atlas.json').read_bytes())
        self.assertFalse((self.data / 'backups').exists())
        status, _ = self.request('POST', '/api/import', {'document': self.document(), 'revision': preview['revision']})
        self.assertEqual(409, status)
        self.assertEqual(original, (self.data / 'atlas.json').read_bytes())

    def test_bad_row_entity_auth_and_schema(self):
        document = self.document()
        document['items'].append({'id': str(uuid.uuid4()), 'date': '2026-02-30', 'text': '无效日期'})
        status, preview = self.request('POST', '/api/import/preview', {'document': document})
        self.assertEqual(200, status)
        self.assertFalse(preview['canImport'])
        self.assertEqual(1, preview['counts']['error'])
        self.assertEqual(2, preview['items'][1]['index'])
        status, _ = self.request('POST', '/api/import', {'document': document, 'revision': preview['revision']})
        self.assertEqual(400, status)
        self.assertFalse((self.data / 'atlas.json').exists())
        status, _ = self.request('POST', '/api/import/preview', {'document': self.document(), 'entity': 'collection'})
        self.assertEqual(400, status)
        for headers in ({'X-Atlas-Token': ''}, {'Origin': 'https://elsewhere.invalid'}, {'Host': 'elsewhere.invalid'}):
            status, _ = self.request('POST', '/api/import/preview', {'document': self.document()}, headers)
            self.assertEqual(403, status)
        status, schema = self.request('GET', '/api/import/schema')
        self.assertEqual(200, status)
        self.assertIn('$schema', schema)

    def test_cli_uses_document_entity_and_explicit_entity_checks(self):
        path = self.root / 'batch.json'
        path.write_text(json.dumps(self.document()), encoding="utf-8")
        env = {**os.environ, 'PYTHONPYCACHEPREFIX': str(self.root / 'cache')}
        base = [os.sys.executable, str(PROJECT / 'cli.py'), '--data-dir', str(self.root / 'cli-data')]
        def run(*args):
            result = subprocess.run([*base, *args], capture_output=True, text=True, env=env, timeout=5, encoding="utf-8")
            return result.returncode, json.loads(result.stdout)
        code, preview = run('import-preview', '--file', str(path))
        self.assertEqual(0, code)
        self.assertEqual('journal', preview['entity'])
        self.assertFalse((self.root / 'cli-data').exists())
        code, saved = run('import', '--file', str(path), '--revision', preview['revision'])
        self.assertEqual(0, code)
        self.assertEqual(1, saved['counts']['imported'])
        code, _ = run('--entity', 'collection', 'import-preview', '--file', str(path))
        self.assertEqual(2, code)
        code, listing = run('--entity', 'journal', 'list')
        self.assertEqual(0, code)
        self.assertEqual(1, len(listing['items']))


if __name__ == '__main__':
    unittest.main()
