# Decision: a trust record names its approval, and a failing approval refuses the record (DRAFT)

- **Reference:** D39 (proposed; not decided)
- **Source:** the offline approval checks in `parmana-verifier` (commits `628fbb1`, `e4eb514`), `OPEN_ITEMS.md` (VERIFIER-APPROVAL), `REMAINING-WORK.md` in parmana-verifier, and the D29 authorization pattern (`D29-DRAFT.md`, `FORMAT.md` "Execution authorization")
- **Date recorded:** 2026-12-19 (draft)
- **Owner:** Pavan Charak
- **Status:** Decided 19 December 2026 (see `ASSURANCE_DECISIONS.md`, D39). Implemented in parmana-core and parmana-verifier (`84916ba`).

## Question

An approval is checked offline in parmana-verifier, but a trust record does not embed the approval it was made under. So a record is valid whether or not its approval was real. Should a trust record carry the signed approval it relied on, and should a failing approval refuse the record, as a failing embedded authorization already does (D29)?

## Facts found in the code

- `ExecutionTrustRecordCanonicalView.ts` builds the whole-record view from every top-level field except `signature`, `signatures`, `schemaVersion`, `verifications` and `receipts`. A new optional top-level field, such as `approvals`, is therefore covered by the record signature without any change to that frozen file. An absent field is left out of the canonical bytes, so records made without it keep their hashes.
- `UsedApproval` (`packages/policy/src/types/SignalStateVerifier.ts`) holds only metadata: `approvalId`, `approverId`, `keyId`, `issuedAt`, `nonce`, `expiresAt`. The signed artifact is not kept, so the record builder cannot embed it today. The runtime already collects used approvals through `usedApprovals.add(...)` in `RuntimeEngine.ts`.
- The verifier's trust file (`trust.json`) lists Parmana's own keys and their validity windows. It has no section for approvers. Approver keys are not in any trust file, so the offline check has no trust anchor for them.

## Decisions needed

1. **Where approver public keys come from.**
   - (a) A new `approvers` section in the signed trust file, with `approverId`, `keyId`, `algorithm`, `publicKeyPem`, `capabilities`, validity windows and `revoked`. Trust-anchored, so an attacker cannot add a key to a record. Needs a trust-file version and a breaking change for verifiers. **Recommended.**
   - (b) Public keys embedded in the record. Not trust-anchored, so rejected.
2. **Which time an approval is checked at.**
   - (a) The record's `createdAt`, the time the action was approved and run. **Recommended.** An approval that has since expired still proves the action was approved in time.
   - (b) The time of verification. Rejected: every record would fail once its approvals expire.
3. **Whether a failing approval refuses the record.**
   - (a) Refuse, as with an embedded authorization (D29). **Recommended.** A record that names an approval which does not verify is not evidence of an approved action.
   - (b) Report the failure without changing `valid`. Keeps today's behaviour, but leaves the record unable to prove its approval.

## Recommendation

Decide 1(a), 2(a) and 3(a). Then:

- Runtime: keep each used approval's signed artifact in `UsedApproval`, pass it through `RuntimeContext` to `BusinessTrustRecordBuilder`, and embed it as `approvals` on the record. Records with no approval omit the field.
- Verifiers (Node and Python): check each embedded approval at `createdAt` against the trust file's `approvers`, using the offline check. Refuse the record on failure, and report `checks.approvals` as `null` when none is embedded. Add the `approvers` section to the trust-file format, versioned.
- Vectors: regenerate from parmana-core with an approval embedded, and a negative vector with a failing one.
- Frozen core: `ExecutionTrustRecordCanonicalView.ts` should not change. If the manifest needs regenerating, do it as for D37.
- Documentation: `FORMAT.md` in parmana-verifier, the trust-file section, `APPROVAL-ISSUERS.md`, and the changelog.

This is a breaking change for trust files and for any verifier that reads them, so it needs a dated transition.

## Owner decision

The owner replied "best long term permanent fix", which was read as option 1a, 2a and 3a. Recorded as D39 in `ASSURANCE_DECISIONS.md`.
