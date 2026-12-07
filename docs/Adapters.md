# Optional external adapters

Atlas works with no external source configured. Integrations are opt-in and read-only: they do not import an external application's database, change its records, or automatically add everything to the collection.

Create a local config file and pass `--config PATH`. Start from `config.example.json`. Keep real paths and credentials out of Git.

Relative source paths are resolved from the directory where Atlas is launched, not the configuration file's directory. Use absolute paths if the launch directory may vary.

```json
{
  "timezone": "Europe/London",
  "sources": [
    {
      "id": "reading-export",
      "domains": ["reading"],
      "root": "./exports",
      "glob": "*.json",
      "enabled": true,
      "format": "json_export",
      "adapter": "activity_export",
      "schema_version": "atlas-activity-export/v1"
    }
  ]
}
```

The activity export is a projection of existing activities, distinct from a write request to Atlas's `record-activity` command:

```json
{
  "schema": "atlas-activity-export/v1",
  "activities": [
    {
      "id": "stable-session-id",
      "date": "2026-12-02",
      "title": "Reading",
      "text": "Continued with a book.",
      "domains": ["reading"],
      "durationMinutes": 35,
      "tags": [],
      "links": []
    }
  ]
}
```

Keep stable IDs between exports; updating the same activity updates the read-only projection instead of creating duplicates. Provide the actual business date and duration. Atlas does not infer time from an open application or a file's modification timestamp. No vocabulary-learning software or particular media library is required.

Activities, resource records and Markdown front matter may provide a non-empty `domains` array. The old scalar `domain` remains accepted, but do not supply both. Item metadata takes precedence over source-level `domains` or `domain`; if neither supplies a domain, the projection uses `general`. Known domain aliases are normalised just as for owned records. The projected API records and journal activities expose `domains` arrays, not a second scalar field. External tags are preserved as supplied and are not rewritten into the owned tag vocabulary.

An optional `minimum_minutes` source setting filters timed activity exports below that duration; equality is included. Unknown durations remain unknown. It does not turn application-open time into an activity or infer missing usage evidence.

Generic structured resources can use `{ "schema": "atlas-source/v1", "records": [...] }`. Optional Markdown sources use front matter with a configured schema, stable ID and title. Resources are available to integrations through the API; this public edition has no separate resource browser or resource-count widgets.

Unavailable optional sources must not prevent manual journals, collections, review or notes from working. A write that advances a collection still goes through Atlas's transactional activity API; a read-only export is not an instruction to change collection progress.
