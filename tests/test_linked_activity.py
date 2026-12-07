"""Linked activity transactions, using disposable Store roots only."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock
import uuid

from core.store import Conflict, NotFound, Store, ValidationError


class LinkedActivityTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='atlas-linked-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.store = Store(self.root)

    def revision(self):
        return self.store.snapshot()['revision']

    def collection(self, **changes):
        values = {'domains': ['reading'], 'title': '测试播客', 'kind': '播客', 'status': 'in_progress',
                  'tags': ['文学'], 'notes': '合成进度起点',
                  'progress': {'current': 3661, 'total': 7200, 'unit': 'second'}}
        values.update(changes)
        return self.store.add('collection', values, self.revision())['item']

    def request(self, collection, **changes):
        values = {'schema': 'atlas-activity/v1', 'id': str(uuid.uuid4()),
                  'collectionId': collection['id'], 'date': '2026-11-30',
                  'mode': 'progress', 'progressTo': 3721, 'text': '一次关联活动'}
        values.update(changes)
        if values['mode'] != 'progress':
            values.pop('progressTo', None)
        return values

    def record(self, document):
        return self.store.record_activity(document, self.revision())

    def backups(self):
        return sorted((self.store.data_dir / 'backups').glob('*.json'))

    def test_seconds_progress_and_journal_are_one_transaction(self):
        collection = self.collection()
        original = self.store.path.read_bytes()
        saved = self.record(self.request(collection))
        self.assertEqual(3721, saved['collection']['progress']['current'])
        self.assertEqual(1, saved['journal']['durationMinutes'])
        self.assertEqual(collection['id'], saved['journal']['collectionId'])
        metadata = saved['journal']['activity']
        self.assertEqual('progress_delta', metadata['durationBasis'])
        self.assertEqual(3661, metadata['before']['progress']['current'])
        self.assertEqual(3721, metadata['after']['progress']['current'])
        self.assertFalse(saved['replayed'])
        self.assertEqual(1, len(self.backups()))
        self.assertEqual(original, self.backups()[0].read_bytes())
        listed = self.store.collection_activities(collection['id'])
        self.assertEqual([saved['journal']], listed['items'])
        self.assertEqual(saved['revision'], listed['revision'])

    def test_same_request_is_idempotent_but_different_payload_and_stale_revision_fail(self):
        collection = self.collection()
        document = self.request(collection)
        prior = self.revision()
        saved = self.record(document)
        original, backups = self.store.path.read_bytes(), self.backups()
        replayed = self.record(document)
        self.assertTrue(replayed['replayed'])
        self.assertEqual(saved['journal'], replayed['journal'])
        self.assertEqual(saved['revision'], replayed['revision'])
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual(backups, self.backups())
        with self.assertRaises(ValidationError):
            self.record({**document, 'progressTo': 3781})
        with self.assertRaises(Conflict):
            self.store.record_activity(document, prior)
        self.assertEqual(original, self.store.path.read_bytes())

    def test_invalid_progress_does_not_change_either_entity(self):
        collection = self.collection()
        original = self.store.path.read_bytes()
        for target in (3661, 3660, -1, True, 3721.5, 7201, float('nan'), float('inf'), 10 ** 400):
            with self.subTest(target=str(target)), self.assertRaises(ValidationError):
                self.record(self.request(collection, progressTo=target))
            self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual([], self.store.list('journal')['items'])
        self.assertEqual([], self.backups())

    def test_unknown_start_and_completed_status_need_explicit_correction(self):
        for changes in ({'progress': {'current': None, 'total': 100, 'unit': 'second'}},
                        {'status': 'completed'}, {'status': 'dropped'}):
            collection = self.collection(**changes)
            original = self.store.path.read_bytes()
            with self.assertRaises(ValidationError):
                self.record(self.request(collection, progressTo=60))
            self.assertEqual(original, self.store.path.read_bytes())
        paused = self.collection(status='paused', progress={'current': 1, 'total': 2, 'unit': 'second'})
        saved = self.record(self.request(paused, progressTo=2))
        self.assertEqual('in_progress', saved['collection']['status'])
        self.assertIsNone(saved['collection']['completed_at'])

    def test_time_completion_and_review_have_separate_meanings(self):
        collection = self.collection()
        time = self.record(self.request(collection, mode='time', durationMinutes=120))
        self.assertEqual(collection, time['collection'])
        self.assertEqual('manual', time['journal']['activity']['durationBasis'])
        reviewed = self.record(self.request(collection, mode='review', durationMinutes=20))
        self.assertEqual('yes', reviewed['collection']['reviewed'])
        self.assertEqual('in_progress', reviewed['collection']['status'])
        complete = self.record(self.request(collection, mode='complete', durationMinutes=90))
        self.assertEqual('completed', complete['collection']['status'])
        self.assertEqual('2026-11-30', complete['collection']['completed_at'])
        self.assertEqual(3661, complete['collection']['progress']['current'])

    def test_duration_can_be_explicit_unknown_and_non_time_progress_is_not_converted(self):
        collection = self.collection()
        unknown = self.record(self.request(collection, durationMinutes=None))
        self.assertIsNone(unknown['journal']['durationMinutes'])
        self.assertEqual('unknown', unknown['journal']['activity']['durationBasis'])
        pages = self.collection(progress={'current': 10, 'total': 200, 'unit': 'page'})
        read = self.record(self.request(pages, progressTo=20))
        self.assertIsNone(read['journal']['durationMinutes'])
        timed = self.record(self.request(pages, progressTo=30, durationMinutes=25))
        self.assertEqual(25, timed['journal']['durationMinutes'])
        self.assertEqual('manual', timed['journal']['activity']['durationBasis'])
        minutes = self.collection(progress={'current': 1.5, 'total': 100, 'unit': 'minute'})
        saved = self.record(self.request(minutes, progressTo=3))
        self.assertEqual(1.5, saved['journal']['durationMinutes'])
        for duration in (True, -1, '20', float('nan'), float('inf')):
            original = self.store.path.read_bytes()
            with self.subTest(duration=duration), self.assertRaises(ValidationError):
                self.record(self.request(minutes, mode='time', durationMinutes=duration))
            self.assertEqual(original, self.store.path.read_bytes())

    def test_undo_removes_test_journal_and_restores_baseline(self):
        collection = self.collection()
        saved = self.record(self.request(collection))
        undo = self.store.undo_activity(saved['journal']['id'], saved['revision'])
        self.assertEqual(saved['journal']['id'], undo['deleted'])
        self.assertEqual(collection['progress'], undo['collection']['progress'])
        self.assertEqual(collection['status'], undo['collection']['status'])
        self.assertEqual(collection['tags'], undo['collection']['tags'])
        self.assertEqual(collection['notes'], undo['collection']['notes'])
        self.assertEqual([], self.store.collection_activities(collection['id'])['items'])
        with self.assertRaises(NotFound):
            self.store.get('journal', saved['journal']['id'])

    def test_undo_rejects_later_edits_or_later_linked_activity(self):
        collection = self.collection()
        first = self.record(self.request(collection))
        second = self.record(self.request(collection, mode='time', durationMinutes=1))
        original = self.store.path.read_bytes()
        with self.assertRaises(Conflict):
            self.store.undo_activity(first['journal']['id'], second['revision'])
        self.assertEqual(original, self.store.path.read_bytes())
        changed = self.store.update('collection', collection['id'], {'notes': '后来补充'}, self.revision())
        with self.assertRaises(Conflict):
            self.store.undo_activity(second['journal']['id'], changed['revision'])

    def test_delete_diary_keeps_progress_and_delete_collection_keeps_history(self):
        collection = self.collection()
        saved = self.record(self.request(collection))
        deleted = self.store.delete('journal', saved['journal']['id'], saved['revision'])
        self.assertEqual(3721, self.store.get('collection', collection['id'])['item']['progress']['current'])
        time = self.record(self.request(collection, mode='time', durationMinutes=1))
        removed = self.store.delete('collection', collection['id'], time['revision'])
        self.assertEqual(time['journal'], self.store.get('journal', time['journal']['id'])['item'])
        with self.assertRaises(NotFound):
            self.store.collection_activities(collection['id'])
        with self.assertRaises(NotFound):
            self.store.record_activity(self.request(collection), removed['revision'])

    def test_plain_links_validate_target_and_system_metadata_cannot_be_forged(self):
        collection = self.collection()
        direct = self.store.add('journal', {"domains": ["日常"], 'date': '2026-11-30', 'text': '仅关联', 'collectionId': collection['id']}, self.revision())
        self.assertEqual(collection, self.store.get('collection', collection['id'])['item'])
        with self.assertRaises(NotFound):
            self.store.add('journal', {"domains": ["日常"], 'date': '2026-11-30', 'text': '无目标', 'collectionId': str(uuid.uuid4())}, self.revision())
        with self.assertRaises(ValidationError):
            self.store.add('journal', {"domains": ["日常"], 'date': '2026-11-30', 'text': '伪造', 'activity': None}, self.revision())
        document = {'schema': 'atlas-import/v1', 'entity': 'journal', 'items': [
            {'id': str(uuid.uuid4()), 'date': '2026-11-30', 'text': '关联导入', 'collectionId': collection['id']}]}
        self.assertEqual(1, self.store.preview_import(document)['counts']['error'])
        saved = self.record(self.request(collection))
        with self.assertRaises(ValidationError):
            self.store.update('journal', saved['journal']['id'], {'activity': None}, saved['revision'])
        with self.assertRaises(ValidationError):
            self.store.update('journal', saved['journal']['id'], {'collectionId': None}, saved['revision'])

    def test_failed_atomic_replace_cannot_leave_half_a_dependency(self):
        collection = self.collection()
        original = self.store.path.read_bytes()
        with mock.patch('core.store.os.replace', side_effect=OSError('simulated failure')):
            with self.assertRaises(OSError):
                self.record(self.request(collection))
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual([], self.store.list('journal')['items'])
        self.assertEqual([], list(self.store.data_dir.glob('.atlas-*.tmp')))

    def test_legacy_journal_missing_optional_fields_is_read_without_migration(self):
        saved = self.store.add('journal', {"domains": ["日常"], 'date': '2026-11-29', 'text': '旧日记'}, self.revision())
        document = json.loads(self.store.path.read_bytes())
        document['journal'][0].pop('durationMinutes')
        raw = json.dumps(document, ensure_ascii=False).encode()
        self.store.path.write_bytes(raw)
        self.assertNotIn('collectionId', self.store.get('journal', saved['item']['id'])['item'])
        self.assertEqual(raw, self.store.path.read_bytes())


if __name__ == '__main__':
    unittest.main()
