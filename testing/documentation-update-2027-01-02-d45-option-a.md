# Documentation update: D45 Option A chosen and merged

- **Date:** 2027-01-02
- **Trigger:** "do items 2 and 3" after the owner chose Option A and the executor and verifier pull requests merged
- **Commit:** the commit that adds this file (the SHA is in the git log)
- **Branch:** `claude/docs-d45-option-a`

## Documents checked

| Document                                      | Changed | Reason                                                                                                                             |
| --------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`              | no      | The plan and its phases did not change.                                                                                            |
| `docs/ASSURANCE_TESTING_STANDARD.md`          | no      | The standard did not change.                                                                                                       |
| `docs/ASSURANCE_RESULTS.md`                   | no      | No assurance check was run for this update.                                                                                        |
| `docs/ASSURANCE_DECISIONS.md`                 | yes     | D45 status: Option A chosen; steps 1 to 4 merged (#1173 to #1179); executor #21 and verifier #70 merged. ACC-1 effect row updated. |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`          | no      | The plan's phases and rules did not change.                                                                                        |
| `CLAUDE.md`                                   | no      | The rules did not change.                                                                                                          |
| `docs/assurance/OPEN_ITEMS.md`                | yes     | ACC-1 shows Option A chosen and steps 1 to 4 merged. Step 6 not started.                                                           |
| `docs/product/D45-D46-IMPLEMENTATION-PLAN.md` | yes     | Remaining-steps list: steps 1 to 4 done; step 6 not started.                                                                       |
| `docs/product/D45-STEP4-PLAN.md`              | yes     | Status line: Option A done. Whole-record verifier tests described as on a branch, not merged.                                      |

## Checks

- [x] Merged state of core #1179, executor #21 and verifier #70 checked with `gh api` in this session.
- [x] Verifier test counts: `npm test` in parmana-verifier on `claude/d45-unknown-record-test` passed 280 of 280, from the run in this session.
- [x] Executor test counts: 480 passed, 14 skipped, from the run before executor #21 was opened.
- [x] No policy, exit criterion or acceptance principle changed, so no owner decision record was needed beyond the existing D45 decision, which the owner made in this session.
- [x] Earlier results entries were not rewritten.
- [x] `npx prettier --check` run on the changed Markdown files.

## Not verified

- The whole-record verifier tests are on `claude/d45-unknown-record-test` and not yet merged. The decisions record says so.
- Executor #21 is not deployed. No production behaviour was checked.
- The repeat-after-unknown `409` in the executor against the production release ledger.

## Open items

1. Deploy of executor #21, which needs owner approval.
2. Merge of the whole-record verifier tests (parmana-verifier branch `claude/d45-unknown-record-test`).
3. Decision on the repeat-after-unknown behaviour in the executor (`409` today).
4. Step 6 of D45: stop writing the old boolean. Needs its own decision.
