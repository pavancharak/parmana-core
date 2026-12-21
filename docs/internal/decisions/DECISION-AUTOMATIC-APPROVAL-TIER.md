# Decision: opt-in automatic approval tier for policies

- **Reference:** ACC-D1
- **Source:** Product acceptance criteria, section 5 (refund pilot, tier 1 up to 5000) and AC-13; `packages/policy/src/PolicyValidator.ts` (`validateEveryApprovalNeedsSignedApproval`, `validateAutomaticApproval`); `fixtures/proposed/refund-authorization/1.0.0/policy.json`
- **Date recorded:** 2026-12-21
- **Owner:** Pavan Charak

## Question

The refund pilot needs an automatic tier (up to 5000) and a signed-approval tier above it. Before this change, the validator refused every approve rule that was not gated by a signed approval, so no policy could auto-approve.

## Options considered

1. Relax the validator so any `lte` on a bound fact gates an approve rule.
2. Add an explicit, opt-in `automaticApproval` declaration on the policy, naming one bound fact and a maximum value. Only that fact, at or below that maximum, can gate an automatic approve.
3. Keep the rule. Pilot refunds above zero would need a signed approval each time.

## Recommendation

Option 2. Policies that declare nothing keep the old behaviour: they cannot approve without a signed approval. The five policies in `fixtures/refused/` that approve on a bound threshold still refuse, and tests assert it.

## Owner decision

Design approved in the requesting conversation (2026-12-21). Owner sign-off on this record: **pending**. The policy is held in `fixtures/proposed/` and is not live. Promoting it to `policies/` needs an owner approval record in `governance/policy-approvals.jsonl`, through the maker-checker flow. Nothing in this change creates that record.

## Effect on the documents

| Document                              | Change                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `docs/ACCEPTANCE_CRITERIA.md`         | AC-13 and the refund test cases updated to point at the new policy and tests. |
| `packages/policy/src/types/Policy.ts` | New optional field `automaticApproval`.                                       |

## Not changed by this decision

- Every other approve rule still needs a signed approval.
- The approval verifier, the hash binding and the signal checks are unchanged.
- The refused fixtures stay refused.
