# Documentation update: release process, after release 6.0.4

- **Date:** 2026-12-04
- **Trigger:** "document completely release process so we never repeat this mistakes", after release sdk-v6.0.4
- **Commit:** `1b9c5480` (the code state of `main` after PR #897, the 6.0.4 bump). This update is committed on top of it.
- **Branch:** `claude/release-process-docs`

## Documents checked

The assurance-results documents were not affected. No assurance test was run and no policy changed, so `ASSURANCE_RESULTS.md`, `ASSURANCE_DECISIONS.md` and the plan are unchanged.

| Document                                         | Changed | Reason                                                                                                                                                                            |
| ------------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/internal/runbooks/RELEASE-ALL-PACKAGES.md` | yes     | Rewritten in full. It described npm and PyPI as manual in several places, gave a stale file count, and had a 2.0.0 tool-chain section that is no longer valid.                    |
| `docs/internal/runbooks/RELEASE-LESSONS.md`      | yes     | Added lessons 21 to 24 from 6.0.4. Corrected lesson 7's source. Marked the open follow-ups that are done.                                                                         |
| `typescript/RELEASING.md`                        | yes     | Changelog path changed to `CHANGELOG.md`, and a pointer to the runbook added.                                                                                                     |
| `python/RELEASING.md`                            | yes     | Changelog path changed. Section 5 described a manual PyPI upload as the normal path; it is now the workflow, with the manual path as fallback. The expected file count was wrong. |
| `docs/dev/RELEASING.md`                          | yes     | Step 5 and the note on the workflow said PyPI was manual. Both now describe `publish-pypi`.                                                                                       |
| `docs/assurance/OPEN_ITEMS.md`                   | yes     | REL-3 updated: the 6.0.4 `publish-pypi` run succeeded. It closes after the 6.0.4 registry check passes.                                                                           |
| `docs/site/llms-full.txt`                        | no      | No page under `docs/site/` changed, so no regeneration was needed.                                                                                                                |
| `CLAUDE.md`, `testing/README.md`                 | no      | The rules did not change.                                                                                                                                                         |

## Checks

- [x] Each factual claim was checked against the repository. The expected release files (18 plus provenance) were checked against the live asset list of `sdk-v6.0.4` (18 assets at the time of the check; the provenance file was still being generated).
- [x] Package names match `packages/*/package.json` and `.github/release/release-manifest.json`. The architecture test `is named in the release runbook` checks this.
- [x] Commands match `package.json` scripts: `build:packages`, `format:check`, `generate:llms-txt`, and `scripts/release/bump.mjs` subcommands.
- [x] Workflow names match `.github/workflows/`: **Release artifacts** (`release.yml`) and **Registry check** (`registry-check.yml`).
- [ ] Policy, exit criterion or acceptance principle change: not applicable.
- [x] Earlier results entries were not rewritten. The release-notes entry in the runbook is a template, not a record.
- [x] `npx prettier --check` passes on the changed files.

## Checks run

| Check                                                  | Result                                    |
| ------------------------------------------------------ | ----------------------------------------- |
| `npx vitest run tests/architecture` under Node 24.22.2 | 627 passed (627)                          |
| `npx prettier --check` on the changed files            | All matched files use Prettier code style |

## Not verified

- Registry check for 6.0.4 (`python -I .github/release/check-registry-matches-release.py 6.0.4`): not run. It needs the release's provenance file, which was still being generated when this was written.
- `slsa-verifier verify-artifact` on the 6.0.4 files: not run, for the same reason.
- The `publish-pypi` job's trusted-publishing run is observed (success), but the files on PyPI have not yet been compared with the release files.
- Node 22 was not tested; the architecture tests are known to fail there (lesson 18).

## Open items

1. Run the 6.0.4 registry check and `slsa-verifier` once **Release artifacts** finishes, then close REL-3.
2. Decide with the owner whether to delete or mark the failed releases `sdk-v6.0.1` and `sdk-v6.0.2`.
3. Release title: the 6.0.4 release was titled `SDK packages 6.0.4`. The runbook format is `Parmana X.Y.Z`. Earlier releases used the runbook format; the owner decides whether to rename it.
4. Lesson 24's open follow-up: lengthen or re-check the `publish-npm` wait loop.
5. Lesson 23's open follow-up: an architecture test that the runbook lists every manifest package.
