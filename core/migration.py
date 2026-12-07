"""Explicit, revision-guarded taxonomy migration; never changes activity evidence."""
from __future__ import annotations
from contextlib import ExitStack
from copy import deepcopy
from datetime import datetime, timezone
from .platform_io import lock_file
import json
import os
from pathlib import Path
import tempfile
import uuid

from .store import Store, Conflict, ValidationError, validate_item, digest, decode_json
from .notes import NotesStore, SCHEMA as NOTES_SCHEMA, _validate_stored


def _replace(path, raw):
    fd, temporary = tempfile.mkstemp(prefix='.taxonomy-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as out:
            out.write(raw); out.flush(); os.fsync(out.fileno())
        os.replace(temporary, path)
        Store._fsync_directory(path.parent)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def _evidence(document, record_fields):
    """Only domain/tag fields and the storage schema may change in maintenance."""
    return {key: ([{name: value for name, value in row.items()
                    if name not in {'domain', 'domains', 'tags'}} for row in value]
                  if key in record_fields else value)
            for key, value in document.items() if key != 'schema'}


def migrate_taxonomy(root, assignments, expected_revisions, data_dir=None):
    """Apply complete per-ID domains/tags choices to the two existing stores.

    assignments = {'collection': {id: {'domains': [...], 'tags': [...]}},
                   'journal': {...}, 'note': {...}}
    expected_revisions = {'atlas': sha256, 'notes': sha256}
    Content, IDs, timestamps, progress, receipts, references and ordering stay put.
    """
    if not isinstance(assignments, dict) or set(assignments) != {'collection', 'journal', 'note'}:
        raise ValidationError('迁移需要 collection、journal、note 的完整领域与标签清单。')
    if not isinstance(expected_revisions, dict) or set(expected_revisions) != {'atlas', 'notes'}:
        raise ValidationError('迁移需要 atlas 和 notes 的原始 revision。')
    store, notes = Store(root, data_dir=data_dir), NotesStore(root, data_dir=data_dir)
    if not store.path.exists() or not notes.path.exists():
        raise ValidationError('仅迁移已有 Atlas 与便签文件，不初始化空记录。')
    paths = {'atlas': store.path, 'notes': notes.path}
    with ExitStack() as stack:
        for name in ('.atlas.lock', '.notes.lock'):
            handle = stack.enter_context((store.data_dir / name).open('a+b'))
            lock_file(handle)
        old = {}
        for name, path in paths.items():
            if path.is_symlink():
                raise ValidationError('迁移目标不能是链接。')
            old[name] = path.read_bytes()
            if expected_revisions[name] != digest(old[name]):
                raise Conflict('迁移前记录已变化，请重新读取并核对分类。')
        atlas, _, _ = store._read()
        document, _, _ = notes._read()
        atlas, document = deepcopy(atlas), deepcopy(document)
        counts = {}
        for entity, rows in (('collection', atlas['collection']), ('journal', atlas['journal']), ('note', document['items'])):
            choices = assignments[entity]
            if not isinstance(choices, dict) or set(choices) != {row['id'] for row in rows}:
                raise ValidationError(entity + ' 的迁移 ID 必须完整、无遗漏或额外项。')
            for index, item in enumerate(rows):
                choice = choices[item['id']]
                if not isinstance(choice, dict) or set(choice) != {'domains', 'tags'}:
                    raise ValidationError('迁移每项只允许 domains 和 tags。')
                proposed = {**item, **deepcopy(choice)}
                if entity == 'note':
                    _validate_stored(proposed)
                    rows[index] = proposed
                else:
                    rows[index] = validate_item(entity, proposed)
            counts[entity] = len(rows)
        if (_evidence(decode_json(old['atlas']), {'collection', 'journal'}) != _evidence(atlas, {'collection', 'journal'})
                or _evidence(decode_json(old['notes']), {'items'}) != _evidence(document, {'items'})):
            raise ValidationError('分类迁移发现非领域/标签字段被规范化，已拒绝写入；请先单独核对原始字段。')
        atlas['schema'], document['schema'] = 'atlas/v2', NOTES_SCHEMA
        new = {'atlas': (json.dumps(atlas, ensure_ascii=False, indent=2, allow_nan=False)+'\n').encode('utf-8'),
               'notes': (json.dumps(document, ensure_ascii=False, indent=2, allow_nan=False)+'\n').encode('utf-8')}
        if all(new[name] == old[name] for name in paths):
            return {'changed': False, 'counts': counts, 'revisions': {name: digest(raw) for name, raw in old.items()}, 'backups': {}}
        backup_dir = store.data_dir / 'backups' / 'taxonomy' / (datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ')+'-'+uuid.uuid4().hex)
        backup_dir.mkdir(parents=True)
        for name, raw in old.items():
            with (backup_dir / (name+'.json')).open('xb') as out:
                out.write(raw); out.flush(); os.fsync(out.fileno())
        Store._fsync_directory(backup_dir)
        if any(path.is_symlink() or digest(path.read_bytes()) != expected_revisions[name] for name, path in paths.items()):
            raise Conflict('迁移保存前记录变化，未覆盖。')
        attempted = []
        try:
            for name, path in paths.items():
                # A directory fsync may fail after os.replace succeeded. Record
                # every target before attempting it, so rollback includes it.
                attempted.append(name)
                _replace(path, new[name])
        except Exception as failure:
            rollback_errors = []
            for name in reversed(attempted):
                try:
                    _replace(paths[name], old[name])
                except Exception as rollback_error:
                    rollback_errors.append((name, str(rollback_error)))
            if rollback_errors:
                # Preserve the original error while retaining recovery details;
                # the original bytes remain in the reported backup directory.
                failure.rollback_errors = rollback_errors
                failure.backup_directory = str(backup_dir)
            raise
        return {'changed': True, 'counts': counts, 'revisions': {name: digest(raw) for name, raw in new.items()},
                'backups': {name: str(backup_dir/(name+'.json')) for name in paths}}
