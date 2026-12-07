# Decision: Standing principles for execution integrity (DRAFT)

- **Reference:** D33 (proposed; not decided)
- **Source:** review of the Sentinel Integration Toolkit (`sentinelSCA/sentinel-integration-toolkit`, commit `bc21b40`, read-only) and of parmana-core at branch `claude/fervent-dirac-sd6kni`, base `6d3ca14`
- **Date recorded:** 2026-12-06 (draft; not decided)
- **Owner:** Pavan Charak
- **Status:** Decided by the owner: Option 2, all seven principles adopted as standing principles (see Owner decision). Implementation is not part of this decision; each principle is a separate work item.

## Question

Should Parmana adopt seven standing principles for execution integrity, so that an approved business action is executed at most once, is bound to its authorized bytes, and is never reported as "not executed" while its outcome is uncertain?

## Findings the question rests on

Verified in this repository:

- **Retries are limited to GET.** `typescript/src/transport/HttpTransport.ts` restricts retries to `GET`, and its comment says a retried POST is not a safe default.
- **A pending execution is a distinct outcome.** `typescript/src/client/ExecutionApi.ts` turns HTTP 202 into `ExecutionPendingError` with a `reconcilePath`.
- **The offline verifier takes its keys from the caller.** `typescript/src/crypto/offline-verifier.ts` and `release.ts` verify against a `publicKeys` map supplied by the caller. The key ID comes from the record, but the key material does not. Whether the record's algorithm is bound to the pinned key type was not checked; see recommendation 3.
- **`ReplayApi` recomputes, it does not consume.** `typescript/src/client/ReplayApi.ts` posts to `/replay` for a deterministic replay. No consumption record was found in the SDK. The runtime is outside this repository and was not examined.

Verified in the Sentinel repository (read-only, shallow clone):

- The guard refuses to dispatch unless replay protection is present, and it treats any dispatcher failure as `DispatchUncertain` with no retry (`src/sentinel_toolkit/enforcement/guard.py`).
- The replay store consumes the request and permit identifiers in one `BEGIN IMMEDIATE` transaction (`src/sentinel_toolkit/enforcement/sqlite_store.py`).
- The verifier compares the proposed action against the exact canonical bytes snapshotted before authorization (`src/sentinel_toolkit/verification/verifier.py`).
- The Sentinel `SECURITY_MODEL.md` lists what is not established: distributed replay, rollback resistance, live revocation and complete mediation.
- Sentinel's locked CI runner passed on three installation modes, with 573 of 573 executions passing at `bc21b40`. This is evidence for Sentinel only, not for Parmana.

## The seven principles

1. **Single use.** Each approved action may be consumed at most once. Consumption is atomic and covers both the request and the authorization identifiers, and it is never released after a failure or a pending result.
2. **Bound bytes.** The executor compares the action it runs against the bytes that were authorized, not against a hash derived from a record it also receives.
3. **Pinned keys and algorithms.** Verification keys come only from the caller's configuration. Each pinned key is bound to its algorithm, and a record cannot select an algorithm the pinned key does not support. This overlaps with D30 and D32 rules 1 to 3, which remain open, and should be decided there.
4. **Uncertain is not failure.** A timeout, a 202 or a dispatcher exception is recorded as uncertain until a reconciliation result exists. No path reports it as "not executed".
5. **Published exclusions.** Each release states what is not established, tied to its commit, in the same way as Sentinel's `SECURITY_MODEL.md`.
6. **Evidence tied to commits.** Test counts and claims cite the commit tested. CI fails if an expected result string is missing.
7. **Named trust domains.** Every local store that holds consumption, approval or evidence state states its trust domain, and its file identity and durability settings are checked at startup.

## Options considered

1. **Keep the current state.** No standing principles. Each item is handled as it arises.
2. **Adopt all seven as standing principles now.** They become policy. Implementation follows as separate work items, each with its own review.
3. **Adopt principles 1 and 4 now, defer the rest.** These two cover money movement, including the Razorpay refund case. Principles 2, 3, 5, 6 and 7 are recorded as proposed.

## Recommendation

Option 3 now, with option 2 as the target. Principles 1 and 4 address the failure modes that matter most for money movement and need no design choice. Principle 3 belongs to the open D30 and D32 rules, so it should be decided there and not duplicated. Principles 2, 5, 6 and 7 are sound and cheap, and can follow once the owner has reviewed them.

## Owner decision

Chosen: **Option 2, adopt all seven principles now.** Principles accepted: 1, 2, 3, 4, 5, 6 and 7.

Owner's words: "best term permanent long term fix".

Principle 3 is adopted as a standing principle. Its detailed rules remain under D30 and D32 rules 1 to 3, which stay open.

## Effect on the documents

| Document                                   | Change                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| `docs/assurance/D33-DRAFT.md`              | New. This record.                                                       |
| `docs/ASSURANCE_DECISIONS.md`              | Proposed entry D33, pointing to this record. Status: awaiting decision. |
| `typescript/` and `packages/crypto/`       | Not changed. No code is changed by this proposal.                       |
| `docs/assurance/frozen-core.manifest.json` | Not changed.                                                            |

## Not changed by this decision

The score policy, the phase exit criteria and the acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`. D24, D28, D30, D31 and D32 as decided. The frozen cryptographic core and its manifest. Existing trust records, signatures and archived keys.
