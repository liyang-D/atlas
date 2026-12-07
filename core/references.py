"""Independent many-to-many journal/note references; never activity mutations."""
from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from .platform_io import lock_file, fsync_directory
import json
import math
import os
from pathlib import Path
import re
import stat
import tempfile
import uuid

from .notes import NotesStore
from .sources import Sources
from .store import Conflict, NotFound, Store, ValidationError, decode_json, digest, now, uuid_value

SCHEMA = 'atlas-references/v1'
MAX_REFERENCES = 10_000
MAX_FILE_BYTES = 16_000_000
FIELDS = {'journalId', 'noteId', 'created_at'}


def _journal_identifier(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 1000 or re.search(r'[\x00-\x1f\x7f]', value):
        raise ValidationError('journalId 应为日记 UUID 或当前来源活动的稳定 ID。')
    try:
        value.encode('utf-8')
    except UnicodeError as exc:
        raise ValidationError('journalId 含有无效 Unicode 字符。') from exc
    value = value.strip()
    if ':' in value:
        if not all(value.split(':', 1)):
            raise ValidationError('来源活动 ID 应包含来源和条目标识。')
        return value
    return uuid_value(value)


def _validate_edge(item):
    if not isinstance(item, dict) or set(item) != FIELDS:
        raise ValidationError('引用字段无效，原文件未被更改。')
    if _journal_identifier(item['journalId']) != item['journalId'] or uuid_value(item['noteId']) != item['noteId']:
        raise ValidationError('引用 ID 应使用规范格式，原文件未被更改。')
    value = item['created_at']
    try:
        stamp = datetime.fromisoformat(value.replace('Z', '+00:00')) if isinstance(value, str) else None
        if stamp is None or stamp.tzinfo is None or stamp.utcoffset().total_seconds() != 0:
            raise ValueError()
    except (ValueError, OverflowError) as exc:
        raise ValidationError('引用创建时间无效，原文件未被更改。') from exc


class ReferencesStore:
    """A versioned join file. Endpoint content, timestamps and progress stay independent.

    Endpoints may later be deleted/unavailable. Reads expose a missing stub;
    unlink remains possible and reads never prune links or recreate records.
    """
    def __init__(self, root, data_dir=None, config_path=None, *, store=None, notes=None, sources=None):
        self.root = Path(root).expanduser().resolve()
        self.data_dir = Path(data_dir if data_dir is not None else os.environ.get('ATLAS_DATA_DIR') or self.root / 'data').expanduser().resolve()
        self.path = self.data_dir / 'references.json'
        self.store = store if store is not None else Store(self.root, data_dir=self.data_dir)
        self.notes = notes if notes is not None else NotesStore(self.root, data_dir=self.data_dir)
        self.sources = sources if sources is not None else Sources(self.root, config_path)

    def _read(self):
        if self.path.is_symlink():
            raise ValidationError('引用数据文件不能是链接。')
        if not self.path.exists():
            return {'schema': SCHEMA, 'items': []}, digest(b''), None
        if self.path.stat().st_size > MAX_FILE_BYTES:
            raise ValidationError('引用文件超过大小限制，原文件未被更改。')
        raw = self.path.read_bytes()
        if len(raw) > MAX_FILE_BYTES:
            raise ValidationError('引用文件超过大小限制，原文件未被更改。')
        document = decode_json(raw)
        if (not isinstance(document, dict) or set(document) != {'schema', 'items'}
                or document.get('schema') != SCHEMA or not isinstance(document.get('items'), list)
                or len(document['items']) > MAX_REFERENCES):
            raise ValidationError('引用数据 schema 无效，原文件未被更改。')
        seen = set()
        for item in document['items']:
            _validate_edge(item)
            pair = (item['journalId'], item['noteId'])
            if pair in seen:
                raise ValidationError('引用关系重复，原文件未被更改。')
            seen.add(pair)
        return document, digest(raw), raw

    def _external_journals(self):
        scan = self.sources.scan()
        return {item['id']: item for item in self.sources.journal_activities(scan)}

    def _journal(self, identifier):
        # Ordinary recording/linking never scans external files unnecessarily.
        if ':' not in identifier:
            return self.store.get('journal', identifier)['item']
        item = self._external_journals().get(identifier)
        if item is None:
            raise NotFound('日记不存在或来源暂不可用：' + identifier)
        return item

    @staticmethod
    def _journal_summary(identifier, item):
        if item is None:
            return {'id': identifier, 'title': '已删除或暂不可用的日记', 'missing': True}
        title = item.get('title') or (item.get('text') or '').split('\n', 1)[0][:100] or '未命名日记'
        duration = item.get('duration_ms') if item.get('readonly') else item.get('durationMinutes')
        if isinstance(duration, bool) or not isinstance(duration, (int, float)) or duration < 0 or not math.isfinite(duration):
            duration = None
        elif item.get('readonly'):
            duration /= 60_000
        return {'id': identifier, 'title': title, 'date': item.get('date'),
                'domains': item.get('domains', []), 'durationMinutes': duration,
                'readonly': bool(item.get('readonly')), 'missing': False}

    @staticmethod
    def _note_summary(identifier, item):
        if item is None:
            return {'id': identifier, 'title': '已删除或暂不可用的便签', 'missing': True}
        return {'id': identifier, 'title': item.get('title') or '未命名便签',
                'updated_at': item.get('updated_at'), 'domains': item.get('domains', []), 'missing': False}

    def _decorate(self, edges):
        if not edges:
            return []
        journals = {item['id']: item for item in self.store.list('journal')['items']}
        notes = {item['id']: item for item in self.notes.list()['items']}
        if any(':' in edge['journalId'] and edge['journalId'] not in journals for edge in edges):
            journals.update(self._external_journals())
        result = []
        for edge in edges:
            journal = self._journal_summary(edge['journalId'], journals.get(edge['journalId']))
            note = self._note_summary(edge['noteId'], notes.get(edge['noteId']))
            result.append({**deepcopy(edge), 'journal': journal, 'note': note,
                           'missing': [kind for kind, item in [('journal', journal), ('note', note)] if item['missing']]})
        return result

    def list(self, journal_id=None, note_id=None):
        selected_journal = _journal_identifier(journal_id) if journal_id is not None else None
        selected_note = uuid_value(note_id) if note_id is not None else None
        document, revision, _ = self._read()
        edges = [edge for edge in document['items']
                 if (selected_journal is None or edge['journalId'] == selected_journal)
                 and (selected_note is None or edge['noteId'] == selected_note)]
        return {'items': self._decorate(edges), 'revision': revision}

    def _write(self, revision, mutation):
        if not isinstance(revision, str) or not re.fullmatch(r'[0-9a-f]{64}', revision):
            raise ValidationError('写入需要引用的有效 revision，请先读取引用列表。')
        self.data_dir.mkdir(parents=True, exist_ok=True)
        descriptor = os.open(str(self.data_dir / '.references.lock'), os.O_CREAT | os.O_RDWR | getattr(os, 'O_NOFOLLOW', 0), 0o600)
        with os.fdopen(descriptor, 'a+b') as handle:
            if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
                raise ValidationError('引用锁文件无效。')
            lock_file(handle)
            document, current, old = self._read()
            if current != revision:
                raise Conflict('引用已被其他操作更改，请重新读取并对照。')
            result, changed = mutation(document)
            if not changed:
                return {**deepcopy(result), 'changed': False, 'revision': current}
            raw = (json.dumps(document, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode('utf-8')
            if len(raw) > MAX_FILE_BYTES:
                raise ValidationError('引用文件超过大小限制。')
            if old is not None:
                folder = self.data_dir / 'backups/references'
                folder.mkdir(parents=True, exist_ok=True)
                backup = folder / (datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S.%fZ') + '-' + uuid.uuid4().hex + '.json')
                with backup.open('xb') as output:
                    output.write(old); output.flush(); os.fsync(output.fileno())
                Store._fsync_directory(folder)
            descriptor, temporary = tempfile.mkstemp(prefix='.references-', suffix='.tmp', dir=self.data_dir)
            try:
                with os.fdopen(descriptor, 'wb') as output:
                    output.write(raw); output.flush(); os.fsync(output.fileno())
                if old is None:
                    if self.path.exists() or self.path.is_symlink():
                        raise Conflict('保存前引用文件已出现，请重新读取。')
                elif not self.path.exists() or self.path.is_symlink() or digest(self.path.read_bytes()) != current:
                    raise Conflict('保存前引用文件已变化，请重新读取。')
                os.replace(temporary, self.path)
                Store._fsync_directory(self.data_dir)
            finally:
                if os.path.exists(temporary):
                    os.unlink(temporary)
            return {**deepcopy(result), 'changed': True, 'revision': digest(raw)}

    def link(self, journal_id, note_id, revision):
        selected_journal = _journal_identifier(journal_id)
        selected_note = uuid_value(note_id)
        def mutation(document):
            existing = next((edge for edge in document['items'] if edge['journalId'] == selected_journal and edge['noteId'] == selected_note), None)
            if existing is not None:
                return {'item': existing}, False
            self._journal(selected_journal)
            self.notes.get(selected_note)
            if len(document['items']) >= MAX_REFERENCES:
                raise ValidationError('引用数量不能超过 10000。')
            edge = {'journalId': selected_journal, 'noteId': selected_note, 'created_at': now()}
            document['items'].append(edge)
            return {'item': edge}, True
        result = self._write(revision, mutation)
        result['item'] = self._decorate([result['item']])[0]
        return result

    def unlink(self, journal_id, note_id, revision):
        selected_journal = _journal_identifier(journal_id)
        selected_note = uuid_value(note_id)
        def mutation(document):
            old = len(document['items'])
            document['items'] = [edge for edge in document['items']
                                 if (edge['journalId'], edge['noteId']) != (selected_journal, selected_note)]
            return {'removed': {'journalId': selected_journal, 'noteId': selected_note}}, len(document['items']) != old
        return self._write(revision, mutation)
