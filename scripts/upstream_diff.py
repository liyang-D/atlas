#!/usr/bin/env python3
"""Review source deltas without copying code, records or local configuration."""
from __future__ import annotations
import argparse
from copy import deepcopy
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from core.platform_io import fsync_directory, lock_file

EXTENSIONS = {'.py', '.js', '.mjs', '.css', '.html'}
ENTRIES = {'app.py', 'cli.py', 'requirements.txt'}
FOLDERS = {'core', 'static', 'templates', 'tests'}
IGNORED = {'__pycache__', 'data', 'backups', 'node_modules', 'sources'}
SHARED = {'__init__.py', 'appearance.py', 'appearance.js', 'appearance.css', 'tag-input.js', 'tag-input.css', 'search.py', 'search.js', 'pinyin-data.json', 'pinyin-data-LICENSE.txt'}
DECISIONS = {'pending', 'ported', 'adapted', 'private', 'deferred'}
ACKNOWLEDGED = {'ported', 'adapted', 'private'}
HASH = re.compile(r'^[0-9a-f]{64}$')


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def allowed_key(name):
    if not isinstance(name, str) or '\\' in name:
        return False
    path = PurePosixPath(name)
    parts = path.parts
    if path.is_absolute() or '..' in parts or not parts or name != path.as_posix():
        return False
    if any(part.startswith('.') or part in IGNORED for part in parts):
        return False
    if len(parts) == 2:
        return (parts[0] == 'atlas' and parts[1] in ENTRIES) or (parts[0] == 'shared' and parts[1] in SHARED)
    return len(parts) >= 3 and parts[0] == 'atlas' and parts[1] in FOLDERS and path.suffix in EXTENSIONS


def inventory(source, shared=None):
    source = Path(source)
    result = {}
    for name in sorted(ENTRIES):
        path = source / name
        if path.is_file() and not path.is_symlink():
            result['atlas/' + name] = digest(path.read_bytes())
    for folder in sorted(FOLDERS):
        base = source / folder
        if not base.is_dir() or base.is_symlink():
            continue
        for directory, names, files in os.walk(base, followlinks=False):
            here = Path(directory)
            names[:] = sorted(name for name in names if not name.startswith('.') and name not in IGNORED and not (here / name).is_symlink())
            for name in sorted(files):
                path = here / name
                key = 'atlas/' + path.relative_to(source).as_posix()
                if allowed_key(key) and path.is_file() and not path.is_symlink():
                    result[key] = digest(path.read_bytes())
    if shared:
        for name in sorted(SHARED):
            path = Path(shared) / name
            if path.is_file() and not path.is_symlink():
                result['shared/' + name] = digest(path.read_bytes())
    return result


def read_json(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValueError('Duplicate JSON key: ' + key)
            result[key] = value
        return result
    return json.loads(raw.decode('utf-8'), object_pairs_hook=pairs)


def baseline_value(raw):
    if not raw:
        return {'schema': 'atlas-reviewed-upstream/v1', 'files': {}}
    value = read_json(raw)
    if not isinstance(value, dict) or value.get('schema') != 'atlas-reviewed-upstream/v1' or not isinstance(value.get('files'), dict):
        raise ValueError('Invalid reviewed baseline.')
    if any(not allowed_key(name) or not isinstance(value, str) or not HASH.fullmatch(value) for name, value in value['files'].items()):
        raise ValueError('Baseline contains an invalid source path or hash.')
    if not isinstance(value.get('reviews', {}), dict):
        raise ValueError('Invalid baseline review metadata.')
    return value


def differences(old, current):
    return [{'path': name, 'change': 'added' if name not in old else 'removed' if name not in current else 'modified',
             'previousHash': old.get(name), 'sourceHash': current.get(name)}
            for name in sorted(set(old) | set(current)) if old.get(name) != current.get(name)]


def make_plan(raw, baseline, current):
    rows = []
    for item in differences(baseline['files'], current):
        previous = baseline.get('reviews', {}).get(item['path'], {})
        deferred = previous.get('decision') == 'deferred' and previous.get('sourceHash') == item['sourceHash']
        rows.append({**item, 'decision': 'deferred' if deferred else 'pending', 'reason': previous.get('reason', '') if deferred else ''})
    return {'schema': 'atlas-sync-plan/v1', 'baselineDigest': digest(raw), 'changes': rows}


def reviewed_value(plan, raw, baseline, current, roots=()):
    if not isinstance(plan, dict) or set(plan) != {'schema', 'baselineDigest', 'changes'} or plan['schema'] != 'atlas-sync-plan/v1' or not isinstance(plan['changes'], list):
        raise ValueError('Invalid sync plan.')
    if plan['baselineDigest'] != digest(raw):
        raise ValueError('The baseline changed after this plan was generated; generate a fresh plan.')
    expected = {row['path']: row for row in differences(baseline['files'], current)}
    result = deepcopy(baseline)
    seen, acknowledged = set(), []
    for item in plan['changes']:
        if not isinstance(item, dict) or set(item) != {'path', 'change', 'previousHash', 'sourceHash', 'decision', 'reason'}:
            raise ValueError('Invalid sync plan row.')
        name = item['path']
        if not allowed_key(name) or name in seen:
            raise ValueError('Invalid or duplicate source path in sync plan.')
        seen.add(name)
        if name not in expected or any(item[key] != expected[name][key] for key in ('change', 'previousHash', 'sourceHash')):
            raise ValueError('Source changed or plan hashes are stale: ' + name)
        decision, reason = item['decision'], item['reason']
        if not isinstance(decision, str) or decision not in DECISIONS or not isinstance(reason, str) or len(reason) > 500 or '\n' in reason or '\r' in reason:
            raise ValueError('Invalid decision or reason: ' + name)
        reason = reason.strip()
        if decision in {'private', 'deferred'} and not reason:
            raise ValueError('Private and deferred decisions need a short reason: ' + name)
        if any(str(root) in reason for root in roots if root) or re.search(r'/(?:Users|home)/|[A-Za-z]:\\Users\\', reason):
            raise ValueError('Review reasons must not contain workstation source paths.')
        if decision == 'pending':
            continue
        result.setdefault('reviews', {})[name] = {'decision': decision, 'sourceHash': item['sourceHash'], 'reason': reason}
        if decision in ACKNOWLEDGED:
            if item['sourceHash'] is None:
                result['files'].pop(name, None)
            else:
                result['files'][name] = item['sourceHash']
            acknowledged.append(name)
    return result, acknowledged


def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary = tempfile.mkstemp(prefix='.upstream-', suffix='.tmp', dir=path.parent)
    try:
        with os.fdopen(handle, 'wb') as output:
            output.write((json.dumps(value, sort_keys=True, indent=2) + '\n').encode('utf-8'))
            output.flush()
            os.fsync(output.fileno())
        os.replace(temporary, path)
        fsync_directory(path.parent)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def outside_sources(path, roots):
    path = path.expanduser().resolve()
    for root in roots:
        if root and (path == root or root in path.parents):
            raise ValueError('Plans and baselines must stay outside development source directories.')
    return path


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-root', type=Path, required=True, help='Explicit development source root; never a data directory')
    parser.add_argument('--shared-root', type=Path, help='Optional explicit shared-component source directory')
    parser.add_argument('--baseline', type=Path, default=ROOT / 'docs/upstream-baseline.json')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--record', action='store_true', help='Initialise or replace the whole baseline only after explicit full review')
    mode.add_argument('--plan-file', type=Path, help='Write an editable per-change review plan; copies no code')
    mode.add_argument('--apply-review', type=Path, help='Checkpoint reviewed rows only; copies no code')
    args = parser.parse_args(argv)
    source = args.source_root.expanduser().resolve()
    shared = args.shared_root.expanduser().resolve() if args.shared_root else None
    try:
        if not (source / 'app.py').is_file() or not (source / 'core').is_dir():
            raise ValueError('source-root must contain Atlas source code.')
        roots = (source, shared)
        path = outside_sources(args.baseline, roots)
        plan_path = outside_sources(args.plan_file or args.apply_review, roots) if args.plan_file or args.apply_review else None
        if plan_path == path:
            raise ValueError('The plan and baseline must be different files.')
        lock = ROOT / '.runtime/upstream-review.lock'
        lock.parent.mkdir(parents=True, exist_ok=True)
        with lock.open('a+b') as handle:
            lock_file(handle)
            raw = path.read_bytes() if path.exists() else b''
            baseline = baseline_value(raw)
            if not shared and any(name.startswith('shared/') for name in baseline['files']):
                raise ValueError('This baseline includes shared components; supply --shared-root too.')
            current = inventory(source, shared)
            changes = differences(baseline['files'], current)
            acknowledged = []
            if args.record:
                value = {'schema': 'atlas-reviewed-upstream/v1', 'reviewedForVersion': (ROOT / 'VERSION').read_text(encoding='utf-8').strip(), 'files': current}
                atomic_json(path, value)
            elif args.plan_file:
                atomic_json(plan_path, make_plan(raw, baseline, current))
            elif args.apply_review:
                plan = read_json(plan_path.read_bytes())
                aliases = roots + tuple(root.expanduser() for root in (args.source_root, args.shared_root) if root and root.is_absolute())
                value, acknowledged = reviewed_value(plan, raw, baseline, current, aliases)
                if value != baseline:
                    value['reviewedForVersion'] = (ROOT / 'VERSION').read_text(encoding='utf-8').strip()
                    atomic_json(path, value)
                changes = differences(value['files'], current)
            print(json.dumps({'changes': changes, 'recorded': args.record, 'acknowledged': acknowledged,
                              'sourceFiles': len(current), 'copiedFiles': 0}, ensure_ascii=True, indent=2))
        return 0
    except (ValueError, OSError) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    raise SystemExit(main())
