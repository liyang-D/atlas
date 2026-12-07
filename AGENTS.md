# Atlas contributor instructions

This is the standalone public edition. Read README.md, CONTRIBUTING.md and the relevant docs before changing an interface or storage contract.

- Never commit runtime data, backups, real records, local configuration, credentials or certificate keys. Use disposable directories for tests.
- Treat demo records as fictional. Keep verified work metadata and its sources separate from invented activities and progress.
- Maintain all four areas: Journal, Collection, Review and Notes. External adapters are optional; the app must work with no configured source.
- Keep interface language independent of stored user content, enum IDs, stable record IDs and activity transactions.
- Journals, collections and notes require non-empty `domains` arrays. Built-in domains use stable English IDs; custom domains and topic tags remain user content. Follow `docs/Taxonomy.md`, retain v1 read compatibility and do not import a private installation’s topic vocabulary.
- All writes use the corresponding Store abstraction and its revision, process lock and atomic-save semantics.
- Refer to docs/API.md for data operations and docs/Release-workflow.md for synchronisation. Do not automatically copy a private project's complete directory or history.
- When working with a configured development edition, include applicable local public-code adaptations in the same feature/fix task. Preserve existing uncommitted work and the public edition's product boundary; record unresolved changes without acknowledging them as complete.
- Use the daily/release split in docs/Release-workflow.md. Daily work updates code, necessary API/schema documentation and targeted checks; it does not automatically refresh screenshots or README files, bump versions, commit or push. Data entry and record-content edits do not trigger code synchronisation.
- Do not push or publish without an explicit instruction. Validate the finished release tree before the final release commit.
