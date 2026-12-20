# Documentation update: Postgres serialisation proof for policy version 2

- **Date:** 2026-12-09
- **Trigger:** "Best long term permanent fix", for the remaining caveat that the Postgres path did not prove serialisation
- **Commit:** code tested `c9fd4c80` plus the change in this commit
- **Branch:** `ccr-36c9ae6f-4kohic`

## Documents checked

| Document                                                                                                                                                 | Changed | Reason                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_RESULTS.md`                                                                                                                              | yes     | New dated entry for the advisory-lock test and the mutation check. Earlier entries not changed.       |
| `docs/internal/documentation-updates/2026-12-09-postgres-serialisation-proof.md`                                                                         | yes     | This record.                                                                                          |
| `docs/assurance/OPEN_ITEMS.md`                                                                                                                           | no      | V2-1 still awaits the owner. The two-process test is a new limitation, recorded in the results entry. |
| `docs/internal/runbooks/POLICY-V2-ENABLEMENT.md`                                                                                                         | no      | The runbook does not describe the test, and its statements remain true.                               |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/ASSURANCE_DECISIONS.md`, `docs/ASSURANCE_TESTING_OVERVIEW.md`, `CLAUDE.md` | no      | No plan, phase, exit criterion, decision or repository instruction changed.                           |

## Checks

- [x] The test is in `packages/api/tests/integration/policy-v2-concurrent-decisions.integration.test.ts`. It passes with the lock, and fails when the advisory lock is removed (mutation run recorded in the results entry).
- [x] `npm test` at the repository root: exit 0, 4999 tests passed.
- [x] `npx prettier --check` passes on the changed test file.
- [x] Earlier results entries were not rewritten.

## Not verified

- Cross-process serialisation with two Node processes: not run.

## Open items

1. Two-process serialisation test is not written.
2. Idempotency key retention of 24 hours needs the owner's decision. `docs/assurance/OPEN_ITEMS.md` V2-1.
