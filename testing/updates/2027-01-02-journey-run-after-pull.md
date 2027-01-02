# Documentation update: FSAT journey run after a pull

- **Date:** 2027-01-02
- **Trigger:** "document all" (owner)
- **Commit:** `ecb4f2af` (core, tested on the owner's machine); `cfdc7da8` on `main` is the base of this update
- **Branch:** `claude/docs-journey-run-2027-01-02`

## Documents checked

| Document                                      | Changed      | Reason                                                                                                            |
| --------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`              | no           | No plan, phase or exit criterion changed.                                                                         |
| `docs/ASSURANCE_TESTING_STANDARD.md`          | no           | No requirement or mapping changed.                                                                                |
| `docs/ASSURANCE_RESULTS.md`                   | yes          | New dated entry for the owner's run after a pull, with both runs (before and after the rebuild).                  |
| `docs/ASSURANCE_DECISIONS.md`                 | no           | No owner decision was recorded.                                                                                   |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`          | no           | The plan's phases and rules did not change.                                                                       |
| `CLAUDE.md`                                   | no           | The rules did not change.                                                                                         |
| `docs/assurance/OPEN_ITEMS.md`                | yes          | Dated note on FSAT-2 (partly addressed) and new FSAT-9 (checkout on the wrong branch). Existing rows not changed. |
| `docs/assurance/COVERAGE_REGISTER.md`         | no           | The run does not change any claim's coverage.                                                                     |
| `docs/product/FSAT-PLAN.md`                   | yes          | Summary of the run on the owner's machine, with the open gap.                                                     |
| `testing/templates/assurance-run-report.json` | not produced | No mutation run.                                                                                                  |

## Checks

- [x] Each factual claim was checked against the run output the owner pasted. Commits are those the owner's pulls reported.
- [x] Commands match the journey's documented command (`node scripts/fsat/full-check.mjs`) and the executor's `npm run build`.
- [x] Earlier entries were not rewritten. Corrections are dated notes.
- [x] `npx prettier --check` passes on the changed Markdown files.

## Not verified

- Why the build-freshness check passed on the first run: not known. Recorded as an open item.
- Test 12 in CI: not run.

## Open items

1. FSAT-2 (stamp builds with their commit) and FSAT-9 (owner's checkout on `main`) in `docs/assurance/OPEN_ITEMS.md`.
