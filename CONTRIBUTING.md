# Contributing

Keep Atlas useful as an independent, single-user local application. User data and personal integrations stay outside the source repository.

- Test with temporary record/configuration directories; never seed or edit normal user records as part of development.
- Keep Chinese and English interface strings together. Translate system labels, not user titles, tags or Markdown.
- Preserve optimistic revisions, process locks, atomic writes and backups. A progress activity must update its journal entry and collection in one transaction.
- Use the packaged `shared_ui` assets. Do not add dependencies on a sibling project or an absolute workstation path.
- Browser polling and hidden pages must not keep an idle server alive.
- Keep source adapters optional and generic. Do not add personal project defaults.
- Review changes to storage, adapters, network access, package dependencies and privacy boundaries explicitly.

Keep routine development and release preparation separate. When porting a feature or fix from a configured development edition, update this local checkout in the same task and run checks relevant to that change. Keep API/schema documentation accurate, while leaving screenshot refreshes, the mirrored user-facing READMEs, versioning and publication for an explicitly requested release. Ordinary record edits do not require a code port. See [the workflow](docs/Release-workflow.md) for incremental checkpoints and deferred work.

The README lists the full-suite commands for release preparation; daily work uses checks relevant to its change. The CI matrix covers Windows, macOS and Linux; passing a test on one platform is not evidence that every platform has been exercised locally.
