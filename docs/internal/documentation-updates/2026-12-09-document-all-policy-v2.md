# Documentation update: all documents for the policy v2 decision path

- **Date:** 2026-12-09
- **Trigger:** "Document all", after the open items V2-1 to V2-4 were closed and D35 was recorded
- **Commit:** this record is in the commit that adds it; the code it describes is at `52587665` and earlier on `ccr-36c9ae6f-4kohic`
- **Branch:** `ccr-36c9ae6f-4kohic`

## Scope

Every document that describes policy v2 decisions, idempotency keys, serialisation, the SDK header, the retention decision, or the tests that prove them. Found by searching `docs/` and `testing/` for the terms "24 hours", "engineering default", "owner sign-off", "race test", "cross-process", "two-process" and "serialis".

## Documents checked

| Document                                                                                                                                       | Changed        | Reason                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------- |
| `docs/internal/runbooks/POLICY-V2-ENABLEMENT.md`                                                                                               | yes            | Retry paragraph: the 24-hour window cites D35 as the owner's decision; serialisation holds across processes.     |
| `docs/assurance/OPEN_ITEMS.md`                                                                                                                 | no (this pass) | V2-1 closed by D35 and V2-2 names the cross-process test in the previous commits.                                |
| `docs/ASSURANCE_DECISIONS.md`                                                                                                                  | no (this pass) | D35 recorded in `52587665`.                                                                                      |
| `docs/ASSURANCE_RESULTS.md`                                                                                                                    | no (this pass) | Entries for each run are in place; earlier entries not changed.                                                  |
| `docs/developer-portal/CHANGELOG.md`                                                                                                           | no             | The 24-hour statement is accurate. The decision is internal; the external wording does not change.               |
| `docs/developer-portal/sdk/typescript.md`, `python.md`, method indexes                                                                         | no             | Idempotency option and argument already documented; the retention window is stated as 24 hours.                  |
| `openapi/openapi.yaml`, bundles, `docs/site/openapi.bundled.yaml`                                                                              | no             | Header description states 24 hours and serialisation; regenerated earlier, still in sync.                        |
| `docs/site/build-book/reference-sdk.mdx`                                                                                                       | no             | Generated; the drift test passes.                                                                                |
| `docs/internal/designs/TEST-DATABASE-CONFIG.md`                                                                                                | no             | Describes database suite setup, not policy v2 tests; the new worker needs only the existing `TEST_DATABASE_URL`. |
| `docs/internal/documentation-updates/2026-12-09-*.md` (earlier records)                                                                        | no             | Kept as written; each is superseded by later records where noted.                                                |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/ASSURANCE_TESTING_OVERVIEW.md`, `CLAUDE.md`, `testing/README.md` | no             | No plan, phase, exit criterion, standard, or repository instruction changed.                                     |

## Checks

- [x] Each changed statement was checked against the code: the window is `IDEMPOTENCY_RETENTION_MS` (24 hours), and the lock is `PolicyV2Store.withCapabilityLock` (in-process queue, then Postgres advisory lock).
- [x] `npx prettier --write` on the changed runbook.
- [x] Earlier results entries and records were not rewritten.

## Not verified

- The runbook change is wording only; no test run was needed.

## Open items

None from V2 remain open in `docs/assurance/OPEN_ITEMS.md`. Local signature checks and mutation runs beyond the SDK headers are recorded as "not run" in the results log, not as open decisions.
