# Documentation update: D40 runtime-produced record verified offline

- **Date:** 2026-12-19
- **Trigger:** "go ahead" (run the runtime-produced authorization check), then "documentall"
- **Commit:** `505eb9dc` (tested); documentation changes are in the commit that adds this file
- **Branch:** `ccr-56be3a77-ya84iu` (core and verifier)

## Documents checked

| Document                             | Changed | Reason                                                                                            |
| ------------------------------------ | ------- | ------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`     | no      | No plan, phase or exit criterion changed.                                                         |
| `docs/ASSURANCE_TESTING_STANDARD.md` | no      | No standard requirement or mapping changed.                                                       |
| `docs/ASSURANCE_RESULTS.md`          | yes     | Appended "2026-12-19: D40 runtime-produced record verified offline". Earlier entries not changed. |
| `docs/ASSURANCE_DECISIONS.md`        | yes     | D40 entry: runtime check result, and the resolver defect as an open item.                         |
| `docs/ASSURANCE_TESTING_OVERVIEW.md` | no      | Explains the plan, which did not change.                                                          |
| `CLAUDE.md`                          | no      | Rules did not change.                                                                             |
| `docs/assurance/OPEN_ITEMS.md`       | yes     | VERIFIER-APPROVAL row: runtime check, and the defect as an open item.                             |
| `docs/assurance/D29-DRAFT.md`        | yes     | Open item 4: runtime check result and the defect.                                                 |
| `docs/site/changelog.mdx`            | no      | No user-facing behaviour changed by this check.                                                   |
| `scripts/generate-d40-vectors.ts`    | no      | Unchanged in this update.                                                                         |

## Checks

- [x] Each factual claim was checked against the repository. The defect was read from `TrustedSignalResolver.ts` (the `sourceProof` branch) and the HTTP source (`HttpBusinessSignalSource.ts`, which sets both fields).
- [x] Commands match the repository: `npm run build:packages`, and vitest on a file under `packages/runtime/tests/unit/`.
- [x] No policy, exit criterion or acceptance principle changed.
- [x] Earlier results entries were not rewritten.
- [x] `npx prettier --check` passes on the changed files.
- [x] The temporary test file was removed from the repository, and the working tree was clean before the documentation commit.

## Not verified

- Production keys and the HTTP business source through the runtime check.
- A version 2 runtime authorization.
- Core full vitest suite in this update.

## Open items

1. Owner decision on fixing `TrustedSignalResolver` so `sourceAnswer` survives without `sourceProof`.
2. Run the runtime check through the HTTP source and production keys.
3. Run a version 2 authorization through the check.
4. Decide the cross-record step-up nonce check.
5. Decide whether core enforces checker-key membership in `approvers`.
