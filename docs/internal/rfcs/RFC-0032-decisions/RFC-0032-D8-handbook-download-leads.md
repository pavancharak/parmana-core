# RFC-0032 D8: Handbook download leads

- **Reference:** RFC-0032-D8
- **Status:** Accepted by the owner, 2026-11-30: the recommended option (option 1). The RFC must be updated to match.
- **Owner:** Pavan Charak
- **RFC:** [RFC-0032-Tenant-Isolation.md](../RFC-0032-Tenant-Isolation.md)

## Question

Is `handbook_download_leads` a governed record, and does it belong to a tenant?

## Options

1. Not a governed record. The owner names it, sets its retention, and decides whether it belongs to a tenant at all, before any change to the table.
2. A governed record, tenant-scoped, with the same rules as evidence.
3. Delete it.

## What it affects

Holds personal data from people who downloaded the handbook. Retention is a legal and privacy question.

## Recommendation

Recommended: option 1, with the owner naming a retention period.

## Decision needed

- [x] Accept the recommended option (option 1).
- [ ] Accept a different option: ______
- [ ] Reject all options. Reason: ______

Owner decision: option 1, the recommended option, accepted on 2026-11-30 by the owner's instruction given in a Claude Code session.

Open follow-up: The owner must name a retention period for `handbook_download_leads` before any change to that table.
