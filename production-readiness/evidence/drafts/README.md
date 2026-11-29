# Draft owner records (not read by the gate)

These are drafts of the three G8 owner records. The gate reads records only from
`production-readiness/evidence/manual/` on the base branch, so nothing here counts.

To make a record count: the owner completes every field from the work actually done,
copies the file to `production-readiness/evidence/manual/` in its own reviewed pull
request, and the record counts once that pull request merges.

Fields: `record` must equal the file name; `approver` must be named; `approved_on` must not
be in the future; `expires_on` is when the gate starts failing; `summary` states what was
checked and the result; `evidence_url` links the drill log, runbook run or review notes.
