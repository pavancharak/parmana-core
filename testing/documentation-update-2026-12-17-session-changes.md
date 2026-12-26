# Documentation update: changes from the 2026-12-17 session

> **Note (2026-12-26):** operator runbooks named in this record (`docs/internal/runbooks/<NAME>.md`) are no longer in this repository. They moved to the private `parmana-docs` repository, under `internal/runbooks/`. See `docs/internal/RUNBOOKS-MOVED.md`. The text below is unchanged.

- **Date:** 2026-12-17
- **Trigger:** "document all", covering the changes made in this session
- **Commit:** code changes tested at `0450ba41` (kill switch closes reviews and their alerts). This documentation commit follows it.
- **Branch:** `claude/document-session-changes`

## Documents checked

| Document                                               | Changed | Reason                                                                                                          |
| ------------------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                       | no      | No plan, phase or gate changed.                                                                                 |
| `docs/ASSURANCE_TESTING_STANDARD.md`                   | no      | No standard requirement changed.                                                                                |
| `docs/ASSURANCE_RESULTS.md`                            | no      | No assurance run was recorded this session. The test runs were preflight and unit runs, not assurance runs.     |
| `docs/ASSURANCE_DECISIONS.md`                          | no      | No owner decision was recorded.                                                                                 |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                   | no      | Plan rules unchanged.                                                                                           |
| `CLAUDE.md`                                            | no      | Rules unchanged.                                                                                                |
| `docs/internal/runbooks/KILL-SWITCH-OPERATIONS.md`     | yes     | A trip now closes open policy reviews and their alerts, and the v2 routes are refused. See the new bullet.      |
| `docs/internal/runbooks/KILL-SWITCH-OPERATOR-GUIDE.md` | yes     | Step 4 said a trip stops approvals. It now also says open reviews close as expired.                             |
| `docs/internal/runbooks/NODE-VERSION.md`               | yes     | CI reads `.nvmrc` through `node-version-file`. The CI row, the bump steps and the status line were out of date. |

## Checks

- [x] Each factual claim was checked against the code. The `/v2/reviews` and `/v2/decisions` guard is in `packages/api/src/app.ts` (the `v2KillSwitchGuards` mounts). The close runs only when the policy v2 runtime is on: `createPolicyV2Runtime` returns nothing unless `PARMANA_POLICY_V2_DECISIONS` is `"true"`.
- [x] The Node version claims were checked against `.github/workflows/*.yml` (every `setup-node` step uses `node-version-file: .nvmrc`), `.nvmrc` (`24.22.2`) and `tests/architecture/node-version-pinned.test.ts`.
- [x] Prettier check passes on the changed Markdown files.
- [ ] Package names and commands were not changed, so this check did not apply.
- [ ] Workflow names: unchanged.

## Not verified

- The rest of the operator guide was not re-checked against the code. Only step 4 changed.
- The verifier correspondence gating and the `checks.authorization` entries live in `parmana-verifier`, not this repository. Their documentation was not checked here.
- The Vercel Node.js override (26.x) is an owner dashboard setting. It is still open in `NODE-VERSION.md` and was not changed.
- `docs/internal/runbooks/KILL-SWITCH-OPERATIONS.md` says "Checked against the code on 2026-10-27". That date was not updated, because the other bullets were not re-checked.

## Open items

1. Owner: set the Vercel Node.js version to `24.x`, as `NODE-VERSION.md` section 3 describes.
2. Owner: make the docs-checks workflow required once #992 and #993 are closed.
3. Verifier documentation for the correspondence change: check `parmana-verifier` docs against PR #54.
