# Development and release workflow

When maintaining a paired development edition, keep it as the primary place for that feature work. Carry suitable changes into this local public checkout during the same task, so publication does not require a large catch-up port. Codex or a maintainer decides what belongs here; the helper records progress and never copies code automatically.

## Product boundary

Keep Journal, Collection, Review and Notes; generic optional adapters; packaged UI assets; and the independent browser/LAN/PWA runtime. Preserve cross-platform UTF-8 I/O, configured timezones, newline handling, locking and activity transactions.

Records, local configuration, credentials, backups, compiled applications and private Git history stay outside the public edition. Port a change into the existing public implementation rather than replacing an entire mixed-purpose entrypoint. Tests use fictional fixtures, not a user's real titles, progress, durations or IDs. New source paths and dependency changes need an explicit review.

## Daily development

For a feature or fix in a configured development edition:

1. Finish the development change, then generate an inventory against the last reviewed source hashes. Inspect the changed components and outstanding items; no whole-project re-audit or personal-data scan is needed.
2. Classify each file's complete change as `ported`, `adapted`, `private`, `deferred` or `pending`. Apply suitable patches to the local public code, preserving its existing differences and uncommitted work. A classification alone does not implement a port.
3. Run targeted public checks appropriate to the patch and the quick release/privacy check. Keep API/schema documentation accurate when a contract changes. Use disposable data; open a preview only when the visible behaviour needs checking.
4. Acknowledge only reviewed changes using the plan below. Leave incomplete work visible for the next task and report a short reason. Do not acknowledge a whole file if only part of its change has been reviewed.

Daily work does not automatically refresh screenshots or user-facing READMEs, reseed examples, change `VERSION`, commit or push. Data entry, Markdown record-content edits and configuration-only personal changes do not trigger a code port. A task explicitly limited to one edition or to read-only work keeps that limit.

### Incremental checkpoint

From this repository, using its Python environment:

```sh
python scripts/upstream_diff.py --source-root /path/to/development --shared-root /path/to/shared-ui --plan-file .runtime/upstream-plan.json
```

Omit `--shared-root` when there is no shared-component source. The helper reads only its known source-file inventory. It does not open runtime records or local configuration, and does not store absolute source roots in the plan or baseline.

Edit only `changes[*].decision` and `changes[*].reason` in the generated `atlas-sync-plan/v1` JSON. Keep `path`, `change`, `previousHash`, `sourceHash` and `baselineDigest` unchanged.

| Decision | Meaning | Source checkpoint |
|---|---|---|
| `ported` | The complete applicable change is implemented unchanged | Advance this file |
| `adapted` | The complete change is reviewed and implemented for this edition's boundary | Advance this file |
| `private` | Reviewed and intentionally excluded; a reason is required | Advance this file |
| `deferred` | Still needs work; a reason is required | Keep pending |
| `pending` | Not yet reviewed or completed | Keep pending |

Use short, public-safe reasons; do not include personal records, paths or integration details. Apply the review with the same source arguments:

```sh
python scripts/upstream_diff.py --source-root /path/to/development --shared-root /path/to/shared-ui --apply-review .runtime/upstream-plan.json
```

The default baseline is `docs/upstream-baseline.json`; `--baseline` can override it. Only the first three decisions update their corresponding source hashes. `pending` and `deferred` changes appear again in the next inventory. A deferred decision and its reason are retained for the next plan while that source hash stays unchanged. If a reviewed source hash or the baseline changed meanwhile, regenerate and review a fresh plan instead of forcing the old checkpoint.

The ignored `.runtime` plan is local working material. The baseline contains relative source paths, hashes and review decisions; it is evidence of review, not a copy of the source or proof that all differences were transferred. `--record` is reserved for initialisation or an explicitly completed full review. It must not replace daily per-file acknowledgements, which keep unresolved changes visible.

## Release preparation

At an explicitly requested release milestone:

1. Review the accumulated public Git diff and remaining source-plan items. Resolve required ports and explain intentional exclusions or deferrals.
2. Run the complete public suites and release/privacy check. Exercise changed storage, startup, network and platform boundaries as applicable; verify the intended Windows, macOS and Linux checks.
3. Check fictional examples and their factual metadata. Refresh affected screenshots and both user-facing READMEs together, keeping their content, structure, commands and image sequence mirrored. Unchanged images can be reused.
4. Update the version and user-facing release notes when appropriate, review the final export and prepare a coherent release commit.
5. Push or publish only when explicitly authorised, then inspect that commit's CI results and resolve confirmed failures.

Preparing a release does not itself authorise publication. There is no scheduled publishing job, file watcher, background synchronisation service or automatic push hook.

## Changes originating here

If a public fix also benefits the development edition, port that specific change back when appropriate, respecting its existing scope and data boundaries. Do not perform blind bidirectional directory synchronisation. The initial public snapshot is v0.1.0; keep subsequent release versioning coherent with `VERSION`.
