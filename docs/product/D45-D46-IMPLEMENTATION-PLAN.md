# Implementation plan: D45 (explicit evidence outcome) and D46 (grant versions)

Status: D46 is implemented (steps 1 to 4, #1167, #1168, #1169, #1171). D45 steps 1 to 3 are merged (#1173, #1174, #1175). The plan for step 4 is `docs/product/D45-STEP4-PLAN.md` (merged as #1176). Its first part, the reconciliation link, is in review as #1177. Owner decisions are recorded in [ASSURANCE_DECISIONS.md](../ASSURANCE_DECISIONS.md) (D45, D46). Each step is a separate pull request, and the frozen-core step needs owner review before it lands.

## What the code does today (verified by reading)

- `ExecutionEvidence.success` is a `boolean` (`packages/shared/src/domain/execution-evidence.ts:32`).
- The evidence is built from the result in `packages/runtime/src/ExecutionEvidenceBuilder.ts:18` and from `packages/execution-gateway/src/connector-execution/ConnectorEvidence.ts:125`.
- Three readers depend on `success` as a boolean:
  - `packages/storage/src/memory/MemoryExecutionTrustRecordRepository.ts:119` (`!evidence.success`)
  - `packages/storage/src/postgres/PostgresExecutionTrustRecordRepository.ts:292` (`(execution_json->'evidence'->>'success')::boolean = true`)
  - Spend accounting that sums parameters only for successful executions, which follows the same rule.
- Executions, and so their evidence, are part of the signed canonical view: `packages/crypto/src/ExecutionTrustRecordCanonicalView.ts:35` includes `executions: trustRecord.executions`. **A change to the evidence shape changes the bytes that are signed.** That makes D45 a change to the frozen cryptographic core under D8.
- `AuthorityGrant` has no version field (`packages/shared/src/domain/authority-grant.ts`). Grants are read through `AuthorityGrantEvaluator` and stored by `MemoryAuthorityGrantRepository` and `PostgresAuthorityGrantRepository`.
- The frozen-core manifest (`docs/assurance/frozen-core.manifest.json`) lists `ExecutionTrustRecordCanonicalView.ts` and the signers and serializers. It does not list the evidence or grant files by name, but the canonical view is listed.

## D45: explicit outcome (success, failed, unknown)

### Design

- Add `outcome: "success" | "failed" | "unknown"` to `ExecutionEvidence`.
- Keep `success: boolean` for one release as a derived field, set to `outcome === "success"`. Old records have only `success`, so readers map `true` to `success` and `false` to `failed`. Nothing is re-signed.
- New records set `outcome` and `success` together. `unknown` sets `success: false`, so an unknown outcome is never counted as success.
- Readers switch to `outcome`. The Postgres query moves to `execution_json->'evidence'->>'outcome' = 'success'` with a fallback for old rows: `COALESCE(execution_json->'evidence'->>'outcome', CASE WHEN (execution_json->'evidence'->>'success')::boolean THEN 'success' ELSE 'failed' END) = 'success'`.

### Steps (each a separate PR)

1. **Shared type and readers (no behaviour change yet).** Add the optional `outcome` field and a `evidenceOutcome(evidence)` helper that returns `outcome` if present, otherwise maps `success`. Unit-test the helper against old and new shapes. Not in the frozen core.
2. **Readers use the helper.** Update the memory and Postgres repositories and the spend-accounting sum to call the helper. Add tests: an old record with `success: true` counts; an `unknown` record does not count. Not in the frozen core.
3. **Writers set the outcome.** `ExecutionEvidenceBuilder` and `ConnectorEvidence` set `outcome`. Where the connector cannot tell whether the action ran (timeout, lost response, `OutcomeUnknownError` path), they set `unknown`. Add tests for each path. Not in the frozen core, but it changes what is signed for new records.
4. **Frozen-core change (needs owner review).** The canonical view already includes `executions`, so new records sign the new field. Before this step:
   - Confirm that `CanonicalSerializer` serializes the new optional field deterministically and that old records still produce the same bytes. Add a golden test: a fixed old record must hash to the value it has today.
   - Add a test that a new record verifies with the online verifier and with `OfflineVerifier`.
   - Update `frozen-core.manifest.json` only with the owner's approval, as D8 requires.
5. **Postgres migration.** Backfill is not needed because of the fallback in the query. Confirm the query with the `parmana_ci_reader` role only (never the owner role).
6. **Remove the derived boolean (a later release).** After the fallback has been unused for a full release cycle, stop writing `success`. This needs a separate owner decision.

### Risks

- Step 4 changes signed bytes. A mistake makes old records fail verification. The golden test in step 4 is the guard.
- Unknown outcomes could be hidden by callers that still read `success`. The derived `success: false` keeps them out of spend totals, but a caller that reports only `success` cannot tell unknown from failed. This is why step 2 moves every reader to the helper.

## D46: grant versions

### Design

- Add `version: number` to `AuthorityGrant`, starting at 1 for every grant that exists today (no backfill needed if the repository returns 1 when the field is absent).
- Each approved grant change that edits a grant increments `version`. Revocation also increments it, so the authorization can name the exact state that was used.
- The authorization record stores `grantVersion` next to `grantId`. `AuthorityGrantEvaluator` already returns a reference built by `toReference(grant)`; that reference gains the version.

### Steps (each a separate PR)

1. **Type and repositories.** Add the optional `version` field, defaulting to 1 when absent. Memory and Postgres repositories return it. Tests: an old grant reads as version 1.
2. **Evaluator reference.** `toReference` includes `version`. Tests: the reference carries the version; a revoked grant's reference carries the revoked version.
3. **Authorization record.** Store `grantVersion` on the authorization. This touches `packages/shared/src/domain/execution-authorization.ts`. Check whether the authorization is signed; if it is, this step is also a frozen-core change and follows the same golden-test rule as D45 step 4.
4. **Change path.** Where a grant change is approved, increment the version. This is governed by the existing approval process and must not be done by SQL that fakes approval (owner instruction).

### Risks

- If the authorization is signed, step 3 changes signed bytes. Check this before writing the code.
- Version must increase only through an approved change. A version written by a client would let a caller claim a state that was never approved.

### Status

D46 is implemented: step 1 (#1167), step 2 (#1168), step 3 (#1169), step 4 (#1171). D45: steps 1 to 3 merged (#1173, #1174, #1175); the reconciliation link is in review (#1177); unknown in signed evidence is not started.

## Order

D46 is complete in that order: steps 1 and 2 (#1167, #1168), then step 3 (#1169), then step 4 (#1171). Remaining, for D45:

1. Done: D45 steps 1 to 3 (#1173, #1174, #1175).
2. Done: the reconciliation link (#1177), and the owner's choice, Option A, recorded in `docs/product/D45-STEP4-PLAN.md`.
3. Done: unknown evidence on the gave-up path (#1179), with its golden test. Aligned in parmana-executor #21 (deployed to production on 2027-01-02) and parmana-verifier #70.
4. Not started: step 6, stop writing the old boolean. Needs its own decision on the release in which it happens.

## Needs the owner before code lands

- Approval of the frozen-core change in D45 step 4, and the manifest update if it is needed.
- The release in which `success` stops being written (D45 step 6).
