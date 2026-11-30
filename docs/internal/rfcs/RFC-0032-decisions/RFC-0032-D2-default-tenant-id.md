# RFC-0032 D2: Id of the default tenant

- **Reference:** RFC-0032-D2
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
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

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Open follow-up: Phase 3 backfills existing rows with `default`. Nothing is changed in the schema until phase 3 is approved.
