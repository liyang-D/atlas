# Domains and tags

Every journal entry, collection item and note has at least one domain. A domain describes the broad area of an activity or idea; a tag adds a useful topic or subtype. Domains can overlap, and tags can be empty.

## Built-in domains

| Stored ID | English label | Chinese label | Typical use |
|---|---|---|---|
| `general` | General | 日常 | Other everyday activities and ideas |
| `technology` | Technology | 技术 | Software, systems and engineering |
| `reading` | Reading | 阅读 | Books and literary or knowledge reading |
| `research` | Research | 研究 | Research questions, methods and analysis |
| `music` | Music | 音乐 | Listening, singing and instrumental practice |
| `language` | Language | 语言 | Vocabulary and other language learning |
| `arts` | Arts | 艺术 | Arts other than literature and music, including visual art, architecture, cinema and theatre |

The interface translates built-in labels without changing these IDs. Known English and Chinese aliases resolve to their canonical IDs; for example, `Music` and `音乐` both mean `music`, and the old `memory` domain means `language`. Users can create custom domains. Their names, tags and content are not translated automatically.

Examples of meaningful overlap include a book about painting (`reading` and `arts`) or a research software project (`research` and `technology`). Do not add a domain merely because the title mentions it; choose domains that describe the item or the actual activity.

## Topic tags

Reuse existing terms before inventing synonyms. A few useful tags are easier to browse than many narrowly different labels. Atlas suggests existing values as you type and allows custom additions.

Keep broad areas in `domains`, rather than duplicating them in `tags`. For example:

```json
{"domains":["music"],"tags":["Listening"]}
```

```json
{"domains":["music"],"tags":["Instrument"]}
```

```json
{"domains":["language"],"tags":["Vocabulary"]}
```

```json
{"domains":["reading","arts"],"tags":["Architecture"]}
```

Choose topic names that fit your own interests. Use the `taxonomy` CLI command or `/api/taxonomy` to read this installation's existing domains, tags and categories. Automated recorders should reuse them and ask the owner before expanding the vocabulary unless the owner has provided a different policy.

## Filtering and review

Domains use OR: selecting `reading` and `arts` finds items in either domain, including items in both. Tags use AND: selecting `Photography` and `Composition` requires both tags. Different filter fields still combine with AND.

A journal activity belongs fully to each selected domain. Its duration and count appear in each domain's summary, so those summaries overlap and cannot be added together. Overall and daily totals count the activity once. Bar height uses real daily time; colour segments show relative attribution rather than separately measured time.

Notes share the vocabulary, but remain independent ideas. They do not add time or activity counts to review statistics. A journal's link to a collection or note does not automatically copy all of its topic tags.

## Existing data and automation

New records use non-empty `domains` arrays. Arrays cannot contain blank values; an explicit empty array is invalid. Updates replace a supplied array and leave an omitted field unchanged. Activity requests can inherit the linked collection's domains if `domains` is omitted.

Old stores are read through a compatibility adapter without being rewritten. A legacy scalar `domain` is converted to an array; known broad-domain tags can supply missing domains. If no domain information exists, the old item reads as `general` so it can still be opened and reviewed. New items must choose their domains explicitly. Do not interpret the compatibility fallback as a recommendation to classify everything as General.

Use the [CLI, Store or HTTP API](API.md) for changes. They preserve revision checks, locking, backups and activity transactions. Reclassifying a record should not invent a duration, change progress or add historical activities. Optional sources remain [read-only projections](Adapters.md), with their own tags retained as supplied.
