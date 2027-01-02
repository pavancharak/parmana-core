# Documentation update: executor refusal recorded as a refusal

- **Date:** 2027-01-02
- **Trigger:** "document all" (owner)
- **Commit:** `10c08242` on `main` (code change, PR #1194)
- **Branch:** `claude/docs-refusal-recorded`

## Documents checked

| Document                                      | Changed | Reason                                                                                              |
| --------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`              | no      | No plan, phase or exit criterion changed.                                                           |
| `docs/ASSURANCE_TESTING_STANDARD.md`          | no      | No requirement or mapping changed.                                                                  |
| `docs/ASSURANCE_RESULTS.md`                   | yes     | Dated note on the refusal change and the sandbox journey run. No earlier entry rewritten.           |
| `docs/ASSURANCE_DECISIONS.md`                 | no      | The owner chose the recommended option in conversation; no decision record was written here.        |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`          | no      | The plan's phases and rules did not change.                                                         |
| `CLAUDE.md`                                   | no      | The rules did not change.                                                                           |
| `docs/assurance/OPEN_ITEMS.md`                | yes     | FSAT-3 closed with a dated note. FSAT-2, FSAT-4 and FSAT-9 unchanged.                               |
| `docs/assurance/COVERAGE_REGISTER.md`         | yes     | New row: a refusal before release is recorded as a refusal, with its tests and what is not covered. |
| `docs/product/FSAT-PLAN.md`                   | yes     | The finding on refusals is marked resolved; test 13 unchanged.                                      |
| `testing/templates/assurance-run-report.json` | no      | No mutation run.                                                                                    |

## Checks

- [x] Each factual claim was checked against the source: executor `src/execution-service.ts` (403 at the refusal check, before the claim; 502 for ambiguous failures) and core's adapter and runtime.
- [x] Test counts match the run output: adapter tests 51 pass; execution-gateway and runtime 664 pass; journey PASS 16, BLOCKED 1.
- [x] Earlier results entries were not rewritten. The change is a dated note.
- [x] `npx prettier --check` passes on the changed Markdown files.

## Not verified

- Test 12 in this sandbox: not run (no database). Not run in CI.
- The owner's machine after pulling `main`: not run.
- Production recording of refusals: not measured.
- The coverage register row for the provider timeout (line 20) has two of its four cells; its "Not covered" and "Evidence" cells are missing. Not changed here: recorded for the owner to decide what it should say.

## Open items

1. FSAT-2 (stamp builds with their commit) and FSAT-9 (owner's checkout on `main`) remain open in `docs/assurance/OPEN_ITEMS.md`.
2. FSAT-4 (real grant store for tests 07, 10 and 11) and the decisions on test 12 remain open.
