# Documentation update: executor deployed to production (D45)

- **Date:** 2027-01-02
- **Trigger:** "document all", after parmana-executor #21 was deployed to production
- **Commit:** the commit that adds this file (the SHA is in the git log)
- **Branch:** `claude/docs-executor-deployed`

## Deploy record

- Workflow: `Deploy production` in `pavancharak/parmana-executor`, run `53250386258`, on `main`.
- Result: every step succeeded: deploy to Vercel, 30 second wait, health and refusal checks.
- Approval: the `production` environment was approved by the owner.
- The checks confirm the service is up and still refuses bad requests. They do not exercise the new `502 EXECUTION_OUTCOME_UNKNOWN` answer.

## Documents checked

| Document                                      | Changed | Reason                                                                          |
| --------------------------------------------- | ------- | ------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`              | no      | The plan did not change.                                                        |
| `docs/ASSURANCE_TESTING_STANDARD.md`          | no      | The standard did not change.                                                    |
| `docs/ASSURANCE_RESULTS.md`                   | no      | No assurance check was run for this update.                                     |
| `docs/ASSURANCE_DECISIONS.md`                 | yes     | D45 status records the production deploy and what the post-deploy checks cover. |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`          | no      | The plan's phases and rules did not change.                                     |
| `CLAUDE.md`                                   | no      | The rules did not change.                                                       |
| `docs/assurance/OPEN_ITEMS.md`                | yes     | ACC-1 records the executor's production deploy.                                 |
| `docs/product/D45-D46-IMPLEMENTATION-PLAN.md` | yes     | The aligned executor change is recorded as deployed.                            |
| `docs/product/D45-STEP4-PLAN.md`              | yes     | Status records the executor deploy.                                             |
| `parmana-executor/docs/API.md`                | no      | Updated in #21, before the deploy. Still accurate.                              |
| `parmana-executor/docs/END-TO-END.md`         | no      | The `502 EXECUTION_OUTCOME_UNKNOWN` row (line 189) still matches the behaviour. |
| `parmana-executor/docs/PROCESS-RECORD.md`     | no      | A record of the 2026-10 Render setup. Not a deploy log, so no entry was added.  |

## Checks

- [x] Deploy result checked with `gh api` on run `53250386258`: `completed`, `success`, every job and step `success`.
- [x] Merged state of core #1179, #1180, #1181, executor #21 and verifier #70, #71 checked in earlier steps of this session.
- [x] No policy, exit criterion or acceptance principle changed.
- [x] Earlier results entries were not rewritten.
- [x] `npx prettier --check` run on the changed Markdown files.

## Not verified

- The unknown-outcome answer on production. It needs a real release that hits an ambiguous vendor failure.
- The repeat-after-unknown `409` against the production release ledger.

## Open items

1. Decide the repeat-after-unknown behaviour: keep `409`, or store the unknown answer so repeats get `502`.
2. Step 6 of D45: stop writing the old boolean. Needs its own decision.
3. A production check of the unknown answer, when a real ambiguous failure happens or a controlled test is approved.
