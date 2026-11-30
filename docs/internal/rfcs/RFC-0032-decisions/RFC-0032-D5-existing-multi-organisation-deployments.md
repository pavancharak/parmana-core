# RFC-0032 D5: Existing multi-organisation deployments

- **Reference:** RFC-0032-D5
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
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

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Confirmed on 2026-11-30 by the owner: no deployment serves more than one organisation. Phase 3 is not blocked by D5.
