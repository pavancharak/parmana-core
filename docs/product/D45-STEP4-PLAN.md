# Plan: D45 step 4, an unknown outcome in execution evidence

Status: done for Option A. The owner chose Option A. Step 1 (reconciliation link) is merged as #1177. Step 2 (unknown evidence) is merged as #1179, with the golden test for its bytes. The executor (parmana-executor #21) and verifier (parmana-verifier #70) are aligned. Tests that verify whole signed records carrying unknown evidence are on the branch claude/d45-unknown-record-test in parmana-verifier, not yet in a pull request. Not started: step 6 of D45.

## Where things stand (verified by reading main at a733ced9)

- **Writers (step 3, #1175).** Completed responses set `outcome` to `success` or `failed`. Nothing writes `unknown`.
- **Connector failure that may have acted.** `ExecutionComponent` leaves the execution `EXECUTING` and attaches no evidence. Its comment says this is deliberate: the connector may already have acted.
- **Gateway outcome store.** When an outcome is unknown, the gateway records `in_flight`. Reconciliation (`packages/execution-gateway/src/outcome-reconciler.ts`) later writes `completed` (with a result) or `failed` (with a reason) to the store.
- **Gap: reconciled outcomes never reach the execution record.** Nothing reads the store's `completed` or `failed` results back into the execution's evidence or status. So an execution resolved by reconciliation stays `EXECUTING` in the trust record, with no evidence, and it is missing from the spend sum. This gap exists today, before any step 4 change.
- **Status changes.** `complete()` sets `COMPLETED` and `fail()` sets `FAILED`. Attaching evidence does not change status.
- **API.** `OutcomeUnknownError` is mapped in `packages/api/src/middleware/error-handler.ts`.

## The decision the owner needs to make

Where should `unknown` live?

**Option A: in the signed trust record.** When the gateway gives up with an unknown outcome, attach evidence with `outcome: "unknown"` and `success: false`, and leave the status `EXECUTING` (do not call `complete()` or `fail()`). Reconciliation later attaches the final evidence (`success` or `failed`) and calls `complete()` or `fail()`.

- Pro: the trust record says what happened, and the unknown state is signed and auditable.
- Con: it adds evidence to a record whose status is still `EXECUTING`, and a later verifier must accept that shape. It changes signed bytes for this path.

**Option B: keep unknown out of the trust record.** The execution stays `EXECUTING` with no evidence until reconciliation resolves it. The outcome store remains the only record of an unknown outcome.

- Pro: no change to signed bytes and no change to the lifecycle. A smaller change.
- Con: the trust record cannot show an unknown outcome. D45's purpose (an unknown result is never read as a failure) is then met only by the absence of evidence.

**Recommendation: Option A, in two parts.** Part 1 writes `unknown` evidence on the gave-up path. Part 2 is the reconciliation link, which closes the gap above. Option B leaves the gap open and cannot show the unknown state in the record. I recommend A, and I recommend doing the reconciliation link first, since it is needed under either option.

## Steps (each a separate pull request)

1. **Reconciliation link (not frozen core, needed under either option).** When the reconciler resolves an outcome, attach evidence from the resolved result (`success` or `failed`) and call `complete()` or `fail()` on the execution. Tests: a resolved `completed` execution reaches `COMPLETED` with evidence; a resolved `failed` execution reaches `FAILED`; the spend sum counts the first and not the second. This closes the gap, so it comes first.
2. **Unknown evidence on the gave-up path (only if the owner chooses A).** Attach `outcome: "unknown"` and `success: false`, and leave the status `EXECUTING`. Tests: the unknown record is never counted in the spend sum; reconciliation later replaces it with the final evidence.
3. **Frozen-core review.** The trust record's canonical view covers executions, so step 2 changes the signed bytes for this path. Add a golden test for an execution with `unknown` evidence, as with the other signed shapes. If a frozen-core file changes, update the manifest only with the owner's approval (D8).
4. **Verifier check.** Confirm that the offline verifier accepts a record with `EXECUTING` status and attached evidence. Until this is confirmed, do not ship step 2.

## Risks

- Step 2 changes what is signed for an execution that has not completed. A verifier that expects evidence only on completed executions would reject it. Step 4 checks this before anything ships.
- Reconciliation is the only place an unknown outcome is settled. If it never runs, an unknown execution stays `EXECUTING` indefinitely, under either option. That is current behaviour, not new.
- Step 1 changes how reconciled executions are counted in spend totals, so existing totals may rise when it ships. Confirm this with the owner before release.

## Needs the owner before code lands

- Option A or Option B. Recommendation: A.
- Approval of the reconciliation link (step 1), since it changes spend totals.
- Approval of any manifest update, if a frozen-core file changes.

## Update 2027-01-02

- Step 1 (reconciliation link) is in #1177, not yet merged. Reconciled outcomes attach evidence and complete or fail the execution. The outcome row records its business transaction (migration `20270102120000_execution_outcome_business_transaction.sql`). Rows written before it stay unresolved.
- The execution status in the code is `PROCESSING`, not `EXECUTING` as written above.
- Failed reconciled outcomes fail the execution with no evidence.
- Not done: step 2 (unknown evidence), which needs the owner's choice.
