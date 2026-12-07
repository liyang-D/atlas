#!/usr/bin/env python3
"""Short-lived JSON CLI; it never starts the Atlas web server."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

from core.store import Conflict, NotFound, Store, ValidationError, decode_json


class JSONParser(argparse.ArgumentParser):
    def error(self, message):
        raise ValidationError(message)

    def print_help(self, file=None):
        print(json.dumps({"help": self.format_help()}, ensure_ascii=False), file=file or sys.stdout)


def parser():
    root = JSONParser(description="Atlas JSON CLI")
    root.add_argument("--data-dir", help="Override the data directory (also ATLAS_DATA_DIR)")
    root.add_argument("--entity", choices=["collection", "journal", "note"], help="Entity; imports otherwise use document.entity")
    root.add_argument("--config", help="Source configuration path")
    commands = root.add_subparsers(dest="command", required=True, parser_class=JSONParser)
    commands.add_parser("taxonomy")
    listing = commands.add_parser("list")
    listing.add_argument("--query", "-q", default="")
    listing.add_argument("--order", choices=["asc", "desc"], default="desc", help="Note edited-time order")
    listing.add_argument("--status", action="append", default=[], help="Repeat to match any selected status")
    listing.add_argument("--kind", action="append", default=[], help="Repeat to match any selected category")
    listing.add_argument("--tag", action="append", default=[], help="Repeat to require all selected tags")
    listing.add_argument("--favourite", choices=["true", "false"])
    listing.add_argument("--domain", action="append", default=[], help="Repeat to match any selected domain")
    listing.add_argument("--date-from", default="", help="Inclusive journal start date (YYYY-MM-DD)")
    listing.add_argument("--date-to", default="", help="Inclusive journal end date (YYYY-MM-DD)")
    listing.add_argument("--include-sources", action="store_true", help="Include read-only external journal activities")
    get = commands.add_parser("get")
    get.add_argument("--id", required=True)
    get.add_argument("--include-sources", action="store_true")
    source_list = commands.add_parser("sources")
    source_list.add_argument("--tag", action="append", default=[], help="Repeat to require all selected tags")
    source_list.add_argument("--query", "-q", default="")
    source_list.add_argument("--domain", action="append", default=[], help="Repeat to match any selected domain")
    for name in ('import-preview', 'import'):
        batch = commands.add_parser(name)
        batch.add_argument('--file', default='-', help='atlas-import/v2 JSON file, or - for stdin')
        if name == 'import':
            batch.add_argument('--revision', required=True)
    activity = commands.add_parser('record-activity')
    activity.add_argument('--file', default='-', help='atlas-activity/v2 JSON file, or - for stdin')
    activity.add_argument('--revision', required=True)
    undo = commands.add_parser('undo-activity')
    undo.add_argument('--id', required=True)
    undo.add_argument('--revision', required=True)
    history = commands.add_parser('collection-activities')
    history.add_argument('--id', required=True)
    for name in ('review-summary', 'review-get', 'review-save'):
        review = commands.add_parser(name)
        review.add_argument('--period', choices=['day', 'week', 'month'], default='week')
        review.add_argument('--anchor', help='Any date within the period (YYYY-MM-DD)')
        if name == 'review-save':
            review.add_argument('--revision', required=True)
            review.add_argument('--file', default='-', help='UTF-8 reflection text, or - for stdin')
    notes_import = commands.add_parser("notes-import")
    notes_import.add_argument("--file", action="append", required=True, help="UTF-8 Markdown file; repeat for a batch")
    notes_import.add_argument("--revision", required=True)
    notes_import.add_argument("--domain", action="append", default=[], help="Default domains for Markdown without domains frontmatter")
    note_export = commands.add_parser("note-export")
    note_export.add_argument("--id", required=True)
    for command in ("add", "update", "delete"):
        sub = commands.add_parser(command)
        sub.add_argument("--revision", required=True)
        if command != "add":
            sub.add_argument("--id", required=True)
        if command != "delete":
            sub.add_argument("--file", default="-", help="JSON file, or - for stdin (default)")
    for name in ('references', 'link-note', 'unlink-note'):
        reference = commands.add_parser(name)
        reference.add_argument('--journal-id', required=name != 'references')
        reference.add_argument('--note-id', required=name != 'references')
        if name != 'references':
            reference.add_argument('--revision', required=True)
    return root


def main(argv=None):
    # JSON is a UTF-8 interface even when a Windows console or a pipe starts
    # with an ANSI code page. Do not let the host locale change its wire format.
    for stream in (sys.stdout, sys.stderr):
        if callable(getattr(stream, 'reconfigure', None)):
            stream.reconfigure(encoding='utf-8')
    try:
        args = parser().parse_args(argv)
        store = Store(Path(__file__).resolve().parent, data_dir=args.data_dir)
        entity = args.entity or 'collection'
        if args.command == 'taxonomy':
            from core.notes import NotesStore
            from core.taxonomy import catalogue
            snapshot = store.snapshot()
            own_notes = NotesStore(store.root, data_dir=args.data_dir).list()['items']
            result = catalogue(snapshot['collection'] + snapshot['journal'] + own_notes,
                               (item['kind'] for item in snapshot['collection']))
        elif args.command in {'references', 'link-note', 'unlink-note'}:
            from core.references import ReferencesStore
            references = ReferencesStore(Path(__file__).resolve().parent, data_dir=args.data_dir, config_path=args.config)
            if args.command == 'references':
                result = references.list(journal_id=args.journal_id, note_id=args.note_id)
            elif args.command == 'link-note':
                result = references.link(args.journal_id, args.note_id, args.revision)
            else:
                result = references.unlink(args.journal_id, args.note_id, args.revision)
        elif args.command in {"notes-import", "note-export"} or entity == "note":
            from core.notes import MAX_IMPORT_BYTES, MAX_IMPORT_FILES, NotesStore
            notes = NotesStore(Path(__file__).resolve().parent, data_dir=args.data_dir)
            if args.command == "notes-import":
                if len(args.file) > MAX_IMPORT_FILES:
                    raise ValidationError("每次最多上传 50 个 Markdown 文件。")
                files = []
                remaining = MAX_IMPORT_BYTES
                for name in args.file:
                    path = Path(name)
                    if path.suffix.lower() not in {".md", ".markdown", ".txt"}:
                        raise ValidationError("便签上传支持 .md、.markdown 或 .txt。")
                    with path.open("rb") as handle:
                        raw = handle.read(remaining + 1)
                    if len(raw) > remaining:
                        raise ValidationError("每批 Markdown 总大小不能超过 1 MB。")
                    remaining -= len(raw)
                    files.append({"name": path.name, "text": raw.decode("utf-8-sig")})
                result = notes.import_markdown(files, args.revision, domains=args.domain or None)
            elif args.command == "note-export":
                result = notes.export_markdown(args.id)
            elif args.command == "list":
                if args.include_sources or args.status or args.kind or args.favourite is not None or args.date_from or args.date_to:
                    raise ValidationError("便签只支持搜索、标签和编辑时间排序，不关联其他记录。")
                result = notes.list(q=args.query, tags=args.tag, domains=args.domain, order=args.order)
            elif args.command == "get":
                if args.include_sources:
                    raise ValidationError("便签不接入外部来源。")
                result = notes.get(args.id)
            elif args.command == "delete":
                result = notes.delete(args.id, args.revision)
            elif args.command in {"add", "update"}:
                if args.file == "-":
                    raw = sys.stdin.buffer.read(1_000_001)
                else:
                    with Path(args.file).open("rb") as handle:
                        raw = handle.read(1_000_001)
                if len(raw) > 1_000_000:
                    raise ValidationError("便签 JSON 不能超过 1 MB。")
                values = decode_json(raw)
                result = notes.add(values, args.revision) if args.command == "add" else notes.update(args.id, values, args.revision)
            else:
                raise ValidationError("便签使用 --entity note 的 list/get/add/update/delete，或 notes-import、note-export。")
        elif args.command in ('import-preview', 'import'):
            if args.file == '-':
                raw = sys.stdin.buffer.read(1_000_001)
            else:
                with Path(args.file).open('rb') as handle:
                    raw = handle.read(1_000_001)
            if len(raw) > 1_000_000:
                raise ValidationError('导入文件不能超过 1 MB。')
            document = decode_json(raw)
            result = (store.preview_import(document, entity=args.entity) if args.command == 'import-preview'
                      else store.import_batch(document, args.revision, entity=args.entity))
        elif args.command == 'record-activity':
            if args.file == '-':
                raw = sys.stdin.buffer.read(1_000_001)
            else:
                with Path(args.file).open('rb') as handle:
                    raw = handle.read(1_000_001)
            if len(raw) > 1_000_000:
                raise ValidationError('活动文件不能超过 1 MB。')
            result = store.record_activity(decode_json(raw), args.revision)
        elif args.command == 'undo-activity':
            result = store.undo_activity(args.id, args.revision)
        elif args.command == 'collection-activities':
            result = store.collection_activities(args.id)
        elif args.command.startswith('review-'):
            from core.review import ReviewStore, review_summary
            if args.command == 'review-summary':
                from core.sources import Sources
                result = review_summary(store, Sources(Path(__file__).resolve().parent, args.config), args.period, args.anchor)
            else:
                reviews = ReviewStore(Path(__file__).resolve().parent, data_dir=args.data_dir, config_path=args.config)
                if args.command == 'review-get':
                    result = reviews.get(args.period, args.anchor)
                else:
                    if args.file == '-':
                        content = sys.stdin.buffer.read().decode('utf-8-sig')
                        # Match text-file universal newlines after decoding the
                        # UTF-8 pipe, including Windows CRLF and legacy CR.
                        content = content.replace('\r\n', '\n').replace('\r', '\n')
                    else:
                        content = Path(args.file).read_text(encoding='utf-8')
                    result = reviews.save(args.period, args.anchor, content, args.revision)
        elif args.command == 'sources' or (args.command in ('list', 'get') and args.include_sources):
            from core.sources import Sources
            from core.views import journal_view
            sources = Sources(Path(__file__).resolve().parent, args.config)
            if args.command == 'sources':
                result = sources.scan({'tag': args.tag, 'q': args.query, 'domain': args.domain})
            elif entity != 'journal':
                raise ValidationError('--include-sources 仅用于 journal。')
            else:
                result = journal_view(store, sources, {'q': getattr(args, 'query', ''), 'tag': getattr(args, 'tag', ''), 'domain': getattr(args, 'domain', ''),
                                                     'date_from': getattr(args, 'date_from', ''), 'date_to': getattr(args, 'date_to', '')})
                if args.command == 'get':
                    item = next((item for item in result['items'] if item['id'] == args.id), None)
                    if item is None:
                        raise NotFound('条目不存在：' + args.id)
                    result = {'item': item, 'revision': result['revision']}
        elif args.command == "list":
            result = store.list(entity, q=args.query, status=args.status, kind=args.kind, tag=args.tag,
                                favourite=None if args.favourite is None else args.favourite == "true", domain=args.domain)
            if entity == 'journal':
                from core.views import filter_journal_items
                result['items'] = filter_journal_items(result['items'], {'domain': args.domain, 'date_from': args.date_from, 'date_to': args.date_to})
            elif args.date_from or args.date_to:
                raise ValidationError('日期范围筛选仅用于日记。')
        elif args.command == "get":
            result = store.get(entity, args.id)
        elif args.command == "delete":
            result = store.delete(entity, args.id, args.revision)
        else:
            raw = sys.stdin.buffer.read() if args.file == "-" else Path(args.file).read_bytes()
            payload = decode_json(raw)
            if args.command == "add":
                result = store.add(entity, payload, args.revision)
            else:
                result = store.update(entity, args.id, payload, args.revision)
        print(json.dumps(result, ensure_ascii=False, allow_nan=False))
        return 0
    except (ValidationError, Conflict, NotFound, OSError, UnicodeError) as exc:
        kind = "conflict" if isinstance(exc, Conflict) else "not_found" if isinstance(exc, NotFound) else "validation" if isinstance(exc, (ValidationError, UnicodeError)) else "io_error"
        print(json.dumps({"error": str(exc), "type": kind}, ensure_ascii=False))
        return 3 if kind == "conflict" else 4 if kind == "not_found" else 2


if __name__ == "__main__":
    raise SystemExit(main())
