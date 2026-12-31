# Documentation update: gated production deploy

- **Date:** 2026-12-31
- **Trigger:** "document all", after the executor's gated deploy and its first successful run
- **Commit:** see `git log` on `claude/document-2026-12-31-gated-deploy`
- **Branch:** `claude/document-2026-12-31-gated-deploy`

## Documents checked

| Document                       | Changed | Reason                                                                                                                                                                                |
| ------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/assurance/OPEN_ITEMS.md` | yes     | REL-6 status: the preset is Other, the gated deploy and post-deploy check are merged, and the first gated run succeeded. Git auto-deploy was turned off with `vercel git disconnect`. |
| `docs/dev/RELEASING.md`        | no      | Covers the SDK release procedure. It does not cover executor deploys.                                                                                                                 |
| `CHANGELOG.md`                 | no      | No user-visible change in this package.                                                                                                                                               |
| `docs/ASSURANCE_DECISIONS.md`  | no      | The approver choice for deploys is an owner decision still open (REL-6). It is not recorded as decided.                                                                               |
| `docs/ASSURANCE_RESULTS.md`    | no      | No assurance testing was run.                                                                                                                                                         |
| `CLAUDE.md`                    | no      | No change to instructions.                                                                                                                                                            |

## Checks

- [x] Each claim was checked against the GitHub API: PRs #12, #13 and core #1141 are merged, and the `Deploy production` run 1 completed successfully.
- [x] The executor's own documentation was updated in its repository, on `claude/document-2026-12-31-gated-deploy`.
- [x] No secret or token value is written in any document. Only the names of the secrets and variables appear.
- [x] Earlier entries were not rewritten. REL-6 was changed in place because its status changed; the earlier wording is replaced by the new status.
- [x] `npx prettier --check` passes on the changed files.

## Not verified

- Whether the Vercel Git connection is removed in the dashboard. The CLI printed `Disconnected` for the executor project on 31 December 2026; the dashboard was not re-read.
- The production deployment's runtime logs after the gated run. Not read.

## Open items

1. REL-6: the owner decision on who approves production deploys, and whether self-review should be prevented.
2. The Vercel token expires on a date the owner set. Make a new token and update the `VERCEL_TOKEN` secret before then.
