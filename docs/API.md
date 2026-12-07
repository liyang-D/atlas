# API and automation

Atlas has three interfaces to the same local storage rules: Python Store classes, a short-lived JSON CLI and the running HTTP API. Ordinary scripting does not require the browser to be open.

## Domains, tags and storage

Journal entries, collection items and notes all require a non-empty `domains` array. Use multiple domains for real overlap; duplicates and known aliases are normalised. Built-in domains have stable English IDs, such as `reading`, `music`, `language` and `arts`, while the interface translates their labels. Custom domains and topic tags remain user content. See [domains and tags](Taxonomy.md).

`tags` may be empty. Use them for topics or subtypes rather than repeating broad domains. For example, `{"domains":["music"],"tags":["Instrument"]}` describes a practice activity; `Music` belongs in `domains`, not `tags`. Partial updates leave omitted fields unchanged, but replace supplied arrays in full. An empty `domains` array is rejected.

New journal/collection storage uses `atlas/v2`; notes use `atlas-notes/v2`. Old v1 stores are adapted in memory without rewriting their files on a read. Old scalar `domain` inputs remain compatible, but new requests and exports use `domains`. Legacy known broad-domain tags can supply domains; a legacy item with no domain information uses `general` until it is reviewed. This compatibility is not permission to omit domains from a new item. References and manual reflections keep their existing separate formats.

## CLI

Put global options before the command:

```sh
python cli.py --data-dir ./my-records --entity collection list
python cli.py --data-dir ./my-records --entity journal list --date-from 2026-12-01 --date-to 2026-12-06
python cli.py --data-dir ./my-records --entity note list --query idea
python cli.py --data-dir ./my-records review-summary --period week --anchor 2026-12-02
python cli.py --data-dir ./my-records taxonomy
```

Read the current `revision` before each write and use the returned revision for the next operation. Records have stable UUIDs. A stale write is rejected rather than overwriting someone else's change. JSON files are locked, backed up and atomically replaced. Data directories must be on a local filesystem; a shared cloud/network folder is not a multi-device database.

For a standalone item, use `add`, `update`, `delete` and `get` with `--entity collection|journal|note`. `--file` accepts JSON and `--revision` supplies the current store revision. Read `python cli.py --help` or the command's `--help` for the exact arguments.

`taxonomy` returns `{kinds, domains, tags, domainAliases, tagAliases, domainTimeAllocation}` from Atlas's three owned entities. It does not scan optional sources or start a service. Reuse this vocabulary where possible. Domains match OR: repeat `--domain reading --domain arts` to select either. Tags match AND: repeat `--tag Photography --tag Composition` to require both. Different fields combine with AND.

### Independent batch imports

```json
{
  "schema": "atlas-import/v2",
  "entity": "journal",
  "items": [
    {
      "id": "8c28e9e1-199f-4c83-9359-6c475af7921c",
      "date": "2026-12-02",
      "title": "Practising Autumn Leaves",
      "text": "Practised the first section slowly.",
      "domains": ["music"],
      "durationMinutes": 25,
      "tags": ["Instrument"],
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

Each new collection item needs an `id`, `title` and `domains`; each journal entry needs an `id`, `date`, `text` and `domains`. Use newly generated UUIDs for real records, retaining the same IDs when retrying a batch. The complete contract is in [the import schema](atlas-import.schema.json).

### An activity linked to a collection

Use a separate stable activity UUID. This example advances an existing book's page count while recording time independently:

```json
{
  "schema": "atlas-activity/v2",
  "id": "1100f252-585a-4bc0-84dc-931ce82b0f97",
  "collectionId": "EXISTING_COLLECTION_UUID",
  "date": "2026-12-02",
  "title": "Reading Orientalism",
  "text": "Continued with the introduction.",
  "domains": ["reading"],
  "tags": [],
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

An activity can omit `domains` to inherit the collection's current domains inside that transaction. Explicit domains describe the activity and do not retag the collection; an explicit empty array is invalid. New receipts save the original request's domains so a retry remains idempotent after later reclassification. Receipt fields are system-managed: do not fabricate or edit them. Existing v1 request hashes remain compatible. See [the activity schema](atlas-activity.schema.json).

Ordinary journal edits/deletion do not rewind a collection. `undo-activity` is an explicit operation allowed only when the latest activity's state still matches; it rejects unsafe rollback after subsequent changes.

### Notes and journal references

Notes keep Markdown content and an independent revision. Notes are not activities and do not add time to review totals.

A new note supplies `title` or non-blank `content`, plus non-empty `domains`; `tags` is optional. Markdown imports use front matter:

```markdown
---
title: Composition ideas
domains: [arts]
tags: [Photography]
---
Try a few different crops before choosing the final frame.
```

```sh
python cli.py --data-dir ./my-records notes-import --file ideas.md --domain arts --revision NOTES_REVISION
python cli.py --data-dir ./my-records note-export --id NOTE_UUID
```

Repeat `--file` for a batch and `--domain` for several default domains. A file's own front matter takes precedence; defaults only fill files with no domain metadata. An explicitly empty front-matter array is an error, not a request to use the default. Importing at most 50 files / 1 MB uses one notes revision. Notes with missing domains stay unsaved drafts in the interface until domains are selected. See [the notes schema](atlas-notes.schema.json).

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
| `POST /api/notes/import` | Markdown batch `{files:[{name,text}], revision, domains?}` |
| `GET /api/notes/{id}/export` | Markdown with title, domains and tags front matter |
| `GET /api/taxonomy` | Owned categories, domains, tags and alias information |
| `GET /api/import/schema`, `POST /api/import/preview`, `POST /api/import` | Independent batch schema, validation and write |
| `GET /api/activity/schema`, `POST /api/activity` | Linked activity schema and transactional write |
| `GET/POST/DELETE /api/references` | Bidirectional journal/note links |
| `GET /api/review/summary?period=week&anchor=YYYY-MM-DD` | Read-only day/week/month statistics |
| `GET/PUT /api/review/reflection` | Separately stored manual reflection |
| `GET/PUT /api/preferences` | Widths, note view and `language: zh|en` |

List routes accept repeated `domain` query parameters for OR selection and repeated `tag` parameters for AND selection. HTTP errors use `400` for invalid requests, `401` for an unpaired LAN client, `403` for invalid hosts, origins or mutation tokens, `404` for unavailable records and `409` for stale revisions.

## Python

`core.store.Store`, `core.notes.NotesStore`, `core.references.ReferencesStore` and `core.review.ReviewStore` accept an explicit data directory. Supply a separate configuration for external sources. Use their public methods instead of editing JSON by hand. Tests and demo generation show small, disposable examples.

Filters use OR within status/category/domain selections, AND across selected tags, and AND between different fields. Dates include both endpoints. Pinyin is a search alias only; user text and exact tag values are never rewritten.

For Python lists, `Store.list(..., domain=['reading','arts'])` and `NotesStore.list(domains=['reading','arts'])` use the same OR rule. `Store.list(..., tag=[...])` and `NotesStore.list(tags=[...])` require every selected tag.

Review summaries include `domainTimeAllocation: "overlap"`. Each selected domain receives an activity's full duration and count; overall and daily activity counts and time count that activity once. Domain totals are therefore not additive. Daily bar height uses real total time, while stacked colours show relative domain attribution.

For a deliberate maintenance migration, `core.migration.migrate_taxonomy(root, assignments, expected_revisions, data_dir=...)` accepts complete per-ID `domains`/`tags` choices for `collection`, `journal` and `note`, plus the current raw file hashes as `{"atlas":SHA256,"notes":SHA256}`. It takes both locks, backs up the original files and refuses changes to content, timestamps, progress, receipts or other evidence. This is an explicit maintenance operation, not an automatic startup cleanup. Ordinary edits should use each Store's update method and revision.
