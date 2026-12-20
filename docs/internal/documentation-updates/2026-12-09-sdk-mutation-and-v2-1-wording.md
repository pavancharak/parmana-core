# Documentation update: SDK mutation checks and V2-1 status wording

- **Date:** 2026-12-09
- **Trigger:** "Close whats open best long term permanent fix"
- **Commit:** code tested `f2121124`; this record is in the commit that adds it
- **Branch:** `ccr-36c9ae6f-4kohic`

## Documents checked

| Document                                                                                                                                                 | Changed | Reason                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md`                                                                                                                           | yes     | V2-1 status now "Closed in engineering; owner sign-off pending", matching the text of the row.                 |
| `docs/ASSURANCE_RESULTS.md`                                                                                                                              | yes     | New dated entry for the SDK mutation checks. Earlier entries not changed.                                      |
| `docs/internal/documentation-updates/2026-12-09-sdk-mutation-and-v2-1-wording.md`                                                                        | yes     | This record.                                                                                                   |
| `docs/internal/documentation-updates/2026-12-09-cross-process-serialisation.md`                                                                          | no      | Earlier record kept as written. Its "SDK mutation runs not run" line is superseded by the results entry above. |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/ASSURANCE_DECISIONS.md`, `docs/ASSURANCE_TESTING_OVERVIEW.md`, `CLAUDE.md` | no      | No plan, phase, exit criterion, decision or repository instruction changed.                                    |

## Checks

- [x] Both SDK mutations were run, and each targeted test failed. Both source files were restored and confirmed with `cmp`.
- [x] The V2-1 row wording matches the engineering status; no owner decision was recorded.
- [x] `npx prettier --check` on the changed Markdown.
- [x] Earlier results entries were not rewritten.

## Not verified

- A full `npm test` run for this entry: not run, since no code changed in it.
- Mutation checks beyond the header for the SDKs: not run.

## Open items

1. Owner sign-off on the 24-hour idempotency key retention. `docs/assurance/OPEN_ITEMS.md` V2-1.
2. Local signature verification of commits needs the signing key on the environment.
