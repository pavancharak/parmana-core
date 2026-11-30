# RFC-0032 D4: Operator access to tenant records

- **Reference:** RFC-0032-D4
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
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

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Open follow-up: The operator-access procedure must be written up and approved before any operator reads tenant data.
