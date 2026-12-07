"""Review HTTP/CLI integration against isolated data and source exports."""
from __future__ import annotations
from external_fixture import activity_export

import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from urllib.parse import urlencode

from app import make_server
from core.sources import Sources
from core.store import Store, ValidationError
from core.views import journal_view


PROJECT = Path(__file__).resolve().parents[1]
CLI_WITHOUT_SERVER = '''
from pathlib import Path
import runpy, socket, sys
from unittest.mock import patch
sys.path.insert(0, str(Path(sys.argv[1]).parent))
sys.argv = sys.argv[1:]
with patch.object(socket.socket, 'bind', side_effect=AssertionError('CLI started a server')):
    runpy.run_path(sys.argv[0], run_name='__main__')
'''


class IsolatedReviewFixture:
    def create_fixture(self):
        temporary = tempfile.TemporaryDirectory(prefix='atlas-review-api-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.data_dir = self.root / 'test-data'
        self.config = self.root / 'sources.json'
        self.config.write_text(json.dumps({'timezone': 'Europe/London', 'sources': []}), encoding='utf-8')
        self.store = Store(self.root, data_dir=self.data_dir)

    def add_journal(self, day, text='活动', **fields):
        if 'domain' not in fields: fields.setdefault('domains', ['日常'])
        return self.store.add('journal', {'date': day, 'text': text, **fields},
                              self.store.snapshot()['revision'])['item']

    def mixed_journal(self):
        tags = ['词汇']
        selected = []
        for day in ('2026-11-22', '2026-11-23', '2026-11-29', '2026-11-30'):
            item = self.add_journal(day, '手写随身听', domain='memory', tags=tags)
            if day in ('2026-11-23', '2026-11-29'):
                selected.append(item['id'])
        self.add_journal('2026-11-25', '随身听但只有一个标签', domain='memory', tags=['独立专题'])
        self.add_journal('2026-11-25', '随身听但领域不同', domain='reading', tags=tags)
        self.add_journal('2026-11-25', '正文关键词不符', domain='memory', tags=tags)
        exports = self.root / 'exports'
        exports.mkdir()
        sessions = [{'id': day, 'activity': 'listen', 'scope': 'words', 'date': day,
                     'started_at': day + 'T10:00:00Z', 'duration_ms': 420000, 'status': 'paused'}
                    for day in ('2026-11-22', '2026-11-23', '2026-11-29', '2026-11-30')]
        self.export = exports / 'activities.json'
        self.export.write_text(json.dumps(activity_export(sessions)), encoding='utf-8')
        self.config.write_text(json.dumps({'timezone': 'Europe/London', 'sources': [{
            'id': 'memory', 'domain': 'memory', 'format': 'json_export', 'root': str(exports),
            'glob': '*.json', 'enabled': True, 'schema_version': 'atlas-activity-export/v1',
            'adapter': 'activity_export', 'minimum_minutes': 5.000001,
        }]}), encoding='utf-8')
        return selected, ['memory:2026-11-23', 'memory:2026-11-29']

    @staticmethod
    def date_query():
        return {'date_from': '2026-11-23', 'date_to': '2026-11-29',
                'domain': 'memory', 'tag': ['词汇']}


class ReviewHTTPTests(IsolatedReviewFixture, unittest.TestCase):
    def setUp(self):
        self.create_fixture()
        self.server = make_server(project=PROJECT, port=0, data_dir=self.data_dir, config_path=self.config)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={'poll_interval': 0.01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.close_server)
        self.port = self.server.server_port
        self.origin = 'http://127.0.0.1:' + str(self.port)
        status, session = self.request('GET', '/api/session')
        self.assertEqual(200, status)
        self.token = session['token']

    def close_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        self.assertFalse(self.thread.is_alive())

    def request(self, method, path, payload=None, *, auth=True, headers=None):
        request_headers = {'Content-Type': 'application/json'}
        if method != 'GET' and auth:
            request_headers.update({'X-Atlas-Token': self.token, 'Origin': self.origin})
        request_headers.update(headers or {})
        connection = http.client.HTTPConnection('127.0.0.1', self.port, timeout=4)
        try:
            body = None if payload is None else json.dumps(payload, ensure_ascii=False).encode()
            connection.request(method, path, body=body, headers=request_headers)
            response = connection.getresponse()
            raw = response.read()
            self.assertEqual('no-store', response.getheader('Cache-Control'))
            self.assertIn('application/json', response.getheader('Content-Type'))
            return response.status, json.loads(raw)
        finally:
            connection.close()

    def test_summary_510_and_reflection_cross_anchor_conflict_preserve_atlas(self):
        self.add_journal('2026-11-30', '读书', domain='reading', durationMinutes=90)
        self.add_journal('2026-12-06', '旅行', domain='travel', durationMinutes=420)
        self.add_journal('2026-12-01', '未记录用时')
        original = self.store.path.read_bytes()
        status, summary = self.request('GET', '/api/review/summary?period=week&anchor=2026-12-02')
        self.assertEqual(200, status)
        self.assertEqual(510, summary['stats']['recordedMinutes'])
        self.assertEqual(3, summary['stats']['activityCount'])
        self.assertEqual(1, summary['stats']['unknownDurationCount'])
        self.assertEqual(7, len(summary['days']))
        self.assertFalse((self.data_dir / 'reviews.json').exists())
        status, empty = self.request('GET', '/api/review/reflection?period=week&anchor=2026-11-30')
        self.assertEqual(200, status)
        self.assertIsNone(empty['item'])
        payload = {'period': 'week', 'anchor': '2026-11-30', 'text': '这周有两次探索。', 'revision': empty['revision']}
        status, saved = self.request('PUT', '/api/review/reflection', payload)
        self.assertEqual(200, status)
        status, same_period = self.request('GET', '/api/review/reflection?period=week&anchor=2026-12-06')
        self.assertEqual(200, status)
        self.assertEqual(saved, same_period)
        status, changed = self.request('PUT', '/api/review/reflection', {**payload, 'anchor': '2026-12-06', 'text': '补充后', 'revision': saved['revision']})
        self.assertEqual(200, status)
        review_bytes = (self.data_dir / 'reviews.json').read_bytes()
        status, stale = self.request('PUT', '/api/review/reflection', {**payload, 'text': '过期稿', 'revision': saved['revision']})
        self.assertEqual(409, status)
        self.assertEqual('conflict', stale['type'])
        self.assertEqual(review_bytes, (self.data_dir / 'reviews.json').read_bytes())
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual('补充后', changed['item']['text'])

    def test_reflection_write_requires_token_and_local_origin(self):
        status, empty = self.request('GET', '/api/review/reflection?period=day&anchor=2026-11-30')
        self.assertEqual(200, status)
        payload = {'period': 'day', 'anchor': '2026-11-30', 'text': '不得保存', 'revision': empty['revision']}
        attempts = [(False, {}), (True, {'X-Atlas-Token': 'wrong'}),
                    (True, {'Origin': 'https://foreign.example'}), (True, {'Host': 'foreign.example'})]
        for auth, headers in attempts:
            with self.subTest(auth=auth, headers=headers):
                status, error = self.request('PUT', '/api/review/reflection', payload, auth=auth, headers=headers)
                self.assertEqual(403, status)
                self.assertIn('error', error)
        self.assertFalse(self.data_dir.exists())

    def test_bad_review_inputs_return_400_without_creating_files(self):
        for query in ('period=year', 'period=week&anchor=2026-2-01', 'period=month&anchor=2026-02-30'):
            for endpoint in ('summary', 'reflection'):
                with self.subTest(query=query, endpoint=endpoint):
                    status, error = self.request('GET', '/api/review/' + endpoint + '?' + query)
                    self.assertEqual(400, status)
                    self.assertIn('error', error)
        status, empty = self.request('GET', '/api/review/reflection?anchor=2026-11-30')
        self.assertEqual(200, status)
        for fields in ({'text': None}, {'text': '文字', 'unexpected': True}, {'text': '文字', 'period': 'year'}):
            status, _ = self.request('PUT', '/api/review/reflection', {'anchor': '2026-11-30', 'revision': empty['revision'], **fields})
            self.assertEqual(400, status)
        self.assertFalse(self.data_dir.exists())

    def test_journal_http_inclusive_dates_and_filters_match_manual_and_external(self):
        manual, external = self.mixed_journal()
        original, source_original = self.store.path.read_bytes(), self.export.read_bytes()
        query = self.date_query()
        status, result = self.request('GET', '/api/journal?' + urlencode(query, doseq=True))
        self.assertEqual(200, status)
        # The extra manual row meets the same domain/tags/date rules and must
        # remain visible when no text query has been requested.
        self.assertEqual(5, len(result['items']))
        self.assertTrue(set(manual + external) <= {item['id'] for item in result['items']})
        self.assertEqual({'2026-11-23', '2026-11-25', '2026-11-29'}, {item['date'] for item in result['items']})
        status, searched = self.request('GET', '/api/journal?' + urlencode({**query, 'q': 'Listening practice'}, doseq=True))
        self.assertEqual(200, status)
        self.assertEqual(set(external), {item['id'] for item in searched['items']})
        status, single = self.request('GET', '/api/journal?date_from=2026-11-29&date_to=2026-11-29')
        self.assertEqual(200, status)
        self.assertEqual({manual[-1], external[-1]}, {item['id'] for item in single['items']})
        for invalid in ('date_from=2026-11-30&date_to=2026-11-23', 'date_from=2026-11-3', 'date_to=2026-02-30'):
            with self.subTest(invalid=invalid):
                status, error = self.request('GET', '/api/journal?' + invalid)
                self.assertEqual(400, status)
                self.assertIn('error', error)
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual(source_original, self.export.read_bytes())


class ReviewCLIAndViewTests(IsolatedReviewFixture, unittest.TestCase):
    def setUp(self):
        self.create_fixture()
        self.shadow = self.root / 'environment-data-must-not-be-used'

    def cli(self, *args, input=None):
        env = os.environ.copy()
        env['ATLAS_DATA_DIR'] = str(self.shadow)
        env['PYTHONPYCACHEPREFIX'] = str(self.root / 'pycache')
        process = subprocess.run([sys.executable, '-c', CLI_WITHOUT_SERVER, str(PROJECT / 'cli.py'),
                                  '--data-dir', str(self.data_dir), '--config', str(self.config), *args],
                                 input=input, text=True, capture_output=True, cwd=self.root, env=env, timeout=8, encoding="utf-8")
        self.assertFalse(self.shadow.exists())
        self.assertEqual('', process.stderr, process.stderr)
        return process.returncode, json.loads(process.stdout)

    def test_cli_summary_get_save_without_server_and_isolated_data(self):
        self.add_journal('2026-11-30', durationMinutes=90)
        self.add_journal('2026-12-06', durationMinutes=420)
        original = self.store.path.read_bytes()
        code, summary = self.cli('review-summary', '--period', 'week', '--anchor', '2026-12-01')
        self.assertEqual(0, code)
        self.assertEqual(510, summary['stats']['recordedMinutes'])
        code, empty = self.cli('review-get', '--period', 'week', '--anchor', '2026-11-30')
        self.assertEqual(0, code)
        self.assertIsNone(empty['item'])
        self.assertFalse((self.data_dir / 'reviews.json').exists())
        code, saved = self.cli('review-save', '--period', 'week', '--anchor', '2026-11-30', '--revision', empty['revision'], input='本周记录\n第二行')
        self.assertEqual(0, code)
        self.assertEqual('本周记录\n第二行', saved['item']['text'])
        code, same_period = self.cli('review-get', '--period', 'week', '--anchor', '2026-12-06')
        self.assertEqual(0, code)
        self.assertEqual(saved, same_period)
        reflection = self.root / 'reflection.txt'
        reflection.write_text('从文件替换', encoding='utf-8')
        code, replaced = self.cli('review-save', '--period', 'week', '--anchor', '2026-12-02', '--revision', saved['revision'], '--file', str(reflection))
        self.assertEqual(0, code)
        self.assertEqual('从文件替换', replaced['item']['text'])
        review_bytes = (self.data_dir / 'reviews.json').read_bytes()
        code, error = self.cli('review-save', '--period', 'week', '--anchor', '2026-11-30', '--revision', saved['revision'], input='过期')
        self.assertEqual(3, code)
        self.assertEqual('conflict', error['type'])
        self.assertEqual(review_bytes, (self.data_dir / 'reviews.json').read_bytes())
        self.assertEqual(original, self.store.path.read_bytes())

    def test_cli_and_shared_view_apply_same_inclusive_filters_and_invalid_range(self):
        manual, external = self.mixed_journal()
        original, source_original = self.store.path.read_bytes(), self.export.read_bytes()
        args = ('--entity', 'journal', 'list', '--date-from', '2026-11-23', '--date-to', '2026-11-29',
                '--domain', 'memory', '--tag', '词汇')
        code, own = self.cli(*args)
        self.assertEqual(0, code)
        self.assertEqual(3, len(own['items']))
        self.assertTrue(set(manual) <= {item['id'] for item in own['items']})
        code, combined = self.cli(*args, '--include-sources')
        self.assertEqual(0, code)
        self.assertEqual(5, len(combined['items']))
        self.assertTrue(set(external) <= {item['id'] for item in combined['items']})
        view = journal_view(self.store, Sources(self.root, self.config), self.date_query())
        self.assertEqual({item['id'] for item in combined['items']}, {item['id'] for item in view['items']})
        code, searched = self.cli(*args, '--include-sources', '--query', 'Listening practice')
        self.assertEqual(0, code)
        self.assertEqual(set(external), {item['id'] for item in searched['items']})
        for include in ((), ('--include-sources',)):
            code, error = self.cli('--entity', 'journal', 'list', '--date-from', '2026-11-30', '--date-to', '2026-11-23', *include)
            self.assertEqual(2, code)
            self.assertEqual('validation', error['type'])
        for query in ({'date_from': '2026-11-30', 'date_to': '2026-11-23'}, {'date_from': '2026-1-01'}, {'date_to': []}):
            with self.subTest(query=query), self.assertRaises(ValidationError):
                journal_view(self.store, Sources(self.root, self.config), query)
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual(source_original, self.export.read_bytes())

    def test_cli_empty_read_and_bad_anchor_do_not_create_data(self):
        code, empty = self.cli('review-get', '--period', 'day', '--anchor', '2026-11-30')
        self.assertEqual(0, code)
        self.assertIsNone(empty['item'])
        code, summary = self.cli('review-summary', '--period', 'month', '--anchor', '2099-01-01')
        self.assertEqual(0, code)
        self.assertEqual(0, summary['stats']['activityCount'])
        self.assertEqual(31, len(summary['days']))
        code, error = self.cli('review-summary', '--anchor', '2026-2-01')
        self.assertEqual(2, code)
        self.assertEqual('validation', error['type'])
        self.assertFalse(self.data_dir.exists())


if __name__ == '__main__':
    unittest.main()
