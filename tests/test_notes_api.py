"""Independent note HTTP contracts, using only disposable local data."""
from __future__ import annotations

import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.parse import quote, urlencode
import uuid

from app import make_server
from core.review import ReviewStore
from core.store import Store

PROJECT = Path(__file__).resolve().parents[1]


class NotesAPITests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='atlas-notes-api-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.data = self.root / 'data'
        self.config = self.root / 'config.json'
        self.config.write_text('{"sources":[]}', encoding='utf-8')
        self.server = make_server(PROJECT, data_dir=self.data, config_path=self.config,
                                  appearance_path=self.root / 'appearance.json')
        self.thread = threading.Thread(target=self.server.serve_forever,
                                       kwargs={'poll_interval': .01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.close)
        self.origin = 'http://127.0.0.1:' + str(self.server.server_port)
        status, session, _ = self.request('GET', '/api/session')
        self.assertEqual(200, status)
        self.token = session['token']

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(3)
        self.assertFalse(self.thread.is_alive())

    def request(self, method, path, payload=None, *, auth=True, headers=None, raw=None):
        values = {'Content-Type': 'application/json'}
        if auth and method != 'GET':
            values.update({'X-Atlas-Token': self.token, 'Origin': self.origin})
        values.update(headers or {})
        body = raw if raw is not None else (
            json.dumps(payload, ensure_ascii=False).encode('utf-8') if payload is not None else None)
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=4)
        try:
            connection.request(method, path, body=body, headers=values)
            response = connection.getresponse()
            value = response.read()
            mime = response.getheader('Content-Type', '')
            result = json.loads(value) if 'application/json' in mime else value
            self.assertEqual('no-store', response.getheader('Cache-Control'))
            self.assertEqual('nosniff', response.getheader('X-Content-Type-Options'))
            return response.status, result, mime
        finally:
            connection.close()

    def notes(self, query=''):
        status, value, _ = self.request('GET', '/api/notes' + query)
        self.assertEqual(200, status, value)
        return value

    def add(self, title='灵感', content='## 一个想法\n\n保留 Markdown 正文。', tags=None):
        revision = self.notes()['revision']
        status, value, _ = self.request('POST', '/api/notes', {
            'revision': revision,
            'item': {"domains": ["日常"], 'title': title, 'content': content, 'tags': tags or []}})
        self.assertEqual(200, status, value)
        return value

    def test_empty_reads_and_taxonomy_never_initialize_runtime_files(self):
        value = self.notes()
        self.assertEqual([], value['items'])
        self.assertEqual(64, len(value['revision']))
        for path in ['/api/taxonomy', '/api/review/reflection?period=week&anchor=2026-12-02']:
            self.assertEqual(200, self.request('GET', path)[0])
        self.assertFalse(self.data.exists())
        self.assertFalse((self.root / 'appearance.json').exists())

    def test_crud_noop_and_markdown_are_separate_from_other_record_types(self):
        content = '# 原文\n\n**强调**、中文 😀。\n\n<script>window.bad = true</script>\n'
        added = self.add(content=content, tags=['文学'])
        item = added['item']
        self.assertEqual({'id', 'title', 'content', 'domains', 'tags', 'updated_at'}, set(item))
        self.assertEqual(str(uuid.UUID(item['id'])), item['id'])
        self.assertEqual(content, item['content'])
        self.assertTrue((self.data / 'notes.json').is_file())
        self.assertFalse((self.data / 'atlas.json').exists())
        self.assertFalse((self.data / 'reviews.json').exists())
        status, same, _ = self.request('PATCH', '/api/notes/' + item['id'], {
            'revision': added['revision'],
            'changes': {'title': item['title'], 'content': content, 'tags': ['文学']}})
        self.assertEqual(200, status, same)
        self.assertEqual(item['updated_at'], same['item']['updated_at'])
        self.assertEqual(added['revision'], same['revision'])
        status, changed, _ = self.request('PATCH', '/api/notes/' + item['id'], {
            'revision': same['revision'], 'changes': {'title': '新的标题'}})
        self.assertEqual(200, status, changed)
        self.assertEqual(content, changed['item']['content'])
        self.assertNotEqual(item['updated_at'], changed['item']['updated_at'])
        status, fetched, _ = self.request('GET', '/api/notes/' + item['id'])
        self.assertEqual(200, status)
        self.assertEqual(changed, fetched)
        status, _, _ = self.request('DELETE', '/api/notes/' + item['id'],
                                     {'revision': changed['revision']})
        self.assertEqual(200, status)
        self.assertEqual([], self.notes()['items'])
        self.assertEqual(404, self.request('GET', '/api/notes/' + item['id'])[0])

    def test_latest_revision_is_required_and_stale_changes_never_replace_a_note(self):
        first = self.add(title='原始标题')
        second = self.add(title='另一个想法')
        note_id = first['item']['id']
        for method, payload in [
                ('PATCH', {'revision': first['revision'], 'changes': {'content': '过时的改动'}}),
                ('DELETE', {'revision': first['revision']})]:
            status, _, _ = self.request(method, '/api/notes/' + note_id, payload)
            self.assertEqual(409, status)
        self.assertEqual('原始标题', self.request('GET', '/api/notes/' + note_id)[1]['item']['title'])
        self.assertEqual(second['revision'], self.notes()['revision'])
        status, _, _ = self.request('POST', '/api/notes', {
            'revision': first['revision'], 'item': {"domains": ["日常"], 'title': '过时的新增', 'content': '', 'tags': []}})
        self.assertEqual(409, status)
        self.assertEqual(2, len(self.notes()['items']))

    def test_search_tag_and_time_order_follow_the_public_contract(self):
        one = self.add(title='先写的便签', content='关于一个电台的想法', tags=['文学', '聆听'])['item']
        two = self.add(title='后写的便签', content='另一段随笔', tags=['文学'])['item']
        self.assertEqual([two['id'], one['id']], [v['id'] for v in self.notes()['items']])
        self.assertEqual([one['id'], two['id']], [v['id'] for v in self.notes('?order=asc')['items']])
        query = '?' + urlencode([('tag', '文学'), ('tag', '聆听')])
        self.assertEqual([one['id']], [v['id'] for v in self.notes(query)['items']])
        self.assertEqual([one['id']], [v['id'] for v in self.notes('?' + urlencode({'q': '电台'}))['items']])
        self.assertEqual(400, self.request('GET', '/api/notes?order=sideways')[0])

    def test_taxonomy_is_shared_but_records_revisions_and_review_statistics_are_independent(self):
        store = Store(PROJECT, data_dir=self.data)
        collection = store.add('collection', {"domains": ["日常"], 'title': '一个清单', 'tags': ['文学']},
                               store.snapshot()['revision'])
        store.add('journal', {'title': '一条日记', 'text': '独立记录', 'date': '2026-12-02',
                              'domain': 'general', 'tags': ['随笔']}, collection['revision'])
        reviews = ReviewStore(PROJECT, data_dir=self.data)
        reviews.save('week', '2026-12-02', '手写复盘', reviews.get('week', '2026-12-02')['revision'])
        before = {name: (self.data / name).read_bytes() for name in ['atlas.json', 'reviews.json']}
        stats_before = self.request('GET', '/api/review/summary?period=week&anchor=2026-12-02')[1]
        note = self.add(tags=['文学', '想法'])
        status, taxonomy, _ = self.request('GET', '/api/taxonomy')
        self.assertEqual(200, status)
        self.assertEqual({'文学', '随笔', '想法'}, set(taxonomy['tags']))
        for name, raw in before.items():
            self.assertEqual(raw, (self.data / name).read_bytes())
        self.assertEqual(1, len(self.request('GET', '/api/collection')[1]['items']))
        self.assertEqual(1, len(self.request('GET', '/api/journal')[1]['items']))
        self.assertEqual(stats_before, self.request('GET', '/api/review/summary?period=week&anchor=2026-12-02')[1])
        self.assertEqual([], self.request('GET', '/api/sources')[1]['records'])
        changed = store.add('journal', {"domains": ["日常"], 'title': '另一条日记', 'text': '新的独立记录', 'date': '2026-12-02',
                                       'tags': ['新标签']}, store.snapshot()['revision'])
        self.assertTrue(changed['revision'])
        self.assertEqual(note['revision'], self.notes()['revision'],
                         'journal changes do not invalidate a note edit')
        self.assertIn('新标签', self.request('GET', '/api/taxonomy')[1]['tags'])

    def test_markdown_upload_is_atomic_and_export_can_be_reimported_without_overwrite(self):
        initial = self.notes()['revision']
        files = [
            {'name': 'First.md', 'text': '---\ntitle: 第一张\nid: ' + str(uuid.uuid4()) +
             '\ntags: [文学]\n---\n# 原始标题\n\n第一段 😀。'},
            {'name': 'Second.md', 'text': '# 第二张\n\n一个点子。'}]
        status, result, _ = self.request('POST', '/api/notes/import', {"domains": ["日常"], 'revision': initial, 'files': files})
        self.assertEqual(200, status, result)
        current = self.notes()
        self.assertEqual(2, len(current['items']))
        self.assertEqual({'第一张', '第二张'}, {n['title'] for n in current['items']})
        first = next(n for n in current['items'] if n['title'] == '第一张')
        self.assertIn('第一段 😀。', first['content'])
        self.assertEqual(['文学'], first['tags'])
        status, exported, mime = self.request('GET', '/api/notes/' + first['id'] + '/export')
        self.assertEqual(200, status)
        self.assertIn('text/markdown', mime)
        self.assertIn('第一段 😀。', exported.decode())
        status, again, _ = self.request('POST', '/api/notes/import', {"domains": ["日常"],
            'revision': current['revision'], 'files': [{'name': 'Roundtrip.md', 'text': exported.decode()}]})
        self.assertEqual(200, status, again)
        self.assertEqual(2, len(self.notes()['items']))
        before = (self.data / 'notes.json').read_bytes()
        for bad in [
                [{'name': 'Good.md', 'text': '# 原本可以导入'}, {'name': 'Bad.md', 'text': 17}],
                [{'name': 'n.md', 'text': 'x'}] * 51]:
            status, _, _ = self.request('POST', '/api/notes/import', {"domains": ["日常"],
                'revision': self.notes()['revision'], 'files': bad})
            self.assertEqual(400, status)
            self.assertEqual(before, (self.data / 'notes.json').read_bytes())

    def test_host_csrf_and_explicit_wrong_origin_are_rejected(self):
        revision = self.notes()['revision']
        payload = {'revision': revision, 'item': {'title': '不应保存', 'content': '', 'tags': []}}
        attempts = [
            (False, {}),
            (True, {'X-Atlas-Token': 'wrong'}),
            (True, {'Origin': 'http://outside.example'}),
            (True, {'Host': 'outside.example'})]
        for auth, headers in attempts:
            self.assertEqual(403, self.request('POST', '/api/notes', payload,
                                              auth=auth, headers=headers)[0])
        self.assertFalse((self.data / 'notes.json').exists())
        self.assertEqual(403, self.request('GET', '/api/notes', headers={'Host': 'outside.example'})[0])

    def test_upload_size_is_measured_as_utf8_bytes_and_failures_are_atomic(self):
        self.add(title='先保留这张便签')
        before = (self.data / 'notes.json').read_bytes()
        for files in [
                [{'name': 'TooLong.md', 'text': 'x' * 100_001}],
                [{'name': str(index) + '.md', 'text': '中' * 90_000} for index in range(4)],
                [{'name': 'Plain.md', 'text': '# 可以导入'}, {'name': 'Unsupported.pdf', 'text': '不能导入'}]]:
            status, _, _ = self.request('POST', '/api/notes/import', {"domains": ["日常"],
                'revision': self.notes()['revision'], 'files': files})
            self.assertEqual(400, status)
            self.assertEqual(before, (self.data / 'notes.json').read_bytes())

    def test_invalid_note_fields_and_malformed_json_preserve_all_existing_content(self):
        note = self.add()
        before = (self.data / 'notes.json').read_bytes()
        for changes in [
                {'collectionId': str(uuid.uuid4())}, {'domains': []}, {'date': '2026-12-02'},
                {'updated_at': '2020-01-01T00:00:00Z'}, {'content': 17}, {'tags': '文学'},
                {'title': 'x', 'unknown': True}]:
            status, _, _ = self.request('PATCH', '/api/notes/' + note['item']['id'], {
                'revision': note['revision'], 'changes': changes})
            self.assertEqual(400, status, changes)
            self.assertEqual(before, (self.data / 'notes.json').read_bytes())
        for raw in [b'{broken', b'{"revision":"x","item":{"content":"\xff"}}',
                    ('{"revision":"' + note['revision'] +
                     '","item":{"title":"invalid Unicode","content":"\\ud800"}}').encode('ascii')]:
            self.assertEqual(400, self.request('POST', '/api/notes', raw=raw)[0])
            self.assertEqual(before, (self.data / 'notes.json').read_bytes())
        for path in ['/api/notes/../../config.json', '/api/notes/' + quote('../outside', safe='') + '/export']:
            self.assertIn(self.request('GET', path)[0], (400, 404))

    def test_page_order_and_fixed_assets_expose_the_notes_tab(self):
        status, html, mime = self.request('GET', '/')
        self.assertEqual(200, status)
        source = html.decode()
        self.assertLess(source.index('id="tab-review"'), source.index('id="tab-notes"'))
        self.assertNotIn('id="tab-sources"', source)
        for path, expected in [('/static/notes.js', 'javascript'), ('/static/notes.css', 'text/css')]:
            status, raw, mime = self.request('GET', path)
            self.assertEqual(200, status)
            self.assertTrue(raw)
            self.assertIn(expected, mime)
        self.assertFalse(self.data.exists())


if __name__ == '__main__':
    unittest.main()
