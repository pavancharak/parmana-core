# Documentation update: 6.0.8 release and executor deployment

- **Date:** 2026-12-30
- **Trigger:** "document all", after the 6.0.8 release and the executor production outage
- **Commit:** `see git log on claude/document-2026-12-30-release-and-deploy`
- **Branch:** `claude/document-2026-12-30-release-and-deploy`

## Documents checked

| Document                             | Changed | Reason                                                                                                                                                          |
| ------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/dev/RELEASING.md`              | yes     | Added the 6.0.8 example, the verifier's separate release, and the two checks the release needed (production install, `release` environment approval).           |
| `docs/assurance/OPEN_ITEMS.md`       | yes     | Added section 12 with REL-1 to REL-7: the release train, the executor outage, the open preset and auto-deploy decision, and the partial test coverage.          |
| `CHANGELOG.md`                       | no      | `[6.0.8]` entry was written in #1139.                                                                                                                           |
| `docs/ASSURANCE_RESULTS.md`          | no      | No assurance testing was run for this work. Results are not recorded here.                                                                                      |
| `docs/ASSURANCE_DECISIONS.md`        | no      | No policy, exit criterion or acceptance principle changed. The release preset and auto-deploy choice is an owner decision still open (REL-6), not yet recorded. |
| `docs/ASSURANCE_TESTING_PLAN.md`     | no      | No change to the plan.                                                                                                                                          |
| `docs/ASSURANCE_TESTING_STANDARD.md` | no      | No change to the standard.                                                                                                                                      |
| `docs/ASSURANCE_TESTING_OVERVIEW.md` | no      | No change to the overview.                                                                                                                                      |
| `CLAUDE.md`                          | no      | No change to the instructions.                                                                                                                                  |
| `testing/README.md`                  | no      | No change to the document map.                                                                                                                                  |

## Checks

- [x] Each factual claim was checked against the repository or a PR. Merge commits were read from the GitHub API: #1137 `6a330ba`, #1138 `c078548`, #1139 `7e76304`, #1140 `0f7d8ae`, and the executor's #7 `135b44e` and #10 `b24a437`.
- [x] Package names match `packages/*/package.json`: `@parmana/shared`, `@parmana/sdk`, `@parmana/connector-sdk`, `@parmana/crypto`, `@parmana/cli`, `@parmana/envelope-verifier`. `@parmana/verifier` and `parmana-verifier` come from the verifier repository and were read from its `package.json` and `pyproject.toml`.
- [x] Commands match `package.json` scripts: `npm run build`, `npm run typecheck`, `npm test`.
- [x] Workflow names match `.github/workflows/`: `release.yml`, `ci.yml`.
- [x] No policy, exit criterion or acceptance principle changed.
- [x] Earlier entries were not rewritten. Section 12 is appended.
- [ ] `npx prettier --check` passes on the changed files. Run before the PR.

## Not verified

- REL-4: whether the verifier's own publish-refs step, if it has one, has been run. Not checked in this work.
- REL-6: the Vercel project's Git connection and framework preset were read from the owner's CLI output. Not checked in the Vercel dashboard from here.
- Production executor: the health and refusal checks pass, but the runtime logs of the current deployment were not read after the last change.

## Open items

1. REL-6: owner to confirm that deploying every merge to `main` to production is intended.
2. REL-7: a test that runs core's producer against the executor's checker, if the owner wants one.
3. REL-4: the verifier's publish-refs equivalent, if it has one.
