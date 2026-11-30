# Decision batch, December 2026

One place for the four open items, with a recommended default and a review date for each. Answer each item in the table, then reply once with all four. Where no default is safe, the item says so.

**Review date for the batch: 2026-12-07.** If an item has no answer by then, its default applies, and the decision register records that it did. An item with no safe default stays open, and the work that depends on it does not start.

## 1. RFC-0032 D1: load-test thresholds and target tenant count

- **Needed:** the p95 latency limit for each governed query, and the target tenant count to test at.
- **Recommended default:** keep the soft limit of 100 tenants per deployment. It is already in force, so nothing changes until thresholds are set.
- **Why no number is proposed:** there is no measured baseline yet. Setting a threshold now would be a guess.
- **Owner answer:** ______

## 2. RFC-0032 D6: does suspending a tenant also stop its execution?

- **Options:**
  1. Suspension refuses new requests only (recommended for the first release).
  2. Suspension also stops the tenant's execution.
  3. Suspension refuses new requests, and trips the kill switch for that tenant.
- **Recommended default:** option 1.
- **Owner answer:** ______

## 3. RFC-0032 D8: retention period for `handbook_download_leads`

- **Needed:** how long the leads are kept, and whether they are kept per tenant or not at all.
- **Recommended default:** none. This is personal data, so the retention period is a legal and privacy decision for the owner. Until it is set, the table is not changed, and no tenant column is added to it.
- **Owner answer:** ______

## 4. RFC-0032 D4: approve the operator read procedure

- **Options:**
  1. Approve the procedure as drafted in `RFC-0032-D4-operator-read-procedure.md`.
  2. Approve with changes: ______
  3. Reject.
- **Recommended default:** option 1. It contains no standing access, and every read is logged.
- **Owner answer:** ______

## Reply

Reply with the four owner answers, and add the date. The register (`docs/internal/DECISION-REGISTER.md`) is updated to match.
