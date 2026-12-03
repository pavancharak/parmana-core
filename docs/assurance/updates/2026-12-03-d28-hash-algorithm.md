# Documentation update: D28 hash algorithm and schema version 3

- **Date:** 2026-12-03
- **Trigger:** "do the D28 docs", then "documented all?", then "do what is not done"
- **Commits:**
  - parmana-core `273b32f` (D28 docs), `bb7a8b1` (merge of `main`), `d063479` (Python docstring, fixes `python-reference-drift`), `d3d774f` (registers, storage note)
  - parmana-verifier `2b45edd` (vectors README), `76d80c6` (CHANGELOG, README, operating modes), `af48e28` (Python refusal test and CHANGELOG)
- **Branch:** `claude/d28-docs` in both repositories

## Documents checked

| Document                                                      | Changed | Reason                                                                                                  |
| ------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                              | no      | Phase status and exit criteria unchanged.                                                               |
| `docs/ASSURANCE_TESTING_STANDARD.md`                          | no      | No standard requirement or mapping changed.                                                             |
| `docs/ASSURANCE_RESULTS.md`                                   | no      | No assurance run was requested. The preflight and test runs behind these commits are not recorded here. |
| `docs/ASSURANCE_DECISIONS.md`                                 | yes     | D28 effects table updated. Storage change and migration recorded.                                       |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                          | no      | Phases and rules unchanged.                                                                             |
| `CLAUDE.md`                                                   | no      | Rules unchanged.                                                                                        |
| `docs/assurance/OPEN_ITEMS.md`                                | yes     | D29 and receipts schema version 2 added. Status line updated.                                           |
| `docs/assurance/COVERAGE_REGISTER.md`                         | yes     | Row added for the signed hash algorithm. Status line updated.                                           |
| `docs/assurance/FROZEN_CORE.md`                               | no      | Rule and procedure unchanged.                                                                           |
| `docs/site/cryptography/overview.mdx`                         | yes     | Record hash section now describes `hashAlgorithm`. Signature-migration gap kept as a Future Claim.      |
| `docs/site/handbook/18-independent-verification.mdx`          | yes     | Removed the statement that the hash algorithm was not recorded.                                         |
| `docs/site/sdks/reference/python/crypto/offline_verifier.mdx` | yes     | Regenerated from the docstring, which now states the `sha256` rule.                                     |
| `python/parmana/crypto/offline_verifier.py` (docstring)       | yes     | Source of the Python SDK reference page.                                                                |
| `docs/assurance/D28-DRAFT.md`                                 | no      | Already marked superseded.                                                                              |
| parmana-verifier `test/vectors/README.md`                     | yes     | Describes `hashAlgorithm` and the refusal.                                                              |
| parmana-verifier `CHANGELOG.md`                               | yes     | Breaking entry under Unreleased for records without `hashAlgorithm: "sha256"`.                          |
| parmana-verifier `README.md`                                  | yes     | Signature section names the requirement.                                                                |
| parmana-verifier `docs/OPERATING-MODES.md`                    | yes     | Names the requirement.                                                                                  |

## Checks

- [x] Each factual claim was checked against the repository: `OfflineVerifier.ts` line 156 and `verify.py` line 101 both test `hashAlgorithm === "sha256"`; `src/verify.mjs` line 94 does the same.
- [x] The manifest regeneration is commit `6d7db90`, from the parmana-core history.
- [x] Commands match `package.json` scripts: `npm run generate:python-sdk-reference` was run, and it wrote 46 pages, changing only the two intended files.
- [x] `npx prettier --check` passes on the changed markdown files in parmana-core. The verifier `README.md` fails Prettier on `main` as well, so it was left as it was.
- [x] Earlier results entries were not rewritten. No results entry was added.
- [x] parmana-core pre-commit runs gitleaks, lint and typecheck; they passed on each commit. The pre-push preflight passed on each parmana-core push.
- [x] Python verifier tests: `python/tests/test_verifier.py` passes (32 tests, run with `PYTHONPATH=.`), including the new `test_missing_or_other_hash_algorithm_is_refused`.
- [x] PR #881 (parmana-core): at the time of writing, head `d3d774f` had 8 checks passing and 12 still running, with none failed. Earlier head `bb7a8b1` failed `production-readiness` (gate G7, caused by the `python-reference-drift` failure now fixed in `d063479`). Final results for `d3d774f` are not recorded here.

## Not verified

- The docs site was not built, so the MDX changes were not rendered.
- The Node test suite for parmana-verifier was not run for the docs commits. Its CI on PR #48 passed on `2b45edd`, before the later commits.
- `scripts/bench-whole-record-cost.ts`: the `v2` mode is removed from the design but not from the script. The `single` mode also writes schema version 2 records, which the verifiers refuse, so the default run probably fails. Not run.
- Dependabot: the alerts endpoint returns 403 for this session's token. Only one high-severity advisory (`tar`) was found with `npm audit`, and PR #878 addresses it.
- Commit signatures: they are SSH-signed, but no allowed-signers file is available here, so GitHub's verified status was not read.

## Open items

1. D29: decide whether approvals, step-up authorizations and source answers get the whole-record signature. Not drafted.
2. Receipts are still schema version 2. Decide whether they move to schema version 3.
3. Bench script: decide whether to remove or rewrite `scripts/bench-whole-record-cost.ts`.
4. Confirm the four Dependabot alerts on parmana-core's default branch, using an account that can read them.
5. PR #881 needs the required owner review on the frozen-core change, which the manifest regeneration touched.
