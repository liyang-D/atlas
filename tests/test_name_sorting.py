"""Mandarin/Latin ordering and read-only HTTP title metadata."""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

from app import make_server
from core import name_sorting
from core.store import Store


PROJECT = Path(__file__).resolve().parents[1]


class NameSortingTests(unittest.TestCase):
    def setUp(self):
        name_sorting.title_sort_key.cache_clear()

    def test_mandarin_phrases_share_the_latin_alphabet(self):
        expected = {'北京': 'beijing', '中文播客': 'zhongwenboke', '重庆': 'chongqing'}
        for title, key in expected.items():
            with self.subTest(title=title):
                self.assertEqual(key, name_sorting.title_sort_key(title))
        titles = ['Zebra', '重庆', 'apple', '北京', 'City']
        self.assertEqual(['apple', '北京', '重庆', 'City', 'Zebra'], sorted(titles, key=name_sorting.title_sort_key))

    def test_latin_case_accents_and_punctuation_do_not_load_native_library(self):
        with patch.object(name_sorting, '_mandarin_latin', side_effect=AssertionError('unneeded transliteration')):
            for title in ('The Last of Us: Part II', '“THE LAST OF US” – PART II', 'the last of us part ii'):
                self.assertEqual('thelastofuspartii', name_sorting.title_sort_key(title))
            self.assertEqual('elan42', name_sorting.title_sort_key('Élan ４２!'))
            self.assertEqual('strasse', name_sorting.title_sort_key('Straße'))

    def test_repeated_titles_use_bounded_cache(self):
        with patch.object(name_sorting, '_mandarin_latin', return_value='běi jīng') as transform:
            self.assertEqual('beijing', name_sorting.title_sort_key('北京'))
            self.assertEqual('beijing', name_sorting.title_sort_key('北京'))
        transform.assert_called_once_with('北京')
        self.assertEqual(2048, name_sorting.title_sort_key.cache_info().maxsize)

    def test_empty_symbols_unicode_and_embedded_nul(self):
        for title in ('', ' \t\n', '“？！🧭”'):
            with self.subTest(title=title):
                self.assertEqual('', name_sorting.title_sort_key(title))
        self.assertEqual('abeijingb', name_sorting.title_sort_key('A\0北京\0B'))
        self.assertEqual('beijing2026a', name_sorting.title_sort_key('《北京》2026 · A'))


class NameSortingAPITests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='atlas-name-sorting-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.data = self.root / 'data'
        self.config = self.root / 'sources.json'
        self.config.write_text('{"sources":[]}', encoding='utf-8')
        self.store = Store(PROJECT, data_dir=self.data)
        self.server = make_server(PROJECT, data_dir=self.data, config_path=self.config)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={'poll_interval': .01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.close)

    def close(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(2)
        self.assertFalse(self.thread.is_alive())

    def get(self, path):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        try:
            connection.request('GET', path)
            response = connection.getresponse()
            self.assertEqual(200, response.status)
            return json.loads(response.read())
        finally:
            connection.close()

    def test_metadata_tracks_filtered_items_without_changing_items_or_saved_data(self):
        self.assertEqual({}, self.get('/api/collection')['titleSortKeys'])
        self.assertFalse(self.data.exists())
        saved = []
        for title, kind in (('《北京》2026', '书'), ('Alpha', '书'), ('重庆', '电影')):
            result = self.store.add('collection', {"domains": ["日常"], 'title': title, 'kind': kind}, self.store.snapshot()['revision'])
            saved.append(result['item'])
        original = (self.data / 'atlas.json').read_bytes()
        listing = self.get('/api/collection')
        expected = {
            item['id']: {'title': item['title'], 'key': key}
            for item, key in zip(saved, ('beijing2026', 'alpha', 'chongqing'))
        }
        self.assertEqual(expected, listing['titleSortKeys'])
        self.assertEqual(self.store.list('collection')['items'], listing['items'])
        self.assertEqual(self.store.snapshot()['revision'], listing['revision'])
        filtered = self.get('/api/collection?' + urlencode({'kind': '书'}))
        self.assertEqual({item['id'] for item in saved[:2]}, set(filtered['titleSortKeys']))
        self.assertEqual({item['id'] for item in filtered['items']}, set(filtered['titleSortKeys']))
        self.assertNotIn('titleSortKeys', self.get('/api/collection/' + saved[0]['id']))
        self.assertNotIn('titleSortKeys', self.get('/api/journal'))
        self.assertNotIn('titleSortKeys', self.store.list('collection'))
        self.assertEqual(original, (self.data / 'atlas.json').read_bytes())


if __name__ == '__main__':
    unittest.main()
