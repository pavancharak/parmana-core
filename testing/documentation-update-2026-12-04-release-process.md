# Documentation update: release process, after release 6.0.4

> **Note (2026-12-26):** operator runbooks named in this record (`docs/internal/runbooks/<NAME>.md`) are no longer in this repository. They moved to the private `parmana-docs` repository, under `internal/runbooks/`. See `docs/internal/RUNBOOKS-MOVED.md`. The text below is unchanged.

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

- Registry check for 6.0.4: run after the release finished, and it passed: `All 10 registry files match the sdk-v6.0.4 provenance` (exit 0).
- `slsa-verifier verify-artifact` on the 6.0.4 files: not verified. The session downloaded all 19 release files and installed `slsa-verifier` from source, but every check stopped at the Sigstore TUF root (`tuf-repo-cdn.sigstore.dev`), which the session's network policy refuses. This is a policy block, not a failed verification. Run the commands in `RELEASE-ALL-PACKAGES.md` section 6 on a machine that can reach it.
- The `publish-pypi` job's trusted-publishing run is observed (success), but the files on PyPI have not yet been compared with the release files.
- Node 22 was not tested; the architecture tests are known to fail there (lesson 18).

## Open items

1. Run `slsa-verifier verify-artifact` on the 6.0.4 files from a machine that can reach Sigstore. Once every file prints `PASSED`, close REL-3.
2. Decide with the owner whether to delete or mark the failed releases `sdk-v6.0.1` and `sdk-v6.0.2`.
3. Release title: the 6.0.4 release is titled `sdk-v6.0.4`. The runbook format is `Parmana X.Y.Z`. The owner renames it in the GitHub UI, because this session cannot edit releases.
4. Lesson 24's open follow-up: lengthen or re-check the `publish-npm` wait loop.
5. Lesson 23's open follow-up: an architecture test that the runbook lists every manifest package.
