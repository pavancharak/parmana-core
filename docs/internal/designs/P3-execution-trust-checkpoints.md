# P3 design: signed, witnessed checkpoints over the Execution Trust Record log

Status: DRAFT proposal for owner review (Pavan Charak). No code written. Tracks issue pavancharak/parmana-core#1036.
Scope: gaps P3 (no witness or inclusion proof), with the sequence and rewrite cases of P6 and G-163/G-164/G-165 folded in.

## 1. Problem, from the code

- An Execution Trust Record is signed on its own (schema v3, whole-record signature, D24). A verifier checks one record in isolation. Nothing shows that the record is one of a complete, ordered set.
- Executions have a per-transaction chain: `previousChainHash`, `chainHash` and `chainSignature` (packages/shared/src/domain/execution.ts). It links executions of one businessTransactionId. It is not a global log, and it does not survive a deleted tail (the last execution of a transaction can be removed and the rest still verifies).
- The policy v2 evidence log is hash-chained but not signed (packages/policy/src/v2/evidence.ts, `EvidenceLog.append` hashes records with `prevHash`; `verifyChain` checks only hashes). A party with write access can rewrite a record and recompute the later hashes (G-163). A truncated tail is undetected (G-164). A single decision cannot be proved against a head (G-165).

Result: a valid record proves integrity and signer, not completeness or time order. The "proves afterwards" claim depends on the operator's storage, which is exactly the party the verifier should not have to trust.

## 2. Goals

1. Every Execution Trust Record appended to the log has an inclusion proof against a signed checkpoint, verifiable offline with the caller's keys.
2. A rewrite or truncation of the log after a checkpoint has been witnessed is detectable with a consistency proof, offline.
3. The signing key for checkpoints cannot be the key that signs records (key separation), so a compromise of one does not forge the other.
4. The verifier reports, through the verdict tiers of P4, whether inclusion was checked and whether the checkpoint was witnessed. `VALID` requires both where the caller asks for them.

## 3. Non-goals

- Proving the decision was correct (already out of scope, see G-82).
- Replacing per-transaction `chainHash`. It stays.
- Hiding the log's contents. Leaves are hashes of records; records are not published.

## 4. Proposal

### 4.1 Leaf

`leaf = SHA-256( 0x00 || trustRecordHash-bytes )` (RFC 6962 leaf). The leaf is the record's existing `trustRecordHash`, so the log commits to what is already signed. No change to canonical serialization or to the record format.

### 4.2 Tree

RFC 6962 Merkle tree, appended in order. Node = `SHA-256( 0x01 || left || right )`, split at the largest power of two below the size. Same construction as the QODIQA verifier (qodiqa-verify, `src/transparency.js`), so one set of published vectors can serve both. Two implementations written independently, cross-checked by vectors.

Recommendation: RFC 6962, not a sparse or indexed tree. It is the standard that offline verifiers already implement, and it gives consistency proofs for free.

### 4.3 Checkpoint

A checkpoint is a signed statement:

```
{ v: 1, logId, treeSize, rootHash, createdAt, previousCheckpointHash, keyId, algorithm }
```

- `previousCheckpointHash` links checkpoints, so a rewritten checkpoint history is visible without any witness.
- Signed with the hybrid scheme already used for records (Ed25519 and ML-DSA-65, D24 envelope), using a checkpoint key that is distinct from the record signing key (goal 3). Key validity windows (D30) apply.
- Signed under a domain string, `PARMANA::CHECKPOINT::V1`, so a checkpoint signature cannot be replayed as a record signature.

### 4.4 Inclusion proof

For record `i` in a tree of size `n`: `{ leafIndex, treeSize, path[] }`, plus the checkpoint it verifies against. Verifiable offline: recompute the root from the leaf and `path`, compare with the checkpoint's `rootHash`, verify the checkpoint signature with the caller's key.

### 4.5 Consistency proof

Between checkpoint `m` and checkpoint `n` (m < n): an RFC 6962 consistency proof. It shows the older tree is a prefix of the newer one. This detects both rewrite (a leaf changed) and truncation (`n` smaller than a witnessed `m`).

### 4.6 Witnessing

A checkpoint is witnessed when a party outside the operator's control has stored it, and can show that it stored it at a given time. Options, each to be chosen by the owner:

- (a) An external append-only log that the operator does not control, such as the QODIQA anchors repository model (P5), mirrored by the verifier's owner.
- (b) Timestamping: an RFC 3161 token or OpenTimestamps receipt over the checkpoint digest. Proves existence before a time, not that the operator did not write it later with the same key. Useful, not sufficient alone.
- (c) Counter-signature by an independent witness key (one or more), as in the QODIQA witness-key model.

Recommendation: (c) with at least two witnesses, plus (b) for time. A witness signs only checkpoints it has seen, and refuses a `treeSize` smaller than one it already signed (no truncation accepted).

Honest limit: an operator who controls the record key, the checkpoint key and every witness can still rewrite history. The design raises the cost from one key to all of them. It does not remove the need for independent custody.

## 5. Verdict integration (P4)

- `VALID`: record signature and hash pass, inclusion proof passes, checkpoint signature passes, consistency with the latest witnessed checkpoint passes, key validity checked.
- `VALID_PARTIAL`: any of inclusion, witnessing or key validity was not checked, with the reason listed.
- `INVALID`: any check fails.

## 6. Migration

- Records created before the log exists have no leaf. Do not invent inclusion for them. Build the first checkpoint over the records that exist at cutover and mark the cutover. Records before it are reported as `NOT_LOGGED`, not `VALID`.
- The log is appended in the same transaction that writes the record, so a record without a leaf after cutover is itself an error. Enforced by a database constraint, not only by code.
- Recovery: a record written during an outage and appended later must carry its original sequence time, so it is not reported as a reordering. QODIQA's "late leaf" marker (`payload.recovery.late`) is the model to copy.

## 7. Acceptance criteria

1. Offline verifier (TypeScript and Python) verifies an inclusion proof for any leaf in a 1, 2, 3, 7, 8 and 1000-leaf tree against a signed checkpoint (vectors).
2. A consistency proof verifies between every pair of checkpoints in a generated history; a tampered leaf or a shorter `treeSize` fails.
3. A rewritten record with recomputed hashes fails against a witnessed checkpoint (G-163 closed).
4. Deleting the newest record fails against a witnessed checkpoint (G-164 closed).
5. A single decision verifies with one proof, without walking the chain from genesis (G-165 closed).
6. A checkpoint signed by the record key is refused (key separation).
7. Records before cutover are `NOT_LOGGED`, never `VALID`.
8. The existing per-transaction chain tests still pass unchanged.

## 8. Decisions needed from the owner

1. Scope of the log: trust records only (proposed), or also policy v2 evidence, refusals and approvals (G-163 covers the policy log, so it may need to be in scope).
2. Witness set: which parties, how many, and who runs them. (Blocks a real claim of witnessing.)
3. Checkpoint cadence: every N records, every T minutes, or both.
4. Checkpoint key custody: same KMS as record keys with a separate key purpose, or a separate HSM.
5. Whether the timestamp layer (b) is required for `VALID`, or optional.
6. Public endpoint: whether checkpoints and consistency proofs are published unauthenticated, as the key endpoints already are (see P5 and Tutorial 108).

## 9. Risks

- Witness unavailability: if a witness is down, do checkpoints still advance? Proposed: yes, with the missing witness listed, so the verdict drops to `VALID_PARTIAL`, not to a failure.
- Log write latency: appending to a tree on every write needs a single writer or a sequenced queue. Load test before the cutover.
- Schema drift: the leaf depends on `trustRecordHash`. A change to the canonical record needs a new schema version (D24), not an edit.

## 10. Test plan

- Vectors (JSON, cross-language): inclusion and consistency, generated by one language, checked by the other.
- Property tests: random trees, random tampering, always rejected.
- Integration: write N records, checkpoint, rewrite one row in storage, verify fails; truncate the tail, verify fails.
- Regression: the existing tutorials 107 and 108 still run; tutorial 108 is extended to fetch a checkpoint and check inclusion.
