from external_fixture import activity_export
"""OR within categorical filters, AND across fields and selected tags."""
import json
from pathlib import Path
import tempfile
import unittest

from core.sources import Sources
from core.store import Store, ValidationError, selected_tags, selected_values
from core.views import filter_journal_items, journal_view


class OrFilterTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='atlas-or-filters-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.store = Store(self.root, data_dir=self.root / 'data')

    def add(self, entity, **item):
        if 'domain' not in item and 'domains' not in item: item['domains']=['general']
        return self.store.add(entity, item, self.store.snapshot()['revision'])['item']

    def files(self):
        return {str(path.relative_to(self.root)): (path.read_bytes(), path.stat().st_mtime_ns)
                for path in self.root.rglob('*') if path.is_file()}

    def configure(self, sources):
        (self.root / 'config.json').write_text(json.dumps({'sources': sources}), encoding="utf-8")
        return Sources(self.root)

    def test_selected_values_normalises_strings_lists_and_rejects_other_types(self):
        self.assertEqual(['reading'], selected_values(' reading ', 'domain'))
        self.assertEqual(['reading', 'memory'], selected_values([' reading ', '', 'memory', 'reading', '  '], 'domain'))
        for value in ('', '  ', [], ['', ' ']):
            with self.subTest(value=value):
                self.assertEqual([], selected_values(value, 'domain'))
        for value in (None, False, True, 1, {}, (), ['reading', None], ['reading', False], [3], [[]]):
            with self.subTest(value=value), self.assertRaisesRegex(ValidationError, 'domain'):
                selected_values(value, 'domain')
        with self.assertRaisesRegex(ValidationError, 'tag'):
            selected_tags(['reading', None])

    def test_collection_uses_or_within_fields_and_and_between_fields_and_tags(self):
        first = self.add('collection', title='needle book', kind='book', status='in_progress', tags=['历史', '神话'], favourite=True)
        second = self.add('collection', title='needle film', kind='film', status='completed', tags=['历史', '神话'], favourite=True)
        self.add('collection', title='needle paused', kind='book', status='paused', tags=['历史', '神话'], favourite=True)
        self.add('collection', title='needle game', kind='game', status='completed', tags=['历史', '神话'], favourite=True)
        self.add('collection', title='needle one tag', kind='book', status='completed', tags=['历史'], favourite=True)
        self.add('collection', title='needle prefix tag', kind='book', status='completed', tags=['历史学', '神话'], favourite=True)
        other = self.add('collection', title='other book', kind='book', status='completed', tags=['历史', '神话'])
        original = self.files()
        query = {'status': [' in_progress ', 'completed', 'completed'], 'kind': ['book', 'film'], 'tag': ['历史', '神话']}
        result = self.store.list('collection', **query)
        self.assertEqual({first['id'], second['id'], other['id']}, {item['id'] for item in result['items']})
        result = self.store.list('collection', **query, q='NEEDLE', favourite=True)
        self.assertEqual({first['id'], second['id']}, {item['id'] for item in result['items']})
        self.assertEqual([first], self.store.list('collection', status='in_progress', kind='book', tag='历史')['items'])
        self.assertEqual(7, len(self.store.list('collection', status=[], kind='')['items']))
        self.assertEqual(7, len(self.store.list('collection', status='', kind=['', ' '])['items']))
        self.assertEqual([], self.store.list('collection', status=['unknown'])['items'])
        self.assertEqual(original, self.files())

    def test_invalid_collection_filter_types_keep_q_and_favourite_contracts(self):
        for field in ('status', 'kind'):
            for value in (None, True, 3, {}, ['book', 3], ['book', None]):
                with self.subTest(field=field, value=value), self.assertRaisesRegex(ValidationError, field):
                    self.store.list('collection', **{field: value})
        for value in (None, [], True):
            with self.subTest(q=value), self.assertRaisesRegex(ValidationError, 'q'):
                self.store.list('collection', q=value)
        for value in ('true', [], 1):
            with self.subTest(favourite=value), self.assertRaisesRegex(ValidationError, 'favourite'):
                self.store.list('collection', favourite=value)
        self.assertFalse(self.store.data_dir.exists())

    def test_journal_domains_include_manual_and_external_with_tags_and_inclusive_dates(self):
        first = self.add('journal', date='2026-11-29', text='manual start', domain='reading', tags=['词汇', '随身听'])
        last = self.add('journal', date='2026-11-30', text='manual end', domain='reading', tags=['词汇', '随身听'])
        self.add('journal', date='2026-11-30', text='another domain', domain='travel', tags=['词汇', '随身听'])
        self.add('journal', date='2026-11-30', text='one tag', domain='reading', tags=['词汇'])
        self.add('journal', date='2026-11-28', text='outside range', domain='reading', tags=['词汇', '随身听'])
        exports = self.root / 'exports'
        exports.mkdir()
        sessions = [{'id': identifier, 'activity': 'listen', 'scope': 'words',
                     'started_at': '2026-11-30T12:00:00Z', 'date': '2026-11-30',
                     'duration_ms': duration, 'status': 'completed'}
                    for identifier, duration in [('short', 299999), ('exact', 300000), ('long', 300001)]]
        (exports / 'activities.json').write_text(json.dumps(activity_export(sessions)), encoding="utf-8")
        sources = self.configure([{'id': 'memory', 'domain': 'memory', 'format': 'json_export',
                                  'root': str(exports), 'glob': '*.json', 'enabled': True,
                                  'schema_version': 'atlas-activity-export/v1', 'adapter': 'activity_export', 'minimum_minutes': 5.000001}])
        # Legacy reads must neither add a missing optional field nor rewrite the schema.
        document = json.loads(self.store.path.read_bytes())
        document['journal'][0].pop('durationMinutes')
        self.store.path.write_text(json.dumps(document), encoding="utf-8")
        original = self.files()
        query = {'domain': [' reading ', 'memory', 'reading'], 'tag': ['词汇', '随身听'],
                 'date_from': '2026-11-29', 'date_to': '2026-11-30'}
        items = journal_view(self.store, sources, query)['items']
        self.assertEqual({first['id'], last['id'], 'memory:long'}, {item['id'] for item in items})
        self.assertTrue(next(item for item in items if item['id'] == 'memory:long')['readonly'])
        self.assertIsNone(next(item for item in items if item['id'] == first['id'])['durationMinutes'])
        self.assertEqual(['memory:long'], [item['id'] for item in journal_view(self.store, sources, {'domain': 'memory'})['items']])
        self.assertEqual(6, len(journal_view(self.store, sources, {'domain': []})['items']))
        self.assertEqual(journal_view(self.store, sources)['items'], journal_view(self.store, sources, {'domain': ''})['items'])
        self.assertEqual(original, self.files())

    def test_source_domains_combine_or_with_search_and_tag_and_without_writes(self):
        configuration = []
        for domain in ('reading', 'travel', 'other'):
            notes = self.root / domain
            notes.mkdir()
            for suffix, tags in [('both', ['历史', '神话']), ('one', ['历史'])]:
                identifier = domain + '-' + suffix
                (notes / (suffix + '.md')).write_text(
                    '---\nschema: notes/v1\nid: ' + identifier + '\ntitle: ' + identifier +
                    '\ntags: ' + json.dumps(tags, ensure_ascii=False) + '\n---\n自由正文\n', encoding="utf-8")
            configuration.append({'id': domain, 'domain': domain, 'format': 'markdown',
                                  'root': str(notes), 'glob': '*.md', 'enabled': True,
                                  'schema_version': 'notes/v1', 'adapter': 'structured_markdown'})
        sources = self.configure(configuration)
        original = self.files()
        query = {'domain': ['reading', 'travel', 'reading'], 'tag': ['历史', '神话']}
        self.assertEqual({'reading-both', 'travel-both'}, {item['id'] for item in sources.scan(query)['records']})
        self.assertEqual(['travel-both'], [item['id'] for item in sources.scan({**query, 'q': 'TRAVEL'})['records']])
        self.assertEqual(2, len(sources.scan({'domain': 'reading'})['records']))
        for value in ('', [], ['', ' ']):
            with self.subTest(domain=value):
                self.assertEqual(6, len(sources.scan({'domain': value})['records']))
        self.assertEqual(original, self.files())
        self.assertFalse(self.store.data_dir.exists())

    def test_journal_and_sources_reject_invalid_domain_filters(self):
        sources = Sources(self.root)
        for value in (None, False, 2, {}, ['reading', None], ['memory', True], [1]):
            for operation in (lambda query: filter_journal_items([], query), sources.scan):
                with self.subTest(value=value, operation=operation), self.assertRaisesRegex(ValidationError, 'domain'):
                    operation({'domain': value})
        self.assertEqual([], filter_journal_items([], {'domain': []}))
        self.assertEqual([], self.store.list('collection', status=[], kind=[])['items'])
        self.assertEqual({}, self.files())


if __name__ == '__main__':
    unittest.main()
