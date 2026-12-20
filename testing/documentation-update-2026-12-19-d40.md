# Documentation update: D40 offline checks for records, step-up and source answers

- **Date:** 2026-12-19
- **Trigger:** "documentall" (document the D40 work and the record-level check)
- **Commit:** `81cb0cba` (core generator); documentation changes are in the commit that adds this file
- **Branch:** `ccr-56be3a77-ya84iu` (core and verifier)

## Documents checked

| Document                             | Changed | Reason                                                                                                    |
| ------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`     | no      | No plan, phase or exit criterion changed.                                                                 |
| `docs/ASSURANCE_TESTING_STANDARD.md` | no      | No standard requirement or mapping changed.                                                               |
| `docs/ASSURANCE_RESULTS.md`          | yes     | Appended the dated entry "2026-12-19: D40 offline checks for a whole record, step-up and source answers". |
| `docs/ASSURANCE_DECISIONS.md`        | yes     | D40 entry: record-level check result, and the three open items. Earlier entries not changed.              |
| `docs/ASSURANCE_TESTING_OVERVIEW.md` | no      | Explains the plan, which did not change.                                                                  |
| `CLAUDE.md`                          | no      | Rules did not change.                                                                                     |
| `docs/assurance/OPEN_ITEMS.md`       | yes     | VERIFIER-APPROVAL row: record-level check, and the remaining open items.                                  |
| `docs/assurance/D29-DRAFT.md`        | yes     | Open item 4: record-level check result, and the runtime-record gap.                                       |
| `docs/site/changelog.mdx`            | no      | The 19 December entries already describe the user-facing change. The check adds no new behaviour.         |
| `scripts/generate-d40-vectors.ts`    | yes     | Header comment now describes the third section, which writes `execution-record.json`.                     |
| `parmana-verifier/docs/FORMAT.md`    | no      | The record format is unchanged. The D40 section already covers source answers and step-up.                |

## Checks

- [x] Each factual claim was checked against the repository. Evidence: `git log` for commits `81cb0cba` and `ae05963`; the generator output in `/root/scratch-d40-vectors/out2`; the verifier suites below.
- [x] Package names match `packages/*/package.json`. The changed code is in `packages/shared`, `packages/runtime`, `packages/api`, `packages/crypto`, `packages/storage`.
- [x] Commands match `package.json` scripts. `npm test` in the verifier is the script that ran. Core uses `npx tsx scripts/generate-d40-vectors.ts <out-dir>`.
- [x] Workflow names match `.github/workflows/`. Not changed in this update.
- [x] No policy, exit criterion or acceptance principle changed.
- [x] Earlier results entries were not rewritten. The results-log append changed no earlier line; the diff check showed zero removed lines.
- [x] `npx prettier --check` passes on the changed files (`ASSURANCE_RESULTS.md`, `ASSURANCE_DECISIONS.md`, `OPEN_ITEMS.md`, `D29-DRAFT.md`, `generate-d40-vectors.ts`).

## Not verified

- A runtime-produced execution authorization and record through the offline verifier: not run. The generator builds the record itself.
- Core full vitest suite at `81cb0cba`: not run in this update.
- Mutation testing: not applicable; no mutation run.

## Open items

1. Make the generator use the runtime path for the authorization, or add a runtime-produced vector, and verify it offline.
2. Decide how the step-up nonce is checked across records (owner decision).
3. Decide whether core enforces that checker keys appear in the trust file's `approvers` section (owner decision).
4. PR #999 is unchanged. No pull request has been opened for this update.
