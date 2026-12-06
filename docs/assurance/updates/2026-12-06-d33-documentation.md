# Documentation update: D33 decision, principle 4 implementation, and external review

- **Date:** 2026-12-06
- **Trigger:** "document all", after the D33 proposal, the owner decision, the external review of the Sentinel Integration Toolkit, and the item 4 implementation
- **Commit:** `f10f1ad` (implementation), on top of `0eb93db` (work-item plan)
- **Branch:** `claude/d33-implementation`, based on `origin/main` at `c260f03`

## What this record covers

1. The D33 proposal (merged in PR #930) and the owner decision (PR #931, open).
2. A read-only review of the Sentinel Integration Toolkit, with its CI run.
3. The first implementation work item, principle 4, with its test run.

Each item states what was checked and what was not.

## Documents checked

| Document                               | Changed              | Reason                                                                                                                                      |
| -------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`       | no                   | Plan, phases and exit criteria unchanged. Phase status unchanged.                                                                           |
| `docs/ASSURANCE_TESTING_STANDARD.md`   | no                   | No standard requirement or mapping changed.                                                                                                 |
| `docs/ASSURANCE_RESULTS.md`            | yes                  | Dated entry appended for the item 4 runtime run. No earlier entry changed.                                                                  |
| `docs/ASSURANCE_DECISIONS.md`          | no                   | On this branch the D33 entry still says "awaiting decision", because the owner decision is in PR #931, not on this branch. Not edited here. |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`   | no                   | Phases and rules unchanged.                                                                                                                 |
| `CLAUDE.md`                            | no                   | Rules unchanged.                                                                                                                            |
| `docs/assurance/OPEN_ITEMS.md`         | yes                  | Status line updated. Rows D33-1 to D33-7 and a row for the D33 decision on main added to section 3.                                         |
| `docs/assurance/D33-IMPLEMENTATION.md` | yes (earlier commit) | Work-item status table. Principle 4 marked implemented.                                                                                     |
| `docs/assurance/D33-DRAFT.md`          | no (on this branch)  | Owner decision recorded on its own branch, `claude/d33-owner-decision`, PR #931.                                                            |
| `docs/assurance/COVERAGE_REGISTER.md`  | not reviewed         | Principle 4 may change a coverage row for execution. Not checked; listed under "Not verified".                                              |

## Owner decision (D33)

- Decision: Option 2, adopt all seven standing principles. The owner's words, as given in the request: "best term permanent long term fix".
- Recorded on branch `claude/d33-owner-decision` (commit `dccd7a3`, pushed), in PR #931 (open).
- The record shows the decision as made by the owner, and the principles as adopted. Implementation of each principle is a separate work item (`docs/assurance/D33-IMPLEMENTATION.md`).
- Principle 3's detailed rules stay under D30 and D32 rules 1 to 3.

## Principle 4 implementation (uncertain dispatch stays EXECUTING)

**Change.** `packages/runtime/src/components/ExecutionComponent.ts` no longer marks an execution `FAILED` on any error from the Execution System. Only a refusal recorded before the connector ran marks it failed, using `releaseRefusalOf` from `@parmana/execution-control`. A request-build failure, before anything is sent, also marks it failed. Every other error leaves the execution `EXECUTING`, and nothing is retried.

**Files changed:**

- `packages/runtime/src/components/ExecutionComponent.ts`
- `packages/runtime/tests/unit/execution-component-failure.test.ts`: the refusal is now marked explicitly. Two cases added: an unrecorded connector error does not mark failed, and a request-build failure does.
- `packages/runtime/package.json` and `packages/runtime/tsconfig.json`: dependency and project reference on `@parmana/execution-control`.
- `package-lock.json`: workspace entry for `@parmana/runtime`.

**Frozen core.** None of the changed files is in the frozen set (`docs/assurance/FROZEN_CORE.md`).

**Verified by.** `npm run build:packages` (exit 0), and `vitest run --root packages/runtime`: 45 files, 300 tests passed, 2 todo. Recorded in `docs/ASSURANCE_RESULTS.md`, entry 2026-12-06.

## External review: Sentinel Integration Toolkit

**Scope.** Read-only review of `sentinelSCA/sentinel-integration-toolkit` at commit `bc21b40`. The repository is not Parmana's and is not evidence for Parmana's claims.

**Claims checked against the source (confirmed):**

- Ed25519 verification against an independently configured key (`src/sentinel_toolkit/verification/verifier.py`).
- Identity, action, capability and expiry checks in the verifier.
- Action binding by byte equality with the snapshot, not by hash comparison.
- Atomic consumption of request and permit identifiers in one `BEGIN IMMEDIATE` transaction (`src/sentinel_toolkit/enforcement/sqlite_store.py`).
- No automatic retry after an uncertain dispatch (`src/sentinel_toolkit/enforcement/guard.py`).
- The limitations listed in `docs/SECURITY_MODEL.md`.

**One overstatement corrected.** The assessment called the action binding "exact action snapshot and SHA-256". The comparison is byte equality. SHA-256 is recorded as metadata only.

**Test count not confirmed.** The qualification record ties 191 unique tests to an earlier commit (`2938e3a`), which is not in the shallow clone. Counting `def test_` in the current tree gives 178. The difference is unexplained.

**CI run.** Sentinel's locked CI runner (`ci/check.sh`) under CPython 3.12, at `bc21b40`, exited 0. Locked wheelhouse 10/10. Installation modes 3/3 (wheel-core, sdist-core, wheel-boxlite). Installed regression 573/573 executions (191 unique tests). The runner reports that no real microVM was executed.

**Not verified:** the production authorization service is proprietary, as the assessment says; this was not checked in the code.

## Checks

- [x] Each factual claim in this record was checked against the repository, or the Sentinel source, or the command output recorded in `ASSURANCE_RESULTS.md`.
- [x] Package names match `packages/*/package.json` (`@parmana/runtime`, `@parmana/execution-control`).
- [x] Commands match `package.json` scripts: `build:packages`, and `vitest run`.
- [x] Workflow names: not applicable; no workflow changed.
- [x] Owner decision recorded in `docs/ASSURANCE_DECISIONS.md` on its own branch (PR #931). Not on this branch yet.
- [x] Earlier results entries were not rewritten. The only change to `ASSURANCE_RESULTS.md` is an appended entry.
- [x] `npx prettier --check` passes on the changed files (run 2026-12-06, after formatting).

## Not verified

- `docs/assurance/COVERAGE_REGISTER.md`: whether principle 4 changes an execution coverage row. Not reviewed.
- Full repository `npm test`, the pre-push preflight, and the database-backed tests. Not run: the test database is not available in this container.
- Item 4 after-dispatch behaviour (evidence build or attach failing after the connector succeeded): covered by code reading only.
- Reconciliation of an execution left in `EXECUTING`: the reconcile tests were not extended.
- Whether the commit is signed: the signing key file on this machine is empty.
- The production authorization service of Sentinel: not checked.

## Open items

1. Add a test for an error after the connector succeeded (evidence build or attach throws), asserting the execution stays `EXECUTING`.
2. Confirm reconciliation can resolve an execution left `EXECUTING` by this change.
3. Push `claude/d33-implementation` through the pre-push preflight, then open a PR. The branch is not pushed yet, and the commits are unsigned.
4. Merge PR #931 so the owner decision is on `main`.
5. Principles 1, 2, 3, 5, 6 and 7 remain open work items. Principle 3 touches frozen files and needs owner review first.
6. Review `COVERAGE_REGISTER.md` for principle 4 coverage.
