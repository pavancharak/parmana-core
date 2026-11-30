# Review 2026-11-30: maker-checker separation and evidence-log integrity

Status: Internal working note. Read-only review of commit `eb354d6`. No tests were run for this note, and no code was changed.

Companion to `docs/internal/VERIFICATION-GAPS.md`. The items below should be added there as entries once the owner has reviewed this note.

---

## 1. Maker and checker (brief item 6, threat model T11 and A7)

### What the code enforces

- Every governance approval route refuses a resolution when the caller is the proposer. The check compares caller IDs:
  - `packages/api/src/routes/approval-issuers.ts:341`
  - `packages/api/src/routes/authority-grants.ts` (proposer check before resolution, around line 399)
  - `packages/api/src/routes/business-signal-sources.ts` (around line 360)
  - `packages/api/src/routes/external-connectors.ts`
  - The error is `SameActorCannotApproveOwnChangeError` (`packages/shared/src/errors/same-actor-cannot-approve-own-change-error.ts`).
- Integration tests exist for these routes: `packages/api/tests/integration/*-governance.integration.test.ts`, including `pending-policy-changes-governance.integration.test.ts`.
- Checkers are scoped per policy through `POLICY_CHANGE_CHECKERS` (`packages/api/src/governance/policyChangeCheckers.ts`).
- Each resolution needs a step-up signature from the checker's own key (`packages/shared/src/domain/policy-change-step-up-authorization.ts`).

### What the code cannot enforce

- The check compares caller IDs, not people. Two credentials held by one person have two IDs, so the check passes. The threat model says so directly: "The server cannot tell that two credentials belong to two people (A7)" (`THREAT-MODEL.md`, T11).
- `SECURITY.md` makes the same point about the two-person reset control: it was tested with two keys held by one person, which "proves the mechanics, not the control."

### Status

- Code: the separation is enforced for proposer versus resolver, with tests.
- Deployment: open. The threat model records that one person holds both roles in the current production deployment. `MASTER_DOCUMENT.md` records that the checker registration for the out-of-process harnesses has not been done.
- Remaining work:
  1. Two named operators in production, each with their own registered credential and step-up key.
  2. Register the checker in `POLICY_CHANGE_CHECKERS` for every policy that needs one.
  3. Optional code change: bind each credential to a named person in the signed approval record, so an auditor can see two different people approved.

---

## 2. Evidence log integrity (`packages/policy/src/v2/evidence.ts`)

The log is append-only and hash-chained. Each record stores `prevHash` and its own `hash`. `EvidenceLog.verifyChain` checks that each record's hash matches its contents and that the links are intact, starting from `"genesis"`.

### Gaps confirmed by reading the code

1. **Rewrite goes undetected.** Nothing in this file signs the records or the head. Someone with write access to storage can edit a record, recompute every later hash, and `verifyChain` still passes. The chain proves internal consistency, not that the log is the original.
2. **Truncation goes undetected.** Dropping the latest records leaves a valid, shorter chain. No externally published head exists to compare against.
3. **No single-record proof.** `verifyChain` walks every record from genesis. There is no inclusion proof for one decision, so the offline verification promised in the README does not yet hold for a single record without the whole log.

### Not yet verified

- The README's "signed, offline-verifiable records" claim. This file does not sign records. Signing may exist in persistence or the runtime; this review did not check those paths.
- Whether the existing tests cover recompute-and-rewrite or tail truncation. Test names suggest only naive edits are covered. The tests were not read or run for this note.

### Recommended direction

1. Sign each checkpoint (Merkle root, record count, time, key ID) with a key the storage operator does not hold, for example in a KMS or HSM.
2. Publish each checkpoint to an append-only location outside the database: a transparency log, write-once object storage, or an RFC 3161 timestamp authority.
3. Build a Merkle tree over the records, so one decision can be verified from its path and the signed root.
4. Put the key ID in every checkpoint and pin trusted public keys in configuration, so checkpoints stay verifiable after rotation.
5. Witnesses should check that each new checkpoint is consistent with the last one they saw. A single operator could otherwise show different histories to different verifiers (a split view).
6. Choose the checkpoint interval deliberately. It sets how long a rewrite or split view can go undetected.
7. Add tests for recompute-and-rewrite and tail truncation before claiming tamper evidence against a database operator.

---

## 3. Suggested order

1. Separate maker and checker in production (section 1, item 1).
2. Replace the single production approver key (T3) with a set of keys and a threshold.
3. Add signed checkpoints (section 2).
4. Run one signed release end to end through the deployed connector.

---

## Open questions for the owner

- Should the production checker be a second named person, or a separate service identity?
- What checkpoint interval is acceptable for pilot customers?
- Which external witness is preferred: a transparency log, object storage with retention lock, or a timestamp authority?
