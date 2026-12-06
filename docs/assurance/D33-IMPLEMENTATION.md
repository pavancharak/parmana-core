# D33 implementation: work items

- **Decision:** D33, Option 2, adopted 6 December 2026 (`docs/assurance/D33-DRAFT.md`, `docs/ASSURANCE_DECISIONS.md`).
- **Base:** `origin/main` at `c260f03`.
- **Rule:** each principle is a separate work item with its own review. Changes to the frozen cryptographic core (`docs/assurance/FROZEN_CORE.md`) need owner review and a regenerated manifest.

## Status

| #   | Principle                           | Status                                                               | Frozen core touched?                                    |
| --- | ----------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------- |
| 1   | Single use of each approved action  | Audit started                                                        | No, runtime and gateway                                 |
| 2   | Binding to authorized bytes         | Not started                                                          | Check: `ExecutionTrustRecordCanonicalView.ts` is frozen |
| 3   | Pinned keys and algorithms          | Not started; detailed rules are under D30 and D32 rules 1 to 3       | Yes, `OfflineVerifier.ts` and `providers/` are frozen   |
| 4   | Uncertain is not failure            | Implemented: runtime leaves unrecorded errors EXECUTING (see item 4) | No                                                      |
| 5   | Published exclusions per release    | Not started                                                          | No                                                      |
| 6   | Evidence tied to commits            | Not started                                                          | No                                                      |
| 7   | Named trust domains for local state | Not started                                                          | No                                                      |

## Item 4: uncertain is not failure (first, money-movement)

**Finding (verified in code).** `packages/runtime/src/components/ExecutionComponent.ts` wraps the connector call in a `try`. Any error from `executionSystem.execute(request)` leads to `executionService.fail(execution)`, which marks the execution `FAILED` (lines 52 to 110). A timeout after the connector acted therefore reads as "failed", and the status gives no hint that a refund may have happened.

**The gateway does this correctly.** `packages/execution-gateway/src/ExecutionGateway.ts` (around lines 826 to 848) records a refusal only when `releaseRefusalOf(error)` identifies a refusal before the connector ran. Any other error leaves the row in flight, so it is reported as unknown (`OutcomeUnknownError`, line 923).

**Status model.** `packages/shared/src/domain/transaction-status.ts` allows `EXECUTING → EXECUTED` and `EXECUTING → FAILED`. No new status is needed. A dispatch error after the call began should leave the execution in `EXECUTING` and surface as unknown.

**Proposed change.**

1. In `ExecutionComponent.execute`, call `fail` only for errors that prove the connector did not run (the same refusal test the gateway uses). Any other error leaves the execution `EXECUTING` and is rethrown.
2. Make the runtime surface `EXECUTING` as "outcome unknown", with the reconcile path, the same as the gateway's `OutcomeUnknownError`.
3. Do not retry the dispatch automatically.

**Tests to add.**

- Connector throws after dispatch: execution stays `EXECUTING`, not `FAILED`, and no retry happens.
- Connector refuses before dispatch: execution becomes `FAILED`, as today.
- Reconciliation of a left-`EXECUTING` execution: uses the existing reconcile path.

**Open question for the owner.** Which errors count as "refused before the connector ran"? The gateway already has a list (`releaseRefusalOf`). The runtime should reuse it, not add a second list.

## Item 1: single use (next)

The gateway already consumes the nonce before release (`envelopeVerifier.consumeNonce` and `executionOutcomeStore`). Next step: confirm that a failed or in-flight execution cannot be released again under the same nonce, and that the runtime path (`ExecutionComponent`) cannot bypass the gateway's nonce check. Add a test for each.

## Not yet audited

Items 2, 3, 5, 6 and 7 are not yet mapped to code. Item 3 touches frozen files and needs an owner review before any change.

## Progress: item 4 follow-ups (6 December 2026)

- **Post-dispatch test: added.** `packages/runtime/tests/unit/execution-component-failure.test.ts` covers an evidence build that throws after the connector succeeded. The execution stays `EXECUTING`, `fail` and `complete` are not called, and the error is rethrown. The file passes (5 tests).
- **Reconciliation: audited.** `ExecutionTrustApplication.runReconcile` already treats a transaction in `EXECUTING` as outcome pending. It decides the outcome from the stored intent (`RELEASED`, `FINALIZED`, `RESOLVED`/`EXECUTED` → executed; `RESOLVED`/`NOT_EXECUTED` → not executed). The execution artifact, created by `ExecutionComponent`, is not settled by that path. Whether it should be is an open design question for the owner.

## Item 1 audit: single use (6 December 2026)

**Path.** The runtime's `ExecutionSystem` is bound to `createExecutionGateway()` (`packages/api/src/bootstrap/createExecutionSystem.ts`). So every runtime execution goes through the gateway's nonce check.

**Covered by existing tests (`packages/execution-gateway/tests/unit/`):**

- `execution-gateway.test.ts:263` and `execution-gateway.dilithium3.test.ts:237`: a replayed request is refused as `NonceAlreadyConsumedError` (409), without a second release.
- `execution-gateway.test.ts:326`: a replay returns the recorded result, and the connector is not called again.
- `execution-gateway.test.ts:392`: a replay of an in-flight execution is refused with `OutcomeUnknownError`, so a retry cannot run the connector a second time.
- `outcome-record.test.ts:121`: a refusal after the nonce was consumed is recorded as failed, and a retry is refused with the reason.
- `outcome-record.test.ts:142`: a refusal before the nonce was consumed leaves no row, so a corrected retry can be released. This is intended, because nothing ran.

**Gaps.**

- No test drives the runtime path end to end (`RuntimeEngine` to the gateway) to show that a second execute of the same transaction does not call the connector. The gateway tests cover the gateway alone.
- Durability: the outcome store and nonce store must persist across restarts for single use to hold. Covered by the outcome-store durability row in `OPEN_ITEMS.md` (Postgres path tested in CI only).

**Status.** Single use is enforced at the gateway and covered by its tests. The runtime-level test and the durability check remain open.

## Owner decision: where the release-refusal marker lives (6 December 2026)

- **Decision:** the marker (`markReleaseRefusal`, `releaseRefusalOf`) stays in `@parmana/shared`, and `@parmana/execution-control` re-exports it. The runtime does not depend on `@parmana/execution-control`.
- **Owner's words:** "best long term permanent fix".
- **Why this and not an exception:** an exception to the closed-set rule in `tests/architecture/execution-boundary.test.ts` would weaken the rule for every future change. Moving the marker keeps one refusal list, and keeps the rule intact.
- **Not decided here:** whether the runtime should settle the execution artifact on reconciliation. That remains open for the owner.
- **Effect:** commit `7be1b52` on `claude/d33-implementation`, PR #932.
