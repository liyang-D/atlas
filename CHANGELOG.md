# Changelog

## 0.2.0

- Journals, collections and notes now share required, multiple domains. Domain filters match any selection; tag filters require all selections.
- Tags remain optional topic labels. Built-in domain aliases share a single identity without translating user content.
- Review assigns an activity to every selected domain while counting its duration only once in overall totals.
- Imports, linked activities and Markdown notes support the v2 domain contract, with read compatibility for v1 records. Existing files are not rewritten by read-only queries.
- Linked activity retries retain their original meaning after domain changes; transaction receipts and undo remain compatible.
- Documented incremental development-to-public updates separately from screenshots and release publishing.
