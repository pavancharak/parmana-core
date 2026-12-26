# Documentation update: release workflow publishes npm, release 6.0.1

> **Note (2026-12-26):** operator runbooks named in this record (`docs/internal/runbooks/<NAME>.md`) are no longer in this repository. They moved to the private `parmana-docs` repository, under `internal/runbooks/`. See `docs/internal/RUNBOOKS-MOVED.md`. The text below is unchanged.

- **Date:** 2026-12-04
- **Trigger:** "document all", after PR #888 (release 6.0.1) was opened
- **Commit:** `4b750c1c` is the tested code state (the squash of PR #888 on `main`). This checklist and the documentation edits are committed on top of it.
- **Branch:** `claude/adoring-einstein-n1zbwy` (PR #888)

## Documents checked

The assurance documents in the map above were not affected. This change ran no assurance check and changes no assurance policy, so `ASSURANCE_RESULTS.md`, `ASSURANCE_DECISIONS.md` and the plan are unchanged. The release documents were checked as follows.

| Document                                                                                                                                                                                                                                                                                                                                                                                                 | Changed | Reason                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------- |
| `docs/internal/runbooks/RELEASE-ALL-PACKAGES.md`                                                                                                                                                                                                                                                                                                                                                         | yes     | Steps 8–11 and section 5 describe the workflow's npm publish. Manual publish is now the fallback.                     |
| `docs/dev/RELEASING.md`                                                                                                                                                                                                                                                                                                                                                                                  | yes     | Steps 4–5 said publishing was manual. Added a note on the `publish-npm` job.                                          |
| `typescript/RELEASING.md`                                                                                                                                                                                                                                                                                                                                                                                | yes     | Section 4 gave the wrong file count. Section 5 told the reader to publish `@parmana/sdk` by hand.                     |
| `python/RELEASING.md`                                                                                                                                                                                                                                                                                                                                                                                    | no      | Covers PyPI only, which is still manual. Its statements remain true.                                                  |
| `docs/site/security/overview.mdx`                                                                                                                                                                                                                                                                                                                                                                        | yes     | Adds that npm packages from 6.0.1 are published by the workflow, with npm provenance.                                 |
| `docs/site/llms-full.txt`                                                                                                                                                                                                                                                                                                                                                                                | yes     | Regenerated with `npm run generate:llms-txt` after the docs change. The architecture test checks it.                  |
| `docs/PRODUCTION_READINESS.md`                                                                                                                                                                                                                                                                                                                                                                           | yes     | The release workflow's scope now includes npm publishing.                                                             |
| `docs/developer-portal/packages/publishing-envelope-verifier-and-execution-system.md`                                                                                                                                                                                                                                                                                                                    | yes     | Dated note: the envelope verifier's first publish moves from 4.1.1 by hand to 6.0.1 through the workflow.             |
| `docs/assurance/OPEN_ITEMS.md`                                                                                                                                                                                                                                                                                                                                                                           | yes     | Date updated. Rows REL-1 to REL-4 added. The Phase 5 row changed from "Not started" to "Partly done".                 |
| `CHANGELOG.md`                                                                                                                                                                                                                                                                                                                                                                                           | yes     | 6.0.1 entry (already in PR #888).                                                                                     |
| `docs/site/changelog.mdx`                                                                                                                                                                                                                                                                                                                                                                                | no      | Product changelog for changes that affect what people build against. This change does not.                            |
| `.github/workflows/release.yml` header comment                                                                                                                                                                                                                                                                                                                                                           | yes     | Already updated in PR #888.                                                                                           |
| `governance/security-reviews/FINDINGS.md`, `04-INCIDENTS-LOG.md`, `docs/internal/adr/ADR-0015-*`, `docs/internal/rfcs/RFC-0021-*`, `docs/internal/designs/PROBE-OIDC-AUTH.md`, `docs/internal/runbooks/OPENSSF-AND-ADVISORY-RECORD.md`, `docs/assurance/EXECUTION_PLAN.md`, `docs/assurance/CHALLENGE_MAPPING.md`, `docs/ASSURANCE_TESTING_STANDARD.md`, `docs/PRODUCTION_READINESS.md` (other sections) | no      | Historical records or unrelated mentions of release tooling. Their statements about past releases are still accurate. |

## Checks

- [x] Each factual claim was checked against the repository. The workflow's job names, the publish order and the `release` environment are from `.github/workflows/release.yml` and `.github/actions/build-release/action.yml`. The package names are from `.github/release/release-manifest.json`.
- [x] Package names match `packages/*/package.json`.
- [x] Commands match `package.json` scripts: `npm run build`, `npm run generate:llms-txt`, `node scripts/release/bump.mjs`.
- [x] Workflow names match `.github/workflows/`: `release.yml` is named "Release artifacts".
- [x] No policy, exit criterion or acceptance principle changed. The plan is untouched.
- [x] Earlier results entries were not rewritten. The envelope verifier memo received a dated note.
- [x] `npx prettier --check` passes on the changed Markdown and MDX files.
- [x] `npm run generate:llms-txt` ran, exit 0.
- [x] `npx vitest run tests/architecture` under Node 24.22.2: 619 of 619 passed, after the docs change.

## Not verified

- The npm trusted publishing flow itself: the workflow has not run in GitHub Actions, and the `release` environment and trusted publishers were set up by the owner, not checked from here.
- `npm publish --provenance` on npm CLI 11.5.1 or later: the bundled npm version of Node 24.22.2 is not confirmed.
- PyPI publishing: still manual. No pinned `pypa/gh-action-pypi-publish` SHA is in the repository.
- `npm test` with a live Postgres: not run here. Under Node 24.22.2, 101 of 4,866 tests fail. 100 fail with `ECONNREFUSED`. The 101st was not checked.
- Whether `docs/site/security/overview.mdx` wording matches npm's current provenance display. Checked against the `--provenance` flag, not against npm's live page.

## Open items

1. Owner: confirm the envelope verifier's first publish at 6.0.1 (REL-1 in `OPEN_ITEMS.md`).
2. Owner: decide whether the `release` environment needs reviewers (REL-2).
3. Pin `pypa/gh-action-pypi-publish`, or decide on a token secret, so PyPI can be automated (REL-3).
4. Run `npm test` with Postgres on PR #888 before merging (REL-4).
