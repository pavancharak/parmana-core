# Documentation update: approver and source key rule, signed-record vectors, frozen core

> **Note (2026-12-26):** operator runbooks named in this record (`docs/internal/runbooks/<NAME>.md`) are no longer in this repository. They moved to the private `parmana-docs` repository, under `internal/runbooks/`. See `docs/internal/RUNBOOKS-MOVED.md`. The text below is unchanged.

- **Date:** 2026-12-19
- **Trigger:** "document all", covering the crypto agility work on PR #999
- **Commit:** code and manifest tested at `c9623b74` (frozen-core manifest regenerated after owner decision D37). This documentation commit follows it.
- **Branch:** `ccr-56be3a77-ya84iu`. The session's git rules name this branch, not `claude/`, so the commit was made here. Nothing was pushed to `main`.

## Documents checked

| Document                                                | Changed              | Reason                                                                                                                                                  |
| ------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                        | no                   | No plan, phase or gate changed.                                                                                                                         |
| `docs/ASSURANCE_TESTING_STANDARD.md`                    | no                   | No standard requirement changed.                                                                                                                        |
| `docs/ASSURANCE_RESULTS.md`                             | no                   | No assurance run was recorded. The checks in this session were unit, architecture and CI runs, not assurance runs (same rule as the 2026-12-17 record). |
| `docs/ASSURANCE_DECISIONS.md`                           | yes                  | D37 recorded: owner decision to accept the frozen-file change for the approver and source key rule.                                                     |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                    | no                   | Plan rules unchanged.                                                                                                                                   |
| `CLAUDE.md`                                             | no                   | Rules unchanged.                                                                                                                                        |
| `docs/assurance/FROZEN_CORE.md`                         | yes                  | Frozen list includes `SignatureAlgorithmRule.ts`. Change record added.                                                                                  |
| `docs/assurance/COVERAGE_REGISTER.md`                   | yes                  | Section 3 notes the change under D37.                                                                                                                   |
| `docs/assurance/OPEN_ITEMS.md`                          | yes                  | D33-3 row updated. CRYPTO-P4 and VERIFIER-APPROVAL rows added.                                                                                          |
| `docs/assurance/D29-DRAFT.md`                           | yes (earlier commit) | Approval signatures are Ed25519 or ML-DSA-65 through the rule.                                                                                          |
| `docs/CRYPTO_AGILITY_PLAN.md`                           | yes (earlier commit) | Phase 4 note on signed-record vectors and key lifecycle.                                                                                                |
| `docs/internal/crypto/CRYPTO-INVENTORY.md`              | yes                  | Approvals row and section G revised for the approver rule. Item 3 updated.                                                                              |
| `docs/internal/crypto/ED25519.md`                       | yes                  | Approver keys are no longer Ed25519 only.                                                                                                               |
| `docs/internal/designs/ERP-INVOICE-PAY-SOURCE-BUILD.md` | yes                  | Function names corrected: `readEd25519PublicKey` was removed; the names are `signSourceAnswer` and `readSourceKey`.                                     |
| `docs/internal/runbooks/APPROVAL-ISSUERS.md`            | yes                  | Section 1a: frozen directory, and the vector regeneration commands.                                                                                     |
| `docs/site/cryptography/overview.mdx`                   | no                   | Already updated in the earlier commit. Its KMS statement (Ed25519 only) is still true.                                                                  |
| `docs/site/changelog.mdx`                               | no                   | The 2026 entries already describe ML-DSA-65 approvers. The older entry (line 745) is a dated record and stays.                                          |

Dated records were not rewritten. Those are `docs/assurance/updates/2026-12-11-*.md`, the 2026-12-11 Ed25519 decision in CRYPTO-INVENTORY (kept as the record, with a 2026-12-19 revision beside it), and the `docs/internal/documentation-updates/` records.

## Checks

- [x] The frozen-core test and the architecture tests pass on `c9623b74`: 639 of 639 locally. Those are the frozen-core, architecture and assurance files.
- [x] CI on `c9623b74`: every check reported success (`build-and-test`, `docs`, `production-readiness`, `verified-commits`, `DCO` and others), read from the GitHub check-run list.
- [x] The docs link check (`scripts/check-docs-changes.mjs origin/main`) reported 0 problems on `63b9bcc3`. This commit's new links are checked after it is pushed.
- [x] Each claim about the code was checked against the file. For example: `signSourceAnswer` and `readSourceKey` are exported from `packages/policy/src/v2/sourceAnswer.ts`, and `readEd25519PublicKey` is no longer present.
- [ ] Package names and commands: the commands named (`generate:algorithm-vectors`, `generate:signed-record-vectors`) match `package.json`. Workflow names were not changed.
- [x] `npx prettier --check` passes on the changed Markdown files.

## Not verified

- The rest of `docs/internal/VERIFICATION-GAPS.md`, `docs/internal/CLAIMS.md`, `docs/internal/REMAINING-WORK.md` and `docs/pitch/CURRENT_GAPS.md` still describe the pre-decision state in places (for example "Ed25519 only" for approval signatures). They were not re-checked line by line, so they are not changed here.
- The Python offline verifier (`python/parmana/crypto/offline_verifier.py`) and the pages that describe it still say Ed25519 only. That is still true as far as this session checked; the Python code was not read.
- `parmana-verifier` documentation: not checked. That repository is not changed.
- The approval artifact v3 path (`ApprovalArtifactCrypto.ts`) was not reviewed for the rule; it is open in CRYPTO-INVENTORY item 3.

## Open items

1. Owner: review the frozen-file diff recorded under D37, or ask for option 2 (revert and move the rule).
2. Owner: decide whether phase 4 of `docs/CRYPTO_AGILITY_PLAN.md` is closed.
3. Owner: give the go-ahead for offline approval checks in `parmana-verifier` (row VERIFIER-APPROVAL in `OPEN_ITEMS.md`).
4. Owner: approval review on PR #999 (a reviewer other than the last pusher). The PR is blocked on this.
5. Decide whether artifact v3 uses the same rule as approvals (CRYPTO-INVENTORY item 3).
