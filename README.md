# Atlas

A local-first workspace for personal growth and hobbies, with journals, collections, notes and reflection.

[中文说明](README.zh-CN.md) · [API & automation](docs/API.md) · [Phone & PWA](docs/Phone-and-PWA.md)

Keep track of what interests you, what you actually spent time on, and the ideas you want to come back to. Atlas runs on your own computer and stores its records as JSON files. No account or cloud database is required.

<!-- All screenshots use fictional demo records. -->

## Journal

Record activities and time, then search, filter by date or domain, or import a batch of entries. Every journal entry, collection item and note has at least one domain; choose several when they overlap. Domain filters match any selection, while tag filters require every selected tag. Link an activity to a collection item to save a journal entry and update its progress or status in one transaction. Time and progress stay separate: pages read never imply minutes spent.

![Journal entry with linked reading progress and a note](docs/images/journal-en.jpg)

## Collection

Keep books, albums, courses, projects and other interests together. Add categories, tags, favourites and web or file links. Use progress when it helps, or leave it empty. The same records are available in three views.

### List

Compare names, categories, statuses, progress and dates in compact rows. Click a column heading to sort.

![Collection in list view](docs/images/collection-list-en.jpg)

### Board

Group items by status to see what is waiting, in progress or completed.

![Collection in board view](docs/images/collection-board-en.jpg)

### Grid

Browse cards with a little more room for each item's details. Adjust the shared card width to suit your screen.

![Collection in grid view](docs/images/collection-grid-en.jpg)

## Review

Explore time by domain, daily activity and completed items. An activity belongs fully to each selected domain, so domain totals overlap; overall time is counted once. Save your own daily, weekly or monthly reflection alongside the statistics.

The month view brings the whole month's activity and completion calendars together.

![Monthly review](docs/images/review-month-en.jpg)

In the week view, select a day from a chart or calendar to see that day's totals and records while keeping the surrounding week visible. Select a gap to return to the week.

![Weekly review with day selection](docs/images/review-week-en.jpg)

## Notes

Keep Markdown ideas and short notes with tags, search, upload and autosave. Browse them in a grid or list. Link one note to several journal entries, or several notes to one entry; the timeline shows the linked activities without adding time to your totals.

![A note with its linked journal timeline](docs/images/note-en.jpg)

## Language and search

Switch between Chinese and English without translating your own titles, tags or content. Search supports Chinese text, full pinyin and initials. Tag suggestions help reuse existing labels while still allowing new ones.

## Run it

Python 3.10 or newer is recommended. The browser interface is designed for Windows, macOS and Linux; no native Mac application is needed.

**Windows (PowerShell)**

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py
```

**macOS / Linux**

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run.py
```

The launcher prints the actual address and opens your browser. It starts only Atlas. Use Ctrl+C to stop it; otherwise it exits after ten minutes without real interaction. Browser polling does not extend that timer. After it exits, run the launcher again.

Records start empty. To try either interface language with fictional examples in a separate temporary directory, choose one command:

```sh
python run.py --demo --language en
python run.py --demo --language zh
```

Use the Python executable from your virtual environment. Demo records are discarded when that process exits; they never replace normal records.

## Your data and phone access

Choose a record directory with `--data-dir PATH`. The launcher reports the directory it is using. Keep it separate from this source repository when updating Atlas. Records, preferences, sidecar locks and backups are ordinary local files; they are not sent to GitHub.

Each person runs their own copy with their own data. This is a single-user local application, not a public multi-user hosting service. Optional phone access stays on your local network. iPhone home-screen installation is supported; full service-worker PWA support requires trusted HTTPS, and editing requires the running computer. See [phone and PWA setup](docs/Phone-and-PWA.md).

## APIs and optional integrations

CLI and HTTP APIs use the same validation, version checks, locking and backups as the interface, including linked activity updates and journal/note references. See [API & automation](docs/API.md) for commands and schemas.

Atlas works with no external software configured. The optional [adapter contract](docs/Adapters.md) accepts generic activity exports or structured resources without requiring a particular application. Configured read-only activities appear in the journal; they do not automatically fill the collection.

## Examples

The demo includes **Orientalism** by **Edward W. Said**, the Penguin Modern Classics paperback, ISBN `9780141187426`, **432 pages** ([publisher](https://www.penguin.co.uk/books/57454/orientalism-by-edward-w-said/9780141187426)), and Ariana Grande's **petal**, singular and lowercase ([official album page](https://shopuk.arianagrande.com/collections/petal/products/petal-digital-album)).

Dates, durations, reading progress and personal comments are fictional. In the reading example, one journal activity moves progress from 24 to 48 pages while recording 35 minutes separately. The album's example listening time is an activity duration, not a claim about the album's running time. No book text, music, lyrics or cover images are included.

## Development

```sh
python -m unittest discover -s tests -p 'test_*.py'
node --test "tests/*.mjs"
python scripts/check_release.py
```

Node.js is only needed for frontend tests. Use disposable data directories for development. See [contributing](CONTRIBUTING.md) and [release synchronisation](docs/Release-workflow.md).

## Licence

[MIT](LICENSE). Third-party notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
