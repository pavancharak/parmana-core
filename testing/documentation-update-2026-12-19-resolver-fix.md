# Documentation update: resolver keeps a source's signed answer without sourceProof

- **Date:** 2026-12-19
- **Trigger:** "fix the resolver defect"
- **Commit:** the fix and this update are in the commit that adds this file
- **Branch:** `ccr-56be3a77-ya84iu`

## Documents checked

| Document                             | Changed | Reason                                                                              |
| ------------------------------------ | ------- | ----------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`     | no      | No plan, phase or exit criterion changed.                                           |
| `docs/ASSURANCE_TESTING_STANDARD.md` | no      | No standard requirement or mapping changed.                                         |
| `docs/ASSURANCE_RESULTS.md`          | yes     | Appended "2026-12-19: resolver keeps a source's signed answer without sourceProof". |
| `docs/ASSURANCE_DECISIONS.md`        | yes     | D40: defect marked fixed.                                                           |
| `docs/ASSURANCE_TESTING_OVERVIEW.md` | no      | Explains the plan, which did not change.                                            |
| `CLAUDE.md`                          | no      | Rules did not change.                                                               |
| `docs/assurance/OPEN_ITEMS.md`       | yes     | VERIFIER-APPROVAL row: defect marked fixed.                                         |
| `docs/assurance/D29-DRAFT.md`        | yes     | Open item 4: defect marked fixed.                                                   |
| `docs/site/changelog.mdx`            | no      | Production was not affected, so no user-facing change.                              |

## Checks

- [x] The defect was confirmed in `TrustedSignalResolver.ts` before the change, and the fix was read back after it.
- [x] The new test fails without the fix and passes with it.
- [x] Commands match the repository (`npm run build:packages`, `npm run typecheck`, vitest on `packages/runtime`).
- [x] No policy, exit criterion or acceptance principle changed.
- [x] Earlier results entries were not rewritten. The results-log diff removed zero lines.
- [x] `npx prettier --check` passes on the changed files.

## Not verified

- The runtime record check with a `sourceAnswer`-only source (the temporary test used `sourceProof`).
- Production keys and the HTTP source through the runtime check.
- Core full vitest suite.

## Open items

1. Re-run the runtime record check with a `sourceAnswer`-only source.
2. Run the runtime check through the HTTP source and production keys.
3. Run a version 2 authorization through the check.
4. Decide the cross-record step-up nonce check.
5. Decide whether core enforces checker-key membership in `approvers`.
