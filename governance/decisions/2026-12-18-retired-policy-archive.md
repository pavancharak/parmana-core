# Decision: archive retired policy versions so their approvals can be exported

- **Reference:** to be assigned by the owner
- **Source:** Export refusal on record e170aa36-f35d-49ab-a1ca-628ba7d47ba3 (refund-signed 1.0.0), 2026-12-18
- **Date recorded:** pending owner decision
- **Owner:** Pavan Charak
- **Status:** Proposed (draft; not yet decided)

## Question

The approval for `refund-signed` 1.0.0 is in the production database. Its approver confirmed it is legitimate, and Pavan confirmed the policy is retired. The policy file is not in this repository. The stored content (`pending_policy_changes.proposed_content_json`, `jsonb`) hashes, with the repository's canonical serializer, to the record's `content_hash_after` (d0057d68f066219c730b06373b92ff421fe4be72c45631a71ad5fd757b2b573e). Should the export accept approvals for retired policies, and how?

## Options considered

1. **Archive retired versions (recommended).** Each retired version is kept at `governance/retired/{name}/{version}/policy.json` with a `RETIRED.md` (approval record, reason, decision). The export checks an archived file with the same canonical-hash rule as a live policy, so a record is accepted only if the archived content is exactly what was approved. No separate trust list is needed.
2. **Leave the record out of the ledger.** Not recommended. The ledger would no longer match the database, and `check-db` would fail.
3. **Push without the export.** Accepts the governance tests failing. Not recommended.

## Recommendation

Option 1. The approval stays in the log and in the chain. The archived content can be recomputed and checked by anyone against the signed record, so the owner's approval is needed only to retire the version, not to trust a hash.

## Owner decision

Pending. To be recorded by the owner.

## Effect on the documents

| Document                                                 | Change                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `governance/README.md`                                   | Describes archived retired policies and how the export checks them.                                     |
| `governance/retired/refund-signed/1.0.0/`                | New. `policy.json` is the stored content (hash verified); `RETIRED.md` records the approval and reason. |
| `scripts/policy-approval-log.ts`, `policyApprovalLog.ts` | The export also checks archived versions. A key that is both live and archived stops the export.        |
| `scripts/tests/policy-approval-log.test.ts`              | Tests that the archived file hashes to the recorded value and that the merge rules hold.                |

## Not changed by this decision

- The approval record itself, and the ledger's chain and signature checks.
- The rule that an approval for a version neither live nor archived is refused.
- The finding that `pending_policy_changes.proposed_content_json` is `jsonb`, so the approved bytes are not stored. That is a separate design question, recorded here for the owner.
