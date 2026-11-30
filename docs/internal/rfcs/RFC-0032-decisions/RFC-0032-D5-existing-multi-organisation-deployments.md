# RFC-0032 D5: Existing multi-organisation deployments

- **Reference:** RFC-0032-D5
- **Status:** Proposed. Awaiting the owner's decision. Not in effect until the owner accepts it and the RFC is updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

Does any deployment already serve more than one organisation, and how is it migrated if so?

## Options

1. None is known. Confirm with the owner before phase 3. Any that exist are migrated as separate deployments, each with its own default tenant, and never merged.
2. Merge them into one deployment with tenants.
3. Leave them unchanged indefinitely.

## What it affects

Changes the phase 3 migration plan if any such deployment exists.

## Recommendation

Recommended: option 1, once the owner confirms that none exists.

## Decision needed

- [ ] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision, date, and reason: ______
