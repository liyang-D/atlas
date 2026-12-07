from external_fixture import activity_export
from pathlib import Path
import json
import tempfile
import unittest

from core.sources import Sources


class SourceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.notes = self.root / 'notes'
        self.notes.mkdir()

    def config(self, sources):
        (self.root / 'config.json').write_text(json.dumps({'sources': sources, 'timezone': 'Europe/London'}), encoding="utf-8")

    def source(self, **kwargs):
        return {'id': 'reading', 'domain': 'reading', 'format': 'markdown', 'root': str(self.notes),
                'glob': '**/*.md', 'enabled': True, 'schema_version': 'atlas-resource/v1', 'adapter': 'structured_markdown', **kwargs}

    def note(self, name='note.md', identifier='stable', kind='reflection'):
        path = self.notes / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(f'---\nschema: atlas-resource/v1\ntype: {kind}\nid: {identifier}\ntitle: 原始标题\nrecorded_on: null\nexperienced_on: []\ntags: [神话]\n---\n# 原始标题\n\n自由正文。\n', encoding="utf-8")
        return path

    def test_scan_is_read_only_excludes_guides_collection_archive(self):
        note = self.note()
        original = note.read_bytes()
        self.note('guide.md', 'guide', 'guide')
        self.note('collection.md', 'list', 'collection')
        self.note('archive/old.md', 'old')
        self.config([self.source()])
        result = Sources(self.root).scan()
        self.assertEqual(len(result['records']), 1)
        self.assertEqual(result['records'][0]['sourceRef'], 'reading:stable')
        self.assertIsNone(result['records'][0]['dates']['recorded_on'])
        self.assertEqual(note.read_bytes(), original)
        self.assertFalse((self.root / 'data').exists())

    def test_bad_file_and_outside_symlink_do_not_hide_valid_record(self):
        self.note()
        (self.notes / 'bad.md').write_text('---\nschema: atlas-resource/v1\nid: x\nid: y\n---\n', encoding="utf-8")
        outside = self.root / 'outside.md'
        outside.write_text('---\nschema: atlas-resource/v1\ntype: reflection\nid: outside\ntitle: outside\n---\n', encoding="utf-8")
        try:
            (self.notes / 'link.md').symlink_to(outside)
        except OSError as exc:
            if getattr(exc, 'winerror', None) == 1314: self.skipTest('Windows account lacks symlink creation privilege')
            raise
        self.config([self.source()])
        result = Sources(self.root).scan()
        self.assertEqual([r['id'] for r in result['records']], ['stable'])
        self.assertEqual(len(result['warnings']), 1)

    def test_duplicate_ids_are_reported_without_ambiguous_ref(self):
        self.note()
        self.note('second.md')
        self.config([self.source()])
        result = Sources(self.root).scan()
        self.assertEqual(result['records'], [])
        self.assertTrue(result['warnings'])

    def test_new_domain_uses_own_schema_and_dates(self):
        self.note('generic.md')
        (self.notes / 'trip.md').write_text('---\nschema: travel/v1\nid: trip\ntitle: 旅行复盘\nreturned_on: 2026-11-20\ndestinations: [伦敦]\ntags: []\n---\n自由复盘', encoding="utf-8")
        self.config([self.source(id='travel', domain='travel', schema_version='travel/v1', adapter='structured_markdown')])
        item = Sources(self.root).scan()['records'][0]
        self.assertEqual(item['domains'], ['travel'])
        self.assertEqual(str(item['dates']['returned_on']), '2026-11-20')
        self.assertEqual(item['details']['destinations'], ['伦敦'])

    def test_activity_threshold_strictly_greater_than_five_minutes_and_no_duplication(self):
        self.config([self.source(id='external', domain='memory', format='json_export', glob='*.json', schema_version='atlas-activity-export/v1', adapter='activity_export', minimum_minutes=5.000001)])
        def session(identifier, duration):
            return {'id': identifier, 'activity': 'listen', 'scope': 'words', 'started_at': '2026-11-29T10:00:00Z', 'date': '2026-11-29', 'duration_ms': duration, 'status': 'paused'}
        payload = activity_export([session('short', 299999), session('exact', 300000), session('long', 300001)])
        path = self.notes / 'activities.json'
        path.write_text(json.dumps(payload), encoding="utf-8")
        sources = Sources(self.root)
        records = sources.journal_activities()
        self.assertEqual([r['id'] for r in records], ['external:long'])
        self.assertTrue(records[0]['readonly'])
        payload['activities'][-1]['durationMinutes'] = 400000 / 60000
        path.write_text(json.dumps(payload), encoding="utf-8")
        updated = sources.journal_activities()
        self.assertEqual(len(updated), 1)
        self.assertEqual(updated[0]['id'], records[0]['id'])
        self.assertEqual(updated[0]['duration_ms'], 400000)
        self.assertFalse((self.root / 'data').exists())

    def test_offline_or_disabled_source_does_not_delete_atlas_records(self):
        self.config([self.source(root=str(self.root / 'missing')), self.source(id='later', enabled=False)])
        result = Sources(self.root).scan()
        self.assertFalse(result['sources'][0]['available'])
        self.assertFalse(result['sources'][1]['enabled'])
        self.assertEqual(len(result['warnings']), 1)


if __name__ == '__main__':
    unittest.main()
