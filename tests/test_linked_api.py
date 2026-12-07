"""Linked activities use real CLI/HTTP routes with disposable data only."""
import json
import os
from pathlib import Path
import subprocess
import unittest
import uuid

from core.store import Store
import test_import_api as import_helpers

PROJECT = import_helpers.PROJECT


class LinkedActivityAPITests(unittest.TestCase):
    setUp = import_helpers.ImportAPITests.setUp
    close = import_helpers.ImportAPITests.close
    request = import_helpers.ImportAPITests.request

    def seed(self):
        store = Store(PROJECT, data_dir=self.data)
        added = store.add('collection', {
            'domains': ['reading'], 'title': '临时播客测试', 'status': 'in_progress', 'kind': '播客',
            'progress': {'current': 3661, 'total': 7200, 'unit': 'second'},
        }, store.snapshot()['revision'])
        document = {'schema': 'atlas-activity/v1', 'id': str(uuid.uuid4()),
                    'collectionId': added['item']['id'], 'date': '2026-11-30',
                    'mode': 'progress', 'progressTo': 3721, 'text': '仅用于隔离测试'}
        return store, added, document

    def test_http_record_replay_history_and_undo(self):
        store, added, document = self.seed()
        status, saved = self.request('POST', '/api/activity', {'document': document, 'revision': added['revision']})
        self.assertEqual(200, status)
        self.assertEqual(1, saved['journal']['durationMinutes'])
        self.assertEqual(3721, saved['collection']['progress']['current'])
        status, rows = self.request('GET', '/api/collection/' + document['collectionId'] + '/activities')
        self.assertEqual(200, status)
        self.assertEqual([document['id']], [row['id'] for row in rows['items']])
        original = store.path.read_bytes()
        status, replay = self.request('POST', '/api/activity', {'document': document, 'revision': saved['revision']})
        self.assertEqual(200, status)
        self.assertTrue(replay['replayed'])
        self.assertEqual(original, store.path.read_bytes())
        status, _ = self.request('POST', '/api/activity', {'document': document, 'revision': added['revision']})
        self.assertEqual(409, status)
        self.assertEqual(original, store.path.read_bytes())
        status, undone = self.request('POST', '/api/activity/' + document['id'] + '/undo', {'revision': replay['revision']})
        self.assertEqual(200, status)
        self.assertEqual(document['id'], undone['deleted'])
        self.assertEqual(3661, undone['collection']['progress']['current'])
        self.assertEqual([], store.list('journal')['items'])
        status, schema = self.request('GET', '/api/activity/schema')
        self.assertEqual(200, status)
        self.assertEqual('atlas-activity/v2', schema['properties']['schema']['const'])

    def test_http_rejects_invalid_and_untrusted_without_mutating(self):
        store, added, document = self.seed()
        original = store.path.read_bytes()
        for headers in ({'X-Atlas-Token': ''}, {'Origin': 'https://elsewhere.invalid'}, {'Host': 'elsewhere.invalid'}):
            status, _ = self.request('POST', '/api/activity', {'document': document, 'revision': added['revision']}, headers)
            self.assertEqual(403, status)
        bad = {**document, 'progressTo': 3660}
        status, _ = self.request('POST', '/api/activity', {'document': bad, 'revision': added['revision']})
        self.assertEqual(400, status)
        status, _ = self.request('POST', '/api/activity', {'document': document, 'revision': added['revision'], 'extra': True})
        self.assertEqual(400, status)
        self.assertEqual(original, store.path.read_bytes())

    def test_cli_record_history_and_undo_need_no_app(self):
        store, added, document = self.seed()
        path = self.root / 'activity.json'
        path.write_text(json.dumps(document), encoding="utf-8")
        env = {**os.environ, 'PYTHONPYCACHEPREFIX': str(self.root / 'cache')}
        def run(*args):
            result = subprocess.run([os.sys.executable, str(PROJECT / 'cli.py'), '--data-dir', str(self.data), *args], capture_output=True, text=True, env=env, timeout=5, encoding="utf-8")
            self.assertEqual(0, result.returncode, result.stdout + result.stderr)
            return json.loads(result.stdout)
        saved = run('record-activity', '--file', str(path), '--revision', added['revision'])
        self.assertEqual(1, saved['journal']['durationMinutes'])
        history = run('collection-activities', '--id', document['collectionId'])
        self.assertEqual(1, len(history['items']))
        undone = run('undo-activity', '--id', document['id'], '--revision', history['revision'])
        self.assertEqual(3661, undone['collection']['progress']['current'])
        self.assertEqual([], store.snapshot()['journal'])


if __name__ == '__main__':
    unittest.main()
