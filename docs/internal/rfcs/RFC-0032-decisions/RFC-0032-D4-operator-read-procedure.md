# RFC-0032 D4 follow-up: operator read procedure (proposed)

- **Reference:** RFC-0032-D4-follow-up
- **Status:** Proposed. Awaiting the owner's approval. Not in effect until approved.
- **Owner:** Pavan Charak
- **Depends on:** [RFC-0032-D4-operator-access.md](RFC-0032-D4-operator-access.md), accepted on 2026-11-30 (no standing read access; each read is governed and logged).

## Procedure

1. **Request.** An operator who needs to read a tenant's records asks in writing, naming the tenant, the records, the reason, and the period (no more than 24 hours).
2. **Approval by the tenant.** The tenant's checker approves the request in the tenant's own governance log, using the same maker-checker flow as a policy change. The operator cannot approve their own request.
3. **No checker available.** Access that must happen without the tenant's checker needs two operators acting together. Each signs the request, and the reason is recorded. Neither may be the other.
4. **Access.** The read is done through a named account, with the request id attached. Views are logged, not just exports.
5. **Record.** Each read is written to the tenant's evidence log: who, when, which records, the request id, and the approval.
6. **Close.** The access ends at the period's end, or when the operator closes it early. The close is recorded.
7. **Review.** The owner reviews the log for each tenant monthly. Unexplained reads are reported to the tenant.

## What this does not allow

- Standing access, or access to a tenant without a request.
- Editing or deleting records through the read path. Reads are read-only.
- Export without a separate approval naming the export.

## Decision needed

- [ ] Approve this procedure.
- [ ] Approve with changes: ______

Owner decision, date, and reason: ______
