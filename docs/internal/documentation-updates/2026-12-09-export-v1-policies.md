# Documentation update: read-only export of v1 policies

- **Date:** 2026-12-09
- **Trigger:** "Best long term permanent fix", for the production inventory the v1-to-v2 migration needs
- **Commit:** code and documents tested at `725969ca`; this record is in the commit that adds it
- **Branch:** `ccr-36c9ae6f-4kohic`

## Documents checked

| Document                                                                                                                                                                      | Changed | Reason                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------- |
| `docs/internal/design/POLICY-V1-TO-V2-MIGRATION.md`                                                                                                                           | yes     | Step 1 gives the export command and says the output holds policy rules and must not be committed. |
| `docs/ASSURANCE_RESULTS.md`                                                                                                                                                   | yes     | New dated entry. Earlier entries not changed.                                                     |
| `scripts/export-v1-policies.ts`, `scripts/tests/export-v1-policies.test.ts`                                                                                                   | new     | The script and its unit tests. The script's header describes what it reads and writes.            |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/ASSURANCE_DECISIONS.md`, `docs/ASSURANCE_TESTING_OVERVIEW.md`, `CLAUDE.md`, `testing/README.md` | no      | No plan, phase, exit criterion, decision, standard or repository instruction changed.             |

## Checks

- [x] The export ran against the test database with test-only rows. A write inside its read-only transaction was refused.
- [x] `summarise` unit tests pass.
- [x] `npm test` passes (5,161 tests).
- [x] `tsc --noEmit` and `npx prettier --check` pass.

## Not verified

- The script has not been run against production.

## Open items

1. The production export is still to be run by someone with production read access.
