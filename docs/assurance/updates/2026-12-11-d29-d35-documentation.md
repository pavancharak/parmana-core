# Documentation update: D29 envelope versions, business source answers, D30 and D35 status

- **Date:** 2026-12-11
- **Trigger:** "Update all relevant docs complete documentation", following the removal of version 1 from business signal source answers
- **Commit:** recorded in the commit that adds this file. The tree tested was `a80e26d1` plus the working-tree changes in that commit.
- **Branch:** `step12-unify-source-answers`. The repository's convention is a `claude/` branch. This work stayed on the branch that carries the D29 steps, so it can be merged with them. No pull request is open.

## Documents checked

| Document                                                      | Changed | Reason                                                                                                                     |
| ------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------- |
| `docs/ASSURANCE_TESTING_PLAN.md`                              | no      | No plan, phase or exit criterion changed. No score policy changed.                                                         |
| `docs/ASSURANCE_TESTING_STANDARD.md`                          | no      | No standard requirement changed.                                                                                           |
| `docs/ASSURANCE_RESULTS.md`                                   | no      | No assurance test was requested. The suite runs below are recorded in this file, not in the results log.                   |
| `docs/ASSURANCE_DECISIONS.md`                                 | yes     | D29 recorded as decided in part, with the owner's words from `D29-DRAFT.md`. Added to the table and as a section.          |
| `docs/ASSURANCE_TESTING_OVERVIEW.md`                          | no      | Explains the plan for readers. The plan did not change.                                                                    |
| `CLAUDE.md`                                                   | no      | Rules unchanged.                                                                                                           |
| `docs/assurance/D29-DRAFT.md`                                 | yes     | Status, owner decision and an implementation table for steps 1 to 12 with their PR or branch state, and the open items.    |
| `docs/assurance/D35-DRAFT.md`                                 | yes     | Status: decided 10 December 2026, implementation open.                                                                     |
| `docs/assurance/D30-DRAFT.md`                                 | no      | Already marked superseded by the D30 decision.                                                                             |
| `docs/assurance/OPEN_ITEMS.md`                                | yes     | Status header; D29, AUTH-MIG rows updated; D30-SRC and D35-IMPL rows added.                                                |
| `docs/site/cryptography/overview.mdx`                         | yes     | New "Envelope versions" section; "Not yet covered" and the algorithm migration text corrected.                             |
| `docs/site/changelog.mdx`                                     | yes     | Unreleased entry for the envelope and source answer changes.                                                               |
| `docs/site/roadmap.mdx`                                       | yes     | Algorithm migration row corrected for authorizations.                                                                      |
| `docs/guides/glossary.md`                                     | yes     | Ed25519 entry: ML-DSA-65 keys for maker checker approvers and business sources.                                            |
| `docs/CRYPTO_AGILITY_PLAN.md`                                 | yes     | Status table, gap 2 and phase 2 reflect the merged version 2 and 3 envelopes.                                              |
| `docs/site/guides/connect-a-business-signal-source.mdx`       | no      | Already updated in `8e053cf9` and `a80e26d1`.                                                                              |
| `docs/internal/rfcs/RFC-0023-Business-Validation.md`          | no      | Already updated in `a80e26d1`.                                                                                             |
| `packages/api/src/bootstrap/codeApprovalIssuers.ts` (comment) | yes     | Comment said approvals were Ed25519 only everywhere. The code-configured list still is; maker checker registration is not. |

## Checks

- [x] Each factual claim was checked against the code. Evidence:
  - Version 2 execution authorizations are accepted by the release verifier (`packages/api/src/bootstrap/createReleaseVerifier.ts`), the envelope verifier (`packages/envelope-verifier/src/EnvelopeVerifier.ts`) and the gateway (`packages/execution-gateway/src/ExecutionGateway.ts`). Each of the three takes the key validity store.
  - `AuthorizationVerifier` (`packages/crypto/src/AuthorizationVerifier.ts`): `SUPPORTED_PAYLOAD_VERSION = 1`.
  - Approvals: `ApprovalVerifier` dispatches version 2 and version 3 (`verify()`, `verifyVersion2`, `verifyVersion3`).
  - Step-up: `policy-change-step-up-authorization.ts` and `isPolicyChangeStepUpAuthorizationShape.ts` accept version 1 and version 2.
  - Flag `EXECUTION_AUTHORIZATION_PAYLOAD_VERSION`: read in `packages/shared/src/config/Config.ts`, default `1`.
  - Approver key rule: `packages/api/src/bootstrap/codeApprovalIssuers.ts` line 273 requires Ed25519. `packages/api/src/routes/approval-issuers.ts` accepts ML-DSA-65.
  - `ED25519_ONLY_CRYPTO_PROVIDER`: no longer present in `packages/` outside build output.
- [x] Package names match `packages/*/package.json`.
- [x] Commands match `package.json` scripts: `npm run build:packages`, `npm run typecheck`, `npm run generate:llms-txt`, `npx vitest run`, `npx prettier --check`, `npx eslint`.
- [x] Workflow names: no workflow was changed or cited.
- [x] Owner decisions are recorded in `docs/ASSURANCE_DECISIONS.md` (D29). The owner's words come from `D29-DRAFT.md` and this session. The owner should confirm the D29 entry.
- [x] Earlier results entries were not rewritten. `ASSURANCE_RESULTS.md` is unchanged.
- [x] `npx prettier --check` passes on the changed files.

## Outputs observed

Run on the working tree after all edits, from the repository root:

- `npm run generate:llms-txt`: exit 0.
- `npm run build:packages`: exit 0. `check-dist-fresh` reports all workspace packages match their source.
- `npm run typecheck`: exit 0.
- `npx prettier --check` on the changed files: "All matched files use Prettier code style!"
- `npx eslint packages/api/src/bootstrap/codeApprovalIssuers.ts`: exit 0.
- `npx vitest run --exclude "scripts/tests/run-migrations.test.ts"`: 510 files passed, 47 skipped; 4889 tests passed, 2 expected fail, 175 skipped, 2 todo.
- `npx vitest run tests/architecture`: 27 files passed; 629 tests passed.

Not run: `scripts/tests/run-migrations.test.ts` (needs PostgreSQL; excluded as in earlier runs). The Python SDK and the offline verifiers in the other repositories were not run.

## Not verified

- Production source list: not known. The docs state that source answers are version 2 wherever they are described, but no production source was checked.
- Offline verification of ML-DSA-65 approver and source signatures by `parmana-verifier` and the SDKs: not tested. `docs/internal/crypto/ML-DSA-65.md` says so.
- Branch states (steps 9, 10 and 12): taken from the git log and pushes in this session. Pull requests and merges were not checked on GitHub for these branches.
- Source key validity windows (step 10): described as implemented on branch `step10-source-key-validity`. That branch was not checked out for this update, so the statement rests on the earlier run recorded in the session.

## Open items

1. Confirm the version 1 rule in the D29 entry: creation stops at the cutover, and verification continues indefinitely. No refusal date.
2. Decide whether the code-configured approver list (`codeApprovalIssuers.ts`) moves to ML-DSA-65 keys, or stays Ed25519 only. Maker checker registration already accepts ML-DSA-65.
3. Decide on merging steps 9, 10 and 12. Step 9 is pushed with no pull request, as the owner asked. Step 12 has no pull request yet.
4. D35 implementation: separate decision identity from issuance evidence in the authorization payload (`docs/assurance/D35-DRAFT.md`).
5. Approval signatures in the policy layer (`packages/policy/src/v2/approvals.ts`) are still Ed25519 in their own format. Production refuses that path today.
6. Owner to confirm the D29 entry in `docs/ASSURANCE_DECISIONS.md`.
