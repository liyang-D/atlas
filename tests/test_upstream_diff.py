"""Review checkpoints preserve unresolved work without reading user records."""
from contextlib import redirect_stderr, redirect_stdout
from copy import deepcopy
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

PROJECT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('atlas_upstream_diff_tests', PROJECT / 'scripts/upstream_diff.py')
upstream = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upstream)


class UpstreamReviewTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.source = self.root / 'development'
        (self.source / 'core').mkdir(parents=True)
        (self.source / 'app.py').write_text('app = 1\n', encoding='utf-8')
        (self.source / 'core/store.py').write_text('store = 1\n', encoding='utf-8')
        (self.source / 'requirements.txt').write_text('PyYAML==6.0.2\n', encoding='utf-8')
        self.release = self.root / 'release'
        self.release.mkdir()
        (self.release / 'VERSION').write_text('0.1.0\n', encoding='utf-8')
        self.baseline = self.release / 'docs/baseline.json'
        self.plan = self.release / '.runtime/plan.json'
        self.root_patch = patch.object(upstream, 'ROOT', self.release)
        self.root_patch.start()
        self.addCleanup(self.root_patch.stop)
        self.addCleanup(self.temporary.cleanup)

    def call(self, *arguments):
        stdout, stderr = io.StringIO(), io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            try:
                code = upstream.main(['--source-root', str(self.source), '--baseline', str(self.baseline), *arguments])
            except SystemExit as exc:
                code = exc.code
        return code, json.loads(stdout.getvalue()) if stdout.getvalue() else stderr.getvalue()

    def initialise(self):
        code, _ = self.call('--record')
        self.assertEqual(0, code)

    def write_plan(self, rows):
        self.plan.write_text(json.dumps(rows), encoding='utf-8')

    def changed_plan(self):
        self.initialise()
        (self.source / 'app.py').write_text('app = 2\n', encoding='utf-8')
        (self.source / 'core/store.py').write_text('store = 2\n', encoding='utf-8')
        code, _ = self.call('--plan-file', str(self.plan))
        self.assertEqual(0, code)
        return json.loads(self.plan.read_text(encoding='utf-8'))

    def test_partial_checkpoint_retains_pending_and_deferred_changes(self):
        plan = self.changed_plan()
        rows = {row['path']: row for row in plan['changes']}
        rows['atlas/app.py'].update(decision='adapted', reason='Keep the standalone shell.')
        rows['atlas/core/store.py'].update(decision='deferred', reason='Waiting for a contract review.')
        self.write_plan(plan)
        code, result = self.call('--apply-review', str(self.plan))
        self.assertEqual(0, code)
        self.assertEqual(['atlas/app.py'], result['acknowledged'])
        self.assertEqual(['atlas/core/store.py'], [item['path'] for item in result['changes']])
        self.assertEqual(0, result['copiedFiles'])
        self.assertEqual(0, self.call('--plan-file', str(self.plan))[0])
        refreshed = json.loads(self.plan.read_text(encoding='utf-8'))
        self.assertEqual('deferred', refreshed['changes'][0]['decision'])
        self.assertEqual('Waiting for a contract review.', refreshed['changes'][0]['reason'])
        # Pending remains pending without erasing its previous source baseline.
        refreshed['changes'][0].update(decision='pending', reason='')
        self.write_plan(refreshed)
        old = self.baseline.read_bytes()
        self.assertEqual(0, self.call('--apply-review', str(self.plan))[0])
        self.assertEqual(old, self.baseline.read_bytes())
        self.assertEqual(1, len(self.call()[1]['changes']))

    def test_source_edit_after_checkpoint_appears_as_a_new_delta(self):
        plan = self.changed_plan()
        app = next(row for row in plan['changes'] if row['path'] == 'atlas/app.py')
        app['decision'] = 'ported'
        acknowledged_hash = app['sourceHash']
        self.write_plan(plan)
        self.assertEqual(0, self.call('--apply-review', str(self.plan))[0])
        (self.source / 'app.py').write_text('app = 3\n', encoding='utf-8')
        code, result = self.call()
        self.assertEqual(0, code)
        changes = {row['path']: row for row in result['changes']}
        self.assertEqual({'atlas/app.py', 'atlas/core/store.py'}, set(changes))
        self.assertEqual(acknowledged_hash, changes['atlas/app.py']['previousHash'])
        self.assertNotEqual(acknowledged_hash, changes['atlas/app.py']['sourceHash'])

    def test_source_changed_after_review_is_rejected_without_advancing_baseline(self):
        plan = self.changed_plan()
        plan['changes'][0]['decision'] = 'ported'
        self.write_plan(plan)
        before = self.baseline.read_bytes()
        (self.source / 'app.py').write_text('app = 3\n', encoding='utf-8')
        code, message = self.call('--apply-review', str(self.plan))
        self.assertEqual(2, code)
        self.assertIn('stale', message)
        self.assertEqual(before, self.baseline.read_bytes())

    def test_concurrent_baseline_change_is_rejected(self):
        plan = self.changed_plan()
        plan['changes'][0]['decision'] = 'ported'
        self.write_plan(plan)
        self.baseline.write_bytes(self.baseline.read_bytes() + b'\n')
        before = self.baseline.read_bytes()
        code, message = self.call('--apply-review', str(self.plan))
        self.assertEqual(2, code)
        self.assertIn('baseline changed', message)
        self.assertEqual(before, self.baseline.read_bytes())

    def test_invalid_reviews_never_write_baseline(self):
        original = self.changed_plan()
        before = self.baseline.read_bytes()
        variants = []
        for changes in ({'path': 'atlas/data/atlas.json'}, {'path': 'atlas/../app.py'}, {'path': 'atlas/config.json'}, {'decision': 'copy-everything'}, {'decision': 'private'}, {'decision': 'deferred'}, {'reason': str(self.source)}):
            candidate = deepcopy(original)
            candidate['changes'][0].update(changes)
            variants.append(candidate)
        duplicate = deepcopy(original)
        duplicate['changes'].append(deepcopy(duplicate['changes'][0]))
        variants.append(duplicate)
        forged = deepcopy(original)
        forged['changes'][0]['sourceHash'] = '0' * 64
        variants.append(forged)
        for plan in variants:
            with self.subTest(plan=plan):
                self.write_plan(plan)
                self.assertEqual(2, self.call('--apply-review', str(self.plan))[0])
                self.assertEqual(before, self.baseline.read_bytes())

    def test_private_review_and_removed_file_checkpoint_are_explicit(self):
        self.initialise()
        (self.source / 'core/store.py').unlink()
        (self.source / 'app.py').write_text('app = 2\n', encoding='utf-8')
        self.assertEqual(0, self.call('--plan-file', str(self.plan))[0])
        plan = json.loads(self.plan.read_text(encoding='utf-8'))
        for row in plan['changes']:
            row.update(decision='private', reason='This delta is specific to the development edition.')
        self.write_plan(plan)
        code, result = self.call('--apply-review', str(self.plan))
        self.assertEqual(0, code)
        self.assertEqual([], result['changes'])
        baseline = json.loads(self.baseline.read_text(encoding='utf-8'))
        self.assertNotIn('atlas/core/store.py', baseline['files'])
        self.assertEqual('private', baseline['reviews']['atlas/app.py']['decision'])

    def test_inventory_never_reads_runtime_or_local_configuration(self):
        for relative in ('data/records.json', 'core/data/private.py', 'config.json', '.env'):
            path = self.source / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('PRIVATE CONTENT', encoding='utf-8')
        shared = self.root / 'shared'
        shared.mkdir()
        (shared / 'search.js').write_text('search = true;\n', encoding='utf-8')
        (shared / 'local-config.json').write_text('PRIVATE SHARED CONTENT', encoding='utf-8')
        read_bytes = Path.read_bytes
        forbidden = {self.source / name for name in ('data/records.json', 'core/data/private.py', 'config.json', '.env')} | {shared / 'local-config.json'}
        before = {path: path.read_bytes() for path in forbidden}

        def guarded(path):
            if path in forbidden:
                raise AssertionError('Runtime content was read')
            return read_bytes(path)

        with patch.object(Path, 'read_bytes', guarded):
            result = upstream.inventory(self.source, shared)
        self.assertEqual({'atlas/app.py', 'atlas/core/store.py', 'atlas/requirements.txt', 'shared/search.js'}, set(result))
        self.assertEqual(before, {path: path.read_bytes() for path in forbidden})
        self.assertEqual(0, self.call('--plan-file', str(self.plan))[0])
        exported = self.plan.read_text(encoding='utf-8')
        self.assertNotIn(str(self.source), exported)
        self.assertNotIn('PRIVATE CONTENT', exported)
        self.assertNotIn('private.py', exported)

    def test_shared_scope_cannot_be_accidentally_acknowledged_as_deleted(self):
        shared = self.root / 'shared'
        shared.mkdir()
        (shared / 'search.js').write_text('search = true;\n', encoding='utf-8')
        self.assertEqual(0, self.call('--shared-root', str(shared), '--record')[0])
        before = self.baseline.read_bytes()
        code, message = self.call('--plan-file', str(self.plan))
        self.assertEqual(2, code)
        self.assertIn('--shared-root', message)
        self.assertEqual(before, self.baseline.read_bytes())

    def test_review_outputs_cannot_write_inside_development_sources(self):
        self.assertEqual(2, self.call('--plan-file', str(self.source / 'plan.json'))[0])
        self.assertFalse((self.source / 'plan.json').exists())
        code, _ = self.call('--baseline', str(self.source / 'baseline.json'), '--record')
        self.assertEqual(2, code)
        self.assertFalse((self.source / 'baseline.json').exists())


if __name__ == '__main__':
    unittest.main()
