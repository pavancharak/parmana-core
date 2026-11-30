# RFC-0032 D6: Kill switch tables and tenant suspension

- **Reference:** RFC-0032-D6
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

Are `kill_switch_state` and `kill_switch_probe` tenant-scoped, and should a suspended tenant's execution also stop?

## Options

1. Keep both deployment-wide. A separate decision records whether suspending a tenant also stops that tenant's execution. No tenant column is added until that is decided.
2. Add a tenant column now, and stop only that tenant's execution on its suspension.
3. Remove the kill switch tables from scope.

## What it affects

The kill switch stops every caller at once (README). Tenant-scoping it changes what a stop means.

## Recommendation

Recommended: option 1.

## Decision needed

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Open follow-up: A separate decision is still needed on whether suspending a tenant also stops that tenant's execution.
