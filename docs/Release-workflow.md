# Public release workflow

The public edition has its own product boundary. It is not an automatic recursive copy of a personal installation, and it must never inherit that installation's records, configuration, backups, compiled apps or Git history.

## What can be shared

The journal/collection/note stores, references, generic activity transactions, interface components and many tests can be shared. Private integrations and platform launchers stay behind configuration or adapters. A change to a common component can often transfer directly; a change to product-specific behaviour needs a deliberate port.

## Updating from another development edition

1. Compare the source hashes for the last reviewed baseline using `scripts/upstream_diff.py`. Give it an explicit source root. It reads only known source paths and never opens runtime data or local configuration.
2. Classify each changed component: transfer unchanged, adapt for this edition, keep private, or defer. Review new paths rather than automatically including them.
3. Prepare a public patch. Keep four interface areas, generic optional adapters, Chinese/English labels, packaged UI dependencies and portable storage/runtime behaviour.
4. Run the public tests and `scripts/check_release.py`. Check screenshots and demo examples when visible behaviour changes. Keep the work's factual metadata separate from fictional activity data.
5. Review the final Git diff and create the release commit. Push/publish only when explicitly instructed.
6. Record the new reviewed baseline with `scripts/upstream_diff.py --record`. The baseline contains relative source paths and hashes, not a personal filesystem root or file contents. It is evidence of review, not a claim that every difference was copied.

The tooling prepares a change inventory and performs reproducible checks. It does not decide whether a private feature belongs in the public product. Codex or a maintainer makes that decision; there is no always-running sync process.

## Contributions from this repository

When a contribution affects code shared with another edition, port it into that edition's common component as appropriate, then record the reviewed baseline. Do not run blind bidirectional directory synchronisation.

## Versioning

The first public snapshot is **v0.1.0**. Record the version in `VERSION` and keep release commits coherent. Working edits and tests do not need a commit per adjustment.
