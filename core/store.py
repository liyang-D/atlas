"""A single JSON document with optimistic revisions and process-safe writes."""
from __future__ import annotations

from copy import deepcopy
from datetime import date, datetime, timezone
from .platform_io import lock_file, fsync_directory
import hashlib
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import tempfile
from urllib.parse import urlsplit
import uuid

from .search import matches as search_matches


from .taxonomy import TAG_ALIASES, ValidationError, domains_value, input_taxonomy, legacy_taxonomy, selected_domains, tags_value


class Conflict(Exception):
    pass


class NotFound(FileNotFoundError):
    pass


ENTITIES = ("collection", "journal")
STATUS = {"wishlist", "in_progress", "completed", "paused", "dropped"}
COMPLETION = {"yes", "no", "unknown", "not_applicable"}
UNITS = {"episode", "page", "chapter", "minute", "second", "custom"}
COMMON = {"id", "domains", "tags", "links", "sourceRefs", "created_at", "updated_at"}
COLLECTION_FIELDS = COMMON | {"title", "kind", "status", "progress", "scope", "completed_at", "reviewed", "favourite", "notes"}
JOURNAL_FIELDS = COMMON | {"date", "title", "text", "durationMinutes", "collectionId", "activity"}
ACTIVITY_MODES = {"time", "progress", "complete", "review"}
ACTIVITY_STATE_FIELDS = ("progress", "status", "completed_at", "reviewed")


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


def decode_json(raw):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValidationError("JSON 字段重复：" + key)
            result[key] = value
        return result

    def reject_constant(value):
        raise ValidationError("JSON 不支持非有限数值：" + value)

    try:
        return json.loads(raw, object_pairs_hook=unique, parse_constant=reject_constant)
    except (ValueError, UnicodeError) as exc:
        raise ValidationError("无法读取 JSON：" + str(exc)) from exc


def text(value, field, *, empty=False, nullable=False):
    if nullable and value is None:
        return None
    if not isinstance(value, str) or (not empty and not value.strip()):
        raise ValidationError(field + " 应为" + ("文字或空值。" if nullable else "文字。"))
    return value


def date_value(value, field, *, nullable=False):
    if nullable and value is None:
        return None
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValidationError(field + " 使用 YYYY-MM-DD。")
    try:
        date.fromisoformat(value)
    except ValueError as exc:
        raise ValidationError(field + " 不是有效日期。") from exc
    return value


def uuid_value(value):
    if not isinstance(value, str):
        raise ValidationError("id 应为 UUID。")
    try:
        parsed = uuid.UUID(value)
    except ValueError as exc:
        raise ValidationError("id 应为 UUID。") from exc
    if str(parsed) != value.lower():
        raise ValidationError("id 应为标准带连字符 UUID。")
    return value.lower()


def string_list(value, field):
    if not isinstance(value, list):
        raise ValidationError(field + " 应为文字列表。")
    result, seen = [], set()
    for entry in value:
        entry = text(entry, field, empty=True).strip()
        if "\n" in entry or "\r" in entry:
            raise ValidationError(field + " 的每项应为一行文字。")
        key = entry.casefold() if field == "tags" else entry
        if entry and key not in seen:
            result.append(entry)
            seen.add(key)
    return result


def selected_values(value, field):
    """Normalise a single filter value or list; an empty selection is unrestricted."""
    if isinstance(value, str):
        values = [value]
    elif isinstance(value, list):
        values = value
    else:
        raise ValidationError(field + " 应为文字或文字列表。")
    if any(not isinstance(entry, str) for entry in values):
        raise ValidationError(field + " 应为文字或文字列表。")
    return list(dict.fromkeys(entry.strip() for entry in values if entry.strip()))


def selected_tags(value):
    """Accept the legacy single tag or a list; all returned tags must match."""
    return list(dict.fromkeys(TAG_ALIASES.get(tag, tag) for tag in selected_values(value, "tag")))


def links_value(value):
    if not isinstance(value, list):
        raise ValidationError("links 应为列表。")
    result = []
    for link in value:
        if not isinstance(link, dict) or set(link) != {"label", "uri", "relation"}:
            raise ValidationError("每个链接只包含 label、uri、relation。")
        cleaned = {key: text(link[key], "links." + key, empty=key == "label") for key in link}
        uri = cleaned["uri"]
        if any(ord(char) < 32 for char in uri):
            raise ValidationError("链接包含无效控制字符。")
        try:
            parsed = urlsplit(uri)
        except ValueError as exc:
            raise ValidationError("链接格式无效。") from exc
        if parsed.scheme in {"https", "http"}:
            if not parsed.hostname:
                raise ValidationError("网页链接缺少主机名。")
        elif parsed.scheme == "file":
            if parsed.netloc not in {"", "localhost"} or not parsed.path.startswith("/"):
                raise ValidationError("文件链接应为本地绝对路径。")
        elif not PurePosixPath(uri).is_absolute() and not Path(uri).is_absolute() and not re.match(r"^[A-Za-z]:[\\/]", uri):
            raise ValidationError("链接应为 http/https URL 或本地绝对路径。")
        result.append(cleaned)
    return result


def progress_value(value):
    if not isinstance(value, dict) or set(value) != {"current", "total", "unit", "label"}:
        raise ValidationError("progress 只包含 current、total、unit、label。")
    result = deepcopy(value)
    for key in ("current", "total"):
        number = value[key]
        if number is not None and (isinstance(number, bool) or not isinstance(number, (int, float)) or
                                   (isinstance(number, float) and not math.isfinite(number)) or number < 0):
            raise ValidationError("progress." + key + " 应为非负有限数或空值。")
    if not isinstance(value["unit"], str) or value["unit"] not in UNITS:
        raise ValidationError("progress.unit 无效。")
    if value["unit"] == "second" and any(isinstance(value[key], float) and not value[key].is_integer() for key in ("current", "total")):
        raise ValidationError("second 进度使用整数秒。")
    text(value["label"], "progress.label", empty=True, nullable=True)
    return result


def activity_value(value):
    fields = {"schema", "mode", "durationBasis", "collectionTitle", "requestHash", "before", "after", "collectionUpdatedAt"}
    if isinstance(value, dict) and value.get('schema') == 'atlas-activity-record/v2':
        fields = fields | {'requestDomains'}
        domains_value(value.get('requestDomains'))
    if (not isinstance(value, dict) or set(value) != fields
            or value.get('schema') not in {'atlas-activity-record/v1', 'atlas-activity-record/v2'}):
        raise ValidationError("activity 元数据格式无效。")
    if not isinstance(value["mode"], str) or value["mode"] not in ACTIVITY_MODES:
        raise ValidationError("activity.mode 无效。")
    if value["durationBasis"] not in ("progress_delta", "manual", "unknown"):
        raise ValidationError("activity.durationBasis 无效。")
    text(value["collectionTitle"], "activity.collectionTitle")
    if not isinstance(value["requestHash"], str) or not re.fullmatch(r"[0-9a-f]{64}", value["requestHash"]):
        raise ValidationError("activity.requestHash 无效。")
    for name in ("before", "after"):
        state = value[name]
        if not isinstance(state, dict) or set(state) != set(ACTIVITY_STATE_FIELDS):
            raise ValidationError("activity." + name + " 状态无效。")
        progress_value(state["progress"])
        if not isinstance(state["status"], str) or state["status"] not in STATUS:
            raise ValidationError("activity 状态无效。")
        date_value(state["completed_at"], "activity.completed_at", nullable=True)
        if not isinstance(state["reviewed"], str) or state["reviewed"] not in COMPLETION:
            raise ValidationError("activity.reviewed 无效。")
    try:
        stamp = datetime.fromisoformat(text(value["collectionUpdatedAt"], "activity.collectionUpdatedAt").replace("Z", "+00:00"))
        if stamp.tzinfo is None or stamp.utcoffset().total_seconds() != 0:
            raise ValueError()
    except ValueError as exc:
        raise ValidationError("activity.collectionUpdatedAt 应为 UTC 时间。") from exc
    return deepcopy(value)


def validate_item(entity, item):
    fields = COLLECTION_FIELDS if entity == "collection" else JOURNAL_FIELDS
    required = fields - {'durationMinutes', 'collectionId', 'activity'} if entity == 'journal' else fields
    if not isinstance(item, dict) or required - set(item) or set(item) - fields:
        missing = required - set(item) if isinstance(item, dict) else required
        unknown = set(item) - fields if isinstance(item, dict) else set()
        raise ValidationError("条目字段不符；缺少：" + ", ".join(sorted(missing)) + "；未知：" + ", ".join(sorted(unknown)))
    result = deepcopy(item)
    result["id"] = uuid_value(item["id"])
    result["domains"] = domains_value(item["domains"])
    result["tags"] = tags_value(item["tags"], result["domains"])
    result["sourceRefs"] = string_list(item["sourceRefs"], "sourceRefs")
    result["links"] = links_value(item["links"])
    for field in ("created_at", "updated_at"):
        stamp = text(item[field], field)
        try:
            parsed = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
            if parsed.tzinfo is None or parsed.utcoffset().total_seconds() != 0:
                raise ValueError()
        except ValueError as exc:
            raise ValidationError(field + " 应为 UTC 时间。") from exc
    if entity == "collection":
        result["title"] = text(item["title"], "title").strip()
        result["kind"] = text(item["kind"], "kind").strip()
        if not isinstance(item["status"], str) or item["status"] not in STATUS:
            raise ValidationError("status 无效。")
        result["progress"] = progress_value(item["progress"])
        text(item["scope"], "scope", empty=True, nullable=True)
        date_value(item["completed_at"], "completed_at", nullable=True)
        for field in ("reviewed",):
            if not isinstance(item[field], str) or item[field] not in COMPLETION:
                raise ValidationError(field + " 无效。")
        if not isinstance(item["favourite"], bool):
            raise ValidationError("favourite 应为 true 或 false。")
        text(item["notes"], "notes", empty=True)
    else:
        date_value(item["date"], "date")
        text(item["title"], "title", empty=True, nullable=True)
        text(item["text"], "text")
        duration = item.get('durationMinutes')
        if duration is not None and (isinstance(duration, bool) or not isinstance(duration, (int, float)) or
                                     (isinstance(duration, float) and not math.isfinite(duration)) or duration < 0):
            raise ValidationError('durationMinutes 应为非负有限分钟数或空值。')
        if 'durationMinutes' in item:
            result['durationMinutes'] = duration
        if item.get('collectionId') is not None:
            result['collectionId'] = uuid_value(item['collectionId'])
        if item.get('activity') is not None:
            if not item.get('collectionId'):
                raise ValidationError('关联 activity 需要 collectionId。')
            result['activity'] = activity_value(item['activity'])
    return result


class Store:
    def __init__(self, root, data_dir=None):
        self.root = Path(root).expanduser().resolve()
        self.data_dir = Path(data_dir if data_dir is not None else os.environ.get("ATLAS_DATA_DIR") or self.root / "data").expanduser().resolve()
        self.path = self.data_dir / "atlas.json"

    @staticmethod
    def _entity(entity):
        if entity not in ENTITIES:
            raise ValidationError("entity 应为 collection 或 journal。")

    def _read(self):
        if not self.path.exists():
            return {"schema": "atlas/v2", "collection": [], "journal": []}, digest(b""), None
        raw = self.path.read_bytes()
        document = decode_json(raw)
        if not isinstance(document, dict) or set(document) != {"schema", *ENTITIES} or document.get("schema") not in {"atlas/v1", "atlas/v2"}:
            raise ValidationError("Atlas 数据 schema 无效，文件未被更改。")
        if any(not isinstance(document[entity], list) for entity in ENTITIES):
            raise ValidationError("collection 和 journal 应为列表。")
        legacy = document["schema"] == "atlas/v1"
        if legacy:
            document = {**document, "schema": "atlas/v2", **{entity: [legacy_taxonomy(item) for item in document[entity]] for entity in ENTITIES}}
        seen = set()
        for entity in ENTITIES:
            if not isinstance(document[entity], list):
                raise ValidationError(entity + " 应为列表。")
            for index, item in enumerate(document[entity]):
                cleaned = validate_item(entity, item)
                document[entity][index] = cleaned
                if cleaned["id"] in seen:
                    raise ValidationError("Atlas 数据存在重复 id。")
                seen.add(cleaned["id"])
        return document, digest(raw), raw

    def snapshot(self):
        data, revision, _ = self._read()
        return {"collection": data["collection"],
                "journal": [self._public('journal', item) for item in data['journal']], "revision": revision}

    @staticmethod
    def _public(entity, item):
        result = deepcopy(item)
        if entity == 'journal':
            result.setdefault('durationMinutes', None)
        return result

    def list(self, entity, q="", status="", kind="", tag="", favourite=None, domain=""):
        self._entity(entity)
        tags = selected_tags(tag)
        domains = selected_domains(domain)
        statuses = selected_values(status, "status")
        kinds = selected_values(kind, "kind")
        if not isinstance(q, str):
            raise ValidationError("q 应为文字。")
        if favourite is not None and not isinstance(favourite, bool):
            raise ValidationError("favourite 应为 true、false 或空值。")
        data, revision, _ = self._read()
        items = data[entity]
        if q:
            items = [item for item in items if search_matches(json.dumps(item, ensure_ascii=False), q)]
        for field, values in (("status", statuses), ("kind", kinds)):
            if values:
                items = [item for item in items if item.get(field) in values]
        if tags:
            items = [item for item in items if all(tag in item["tags"] for tag in tags)]
        if domains:
            items = [item for item in items if set(domains).intersection(item["domains"])]
        if favourite is not None:
            items = [item for item in items if item.get("favourite") is favourite]
        return {"items": [self._public(entity, item) for item in items], "revision": revision}

    def get(self, entity, item_id):
        self._entity(entity)
        data, revision, _ = self._read()
        for item in data[entity]:
            if item["id"] == item_id:
                return {"item": self._public(entity, item), "revision": revision}
        raise NotFound("条目不存在：" + str(item_id))

    def _mutate(self, revision, change, *, skip_unchanged=False):
        if not isinstance(revision, str) or not re.fullmatch(r"[0-9a-f]{64}", revision):
            raise ValidationError("写入需要有效的 revision，请先读取列表。")
        self.data_dir.mkdir(parents=True, exist_ok=True)
        with (self.data_dir / ".atlas.lock").open("a+b") as handle:
            lock_file(handle)
            data, current, old = self._read()
            if revision != current:
                raise Conflict("数据已被其他操作更改，请重新读取并对照。")
            before = deepcopy(data) if skip_unchanged else None
            result = change(data)
            if skip_unchanged and data == before:
                return {**result, "revision": current}
            raw = (json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
            if old is not None:
                backup_root = self.data_dir / "backups"
                backup_root.mkdir(exist_ok=True)
                backup = backup_root / (datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ") + "-" + uuid.uuid4().hex + ".json")
                with backup.open("xb") as output:
                    output.write(old)
                    output.flush()
                    os.fsync(output.fileno())
                self._fsync_directory(backup_root)
            descriptor, temporary = tempfile.mkstemp(prefix=".atlas-", suffix=".tmp", dir=self.data_dir)
            try:
                with os.fdopen(descriptor, "wb") as output:
                    output.write(raw)
                    output.flush()
                    os.fsync(output.fileno())
                if self.path.exists() and digest(self.path.read_bytes()) != current:
                    raise Conflict("保存前数据已变化，请重新读取。")
                if old is not None and not self.path.exists():
                    raise Conflict("保存前数据文件已移走，请重新读取。")
                os.replace(temporary, self.path)
                self._fsync_directory(self.data_dir)
            finally:
                if os.path.exists(temporary):
                    os.unlink(temporary)
            return {**result, "revision": digest(raw)}

    @staticmethod
    def _fsync_directory(path):
        fsync_directory(path)

    @staticmethod
    def _prepare_create(entity, item, *, require_id=False):
        Store._entity(entity)
        if not isinstance(item, dict):
            raise ValidationError("条目应为 JSON 对象。")
        if any(not isinstance(key, str) for key in item):
            raise ValidationError("条目字段名应为文字。")
        item = input_taxonomy(item)
        allowed = (COLLECTION_FIELDS if entity == "collection" else JOURNAL_FIELDS) - {"created_at", "updated_at", "activity"}
        if set(item) - allowed:
            raise ValidationError("未知或系统字段：" + ", ".join(sorted(set(item) - allowed)))
        if require_id and "id" not in item:
            raise ValidationError("批量导入的每项需要稳定 UUID id，以便重复导入时跳过。")
        timestamp = now()
        common = {"id": str(uuid.uuid4()), "tags": [], "links": [], "sourceRefs": [], "created_at": timestamp, "updated_at": timestamp}
        if entity == "collection":
            defaults = {"kind": "其他", "status": "wishlist", "progress": {"current": None, "total": None, "unit": "custom", "label": None}, "scope": None, "completed_at": None, "reviewed": "unknown", "favourite": False, "notes": ""}
        else:
            defaults = {"title": "", "durationMinutes": None}
        merged = {**defaults, **common, **deepcopy(item)}
        if entity == "collection" and isinstance(item.get("progress"), dict):
            merged["progress"] = {**defaults["progress"], **item["progress"]}
        return validate_item(entity, merged)

    def add(self, entity, item, revision, request_id=None):
        self._entity(entity)
        if request_id is not None:
            raise ValidationError("request_id 暂不支持；可显式提供稳定 UUID 并检查 revision。")
        # Prepare inside the mutation too so persisted timestamps describe the
        # actual write, not a preview or an earlier wait for the file lock.
        self._prepare_create(entity, item)

        def change(data):
            cleaned = self._prepare_create(entity, item)
            if any(existing["id"] == cleaned["id"] for name in ENTITIES for existing in data[name]):
                raise ValidationError("条目 id 已存在。")
            if entity == 'journal' and cleaned.get('collectionId'):
                self._collection(data, cleaned['collectionId'])
            data[entity].append(cleaned)
            return {"item": cleaned}

        return self._mutate(revision, change)

    @staticmethod
    def _import_document(document, entity=None):
        if not isinstance(document, dict) or set(document) != {"schema", "entity", "items"}:
            raise ValidationError("导入文件只包含 schema、entity、items。")
        if document.get("schema") not in {"atlas-import/v1", "atlas-import/v2"}:
            raise ValidationError("导入 schema 应为 atlas-import/v2（兼容 v1）。")
        selected = document.get("entity")
        Store._entity(selected)
        if entity is not None:
            Store._entity(entity)
            if selected != entity:
                raise ValidationError("导入类型与当前页面不符。")
        if not isinstance(document["items"], list) or not 1 <= len(document["items"]) <= 500:
            raise ValidationError("每次导入需要 1–500 条记录。")
        try:
            raw = json.dumps(document, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
        except (TypeError, ValueError, UnicodeError) as exc:
            raise ValidationError("导入内容应为有效 JSON。") from exc
        if len(raw) > 1_000_000:
            raise ValidationError("导入内容不能超过 1000000 字节。")
        return selected

    @staticmethod
    def _preview_import(document, data, revision):
        entity = document["entity"]
        existing = {uuid_value(item["id"]) for name in ENTITIES for item in data[name]}
        rows, ids = [], {}
        for index, item in enumerate(document["items"], 1):
            row = {"index": index, "status": "new", "item": deepcopy(item), "errors": []}
            try:
                if isinstance(item, dict) and {'collectionId', 'activity'} & set(item):
                    raise ValidationError('批量导入只新增独立条目，关联活动请使用 record_activity。')
                cleaned = Store._prepare_create(entity, item, require_id=True)
                row["item"] = {key: value for key, value in cleaned.items() if key not in {"created_at", "updated_at"}}
                ids.setdefault(cleaned["id"], []).append(row)
                if cleaned["id"] in existing:
                    row["status"] = "duplicate"
            except ValidationError as exc:
                row["status"], row["errors"] = "error", [str(exc)]
            rows.append(row)
        for repeated in ids.values():
            if len(repeated) > 1:
                for row in repeated:
                    row["status"] = "error"
                    row["errors"].append("同一导入文件内 id 重复。")
        counts = {status: sum(row["status"] == status for row in rows) for status in ("new", "duplicate", "error")}
        return {"schema": "atlas-import-preview/v2", "entity": entity, "revision": revision,
                "canImport": counts["error"] == 0 and counts["new"] > 0, "items": rows, "counts": counts}

    def preview_import(self, document, entity=None):
        self._import_document(document, entity)
        data, revision, _ = self._read()
        return self._preview_import(document, data, revision)

    def import_batch(self, document, revision, entity=None):
        selected = self._import_document(document, entity)
        # Invalid rows must not even initialise an empty data directory. The
        # same validation is repeated under the lock against the current file.
        preview = self.preview_import(document, entity)
        if preview["counts"]["error"]:
            details = [f"第 {row['index']} 条：" + "；".join(row["errors"])
                       for row in preview["items"] if row["status"] == "error"]
            raise ValidationError("导入未写入任何记录。" + "\n".join(details))

        def change(data):
            checked = self._preview_import(document, data, revision)
            if checked["counts"]["error"]:
                raise ValidationError("导入校验失败，未写入任何记录。")
            imported, skipped = [], []
            for row in checked["items"]:
                if row["status"] == "duplicate":
                    skipped.append({"index": row["index"], "id": row["item"]["id"]})
                    continue
                cleaned = self._prepare_create(selected, row["item"], require_id=True)
                data[selected].append(cleaned)
                imported.append(self._public(selected, cleaned))
            return {"entity": selected, "imported": imported, "skipped": skipped,
                    "counts": {"imported": len(imported), "skipped": len(skipped)}}

        return self._mutate(revision, change, skip_unchanged=True)

    @staticmethod
    def _collection(data, identifier):
        for item in data['collection']:
            if item['id'] == identifier:
                return item
        raise NotFound('关联清单不存在：' + str(identifier))

    @staticmethod
    def _activity_state(item):
        return {field: deepcopy(item[field]) for field in ACTIVITY_STATE_FIELDS}

    @staticmethod
    def _activity_request(document):
        required = {'schema', 'id', 'collectionId', 'date', 'mode', 'text'}
        optional = {'title', 'domain', 'domains', 'tags', 'links', 'sourceRefs', 'durationMinutes', 'progressTo'}
        if not isinstance(document, dict) or required - set(document) or set(document) - required - optional:
            raise ValidationError('活动请求需要 schema、id、collectionId、date、mode、text，不能包含未知字段。')
        if document['schema'] not in {'atlas-activity/v1', 'atlas-activity/v2'}:
            raise ValidationError('活动 schema 应为 atlas-activity/v2（兼容 v1）。')
        mode = document['mode']
        if not isinstance(mode, str) or mode not in ACTIVITY_MODES:
            raise ValidationError('活动 mode 应为 time、progress、complete 或 review。')
        if mode == 'progress':
            target = document.get('progressTo')
            try:
                valid_target = not isinstance(target, bool) and isinstance(target, (int, float)) and math.isfinite(target) and target >= 0
            except OverflowError:
                valid_target = False
            if not valid_target:
                raise ValidationError('progress 模式需要有效的非负 progressTo。')
        elif 'progressTo' in document:
            raise ValidationError('只有 progress 模式可包含 progressTo。')
        try:
            if len(json.dumps(document, ensure_ascii=False, allow_nan=False).encode('utf-8')) > 1_000_000:
                raise ValidationError('活动请求不能超过 1 MB。')
        except (TypeError, ValueError, UnicodeError) as exc:
            raise ValidationError('活动请求应为有效 JSON。') from exc
        values = {key: deepcopy(document[key]) for key in required | optional if key in document and key not in {'schema', 'mode', 'progressTo'}}
        values['collectionId'] = uuid_value(values['collectionId'])
        cleaned = Store._prepare_create('journal', values, require_id=True)
        supplied_duration = 'durationMinutes' in document
        canonical = {key: value for key, value in cleaned.items() if key not in {'created_at', 'updated_at'}}
        canonical.update(mode=mode, durationProvided=supplied_duration)
        if mode == 'progress':
            canonical['progressTo'] = document['progressTo']
        request_hash = digest(json.dumps(canonical, sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8'))
        return cleaned, mode, document.get('progressTo'), supplied_duration, request_hash

    @staticmethod
    def _legacy_activity_hash(document):
        """Reproduce a v1 receipt exactly; taxonomy migration never edits receipts."""
        if not isinstance(document, dict) or document.get('schema') != 'atlas-activity/v1' or 'domains' in document:
            return None
        probe = {key: deepcopy(value) for key, value in document.items() if key not in {'domain', 'tags'}}
        cleaned, mode, target, supplied, _ = Store._activity_request({**probe, 'domains': ['general'], 'tags': []})
        canonical = {key: value for key, value in cleaned.items() if key not in {'created_at', 'updated_at', 'domains'}}
        canonical['domain'] = text(document.get('domain', 'general'), 'domain').strip()
        canonical['tags'] = string_list(document.get('tags', []), 'tags')
        canonical.update(mode=mode, durationProvided=supplied)
        if mode == 'progress':
            canonical['progressTo'] = target
        return digest(json.dumps(canonical, sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8'))

    def record_activity(self, document, revision):
        legacy_hash = self._legacy_activity_hash(document)
        # Validate structure before acquiring a write lock. Missing domains can
        # only inherit from the target inside the same transaction.
        probe = deepcopy(document)
        if isinstance(probe, dict):
            if 'domain' not in probe and 'domains' not in probe:
                probe['domains'] = ['general']
            if legacy_hash is not None:
                probe['tags'] = []
        probe_values, _, _, _, _ = self._activity_request(probe)

        def change(data):
            collection = self._collection(data, probe_values['collectionId'])
            previous = next(((entity, row) for entity in ENTITIES for row in data[entity]
                             if row['id'] == probe_values['id']), None)
            if previous is not None and legacy_hash is not None:
                entity, row = previous
                if (entity == 'journal' and row.get('collectionId') == collection['id']
                        and (row.get('activity') or {}).get('requestHash') == legacy_hash):
                    return {'journal': self._public('journal', row), 'collection': deepcopy(collection), 'replayed': True}
            request = deepcopy(document)
            if 'domain' not in request and 'domains' not in request:
                # A replay of a newly recorded inherited activity keeps its
                # original domains even if the collection was retagged later.
                inherited = ((previous[1].get('activity') or {}).get('requestDomains', previous[1]['domains'])
                             if previous is not None and previous[0] == 'journal' else collection['domains'])
                request['domains'] = inherited
            values, mode, target, supplied_duration, request_hash = self._activity_request(request)
            if previous is not None:
                entity, row = previous
                if (entity == 'journal' and row.get('collectionId') == values['collectionId']
                        and (row.get('activity') or {}).get('requestHash') == request_hash):
                    return {'journal': self._public('journal', row), 'collection': deepcopy(collection), 'replayed': True}
                raise ValidationError('活动 id 已存在且请求不同，请保留原 ID 核对，不覆盖旧记录。')
            before = self._activity_state(collection)
            updated = deepcopy(collection)
            duration = values['durationMinutes']
            basis = 'manual' if supplied_duration and duration is not None else 'unknown'
            if mode == 'progress':
                if collection['status'] in {'completed', 'dropped'}:
                    raise ValidationError('已完成或已放下的清单不能直接推进，请先明确调整状态。')
                progress = updated['progress']
                current = progress['current']
                if current is None:
                    raise ValidationError('请先设置已知的当前进度作为起点，不补推过去用时。')
                candidate = progress_value({**progress, 'current': target})
                if target <= current:
                    raise ValidationError('新进度必须大于当前进度；校正或回退请单独修改清单，不生成负用时。')
                if progress['total'] is not None and target > progress['total']:
                    raise ValidationError('新进度不能超过清单总量。')
                updated['progress'] = candidate
                updated['status'] = 'in_progress'
                if not supplied_duration and progress['unit'] in {'second', 'minute'}:
                    duration = (target - current) / (60 if progress['unit'] == 'second' else 1)
                    basis = 'progress_delta'
            elif mode == 'complete':
                updated['status'], updated['completed_at'] = 'completed', values['date']
            elif mode == 'review':
                updated['reviewed'] = 'yes'
            after = self._activity_state(updated)
            if after != before:
                updated['updated_at'] = now()
            cleaned_collection = validate_item('collection', updated)
            item_values = {key: value for key, value in values.items() if key not in {'created_at', 'updated_at'}}
            item_values['durationMinutes'] = duration
            journal = self._prepare_create('journal', item_values, require_id=True)
            journal['activity'] = {'schema': 'atlas-activity-record/v2', 'mode': mode, 'durationBasis': basis,
                                   'requestDomains': deepcopy(values['domains']),
                                   'collectionTitle': collection['title'], 'requestHash': request_hash,
                                   'before': before, 'after': after, 'collectionUpdatedAt': updated['updated_at']}
            journal = validate_item('journal', journal)
            index = next(index for index, item in enumerate(data['collection']) if item['id'] == updated['id'])
            data['collection'][index] = cleaned_collection
            data['journal'].append(journal)
            return {'journal': self._public('journal', journal), 'collection': deepcopy(cleaned_collection), 'replayed': False}

        return self._mutate(revision, change, skip_unchanged=True)

    def collection_activities(self, collection_id):
        identifier = uuid_value(collection_id)
        data, revision, _ = self._read()
        self._collection(data, identifier)
        items = [self._public('journal', item) for item in data['journal'] if item.get('collectionId') == identifier]
        items.sort(key=lambda item: (item['date'], item['created_at']), reverse=True)
        return {'items': items, 'revision': revision}

    def undo_activity(self, journal_id, revision):
        identifier = uuid_value(journal_id)

        def change(data):
            journal = next((item for item in data['journal'] if item['id'] == identifier), None)
            if journal is None:
                raise NotFound('活动日记不存在：' + identifier)
            activity = journal.get('activity')
            if not activity or not journal.get('collectionId'):
                raise ValidationError('这条日记不是可撤销的关联活动。')
            collection = self._collection(data, journal['collectionId'])
            later = any(item.get('collectionId') == collection['id'] and item['created_at'] > journal['created_at']
                        for item in data['journal'] if item['id'] != identifier)
            if (later or collection['updated_at'] != activity['collectionUpdatedAt']
                    or self._activity_state(collection) != activity['after']):
                raise Conflict('清单已有后续修改或活动，不能自动撤销；请核对后单独校正。')
            restored = deepcopy(collection)
            if activity['before'] != activity['after']:
                restored.update(deepcopy(activity['before']))
                restored['updated_at'] = now()
                restored = validate_item('collection', restored)
                index = next(index for index, item in enumerate(data['collection']) if item['id'] == restored['id'])
                data['collection'][index] = restored
            data['journal'] = [item for item in data['journal'] if item['id'] != identifier]
            return {'deleted': identifier, 'collection': deepcopy(restored)}

        return self._mutate(revision, change)

    create = add

    def update(self, entity, item_id, changes, revision):
        self._entity(entity)
        if not isinstance(changes, dict):
            raise ValidationError("修改应为 JSON 对象。")
        changes = input_taxonomy(changes, required=False)
        allowed = (COLLECTION_FIELDS if entity == "collection" else JOURNAL_FIELDS) - {"id", "created_at", "updated_at", "activity"}
        if set(changes) - allowed:
            raise ValidationError("未知或不可修改字段：" + ", ".join(sorted(set(changes) - allowed)))

        def change(data):
            for index, previous in enumerate(data[entity]):
                if previous["id"] == item_id:
                    if entity == 'journal' and 'collectionId' in changes:
                        target = uuid_value(changes['collectionId']) if changes['collectionId'] is not None else None
                        if previous.get('activity') and target != previous.get('collectionId'):
                            raise ValidationError('活动记录的关联清单不能更换，请另建活动或撤销后重录。')
                        if target:
                            self._collection(data, target)
                    merged = {**previous, **deepcopy(changes), "updated_at": now()}
                    if entity == "collection" and isinstance(changes.get("progress"), dict):
                        merged["progress"] = {**previous["progress"], **changes["progress"]}
                    cleaned = validate_item(entity, merged)
                    data[entity][index] = cleaned
                    return {"item": cleaned}
            raise NotFound("条目不存在：" + str(item_id))

        return self._mutate(revision, change)

    def delete(self, entity, item_id, revision):
        self._entity(entity)

        def change(data):
            for index, item in enumerate(data[entity]):
                if item["id"] == item_id:
                    data[entity].pop(index)
                    return {"deleted": item_id}
            raise NotFound("条目不存在：" + str(item_id))

        return self._mutate(revision, change)
