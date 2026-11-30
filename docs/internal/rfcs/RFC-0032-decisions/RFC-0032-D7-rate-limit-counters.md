# RFC-0032 D7: Rate limit counters per tenant

- **Reference:** RFC-0032-D7
- **Status:** Proposed. Awaiting the owner's decision. Not in effect until the owner accepts it and the RFC is updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

Are `rate_limit_counters` tenant-scoped, so one tenant's traffic cannot throttle another?

## Options

1. Yes, per tenant, keyed by tenant id. Needs a tenant column.
2. No, the counters stay deployment-wide.
3. Per caller, without a tenant.

## What it affects

Affects fairness between tenants and the table's schema.

## Recommendation

Recommended: option 1.

## Decision needed

- [ ] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision, date, and reason: ______
