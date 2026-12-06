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
      "domain": "Reading",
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
      "domain": "Reading",
      "durationMinutes": 35,
      "tags": ["Reading"],
      "links": []
    }
  ]
}
```

Keep stable IDs between exports; updating the same activity updates the read-only projection instead of creating duplicates. Provide the actual business date and duration. Atlas does not infer time from an open application or a file's modification timestamp. No vocabulary-learning software or particular media library is required.

Generic structured resources can use `{ "schema": "atlas-source/v1", "records": [...] }`. Optional Markdown sources use front matter with a configured schema, stable ID and title. Resources are available to integrations through the API; this public edition has no separate resource browser or resource-count widgets.

Unavailable optional sources must not prevent manual journals, collections, review or notes from working. A write that advances a collection still goes through Atlas's transactional activity API; a read-only export is not an instruction to change collection progress.
