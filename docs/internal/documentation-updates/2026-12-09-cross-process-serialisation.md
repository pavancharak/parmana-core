# Documentation update: cross-process serialisation tests for policy version 2

- **Date:** 2026-12-09
- **Trigger:** "Close whats open best long term permanent fix", for the open item "two-process serialisation test not written"
- **Commit:** code tested `45b05f20` plus the change in this commit
- **Branch:** `ccr-36c9ae6f-4kohic`

## Documents checked

| Document                                                                                                                                                 | Changed | Reason                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_RESULTS.md`                                                                                                                              | yes     | New dated entry for the cross-process tests and the mutation runs. Earlier entries not changed.            |
| `docs/assurance/OPEN_ITEMS.md`                                                                                                                           | yes     | V2-2 row now names the test that proves cross-process serialisation.                                       |
| `docs/internal/documentation-updates/2026-12-09-cross-process-serialisation.md`                                                                          | yes     | This record.                                                                                               |
| `docs/internal/documentation-updates/2026-12-09-postgres-serialisation-proof.md`                                                                         | no      | Earlier record kept as written. Its "not run" line about cross-process tests is superseded by this record. |
| `docs/internal/runbooks/POLICY-V2-ENABLEMENT.md`, `docs/developer-portal/CHANGELOG.md`                                                                   | no      | Neither describes the tests, and their statements remain true.                                             |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/ASSURANCE_DECISIONS.md`, `docs/ASSURANCE_TESTING_OVERVIEW.md`, `CLAUDE.md` | no      | No plan, phase, exit criterion, decision or repository instruction changed.                                |

## Checks

- [x] The two cross-process tests are in `packages/api/tests/integration/policy-v2-concurrent-decisions.integration.test.ts`, and the worker is in `packages/api/tests/helpers/policy-v2-worker.ts`. All four tests in the file pass.
- [x] Mutation: removing the advisory lock fails both lock tests. The two-decision cross-process test still passes under that mutation, and the record says so.
- [x] `npm test` at the repository root: exit 0, 5001 tests passed.
- [x] `tsc --noEmit` and `npx prettier --check` pass on the changed files.
- [x] Earlier results entries and the earlier documentation record were not rewritten.

## Not verified

- Python and TypeScript SDK mutation runs: not run.

## Open items

1. Idempotency key retention of 24 hours needs the owner's decision. `docs/assurance/OPEN_ITEMS.md` V2-1.
2. Local signature verification of commits needs the signing key on the environment.
