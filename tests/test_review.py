from external_fixture import activity_export
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import date
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock

from core.review import ReviewStore, period_bounds, review_summary
from core.sources import Sources
from core.store import Conflict, Store, ValidationError, digest


class PeriodTests(unittest.TestCase):
    def test_day_week_year_boundary_and_leap_month(self):
        day = period_bounds('day', '2026-11-30')
        self.assertEqual(('2026-11-30', '2026-11-30'), (day['start'], day['end']))
        week = period_bounds('week', '2027-01-01')
        self.assertEqual(('2026-12-28', '2027-01-03'), (week['start'], week['end']))
        self.assertEqual(week['start'], period_bounds('week', '2027-01-03')['start'])
        leap = period_bounds('month', '2024-02-29')
        self.assertEqual(('2024-02-01', '2024-02-29'), (leap['start'], leap['end']))
        self.assertEqual('2026-02-28', period_bounds('month', '2026-02-01')['end'])
        self.assertEqual('9999-12-31', period_bounds('month', '9999-12-01')['end'])

    def test_defaults_use_utc_date_and_strict_inputs(self):
        with mock.patch('core.review.datetime') as clock:
            clock.now.return_value.date.return_value = date(2026, 6, 1)
            self.assertEqual('2026-06-01', period_bounds()['anchor'])
            self.assertEqual('UTC', str(clock.now.call_args.args[0]))
        for anchor in ('2026-1-01', '20260101', '2026-02-29', '2026-11-30T00:00:00Z', '', 20261130, []):
            with self.subTest(anchor=anchor), self.assertRaises(ValidationError):
                period_bounds('week', anchor)
        for period in ('year', '', None, [], {}):
            with self.subTest(period=period), self.assertRaises(ValidationError):
                period_bounds(period, '2026-11-30')
        with self.assertRaises(ValidationError):
            period_bounds('week', '9999-12-31')


class SummaryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.store = Store(self.root)
        self.sources = Sources(self.root)

    def add(self, entity='journal', **item):
        if "domain" not in item: item.setdefault("domains", ["日常"])
        return self.store.add(entity, item, self.store.snapshot()['revision'])['item']

    def state(self):
        return {str(path.relative_to(self.root)): path.read_bytes()
                for path in self.root.rglob('*') if path.is_file()}

    def test_known_minutes_unknown_counts_and_complete_day_buckets(self):
        first = self.add(date='2026-11-23', text='读书', domain='reading', durationMinutes=90)
        last = self.add(date='2026-11-29', text='旅行', domain='travel', durationMinutes=420)
        unknown = self.add(date='2026-11-29', text='没有计时', domain='reading')
        self.add(date='2026-11-30', text='下一周', durationMinutes=999)
        original = self.state()
        result = review_summary(self.store, self.sources, 'week', '2026-11-29')
        self.assertEqual({'activityCount': 3, 'recordedMinutes': 510,
                          'knownDurationCount': 2, 'unknownDurationCount': 1,
                          'activeDays': 2, 'domainCount': 2}, result['stats'])
        self.assertEqual({first['id'], last['id'], unknown['id']}, {item['id'] for item in result['activities']})
        self.assertIsNone(next(item for item in result['activities'] if item['id'] == unknown['id'])['durationMinutes'])
        self.assertEqual(7, len(result['days']))
        self.assertEqual({'date': '2026-11-24', 'count': 0, 'minutes': 0, 'knownDurationCount': 0, 'domains': []}, result['days'][1])
        self.assertEqual({'date': '2026-11-29', 'count': 2, 'minutes': 420, 'knownDurationCount': 1, 'domains': [{'domain':'travel','count':1,'minutes':420,'knownDurationCount':1}, {'domain':'reading','count':1,'minutes':0,'knownDurationCount':0}]}, result['days'][-1])
        reading = next(item for item in result['domains'] if item['domain'] == 'reading')
        self.assertEqual({'domain': 'reading', 'count': 2, 'minutes': 90, 'knownDurationCount': 1}, reading)
        self.assertEqual(original, self.state())

    def test_zero_minutes_is_known_and_future_empty_month_never_writes(self):
        self.add(date='2026-11-30', text='零分钟', durationMinutes=0)
        day = review_summary(self.store, self.sources, 'day', '2026-11-30')
        self.assertEqual(1, day['stats']['knownDurationCount'])
        self.assertEqual(0, day['stats']['unknownDurationCount'])
        self.assertEqual(1, len(day['days']))
        original = self.state()
        result = review_summary(self.store, self.sources, 'month', '2099-01-01')
        self.assertEqual({'activityCount': 0, 'recordedMinutes': 0,
                          'knownDurationCount': 0, 'unknownDurationCount': 0,
                          'activeDays': 0, 'domainCount': 0}, result['stats'])
        self.assertEqual(31, len(result['days']))
        self.assertEqual([], result['domains'])
        self.assertEqual([], result['activities'])
        self.assertEqual(original, self.state())

    def config(self, entries):
        (self.root / 'config.json').write_text(json.dumps({'timezone': 'Europe/London', 'sources': entries}), encoding="utf-8")

    def test_external_threshold_deduplication_and_label_dates_are_preserved(self):
        exports = self.root / 'exports'
        exports.mkdir()
        self.config([{'id': 'external', 'domain': 'memory', 'format': 'json_export',
                      'root': str(exports), 'glob': '*.json', 'enabled': True,
                      'schema_version': 'atlas-activity-export/v1', 'adapter': 'activity_export', 'minimum_minutes': 5.000001}])
        def session(identifier, duration, label='2026-11-29'):
            return {'id': identifier, 'activity': 'listen', 'scope': 'words',
                    'started_at': '2026-11-30T00:10:00Z', 'ended_at': '2026-12-01T00:10:00Z',
                    'date': label, 'duration_ms': duration, 'status': 'paused'}
        sessions = [session('short', 299999), session('exact', 300000),
                    session('included', 420000), session('outside', 600000, '2026-11-30'),
                    session('duplicate', 600000), session('duplicate', 700000)]
        path = exports / 'activities.json'
        path.write_text(json.dumps(activity_export(sessions)), encoding="utf-8")
        self.add(date='2026-11-29', text='手写活动', durationMinutes=90)
        original = self.state()
        result = review_summary(self.store, self.sources, 'week', '2026-11-29')
        self.assertEqual(2, result['stats']['activityCount'])
        self.assertEqual(97, result['stats']['recordedMinutes'])
        external = next(item for item in result['activities'] if item.get('readonly'))
        self.assertEqual('external:included', external['id'])
        self.assertEqual('2026-11-29', external['date'])
        self.assertEqual(420000, external['duration_ms'])
        self.assertTrue(result['warnings'])
        self.assertEqual(original, self.state())

    def test_completed_requires_explicit_date_and_ongoing_requires_journal(self):
        completed = self.add('collection', title='本期完成', status='completed', completed_at='2026-11-29')
        self.add('collection', title='完成但不知日期', status='completed')
        self.add('collection', title='上期完成', status='completed', completed_at='2026-11-22')
        self.add('collection', title='还在进行', status='in_progress')
        self.add('collection', title='有日期但未完成', status='paused', completed_at='2026-11-28')
        result = review_summary(self.store, self.sources, 'week', '2026-11-29')
        self.assertEqual([completed], result['completed'])
        self.assertEqual([], result['ongoing'])
        self.assertEqual(0, result['stats']['activityCount'])

    def test_ongoing_uses_linked_journal_dates_and_current_status_without_writing(self):
        # All timestamps fall inside these periods; only journal.date counts.
        with mock.patch('core.store.now', return_value='2026-11-29T12:00:00Z'):
            linked = {}
            for recorded in ('2026-10-31', '2026-11-01', '2026-11-23',
                             '2026-11-29', '2026-11-30', '2026-12-01'):
                item = self.add('collection', title=recorded, status='in_progress')
                linked[recorded] = item['id']
                self.add(date=recorded, text='实际活动', collectionId=item['id'], durationMinutes=1)
            self.add(date='2026-11-29', text='同一条目的另一次活动',
                     collectionId=linked['2026-11-29'], durationMinutes=0)
            self.add('collection', title='只有独立日记', status='in_progress',
                     progress={'current': 20, 'total': 100})
            self.add(date='2026-11-29', title='只有独立日记', text='没有关联条目')
            self.add('collection', title='完全没有日记', status='in_progress')
            for status in ('completed', 'paused'):
                item = self.add('collection', title=status, status=status)
                self.add(date='2026-11-29', text='本期有活动但当前未进行', collectionId=item['id'])
        original = self.state()
        expected = {
            'day': {'2026-11-29'},
            'week': {'2026-11-23', '2026-11-29'},
            'month': {'2026-11-01', '2026-11-23', '2026-11-29', '2026-11-30'},
        }
        for period, recorded_dates in expected.items():
            with self.subTest(period=period):
                result = review_summary(self.store, self.sources, period, '2026-11-29')
                ongoing_ids = [item['id'] for item in result['ongoing']]
                self.assertCountEqual([linked[recorded] for recorded in recorded_dates], ongoing_ids)
                self.assertEqual(original, self.state())

    def test_related_reflections_use_actual_recorded_on_only(self):
        notes = self.root / 'notes'
        notes.mkdir()
        self.config([{'id': 'reading', 'domain': 'reading', 'format': 'markdown',
                      'root': str(notes), 'glob': '*.md', 'enabled': True,
                      'schema_version': 'atlas-resource/v1', 'adapter': 'structured_markdown'}])
        def note(identifier, recorded, **extra):
            metadata = {'schema': 'atlas-resource/v1', 'type': 'reflection', 'id': identifier,
                        'title': identifier, 'tags': [], 'recorded_on': recorded, **extra}
            # JSON scalar/date strings are also valid YAML front matter.
            header = '\n'.join(key + ': ' + json.dumps(value) for key, value in metadata.items())
            (notes / (identifier + '.md')).write_text('---\n' + header + '\n---\n正文', encoding="utf-8")
        note('included', '2026-11-23')
        note('last', '2026-11-29')
        note('unknown', None, file_date='2026-11-24', experienced_on=['2026-11-24'])
        note('outside', '2026-11-30')
        note('timestamp', '2026-11-25T12:00:00Z')
        note('loose', '2026-11-2')
        note('guide', '2026-11-25', type='guide')
        original = self.state()
        with mock.patch.object(self.sources, 'scan', wraps=self.sources.scan) as scan:
            result = review_summary(self.store, self.sources, 'week', '2026-11-29')
            self.assertEqual(1, scan.call_count)
        self.assertEqual({'reading:included', 'reading:last'}, {item['sourceRef'] for item in result['relatedSources']})
        self.assertEqual(0, result['stats']['activityCount'])
        self.assertEqual(original, self.state())

    def test_yaml_date_object_is_supported_without_timestamp_inference(self):
        source = mock.Mock()
        source.scan.return_value = {'records': [
            {'sourceRef': 'reading:date', 'details': {'type': 'reflection'}, 'dates': {'recorded_on': date(2026, 11, 30)}}],
            'warnings': []}
        source.journal_activities.return_value = []
        result = review_summary(self.store, source, 'day', '2026-11-30')
        self.assertEqual('reading:date', result['relatedSources'][0]['sourceRef'])
        self.assertFalse((self.root / 'data').exists())


class ReviewStoreTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.store = ReviewStore(self.root)

    def backups(self):
        return list((self.store.data_dir / 'backups' / 'reviews').glob('*.json'))

    def save(self, text='本周记录', period='week', anchor='2026-11-30'):
        revision = self.store.get(period, anchor)['revision']
        return self.store.save(period, anchor, text, revision)

    def test_get_never_creates_data_and_missing_revision_is_stable(self):
        self.assertEqual({'item': None, 'revision': digest(b'')}, self.store.get('week', '2026-11-30'))
        self.assertEqual({'item': None, 'revision': digest(b'')}, self.store.get('month', '2026-11-30'))
        self.assertFalse(self.store.data_dir.exists())

    def test_stable_period_key_clear_text_backups_and_original_atlas_untouched(self):
        atlas = Store(self.root)
        atlas.add('journal', {"domains": ["日常"], 'date': '2026-11-30', 'text': '原来的日记'}, atlas.snapshot()['revision'])
        original_atlas = atlas.path.read_bytes()
        first = self.save('第一版')
        original = self.store.path.read_bytes()
        self.assertEqual(first, self.store.get('week', '2026-12-06'))
        cleared = self.store.save('week', '2026-12-05', '', first['revision'])
        self.assertEqual('', cleared['item']['text'])
        self.assertEqual('2026-11-30', cleared['item']['start'])
        self.assertEqual(original, self.backups()[0].read_bytes())
        self.assertEqual(original_atlas, atlas.path.read_bytes())
        document = json.loads(self.store.path.read_bytes())
        self.assertEqual('atlas-reviews/v1', document['schema'])
        self.assertEqual(['week:2026-11-30'], list(document['reviews']))
        self.assertIsNone(self.store.get('month', '2026-11-30')['item'])

    def test_revision_is_shared_across_periods_and_stale_write_never_saves(self):
        first = self.save()
        self.save('本月记录', 'month')
        original = self.store.path.read_bytes()
        with self.assertRaises(Conflict):
            self.store.save('week', '2026-12-01', '过期内容', first['revision'])
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual(1, len(self.backups()))

    def test_text_limit_and_bad_inputs_are_rejected_before_writing(self):
        for text in (None, {}, ['x'], 5, 'x' * 100_001):
            with self.subTest(text=str(text)[:30]), self.assertRaises(ValidationError):
                self.store.save('week', '2026-11-30', text, digest(b''))
        for revision in (None, '', 'bad', 'A' * 64):
            with self.subTest(revision=revision), self.assertRaises(ValidationError):
                self.store.save('week', '2026-11-30', '有效文字', revision)
        self.assertFalse(self.store.data_dir.exists())
        saved = self.save('x' * 100_000)
        self.assertEqual(100_000, len(saved['item']['text']))

    def test_corrupt_unknown_schema_and_invalid_items_are_never_reset(self):
        self.save()
        valid = json.loads(self.store.path.read_bytes())
        invalid_item = deepcopy(valid)
        invalid_item['reviews']['week:2026-11-30']['end'] = '2026-12-07'
        wrong_key = deepcopy(valid)
        wrong_key['reviews']['week:2026-12-01'] = wrong_key['reviews'].pop('week:2026-11-30')
        bad_stamp = deepcopy(valid)
        bad_stamp['reviews']['week:2026-11-30']['updated_at'] = '2026-11-30'
        corruptions = [b'{broken', b'{"schema":"atlas-reviews/v9","reviews":{}}',
                       b'{"schema":"atlas-reviews/v1","reviews":{},"extra":1}',
                       b'{"schema":"atlas-reviews/v1","reviews":{},"reviews":{}}',
                       b'{"schema":"atlas-reviews/v1","reviews":NaN}',
                       json.dumps(invalid_item).encode(), json.dumps(wrong_key).encode(), json.dumps(bad_stamp).encode()]
        for raw in corruptions:
            self.store.path.write_bytes(raw)
            with self.subTest(raw=raw[:100]):
                with self.assertRaises(ValidationError):
                    self.store.get('week', '2026-11-30')
                with self.assertRaises(ValidationError):
                    self.store.save('week', '2026-11-30', '不可覆盖', digest(raw))
                self.assertEqual(raw, self.store.path.read_bytes())
        self.assertEqual([], self.backups())

    def test_failed_replace_retains_previous_file_and_recoverable_backup(self):
        first = self.save()
        original = self.store.path.read_bytes()
        with mock.patch('core.review.os.replace', side_effect=OSError('interrupted')):
            with self.assertRaises(OSError):
                self.store.save('week', '2026-11-30', '新版', first['revision'])
        self.assertEqual(original, self.store.path.read_bytes())
        self.assertEqual(original, self.backups()[0].read_bytes())
        self.assertEqual([], list(self.store.data_dir.glob('.reviews-*.tmp')))

    def test_concurrent_writers_with_same_revision_have_one_winner(self):
        revision = self.store.get('week', '2026-11-30')['revision']
        def write(number):
            try:
                return self.store.save('week', '2026-11-30', str(number), revision)
            except Conflict:
                return None
        with ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(write, range(5)))
        self.assertEqual(1, sum(result is not None for result in results))
        self.assertEqual(1, len(json.loads(self.store.path.read_bytes())['reviews']))


if __name__ == '__main__':
    unittest.main()
