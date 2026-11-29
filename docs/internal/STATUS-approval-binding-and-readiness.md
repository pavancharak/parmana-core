# Status: approval binding, notification event and readiness gate

Status as of 29 November 2026. This records what has merged, what is still open, and what has not
been verified. It is a status note, not a decision record. Owner decisions are listed below.

## Merged

| PR   | Commit on main | What it does                                                                                                                                                                                                                                                                           |
| ---- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #815 | `5f15137c`     | Binds every approval to the full request (version 2). Version 1 approvals are refused. The approval-needed event carries the full request. Sandbox approval signs over request facts. Security headers, `PARMANA_REQUIRE_HTTPS`, secure deployment guide, docs, examples and CI fixes. |
| #816 | `34cfc80b`     | PRG-D4 (proposed in the record, merged): `from_merged_pull_request` option for gate check-run checks, set on `G3.dependency-review`.                                                                                                                                                   |

## Open

| PR   | State         | What it needs                                                                                                                                                                   |
| ---- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #817 | Open, blocked | Draft owner records for G8 in `production-readiness/evidence/drafts/` (not read by the gate). Nothing to do until the owner completes the records.                              |
| #818 | Open, blocked | Moves `ENGINE_SHA` to the full SHA `34cfc80b3f5f980b51997686fd4521205fd91949`. The first attempt used the short SHA and the checkout failed; fixed in `abb8ed51`. Needs review. |

## Readiness gate

- **Last run on main:** run 111, 28 November 2026, commit `3ab0424`. Failed G3 Security and G8 Release. G1, G2, G4, G5, G6 and G7 passed.
- **G3:** failed because `dependency-review` runs only on pull requests, so no run exists on main. PRG-D4 (#816) addresses this. It takes effect when #818 merges and the gate runs again.
- **G8:** failed because the three owner records are missing from `production-readiness/evidence/manual/`. Only the owner can write them, from the reviews the records describe.
- **Not yet confirmed:** the gate on the merged code. It will run after #818 merges.

## Owner decisions still needed

- **Who may approve.** Not decided. Nothing in the code enforces it. Approver keys are not yet tied to named people, and nothing checks that an approver read the request.
- **Exact-amount approvals.** An approval covers one exact amount. The payment tutorials (`examples/tutorials/119` and `129`) still sign for a maximum amount, so their sample runs for other amounts will be refused. Either update them or add a separate limit-based approval.
- **PRG-D4.** Merged as a proposal. The owner should confirm it reflects the intended decision.
- **Challenge record.** The earlier documentation said approvals did not cover every parameter. The claim is corrected, but no ChallengeRecord has been filed.
- **Email notification.** Does not show the request parameters. Adding them is a separate change.

## Operational tasks outside the repository

- **Live sandbox.** `parmana-api-real.vercel.app` still runs the previous release. Redeploy from `main`. The sandbox approval flow fails until it is redeployed.
- **Vercel rate limits.** `parmana-api-real`, `parmana-core` and `parmana-sandbox` have reported "Deployment rate limit". This is a hosting limit, not a code failure.
- **G8 records.** Owner records for deployment verification, the backup and recovery drill, and the runtime and infrastructure review. See the drafts in #817.

## Not verified

- The full test suite (`npm test`) on the merged code. It needs a hosted PostgreSQL database and generated signing keys. CI runs it.
- The runtime and API integration tests, the OpenAPI route-parity test and the docs tests, for the same reason.
- The readiness gate on the merged code, until #818 merges.
- Whether the three Vercel deployments succeed once their rate limits clear.

## Where to look

- Approval binding: `packages/approval/`, `packages/crypto/src/ApprovalArtifactCrypto.ts`, `scripts/sign-approval.ts`, `python/parmana/crypto/approval.py`, `typescript/src/crypto/approval.ts`.
- Notification event: `packages/runtime/src/ApprovalNeededNotifier.ts`, `docs/site/guides/approval-notifications.mdx`.
- Gate: `production-readiness/scripts/evaluate-gates.py`, `production-readiness/policies/readiness-policy.json`, `production-readiness/decisions/PRG-D4-*.md`, `.github/workflows/production-readiness.yml`.
- Open items list: `docs/internal/OPEN-ITEMS.md`.
