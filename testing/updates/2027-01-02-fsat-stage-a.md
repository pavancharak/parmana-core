# Documentation update: FSAT Stage A journey, tests 01 to 15

- **Date:** 2027-01-02
- **Trigger:** "document all" (owner)
- **Commit:** `c53fd207` (tested). Documentation commits follow it on the same branch.
- **Branch:** `claude/fsat-executor-restart` (pull request #1188)

## Documents checked

| Document                                      | Changed      | Reason                                                                                                                                |
| --------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`              | no           | No plan, phase or exit criterion changed. FSAT is a separate plan (`docs/product/FSAT-PLAN.md`).                                      |
| `docs/ASSURANCE_TESTING_STANDARD.md`          | no           | No requirement or mapping changed.                                                                                                    |
| `docs/ASSURANCE_RESULTS.md`                   | yes          | New dated entry for the journey run, with the observed outputs only. Earlier entries not changed.                                     |
| `docs/ASSURANCE_DECISIONS.md`                 | no           | No owner decision was recorded. Merge order and the database-run location are open (see open items).                                  |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`          | no           | The plan's phases and rules did not change.                                                                                           |
| `CLAUDE.md`                                   | no           | The rules did not change.                                                                                                             |
| `docs/assurance/COVERAGE_REGISTER.md`         | yes          | Revoked-grant row, durable-outcome row, and a new timeout row updated for FSAT tests 07, 12 and 13. Section 4a added with the limits. |
| `docs/assurance/OPEN_ITEMS.md`                | yes          | Section 7 added: FSAT-1 to FSAT-8. Existing rows not changed.                                                                         |
| `docs/product/FSAT-PLAN.md`                   | yes          | Status summary for the 15 tests, with the evidence of each.                                                                           |
| `testing/templates/assurance-run-report.json` | not produced | No mutation run. The report format is for the standard's mutation and assurance runs.                                                 |

## Checks

- [x] Each factual claim was checked against the repository. The journey results are from the owner's run output and the sandbox run output recorded in the results entry. Commit SHAs are those pushed to the branch.
- [x] Package names match `packages/*/package.json`. No package names were changed.
- [x] Commands match `package.json` scripts. The journey command is `node scripts/fsat/full-check.mjs`; the executor build is `npm run build`.
- [x] Workflow names match `.github/workflows/`. No workflow was changed.
- [x] No policy, exit criterion or acceptance principle changed, so no decision record is needed.
- [x] Earlier results entries were not rewritten. The test 13 correction in the FSAT plan is a dated note.
- [x] `npx prettier --check` passes on the changed Markdown files.

## Not verified

- The verifier checkout's commit on the owner's machine: not recorded.
- Test 12 in CI: no database; not run.
- Core's recording of an unknown outcome in the runtime: not on the journey, so not claimed.

## Open items

1. FSAT-1 to FSAT-8 in `docs/assurance/OPEN_ITEMS.md`, section 7.
