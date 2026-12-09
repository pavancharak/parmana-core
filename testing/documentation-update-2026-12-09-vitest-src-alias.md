# Documentation update: Vitest resolves workspace packages to src

- **Date:** 2026-12-09
- **Trigger:** "document all", following the alias change in `vitest.config.ts` (PR #940)
- **Commit:** code change `ae235aa`. This documentation update is the commit that adds this file, on the same branch.
- **Branch:** `claude/great-dijkstra-s2p32j`

## Documents checked

| Document                             | Changed | Reason                                                                                                                    |
| ------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`     | no      | Plan, phases and exit criteria unchanged. It lists `vitest.config.ts` as a file only.                                     |
| `docs/ASSURANCE_TESTING_STANDARD.md` | no      | No requirement or mapping changed.                                                                                        |
| `docs/ASSURANCE_RESULTS.md`          | yes     | Dated entry appended for the baseline and after runs and the probe. Earlier entries not touched.                          |
| `docs/ASSURANCE_DECISIONS.md`        | no      | No owner decision was taken.                                                                                              |
| `docs/ASSURANCE_TESTING_OVERVIEW.md` | no      | Phases and rules unchanged.                                                                                               |
| `CLAUDE.md`                          | no      | Rules unchanged.                                                                                                          |
| `CONTRIBUTING.md`                    | yes     | Step 2 said tests import packages through `dist/`. Now 14 packages resolve to `src/`; remaining `dist/` uses listed.      |
| `docs/assurance/TEST_REACH.md`       | yes     | Dated note added. The measurement predates the alias and was not re-run.                                                  |
| `docs/assurance/OPEN_ITEMS.md`       | yes     | TEST-1 and TEST-2 added to section 3. Table realigned by Prettier.                                                        |
| `CHANGELOG.md`                       | no      | The change is not user-visible: it affects test resolution only, not the published packages or CLI behaviour.             |
| `docs/assurance/EXECUTION_PLAN.md`   | no      | Its statement that `npm run build:packages` must run before testing remains true, because the freshness check still runs. |

## Checks

- [x] Each factual claim was checked against the repository. The alias list in `vitest.config.ts` matches the 14 `packages/*` directories that have `src/index.ts`. The `dist/` exceptions were checked: `packages/api` and `packages/governance-ui` have no `src/index.ts`, and `packages/envelope-verifier` exports `./express`.
- [x] Package names match `packages/*/package.json`. Checked for the 14 aliased packages.
- [x] Commands match `package.json` scripts. `build:packages` exists and was run with exit code 0.
- [x] Workflow names match `.github/workflows/`. Not applicable: no workflow changed, and none is named in the changed text.
- [x] Any policy, exit criterion or acceptance principle change has an owner decision recorded. Not applicable: none changed.
- [x] Earlier results entries were not rewritten. The results log change is additions only (41 lines, 0 deleted).
- [x] `npx prettier --check` passes on the changed files (CONTRIBUTING.md, the two assurance docs, ASSURANCE_RESULTS.md, vitest.config.ts and this file).

## Not verified

- TEST_REACH counts after the alias: not re-measured. The script `scripts/assurance-test-reach.mjs` was not run, so the dated note says so.
- The three failing test files with no recorded diagnostic: not diagnosed in the original run. The later full run passed with no failures, so the cause was the unbuilt `typescript/` package (see the correction in ASSURANCE_RESULTS.md, 2026-12-09).

## Open items

1. TEST-1: `api`, `governance-ui`, the `./express` subpath, TypeScript path mapping, and the freshness check in `vitest.global-setup.ts`.
2. TEST-2 is closed: the failure was an unbuilt `typescript/` package, not a permanent problem.
3. Re-run `scripts/assurance-test-reach.mjs` and record the result.
