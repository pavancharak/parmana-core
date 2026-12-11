# Documentation update: unused scenario policy copies removed

- **Date:** 2026-12-09
- **Trigger:** owner go-ahead to delete the unused `policy.json` copies under `examples/scenarios/`
- **Commit:** code tested at `f7735cc1`; this record is in the commit that adds it
- **Branch:** `ccr-36c9ae6f-4kohic`

## Documents checked

| Document                                                                                                                                                                      | Changed | Reason                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------- |
| `examples/scenarios/expense-approval/README.md`                                                                                                                               | yes     | The `policy.json` row in the file table is removed; the file no longer exists.        |
| `examples/scenarios/purchase-order/README.md`                                                                                                                                 | yes     | The `policy.json` row in the file table is removed.                                   |
| `docs/internal/design/POLICY-V1-TO-V2-MIGRATION.md`                                                                                                                           | yes     | Open item 4 marked done. The inventory text says the copies were removed.             |
| `docs/ASSURANCE_RESULTS.md`                                                                                                                                                   | yes     | New dated entry. Earlier entries not changed.                                         |
| `examples/README.md`, `docs/internal/testing/policy-coverage.md`                                                                                                              | no      | They reference the scenario `run.ts` files only, which still exist.                   |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/ASSURANCE_DECISIONS.md`, `docs/ASSURANCE_TESTING_OVERVIEW.md`, `CLAUDE.md`, `testing/README.md` | no      | No plan, phase, exit criterion, decision, standard or repository instruction changed. |

## Checks

- [x] Before deletion, nothing referenced the two paths. Both scenario scripts and the shared approval helper read `fixtures/policies`.
- [x] Both scenarios run to exit 0 through `npm run examples`.
- [x] `npm test` passes (5,159 tests).
- [x] Earlier results entries were not rewritten.

## Not verified

- Nothing outside this repository was checked for copies of these files.

## Open items

None from this change.
