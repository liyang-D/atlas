# API and automation

Atlas has three interfaces to the same local storage rules: Python Store classes, a short-lived JSON CLI and the running HTTP API. Ordinary scripting does not require the browser to be open.

## CLI

Put global options before the command:

```sh
python cli.py --data-dir ./my-records --entity collection list
python cli.py --data-dir ./my-records --entity journal list --date-from 2026-12-01 --date-to 2026-12-06
python cli.py --data-dir ./my-records --entity note list --query idea
python cli.py --data-dir ./my-records review-summary --period week --anchor 2026-12-02
```

Read the current `revision` before each write and use the returned revision for the next operation. Records have stable UUIDs. A stale write is rejected rather than overwriting someone else's change. JSON files are locked, backed up and atomically replaced. Data directories must be on a local filesystem; a shared cloud/network folder is not a multi-device database.

For a standalone item, use `add`, `update`, `delete` and `get` with `--entity collection|journal|note`. `--file` accepts JSON and `--revision` supplies the current store revision. Read `python cli.py --help` or the command's `--help` for the exact arguments.

### Independent batch imports

```json
{
  "schema": "atlas-import/v1",
  "entity": "journal",
  "items": [
    {
      "id": "8c28e9e1-199f-4c83-9359-6c475af7921c",
      "date": "2026-12-02",
      "title": "Practising Autumn Leaves",
      "text": "Practised the first section slowly.",
      "domain": "Music",
      "durationMinutes": 25,
      "tags": ["Music"],
      "links": []
    }
  ]
}
```

```sh
python cli.py --data-dir ./my-records import-preview --file batch.json
python cli.py --data-dir ./my-records import --file batch.json --revision REVISION
```

Imports add at most 500 items / 1 MB per batch. Existing IDs are skipped, not overwritten; invalid items reject the whole batch. Collection activity links do not belong in this independent import format.

### An activity linked to a collection

Use a separate stable activity UUID. This example advances an existing book's page count while recording time independently:

```json
{
  "schema": "atlas-activity/v1",
  "id": "1100f252-585a-4bc0-84dc-931ce82b0f97",
  "collectionId": "EXISTING_COLLECTION_UUID",
  "date": "2026-12-02",
  "title": "Reading Orientalism",
  "text": "Continued with the introduction.",
  "domain": "Reading",
  "tags": ["Reading"],
  "mode": "progress",
  "progressTo": 48,
  "durationMinutes": 35
}
```

```sh
python cli.py --data-dir ./my-records record-activity --file activity.json --revision REVISION
python cli.py --data-dir ./my-records collection-activities --id COLLECTION_UUID
```

The journal and collection update in one transaction. Replaying the same ID and request does not add time twice. Modes are `time`, `progress`, `complete` and `review`. `second` progress uses exact integer seconds; its delta can supply minutes. Page/chapter/episode counts never imply time: pass minutes explicitly or leave them unknown. `null` means unknown; `0` means confirmed zero.

Ordinary journal edits/deletion do not rewind a collection. `undo-activity` is an explicit operation allowed only when the latest activity's state still matches; it rejects unsafe rollback after subsequent changes.

### Notes and journal references

Notes keep Markdown content and an independent revision. Notes are not activities and do not add time to review totals.

```sh
python cli.py --data-dir ./my-records references --journal-id JOURNAL_UUID
python cli.py --data-dir ./my-records references --note-id NOTE_UUID
python cli.py --data-dir ./my-records link-note --journal-id JOURNAL_UUID --note-id NOTE_UUID --revision REFERENCES_REVISION
python cli.py --data-dir ./my-records unlink-note --journal-id JOURNAL_UUID --note-id NOTE_UUID --revision REFERENCES_REVISION
```

A reference is many-to-many and bidirectional. It does not change either endpoint's content, edit time, collection progress or duration. Deleted/unavailable targets stay marked as unavailable until explicitly unlinked. The timeline uses the journal's actual date, not the date the link was added.

## HTTP

Use the actual origin printed by `run.py`. LAN browsers must pair first. Read `/api/session` for the mutation token, then send JSON with `X-Atlas-Token` for mutations; browser origin and host checks also apply. Tokens are process/session credentials, not permanent API keys. Do not disable those checks for integrations.

| Route | Purpose |
|---|---|
| `GET /api/collection`, `GET /api/journal` | Lists and filters |
| `GET /api/{entity}/{id}` | One journal or collection item |
| `POST /api/{entity}` | Add with `{item, revision}` |
| `PATCH /api/{entity}/{id}` | Update with `{changes, revision}` |
| `DELETE /api/{entity}/{id}` | Delete with `{revision}` |
| `GET /api/notes` and `/api/notes/{id}` | Note search/detail |
| `POST /api/notes`, `PATCH/DELETE /api/notes/{id}` | Independent note writes |
| `GET/POST/DELETE /api/references` | Bidirectional journal/note links |
| `GET /api/review/summary?period=week&anchor=YYYY-MM-DD` | Read-only day/week/month statistics |
| `GET/PUT /api/review/reflection` | Separately stored manual reflection |
| `GET/PUT /api/preferences` | Widths, note view and `language: zh|en` |

The CLI also covers batch imports and activity transactions. HTTP errors use `400` for invalid requests, `401` for an unpaired LAN client, `403` for invalid hosts, origins or mutation tokens, `404` for unavailable records and `409` for stale revisions.

## Python

`core.store.Store`, `core.notes.NotesStore`, `core.references.ReferencesStore` and `core.review.ReviewStore` accept an explicit data directory. Supply a separate configuration for external sources. Use their public methods instead of editing JSON by hand. Tests and demo generation show small, disposable examples.

Filters use OR within status/category/domain selections, AND across selected tags, and AND between different fields. Dates include both endpoints. Pinyin is a search alias only; user text and exact tag values are never rewritten.
