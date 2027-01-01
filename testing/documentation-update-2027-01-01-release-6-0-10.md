# Documentation update: release 6.0.10, the execution-system fix and the deploy pending approval

- **Date:** 2027-01-01
- **Trigger:** "document all", after SDK and verifier 6.0.10, the executor's cast removal, and the execution-system release fix
- **Commit:** see `git log` on `claude/document-release-6-0-10`
- **Branch:** `claude/document-release-6-0-10`

## Documents checked

| Document                                                   | Changed | Reason                                                                                                                                                                                       |
| ---------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md`                             | yes     | Added REL-8 to REL-13: 6.0.10 live (core, verifier), the cast closed, the publish-refs branch pending, the execution-system fix pending a release, and the executor deploy pending approval. |
| `docs/assurance/OPEN_ITEMS.md` REL-4, REL-6, REL-7         | no      | Already current from the earlier records.                                                                                                                                                    |
| `docs/dev/RELEASING.md`                                    | no      | Updated in core #1156 (seven npm packages).                                                                                                                                                  |
| `docs/ASSURANCE_DECISIONS.md`                              | no      | D43 and D44 are already recorded (#1153, #1154).                                                                                                                                             |
| `CHANGELOG.md`                                             | no      | The 6.0.10 entry already exists.                                                                                                                                                             |
| `testing/documentation-update-2026-12-31-release-6-0-9.md` | no      | A record of an earlier batch; not rewritten.                                                                                                                                                 |

## Checks

- [x] Each claim was checked against GitHub or the registries in this session:
  - core #1152, #1153, #1154, #1155 merged; verifier #68, #69 merged; executor #19, #20 merged.
  - `sdk-v6.0.10` run: every job passed. npm: `@parmana/shared`, `@parmana/crypto`, `@parmana/cli`, `@parmana/sdk`, `@parmana/connector-sdk`, `@parmana/envelope-verifier` at 6.0.10; PyPI: `parmana`, `parmana-connector-sdk` at 6.0.10.
  - `verifier-v6.0.10` run: completed with success. npm `@parmana/verifier` and PyPI `parmana-verifier` at 6.0.10.
  - Deploy production run #4 is waiting for approval when last checked.
- [x] No secret, token or key is written in any document.
- [x] Earlier entries were not rewritten. The new rows are additions.
- [x] `npx prettier --check` passes on the changed files.

## Not verified

- Production behaviour after the deploy: not checked, because the deploy has not run.
- `@parmana/execution-system` on npm at 6.0.10: not published yet. Core #1156 is not merged.
- `docker/cli` and the docs at 6.0.10: not updated. `claude/publish-refs-6-0-10` has no pull request.

## Open items

1. Merge core #1156, then set npm trusted publishing for `@parmana/execution-system` before the next release.
2. Open and merge the publish-refs PR for 6.0.10 (`claude/publish-refs-6-0-10`).
3. Approve deploy run #4 in the `production` environment, then confirm the production endpoints.
4. The Vercel token `github-actions-production` needs renewal about 90 days after creation.
