# Documentation update: release 6.0.9 and the shared release checker

- **Date:** 2026-12-31
- **Trigger:** "document all", after the 6.0.9 release, the shared release checker, and the executor's switch to it
- **Commit:** see `git log` on `claude/document-release-6-0-9`
- **Branch:** `claude/document-release-6-0-9`

## Documents checked

| Document                                                 | Changed | Reason                                                                                                                                                                                           |
| -------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/assurance/OPEN_ITEMS.md`                           | yes     | REL-7 closed: the checker is shared (core #1148), core tests it against the producer, and the executor imports it (executor #18, deployed by run #3). REL-4 notes verifier 6.0.9 (verifier #67). |
| `docs/internal/connectors/ENFORCING_THE_GATEWAY_PATH.md` | yes     | Said the checks run in `src/external-release.ts` in parmana-connect. That file is removed; the checks now run in `checkExternalRelease` from `@parmana/envelope-verifier`.                       |
| `docs/audit/2026-11-11/gaps/G-131.md`                    | no      | Historical audit record of a 2026-11-05 fix. It describes the file as it was. Not rewritten.                                                                                                     |
| `governance/security-reviews/FINDINGS.md`                | no      | Historical security review, dated before this change. Describes the file as it was. Not rewritten.                                                                                               |
| `docs/dev/RELEASING.md`                                  | no      | Already describes the 6.0.9 procedure, including the publish-refs step.                                                                                                                          |
| `CHANGELOG.md`                                           | no      | The 6.0.9 entry already describes the shared checker.                                                                                                                                            |
| `docs/ASSURANCE_RESULTS.md`                              | no      | No assurance testing was run for this batch.                                                                                                                                                     |
| `docs/ASSURANCE_DECISIONS.md`                            | no      | No owner decision was made in this batch.                                                                                                                                                        |
| `CLAUDE.md`                                              | no      | No change to instructions.                                                                                                                                                                       |

## Checks

- [x] Each claim was checked against the repository and GitHub: core #1148, #1149 and #1150 are merged; executor #18 is merged; verifier #67 is merged; the `verifier-v6.0.9` release run passed; the core `sdk-v6.0.9` release run published npm and PyPI.
- [x] npm and PyPI versions were read from the registries: `@parmana/shared`, `@parmana/sdk`, `@parmana/connector-sdk`, `@parmana/crypto`, `@parmana/cli` and `@parmana/envelope-verifier` are at 6.0.9 on npm; `parmana` and `parmana-connector-sdk` are at 6.0.9 on PyPI; `@parmana/verifier` and `parmana-verifier` are at 6.0.9.
- [x] Production checks were read directly from `https://parmana-executor.vercel.app`: `/health` 200, `/execute` 403, `/signal` GET 405, `/signal` POST 403.
- [x] No secret, token, password or key is written in any document.
- [x] Earlier entries were not rewritten. REL-4 and REL-7 are changed in place because their status changed.
- [x] `npx prettier --check` passes on the changed files.

## Not verified

- Production runtime logs after the 6.0.9 deploy: not read.
- The `sbom` job of `sdk-v6.0.9`: it was still running when last checked. It attaches files to the release and does not change the registries.
- Whether the executor's `README` or other non-listed docs mention the old file: a repository search for `external-release` in the executor returned no matches on the default branch.

## Open items

1. REL-7 follow-up: the shared package types release conditions as `unknown[]`. The executor casts them at one call site. Typing them in `@parmana/envelope-verifier` is a follow-up.
2. REL-4: the verifier's `publish-refs` equivalent has not been run.
3. Owner decision: who approves production deploys, and whether self-review is blocked.
4. The Vercel token expires on the date the owner set. Renew it and update the `VERCEL_TOKEN` secret before then.
