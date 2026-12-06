# Atlas contributor instructions

This is the standalone public edition. Read README.md, CONTRIBUTING.md and the relevant docs before changing an interface or storage contract.

- Never commit runtime data, backups, real records, local configuration, credentials or certificate keys. Use disposable directories for tests.
- Treat demo records as fictional. Keep verified work metadata and its sources separate from invented activities and progress.
- Maintain all four areas: Journal, Collection, Review and Notes. External adapters are optional; the app must work with no configured source.
- Keep interface language independent of stored user content, enum IDs, stable record IDs and activity transactions.
- All writes use the corresponding Store abstraction and its revision, process lock and atomic-save semantics.
- Refer to docs/API.md for data operations and docs/Release-workflow.md for synchronisation. Do not automatically copy a private project's complete directory or history.
- Do not push or publish without an explicit instruction. Validate the finished release tree before the final release commit.
