# Status: approval binding, notification event and readiness gate

Status as of 29 November 2026. This note is complete for the work in this repository and the
pull requests that carry it. It is a status record, not a decision record. Owner decisions are
listed in section 4 with a recommendation for each. Nothing here decides them.

## 1. What has merged

### PR #815: bind every approval to the full request (commit `5f15137c` on main)

- **Approvals cover the full request.** A version 2 approval carries a SHA-256 digest of the action,
  the target and every parameter the approver reviewed. The verifier recomputes the digest and refuses
  the approval if anything differs. The business transaction ID is excluded, so an agent that re-sends a
  refused request under a new ID can use the same approval.
- **Version 1 approvals are refused.** Approvals issued before this change must be signed again.
  Approvals last up to 24 hours, so the cost is limited to approvals already in progress at deployment.
- **One definition of the digest.** `@parmana/crypto` computes it. The TypeScript and Python SDKs compute the
  same value; tests check that they agree on sample requests.
- **Approver tooling takes the reviewed request.** `scripts/sign-approval.ts --request-file`,
  `requestFacts` in the TypeScript SDK, and `request_facts` in the Python SDK. A request whose action is not
  the approved capability is refused.
- **The approval-needed event carries the full request.** The webhook event has a `request` object with the
  action, the target and every parameter. The field is additive and the signed-body format is unchanged.
  The email notification does not show the parameters yet.
- **Sandbox approval route.** `POST /sandbox/approvals` signs over the request facts in its body.
- **Other changes in the same PR.** Standard security headers on every API response. Plain HTTP refused by
  default through `PARMANA_REQUIRE_HTTPS`, set to `false` in the local compose file and the local smoke tests.
  A secure deployment guide.
- **Examples, tests and CI fixes.** The examples, the outage drill, the Python test fixtures and the docs samples
  use the new format. The unused version 1 sample in `evaluations/` was deleted. Format, line-length and
  generated-docs checks were fixed.
- **Documentation.** The limitations, FAQ, human-approval, integration, build-book, SDK and notification pages
  describe the full-request binding. The configuration reference, environment reference, changelog and secure
  deployment guide cover the HTTPS setting, the headers, the event change and the migration. OpenAPI, the
  schemas, the bundles, the generated references and the LLM docs are regenerated.

### PR #816: read the dependency review from the pull request that merged (commit `34cfc80b` on main)

- **Engine (`production-readiness/scripts/evaluate-gates.py`).** A new `from_merged_pull_request` option for
  `check_run` checks. The engine finds the pull request whose merge commit is the evaluated commit, then reads
  the named check runs on that pull request's head commit. The pass/fail rule is unchanged, and the evidence
  records the pull request number and head commit.
- **Policy (`production-readiness/policies/readiness-policy.json`).** `G3.dependency-review` sets the option.
- **Decision record (`production-readiness/decisions/PRG-D4-*.md`).** Merged with status "Proposed". Its
  acceptance is an owner decision (section 4).
- **Tests.** 47 engine tests pass, including four for the new option.

## 2. What is open

| PR   | State         | What it needs                                                                                                                                                                                                                      |
| ---- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #817 | Open, blocked | Draft owner records for G8 in `production-readiness/evidence/drafts/`. The gate does not read this folder. Nothing can be merged usefully until the owner completes the records, because the drafts have blank attestation fields. |
| #818 | Open, blocked | Moves `ENGINE_SHA` to the full SHA `34cfc80b3f5f980b51997686fd4521205fd91949`. Needs review. Until it merges, the gate on `main` still runs the old engine, so G3 keeps failing.                                                   |
| #819 | Open          | This status note.                                                                                                                                                                                                                  |

## 3. The readiness gate

- **Last run on `main`:** run 111, 28 November 2026, commit `3ab0424`. The gate failed. G1, G2, G4, G5, G6 and G7
  passed. G3 Security and G8 Release failed.
- **G3 failure.** The `dependency-review` workflow runs only on `pull_request`, so no run exists for a commit on
  `main`. The gate looks for one and fails. PRG-D4 (#816) fixes the gate's rule. #818 makes the gate run it.
- **G8 failure.** The three owner records are missing from `production-readiness/evidence/manual/`. Only the owner
  can write them, from reviews the owner has done. The gate reads records from the base branch, so a record counts
  only after its pull request merges.
- **Not yet confirmed:** the gate on the merged code. It runs after #818 merges.

### Mistakes made on the way, and how they were fixed

- **Short SHA in the pin.** The first pin in #818 used the short commit `34cfc80b`. `actions/checkout` needs the
  full SHA to fetch a pinned engine, so the trusted checkout failed and the gate never reached its checks. Fixed
  in `abb8ed51` with the full 40-character SHA.
- **Claims of passing tests.** Two pull request descriptions ticked "`npm test` passes" when the full suite was not
  run. The descriptions were corrected. The full suite needs a hosted PostgreSQL database and generated signing keys,
  so it was run only in CI.
- **Notification event gap.** The first version of the approval-needed event carried only the target, so an
  approver could not see what they were signing. Fixed by adding the full `request` to the event (#815).

## 4. Owner decisions, with recommendations

Nothing below is decided. Each item needs the owner's decision.

1. **Who may approve.** Not decided, and nothing in the code enforces it.
   _Recommendation:_ only named individuals, each holding their own approver key. Keep approver keys apart from
   anyone who requests actions. Revoke keys on a written schedule and the day someone leaves or changes role.
   Before signing, the approver checks the full request in their own system. Parmana cannot enforce that last
   check, so it belongs in the approver process.
2. **Exact-amount approvals.** An approval covers one exact amount, not "up to" a limit. The payment tutorials
   (`examples/tutorials/119` and `129`) still sign for a maximum amount, so their sample runs for other amounts
   will be refused.
   _Recommendation:_ keep exact-amount approvals as the default. Update the tutorials to sign for each amount
   they run. If the business needs "up to" approvals, add them later as a separate feature with its own review, so
   the weaker check does not return by accident.
3. **PRG-D4.** Merged as a proposal. The gate cannot pass G3 on `main` without it, and the owner has not yet
   recorded acceptance.
   _Recommendation:_ accept it, and record the acceptance in the decision file. Keep the recorded risk: a check is
   judged on the pull request head, not on the merge result.
4. **ChallengeRecord for the corrected claim.** The earlier documentation said approvals did not cover every
   parameter. That was wrong.
   _Recommendation:_ file a ChallengeRecord that records the correction, so the history stays clear.
5. **Parameters in the email notification.** Not shown yet. Adding them would let approvers see the full request
   in the email.
   _Recommendation:_ add them only to an internal address over an encrypted channel, because parameters can contain
   personal or commercial data. If that is not acceptable, keep the email to the target and approval details, and
   rely on the webhook endpoint for the full request.

## 5. Tasks outside the repository

- **Live sandbox.** `parmana-api-real.vercel.app` still runs the previous release. Redeploy it from `main`. The
  sandbox approval flow fails until it is redeployed.
- **Vercel rate limits.** `parmana-api-real`, `parmana-core` and `parmana-sandbox` have reported "Deployment rate
  limit". This is a hosting limit, not a code failure.
- **G8 owner records.** Three records are needed: deployment verification, backup and recovery drill, and runtime
  and infrastructure review. The drafts are in #817. The owner completes each from the review actually done, and
  moves it to `production-readiness/evidence/manual/` in a reviewed pull request.

## 6. Not verified

- The full test suite (`npm test`) on the merged code. It needs a hosted PostgreSQL database and generated signing
  keys, so CI is the check.
- The runtime and API integration tests, the OpenAPI route-parity test and the docs tests, for the same reason.
- The readiness gate on the merged code, until #818 merges.
- Whether the three Vercel deployments succeed once the rate limits clear.

## 7. Where to look

- **Approval binding:** `packages/approval/`, `packages/crypto/src/ApprovalArtifactCrypto.ts`,
  `scripts/sign-approval.ts`, `python/parmana/crypto/approval.py`, `typescript/src/crypto/approval.ts`.
- **Notification event:** `packages/runtime/src/ApprovalNeededNotifier.ts`,
  `docs/site/guides/approval-notifications.mdx`.
- **Gate:** `production-readiness/scripts/evaluate-gates.py`, `production-readiness/policies/readiness-policy.json`,
  `production-readiness/decisions/PRG-D4-*.md`, `.github/workflows/production-readiness.yml`.
- **Open items:** `docs/internal/OPEN-ITEMS.md`.
