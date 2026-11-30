# RFC-0032 D1: Tenant limits per deployment

- **Reference:** RFC-0032-D1
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

How many tenants may one deployment hold, and what happens to performance as it grows?

## Options

1. No hard limit in the first release. Load-test 1,000 tenants before any public install, and record the result in the RFC. Use a soft limit of 100 tenants per deployment until that test passes.
2. A hard limit of 100 from the start.
3. No limit and no load test before release.

## What it affects

Sets the first public capacity commitment, and gates phase 8.

## Recommendation

Recommended: option 1.

## Decision needed

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Open follow-up: The 1,000-tenant load test is still to be run and recorded in the RFC before any public install. The soft limit of 100 applies until it passes.
