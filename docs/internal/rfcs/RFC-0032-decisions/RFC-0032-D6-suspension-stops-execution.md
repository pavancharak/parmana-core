# RFC-0032 D6 follow-up: does suspending a tenant also stop that tenant's execution?

- **Reference:** RFC-0032-D6-follow-up
- **Status:** Proposed. Awaiting the owner's decision.
- **Owner:** Pavan Charak
- **Depends on:** [RFC-0032-D6-kill-switch-tables.md](RFC-0032-D6-kill-switch-tables.md), accepted on 2026-11-30 (kill switch tables stay deployment-wide).

## Question

When a tenant is suspended (a governed change, RFC section 1), should that tenant's executions stop as well, or only its new requests refused by the usual suspension rule?

## Options

1. **Suspension refuses new requests only.** Executions already released are not recalled, as the kill switch already states. This is the smallest change. A suspended tenant's in-flight work finishes.
2. **Suspension also stops the tenant's execution.** Requires the kill switch check to read the tenant, and a per-tenant stop path. Larger change, and a second place to get wrong.
3. **Suspension refuses new requests and the kill switch is also tripped for that tenant.** Same as option 2 by a different path.

## What it affects

- What "suspended" means to a customer, and what the operator can promise.
- Whether the kill switch stays one switch for the whole deployment.

## Recommendation

Option 1 for the first release. Document that it does not recall released actions, the same as the deployment-wide kill switch. Revisit option 2 when the first tenant needs an immediate stop.

## Decision needed

- [ ] Accept option 1.
- [ ] Accept option 2 or 3 instead: ______
- [ ] Reject. Reason: ______

Owner decision, date, and reason: ______
