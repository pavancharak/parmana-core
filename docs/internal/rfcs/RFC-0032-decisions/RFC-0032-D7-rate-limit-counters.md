# RFC-0032 D7: Rate limit counters per tenant

- **Reference:** RFC-0032-D7
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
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

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Open follow-up: Phase 4 adds the tenant column to `rate_limit_counters` as part of the scoped storage work.
