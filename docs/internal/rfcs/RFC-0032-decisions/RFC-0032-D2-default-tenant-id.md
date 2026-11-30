# RFC-0032 D2: Id of the default tenant

- **Reference:** RFC-0032-D2
- **Status:** Proposed. Awaiting the owner's decision. Not in effect until the owner accepts it and the RFC is updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

What fixed id does a single-tenant deployment use, and the id existing rows are backfilled with?

## Options

1. `default`.
2. A generated UUID, stored in configuration.
3. The deployment name.

## What it affects

Fixed in the `tenants` table and in every backfilled row. Hard to change once rows exist.

## Recommendation

Recommended: option 1. It matches the id rule in RFC section 1 and needs no configuration.

## Decision needed

- [ ] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision, date, and reason: ______
