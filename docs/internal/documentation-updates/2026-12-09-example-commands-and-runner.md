# Documentation update: example commands, runner selection, and the v1 migration inventory

- **Date:** 2026-12-09
- **Trigger:** "Best long term permanent fix", after the empty tutorial policy file was removed
- **Commit:** code and documents tested at `4731f006`; this record is in the commit that adds it
- **Branch:** `ccr-36c9ae6f-4kohic`

## Documents checked

| Document                                                                                                                                                                      | Changed | Reason                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 12 example READMEs under `examples/tutorials/` and `examples/scenarios/`                                                                                                      | yes     | `npm run example --` replaced by `npm run examples --`, the script defined in `package.json`.                                                |
| `examples/tutorials/04-policy-router/README.md`                                                                                                                               | yes     | The flow diagram names `fixtures/policies/<policyId>/<version>/policy.json`, the path the router reads.                                      |
| `docs/internal/design/POLICY-V1-TO-V2-MIGRATION.md`                                                                                                                           | yes     | Corrected the older-shape row: the scenario copies are not read by their scripts; the v1 loadability claim is unverified. Open item 4 added. |
| `docs/ASSURANCE_RESULTS.md`                                                                                                                                                   | yes     | New dated entry, with a correction to the migration inventory. Earlier entries not changed.                                                  |
| `scripts/run-examples.ts`                                                                                                                                                     | yes     | Names given on the command line select examples. The code comment at the selection explains it.                                              |
| `docs/developer-portal/*`, `docs/site/*`, `openapi/*`                                                                                                                         | no      | No reference to the example runner or its command.                                                                                           |
| `docs/ASSURANCE_TESTING_PLAN.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/ASSURANCE_DECISIONS.md`, `docs/ASSURANCE_TESTING_OVERVIEW.md`, `CLAUDE.md`, `testing/README.md` | no      | No plan, phase, exit criterion, decision, standard or repository instruction changed.                                                        |

## Checks

- [x] The runner selection was run: `npm run examples -- expense-approval` runs one example and exits 0.
- [x] The singular command was confirmed to fail (`Missing script: "example"`).
- [x] `scripts/tests/example-docs.test.ts` passes (122 checks), and fails on the singular command or an unknown example.
- [x] `npx prettier --check` on the changed files.
- [x] Earlier results entries were not rewritten; the correction is a dated note.

## Not verified

- Whether the older-shape policy files load under the v1 schema.

## Open items

1. Decide whether the unused `policy.json` copies under `examples/scenarios/` should be removed.
