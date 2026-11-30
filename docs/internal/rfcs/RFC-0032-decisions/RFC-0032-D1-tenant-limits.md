# RFC-0032 D1: Tenant limits per deployment

- **Reference:** RFC-0032-D1
- **Status:** Proposed. Awaiting the owner's decision. Not in effect until the owner accepts it and the RFC is updated to match.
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

- [ ] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision, date, and reason: ______
