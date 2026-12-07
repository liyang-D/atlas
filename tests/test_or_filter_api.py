"""OR within scalar facets, AND between facets and all selected tags."""
import json
import os
import subprocess
import unittest
from urllib.parse import urlencode

from core.store import Store
import test_import_api as helpers


class OrFilterAPITests(unittest.TestCase):
    setUp = helpers.ImportAPITests.setUp
    close = helpers.ImportAPITests.close
    request = helpers.ImportAPITests.request

    def seed(self):
        store = Store(helpers.PROJECT, data_dir=self.data)
        collections = {}
        for title, kind, status, tags in (
            ('A播客', '播客', 'in_progress', ['文学', '古典文学']),
            ('B书籍', '书籍', 'wishlist', ['文学', '古典文学']),
            ('C电影', '电影', 'in_progress', ['文学']),
            ('D播客', '播客', 'completed', ['文学', '古典文学']),
        ):
            saved = store.add('collection', dict(title=title, kind=kind, status=status, tags=tags, domains=["日常"]), store.snapshot()['revision'])
            collections[title] = saved['item']['id']
        journals = {}
        for title, domain, tags in (
            ('音乐复盘', '音乐', ['共同', '复盘']), ('技术复盘', '技术', ['共同', '复盘']),
            ('阅读复盘', '阅读', ['共同', '复盘']), ('音乐活动', '音乐', ['共同']),
        ):
            saved = store.add('journal', dict(title=title, text=title, date='2026-11-29', domain=domain, tags=tags), store.snapshot()['revision'])
            journals[title] = saved['item']['id']
        return store, collections, journals

    def test_http_repeated_facets_and_tags(self):
        store, collections, journals = self.seed()
        original = store.path.read_bytes()
        query = urlencode([('status', 'wishlist'), ('status', 'in_progress'), ('kind', '播客'), ('kind', '书籍'), ('tag', '文学'), ('tag', '古典文学')])
        status, result = self.request('GET', '/api/collection?' + query)
        self.assertEqual(200, status)
        self.assertEqual({collections['A播客'], collections['B书籍']}, {item['id'] for item in result['items']})
        query = urlencode([('domain', '音乐'), ('domain', '技术'), ('tag', '共同'), ('tag', '复盘'), ('date_from', '2026-11-29'), ('date_to', '2026-11-29')])
        status, result = self.request('GET', '/api/journal?' + query)
        self.assertEqual(200, status)
        self.assertEqual({journals['音乐复盘'], journals['技术复盘']}, {item['id'] for item in result['items']})
        status, single = self.request('GET', '/api/collection?status=in_progress')
        self.assertEqual(200, status)
        self.assertEqual({collections['A播客'], collections['C电影']}, {item['id'] for item in single['items']})
        self.assertEqual(original, store.path.read_bytes())

    def test_cli_repeated_facets_match_http_semantics(self):
        store, collections, journals = self.seed()
        original = store.path.read_bytes()
        def listing(entity, *args):
            result = subprocess.run([os.sys.executable, str(helpers.PROJECT / 'cli.py'), '--data-dir', str(self.data), '--config', str(self.config), '--entity', entity, 'list', *args], capture_output=True, text=True, timeout=5, env={**os.environ, 'PYTHONPYCACHEPREFIX': str(self.root / 'cache')}, encoding="utf-8")
            self.assertEqual(0, result.returncode, result.stdout + result.stderr)
            return {item['id'] for item in json.loads(result.stdout)['items']}
        self.assertEqual({collections['A播客'], collections['B书籍']}, listing('collection', '--status', 'wishlist', '--status', 'in_progress', '--kind', '播客', '--kind', '书籍', '--tag', '文学', '--tag', '古典文学'))
        self.assertEqual({journals['音乐复盘'], journals['技术复盘']}, listing('journal', '--domain', '音乐', '--domain', '技术', '--tag', '共同', '--tag', '复盘'))
        self.assertEqual(original, store.path.read_bytes())


if __name__ == '__main__':
    unittest.main()
