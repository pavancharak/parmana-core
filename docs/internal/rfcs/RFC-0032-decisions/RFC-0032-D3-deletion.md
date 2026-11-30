# RFC-0032 D3: Deleting tenant records

- **Reference:** RFC-0032-D3
- **Status:** Proposed. Awaiting the owner's decision. Not in effect until the owner accepts it and the RFC is updated to match.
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

- [ ] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision, date, and reason: ______
