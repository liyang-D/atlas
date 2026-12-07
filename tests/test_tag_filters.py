"""All selected tags must match, across every read-only entry point."""
from __future__ import annotations
from external_fixture import activity_export

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from core.sources import Sources
from core.store import Store, ValidationError
from core.views import journal_view


PROJECT = Path(__file__).resolve().parents[1]


class TagFilterTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='atlas-tags-')
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.store = Store(self.root, data_dir=self.root / 'data')

    def add(self, entity, payload):
        if 'domain' not in payload and 'domains' not in payload: payload={**payload,'domains':['general']}
        return self.store.add(entity, payload, self.store.snapshot()['revision'])['item']

    def cli(self, *args):
        completed = subprocess.run(
            [sys.executable, str(PROJECT / 'cli.py'), '--data-dir', str(self.store.data_dir),
             '--config', str(self.root / 'config.json'), *args],
            capture_output=True, text=True, timeout=10,
            env={**os.environ, 'PYTHONPYCACHEPREFIX': str(self.root / 'cache')},
            encoding="utf-8",
        )
        self.assertEqual(0, completed.returncode, completed.stdout + completed.stderr)
        return json.loads(completed.stdout)

    def activity_sources(self):
        exports = self.root / 'exports'
        exports.mkdir()
        self.export = exports / 'activities.json'
        sessions = [{'id': mode, 'activity': mode, 'scope': 'words',
                     'started_at': '2026-11-30T12:00:00Z', 'duration_ms': 400000,
                     'status': 'completed'} for mode in ('listen', 'review')]
        self.export.write_text(json.dumps(activity_export(sessions)), encoding="utf-8")
        (self.root / 'config.json').write_text(json.dumps({'sources': [{
            'id': 'memory', 'domain': 'memory', 'format': 'json_export', 'root': str(exports),
            'glob': '*.json', 'enabled': True, 'schema_version': 'atlas-activity-export/v1',
            'adapter': 'activity_export', 'minimum_minutes': 5.000001,
        }]}), encoding="utf-8")
        return Sources(self.root)

    def test_store_and_cli_require_all_exact_tags_not_either_one(self):
        both = self.add('collection', {'title': 'both', 'kind': '自定义', 'tags': ['历史', '神话']})
        self.add('collection', {'title': 'history', 'tags': ['历史']})
        self.add('collection', {'title': 'myth', 'tags': ['神话']})
        self.add('collection', {'title': 'prefix', 'tags': ['历史学', '神话']})
        before = self.store.path.read_bytes()
        selected = self.store.list('collection', tag=['历史', '神话'])
        self.assertEqual([both['id']], [item['id'] for item in selected['items']])
        self.assertEqual(2, len(self.store.list('collection', tag='历史')['items']))
        self.assertEqual(4, len(self.store.list('collection', tag=[])['items']))
        self.assertEqual([], self.store.list('collection', tag=['历史', '不存在'])['items'])
        self.assertEqual([both['id']], [item['id'] for item in self.store.list('collection', tag=[' 历史 ', '神话', '历史'])['items']])
        command = self.cli('list', '--tag', '历史', '--tag', '神话', '--kind', '自定义')
        self.assertEqual([both['id']], [item['id'] for item in command['items']])
        self.assertEqual(before, self.store.path.read_bytes())
        for value in (None, 3, ['历史', 3], {'tag': '历史'}):
            with self.subTest(value=value), self.assertRaises(ValidationError):
                self.store.list('collection', tag=value)

    def test_sources_query_uses_all_tags_and_keeps_single_string_compatibility(self):
        notes = self.root / 'notes'
        notes.mkdir()
        for identifier, tags in [('both', ['历史', '神话']), ('history', ['历史']), ('myth', ['神话'])]:
            (notes / (identifier + '.md')).write_text(
                '---\nschema: custom/v1\nid: ' + identifier + '\ntitle: ' + identifier +
                '\ntags: ' + json.dumps(tags, ensure_ascii=False) + '\n---\n自由正文\n',
                encoding="utf-8",
            )
        (self.root / 'config.json').write_text(json.dumps({'sources': [{
            'id': 'notes', 'domain': 'reading', 'format': 'markdown', 'root': str(notes),
            'glob': '*.md', 'enabled': True, 'schema_version': 'custom/v1', 'adapter': 'structured_markdown',
        }]}), encoding="utf-8")
        sources = Sources(self.root)
        original = {path.name: path.read_bytes() for path in notes.iterdir()}
        self.assertEqual(['both'], [item['id'] for item in sources.scan({'tag': ['历史', '神话']})['records']])
        self.assertEqual(2, len(sources.scan({'tag': '历史'})['records']))
        self.assertEqual([], sources.scan({'tag': ['历史', '不存在']})['records'])
        command = self.cli('sources', '--tag', '历史', '--tag', '神话')
        self.assertEqual(['both'], [item['id'] for item in command['records']])
        self.assertEqual(original, {path.name: path.read_bytes() for path in notes.iterdir()})
        self.assertFalse(self.store.path.exists())

    def test_journal_all_tags_apply_equally_to_manual_and_external_records(self):
        sources = self.activity_sources()
        both = self.add('journal', {'date': '2026-11-30', 'text': 'manual both', 'tags': ['词汇', '随身听']})
        self.add('journal', {'date': '2026-11-30', 'text': 'manual one', 'tags': ['词汇']})
        before, original_export = self.store.path.read_bytes(), self.export.read_bytes()
        result = journal_view(self.store, sources, {'tag': ['词汇', '随身听']})
        self.assertEqual({both['id'], 'memory:listen'}, {item['id'] for item in result['items']})
        self.assertEqual(4, len(journal_view(self.store, sources, {'tag': '词汇'})['items']))
        self.assertEqual([], journal_view(self.store, sources, {'tag': ['随身听', '词汇复习']})['items'])
        command = self.cli('--entity', 'journal', 'list', '--include-sources', '--tag', '词汇', '--tag', '随身听')
        self.assertEqual({both['id'], 'memory:listen'}, {item['id'] for item in command['items']})
        own_only = self.cli('--entity', 'journal', 'list', '--tag', '词汇', '--tag', '随身听')
        self.assertEqual([both['id']], [item['id'] for item in own_only['items']])
        self.assertEqual(before, self.store.path.read_bytes())
        self.assertEqual(original_export, self.export.read_bytes())


if __name__ == '__main__':
    unittest.main()
