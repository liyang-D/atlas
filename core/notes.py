"""Independent Markdown content, shared tag vocabulary and optional sidecar references."""
from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from .platform_io import lock_file, fsync_directory
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import uuid

import yaml

from .search import matches as search_matches
from .store import Conflict, NotFound, Store, ValidationError, decode_json, digest, now, selected_tags, string_list, uuid_value

from .taxonomy import input_taxonomy, legacy_taxonomy, selected_domains, tags_value

SCHEMA = "atlas-notes/v2"
MAX_CONTENT = 100_000
# Export adds system metadata on top of a full-size Markdown body.
MAX_MARKDOWN_SOURCE = MAX_CONTENT + 100_000
MAX_IMPORT_BYTES = 1_000_000
MAX_IMPORT_FILES = 50
FIELDS = {"id", "title", "content", "domains", "tags", "updated_at"}
EDITABLE = {"title", "content", "domains", "tags"}
FRONTMATTER_FIELDS = {"id", "title", "domains", "domain", "tags", "updated_at"}


class NoteLoader(yaml.SafeLoader):
    pass


def _mapping(loader, node, deep=False):
    result = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)
        if not isinstance(key, str) or key in result:
            raise ValidationError("Markdown 表头字段必须是唯一的文字。")
        result[key] = loader.construct_object(value_node, deep=deep)
    return result


NoteLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _mapping)


def _text(value, field, maximum):
    if not isinstance(value, str) or len(value) > maximum or "\x00" in value:
        raise ValidationError(field + " 应为有效文字，且不能超过 " + str(maximum) + " 字。")
    try:
        value.encode("utf-8")
    except UnicodeError as exc:
        raise ValidationError(field + " 含有无效 Unicode 字符。") from exc
    return value


def _tags(value):
    result = string_list(value, "tags")
    if len(result) > 100 or any(len(tag) > 200 for tag in result):
        raise ValidationError("标签数量或长度超过限制。")
    for tag in result:
        _text(tag, "tags", 200)
    return result


def _editable(values):
    values = input_taxonomy(values)
    title = _text(values.get("title", ""), "title", 500).strip()
    content = _text(values.get("content", ""), "content", MAX_CONTENT)
    if not title and not content.strip():
        raise ValidationError("请填写便签标题或内容。")
    return {"title": title, "content": content, "domains": values["domains"], "tags": tags_value(_tags(values.get("tags", [])), values["domains"])}


def _validate_stored(item):
    if not isinstance(item, dict) or set(item) != FIELDS:
        raise ValidationError("便签字段无效，原文件未被更改。")
    if uuid_value(item["id"]) != item["id"]:
        raise ValidationError("便签 ID 应为标准小写 UUID。")
    clean = _editable(item)
    if clean != {field: item[field] for field in EDITABLE}:
        raise ValidationError("便签字段格式无效，原文件未被更改。")
    stamp = item["updated_at"]
    try:
        parsed = datetime.fromisoformat(stamp.replace("Z", "+00:00")) if isinstance(stamp, str) else None
        if parsed is None or parsed.tzinfo is None or parsed.utcoffset().total_seconds() != 0:
            raise ValueError()
    except (ValueError, OverflowError) as exc:
        raise ValidationError("便签编辑时间无效，原文件未被更改。") from exc


def _frontmatter(source):
    """Return parsed frontmatter and untouched Markdown body, or no frontmatter."""
    lines = source.splitlines(keepends=True)
    if not lines or lines[0].strip() != "---":
        return {}, source, False
    closing = next((index for index in range(1, len(lines)) if lines[index].strip() in {"---", "..."}), None)
    if closing is None:
        return {}, source, False
    raw = "".join(lines[1:closing])
    try:
        if any(isinstance(token, (yaml.tokens.AliasToken, yaml.tokens.AnchorToken)) for token in yaml.scan(raw)):
            raise ValidationError("Markdown 表头不支持 YAML 锚点或别名。")
        values = yaml.load(raw, Loader=NoteLoader)
        if values is None:
            values = {}
    except (yaml.YAMLError, RecursionError) as exc:
        raise ValidationError("无法读取 Markdown 表头。") from exc
    if not isinstance(values, dict):
        raise ValidationError("Markdown 表头应为字段对象。")
    return values, "".join(lines[closing + 1:]), True


def markdown_item(file, default_domains=None):
    if not isinstance(file, dict) or set(file) != {"name", "text"}:
        raise ValidationError("每个 Markdown 文件使用 name、text 字段。")
    name = _text(file["name"], "name", 1000)
    if not name or "\n" in name or "\r" in name:
        raise ValidationError("Markdown 文件名无效。")
    if Path(name.replace("\\", "/")).suffix.lower() not in {".md", ".markdown", ".txt"}:
        raise ValidationError("便签上传支持 .md、.markdown 或 .txt。")
    source = _text(file["text"], "text", MAX_MARKDOWN_SOURCE)
    metadata, body, has_header = _frontmatter(source)
    title = metadata.get("title")
    if title is None:
        heading = re.search(r"(?m)^#{1}\s+(.+?)(?:\s+#+)?\s*$", body)
        title = heading[1].strip() if heading else Path(name.replace("\\", "/")).stem
    if "id" in metadata:
        identifier = uuid_value(metadata["id"])
    else:
        identifier = str(uuid.uuid4())
    tags = metadata.get("tags", [])
    if isinstance(tags, str):
        tags = [tag.strip() for tag in re.split(r"[,，]", tags) if tag.strip()]
    # Keep unknown frontmatter as Markdown rather than silently dropping it.
    unknown = {key: value for key, value in metadata.items() if key not in FRONTMATTER_FIELDS}
    if has_header and unknown:
        body = "---\n" + yaml.safe_dump(unknown, allow_unicode=True, sort_keys=False).rstrip() + "\n---\n" + body
    if "domains" in metadata and "domain" in metadata:
        raise ValidationError('请只使用 domains，不同时提交 domain。')
    domain_values = ({"domains": metadata["domains"]} if "domains" in metadata else {"domain": metadata["domain"]} if "domain" in metadata else {"domains": default_domains} if default_domains is not None else {})
    values = _editable({"title": title, "content": body, "tags": tags, **domain_values})
    return {"id": identifier, **values}


class NotesStore:
    """Separate optimistic-revision store; no journal/source/activity projection."""

    def __init__(self, root, data_dir=None):
        self.root = Path(root).expanduser().resolve()
        self.data_dir = Path(data_dir if data_dir is not None else os.environ.get("ATLAS_DATA_DIR") or self.root / "data").expanduser().resolve()
        self.path = self.data_dir / "notes.json"

    def _read(self):
        if self.path.is_symlink():
            raise ValidationError("便签数据文件不能是链接。")
        if not self.path.exists():
            return {"schema": SCHEMA, "items": []}, digest(b""), None
        raw = self.path.read_bytes()
        document = decode_json(raw)
        if (not isinstance(document, dict) or set(document) != {"schema", "items"}
                or document.get("schema") not in {SCHEMA, "atlas-notes/v1"} or not isinstance(document.get("items"), list)):
            raise ValidationError("便签数据 schema 无效，原文件未被更改。")
        if document["schema"] == "atlas-notes/v1":
            document = {"schema": SCHEMA, "items": [legacy_taxonomy(item) for item in document["items"]]}
        seen = set()
        for item in document["items"]:
            _validate_stored(item)
            if item["id"] in seen:
                raise ValidationError("便签 ID 重复，原文件未被更改。")
            seen.add(item["id"])
        return document, digest(raw), raw

    def list(self, q="", tags=None, order="desc", domains=None, **kwargs):
        # 'tag' is an optional compatibility spelling for the shared HTTP filters.
        if set(kwargs) - {"tag"}:
            raise ValidationError("便签筛选字段无效。")
        if tags is not None and "tag" in kwargs:
            raise ValidationError("请只使用 tags 或 tag。")
        tags = selected_tags(tags if tags is not None else kwargs.get("tag", []))
        domains = selected_domains(domains or [])
        q = _text(q, "q", 2000).casefold().strip()
        if order not in {"asc", "desc"}:
            raise ValidationError("便签时间顺序使用 asc 或 desc。")
        document, revision, _ = self._read()
        items = [item for item in document["items"]
                 if (not q or search_matches(item["title"] + "\n" + item["content"] + "\n" + "\n".join(item["tags"] + item["domains"]), q))
                 and all(tag in item["tags"] for tag in tags)
                 and (not domains or set(domains).intersection(item["domains"]))]
        items.sort(key=lambda item: (datetime.fromisoformat(item["updated_at"].replace("Z", "+00:00")), item["id"]), reverse=order == "desc")
        return {"items": deepcopy(items), "revision": revision}

    def get(self, identifier):
        identifier = uuid_value(identifier)
        document, revision, _ = self._read()
        item = next((item for item in document["items"] if item["id"] == identifier), None)
        if item is None:
            raise NotFound("便签不存在：" + identifier)
        return {"item": deepcopy(item), "revision": revision}

    def _write(self, revision, mutation):
        if not isinstance(revision, str) or not re.fullmatch(r"[0-9a-f]{64}", revision):
            raise ValidationError("写入需要有效的 revision，请先读取便签。")
        self.data_dir.mkdir(parents=True, exist_ok=True)
        descriptor = os.open(str(self.data_dir / ".notes.lock"), os.O_CREAT | os.O_RDWR | getattr(os, "O_NOFOLLOW", 0), 0o600)
        with os.fdopen(descriptor, "a+b") as handle:
            if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
                raise ValidationError("便签锁文件无效。")
            lock_file(handle)
            document, current, old = self._read()
            if revision != current:
                raise Conflict("便签已被其他操作更改，请重新读取并对照。")
            result, changed = mutation(document)
            if not changed:
                return {**deepcopy(result), "revision": current}
            raw = (json.dumps(document, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
            if old is not None:
                folder = self.data_dir / "backups" / "notes"
                folder.mkdir(parents=True, exist_ok=True)
                backup = folder / (datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ") + "-" + uuid.uuid4().hex + ".json")
                with backup.open("xb") as output:
                    output.write(old)
                    output.flush()
                    os.fsync(output.fileno())
                Store._fsync_directory(folder)
            descriptor, temporary = tempfile.mkstemp(prefix=".notes-", suffix=".tmp", dir=self.data_dir)
            try:
                with os.fdopen(descriptor, "wb") as output:
                    output.write(raw)
                    output.flush()
                    os.fsync(output.fileno())
                if old is None:
                    if self.path.exists():
                        raise Conflict("保存前便签文件已出现，请重新读取。")
                elif not self.path.exists() or digest(self.path.read_bytes()) != current:
                    raise Conflict("保存前便签文件已变化，请重新读取。")
                os.replace(temporary, self.path)
                Store._fsync_directory(self.data_dir)
            finally:
                if os.path.exists(temporary):
                    os.unlink(temporary)
            return {**deepcopy(result), "revision": digest(raw)}

    def add(self, item, revision):
        if isinstance(item, dict):
            item = input_taxonomy(item)
        if not isinstance(item, dict) or set(item) - (EDITABLE | {"id"}):
            raise ValidationError("便签新增只支持 id、title、content、tags。")
        values = _editable(item)
        identifier = uuid_value(item["id"]) if "id" in item else str(uuid.uuid4())

        def mutation(document):
            if any(entry["id"] == identifier for entry in document["items"]):
                raise Conflict("此便签 ID 已存在，未覆盖已有内容。")
            result = {"id": identifier, **values, "updated_at": now()}
            document["items"].append(result)
            return {"item": result}, True
        return self._write(revision, mutation)

    def update(self, identifier, changes, revision):
        identifier = uuid_value(identifier)
        if isinstance(changes, dict):
            changes = input_taxonomy(changes, required=False)
        if not isinstance(changes, dict) or set(changes) - EDITABLE:
            raise ValidationError("便签修改只支持 title、content、tags。")

        def mutation(document):
            item = next((entry for entry in document["items"] if entry["id"] == identifier), None)
            if item is None:
                raise NotFound("便签不存在：" + identifier)
            proposed = _editable({**item, **changes})
            if proposed == {field: item[field] for field in EDITABLE}:
                return {"item": item}, False
            item.update(proposed, updated_at=now())
            return {"item": item}, True
        return self._write(revision, mutation)

    def delete(self, identifier, revision):
        identifier = uuid_value(identifier)

        def mutation(document):
            before = len(document["items"])
            document["items"] = [item for item in document["items"] if item["id"] != identifier]
            if len(document["items"]) == before:
                raise NotFound("便签不存在：" + identifier)
            return {"deleted": identifier}, True
        return self._write(revision, mutation)

    def import_markdown(self, files, revision, domains=None):
        if not isinstance(files, list) or not files or len(files) > MAX_IMPORT_FILES:
            raise ValidationError("每次上传 1 至 50 个 Markdown 文件。")
        try:
            size = sum(len(file.get("text", "").encode("utf-8")) for file in files if isinstance(file, dict))
        except (AttributeError, UnicodeError) as exc:
            raise ValidationError("Markdown 文件应为有效 UTF-8 文字。") from exc
        if size > MAX_IMPORT_BYTES:
            raise ValidationError("每批 Markdown 总大小不能超过 1 MB。")
        incoming = [markdown_item(file, domains) for file in files]
        ids = [item["id"] for item in incoming]
        if len(set(ids)) != len(ids):
            raise ValidationError("同批 Markdown 的便签 ID 重复。")

        def mutation(document):
            known = {item["id"] for item in document["items"]}
            signatures = {(item["title"], item["content"], tuple(item["tags"]), tuple(item["domains"])): item["id"] for item in document["items"]}
            added, skipped = [], []
            stamp = now()
            for item, file in zip(incoming, files):
                signature = (item["title"], item["content"], tuple(item["tags"]), tuple(item["domains"]))
                if item["id"] in known or signature in signatures:
                    skipped.append({"name": file["name"], "id": item["id"] if item["id"] in known else signatures[signature], "reason": "已存在"})
                    continue
                saved = {**item, "updated_at": stamp}
                document["items"].append(saved)
                added.append(saved)
                known.add(saved["id"])
                signatures[signature] = saved["id"]
            return {"items": added, "imported": len(added), "skipped": skipped}, bool(added)
        return self._write(revision, mutation)

    def export_markdown(self, identifier):
        result = self.get(identifier)
        item = result["item"]
        try:
            metadata, body, has_header = _frontmatter(item["content"])
        except ValidationError:
            metadata, body, has_header = {}, item["content"], False
        # A user may type a literal metadata-looking example into content.
        # Only headers kept by the importer (unknown keys only) are mergeable.
        if FRONTMATTER_FIELDS.intersection(metadata):
            metadata, body, has_header = {}, item["content"], False
        metadata.update({field: item[field] for field in ("id", "title", "domains", "tags", "updated_at")})
        markdown = "---\n" + yaml.safe_dump(metadata, allow_unicode=True, sort_keys=False).rstrip() + "\n---\n" + (body if has_header else item["content"])
        return {**result, "markdown": markdown}
