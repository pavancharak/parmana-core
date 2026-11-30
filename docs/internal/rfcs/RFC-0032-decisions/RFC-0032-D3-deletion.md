# RFC-0032 D3: Deleting tenant records

- **Reference:** RFC-0032-D3
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

Are a tenant's records ever deleted?

## Options

1. No deletion. A tenant is suspended, never removed. A tenant can request an export of its own records. Any future deletion needs its own RFC and retention decision.
2. Deletion on request, after a retention period.
3. Deletion of tenant records on suspension.

## What it affects

The evidence log is the audit trail. Deleting it removes what the signed records prove.

## Recommendation

Recommended: option 1.

## Decision needed

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Open follow-up: Any future deletion needs its own RFC and retention decision.
