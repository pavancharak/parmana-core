# RFC-0032 D4: Operator access to tenant records

- **Reference:** RFC-0032-D4
- **Status:** Proposed. Awaiting the owner's decision. Not in effect until the owner accepts it and the RFC is updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

Can a deployment operator read a tenant's records, and under what approval?

## Options

1. No standing read access. Each operator read is a governed action, recorded in that tenant's evidence log. Access that must happen without the tenant's checker needs two operators acting together, with the reason recorded.
2. Operators read any tenant at will, logged in the deployment log only.
3. Operators never read tenant records.

## What it affects

Decides who can see a tenant's data, and how that is recorded.

## Recommendation

Recommended: option 1.

## Decision needed

- [ ] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision, date, and reason: ______
