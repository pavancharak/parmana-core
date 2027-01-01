# Gap report: the four-stage acceptance specification against the code

- **Specification:** [ACCEPTANCE-CRITERIA-SPEC.md](ACCEPTANCE-CRITERIA-SPEC.md)
- **Code checked:** `origin/main` at `eba9cfe2`
- **Method:** search of the source and test files for each criterion.
- **Test results:** CI run 2738 on `main` at `1ffd297` (which includes this report) passed the `build-and-test` job, and that job runs `npm test` with a Postgres service. Local runs of the named tests: 96 passed, and 4 Postgres tests failed only because this container has no database on port 55432. The Python parity test passed, 6 of 6.

## How to read the status

| Status       | Meaning                                                                       |
| ------------ | ----------------------------------------------------------------------------- |
| Met          | Code and tests for the criterion were found.                                  |
| Partial      | Code exists for part of the criterion, or the behaviour is named differently. |
| Not met      | No code was found.                                                            |
| Not verified | Not checked in this pass. This is not a pass.                                 |

## 1. DECLARED

| ID      | Status  | Evidence                                                                                                                                                                                                                               | Gap                                                                                                                          |
| ------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| DEC-001 | Met     | `packages/shared/src/errors/authority-required-error.ts`; `packages/shared/src/repositories/authority-grant-repository.ts`                                                                                                             | None found.                                                                                                                  |
| DEC-002 | Partial | `packages/shared/src/domain/authority-grant.ts` (limits on Intent paths, such as "target"); `packages/runtime/src/authority/AuthorityGrantEvaluator.ts`                                                                                | No separate resource model. Resource boundaries are expressed only as limits on Intent paths.                                |
| DEC-003 | Met     | `packages/runtime/src/authority/AuthorityGrantEvaluator.ts` (per-request `checkLimit`, cumulative caps); `packages/runtime/tests/unit/authority-cumulative-cap.test.ts`; `authority-grant-evaluator.test.ts` ("limits the target too") | Per-request breach test not identified by name in this pass. Business constraints beyond limits are in `businessConditions`. |
| DEC-004 | Met     | `packages/api/tests/unit/GovernedPolicyVersion.test.ts`; `packages/policy/src/types/PolicyGovernanceAnchor.ts`                                                                                                                         | None found.                                                                                                                  |
| DEC-005 | Partial | `packages/shared/src/domain/authority-grant.ts` (proposer and approver differ, per the comment); `pending-policy-change.ts`                                                                                                            | The check that the approver is an authorized business principal is not traced.                                               |
| DEC-006 | Met     | `packages/runtime/src/authority/AuthorityGrantEvaluator.ts` (no grant, no registry, or a failing registry is refused); `packages/runtime/tests/unit/authority-gap-closures.test.ts`                                                    | None found for the evaluator. Tested at the evaluator level only.                                                            |

## 2. AUTHORIZED

| ID      | Status  | Evidence                                                                                                                                                                                                                                | Gap                                                                                                                  |
| ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| AUT-001 | Met     | `packages/api/src/routes/policy-v2-decisions.ts`; `packages/api/tests/unit/policy-v2-decisions.test.ts`                                                                                                                                 | None found.                                                                                                          |
| AUT-002 | Met     | `packages/api/tests/integration/caller-principal-scoping.integration.test.ts`                                                                                                                                                           | None found.                                                                                                          |
| AUT-003 | Partial | `packages/policy/src/v2/` (evaluation); the decision route `packages/api/src/routes/policy-v2-decisions.ts`; `packages/api/tests/unit/policy-v2-decisions.test.ts`                                                                      | Evaluation against business policy exists and is tested for the refund capability. Not traced for every action type. |
| AUT-004 | Met     | `AuthorityGrantEvaluator.ts` (`checkLimit` per request, cumulative caps); `packages/runtime/tests/unit/authority-cumulative-cap.test.ts`                                                                                                | Per-request breach test not identified by name in this pass.                                                         |
| AUT-005 | Met     | `packages/execution-gateway/tests/unit/enforcement-invariants.test.ts`; `packages/api/tests/unit/policy-v2-decisions.test.ts`                                                                                                           | None found.                                                                                                          |
| AUT-006 | Met     | `AuthorityGrantEvaluator.ts` (expiry returns AUTHORITY_EXPIRED; a revoked grant returns NOT_AUTHORIZED, also when the registry returns it); `authority-grant-evaluator.test.ts` (expiry); `authority-gap-closures.test.ts` (revocation) | None found for the evaluator.                                                                                        |
| AUT-007 | Met     | Hash comparison in `packages/execution-gateway/src/ExecutionGateway.ts` (`hashMismatch`); `packages/execution-gateway/tests/unit/execution-gateway.test.ts`                                                                             | None found.                                                                                                          |
| AUT-008 | Met     | `AuthorityGrantEvaluator.ts` (no registry or a failing registry returns AUTHORITY_UNCLEAR); `packages/runtime/tests/unit/authority-gap-closures.test.ts`                                                                                | Tested at the evaluator level. Not traced through the whole execution path.                                          |

## 3. EXECUTED

| ID      | Status       | Evidence                                                                                                                                                                                                                                | Gap                                                                                        |
| ------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| EXE-001 | Met          | `packages/execution-gateway/tests/unit/public-api-boundary.test.ts`                                                                                                                                                                     | None found.                                                                                |
| EXE-002 | Met          | Hash binding in `packages/execution-gateway/src/ExecutionGateway.ts`                                                                                                                                                                    | None found.                                                                                |
| EXE-003 | Met          | `hashMismatch` check in `ExecutionGateway.ts`, with the tests named for AC-05 and AC-07                                                                                                                                                 | None found.                                                                                |
| EXE-004 | Met          | `packages/execution-gateway/tests/unit/public-api-boundary.test.ts`                                                                                                                                                                     | None found.                                                                                |
| EXE-005 | Partial      | Evidence carries `authorizationNonce` and `authorityGrantId` (`packages/shared/src/domain/execution-evidence.ts`)                                                                                                                       | The link is the nonce, not the authorization ID. Not confirmed that every path records it. |
| EXE-006 | Met          | `packages/api/tests/unit/release-nonce-path.test.ts` ("refuses a second release of the same nonce"); `packages/execution-gateway/tests/unit/outcome-record.test.ts` (a retry after a refusal is refused; an in-flight retry is unknown) | None found.                                                                                |
| EXE-007 | Met          | `packages/shared/src/errors/outcome-unknown-error.ts`; the three outcomes are described in [ACCEPTANCE_CRITERIA.md](../ACCEPTANCE_CRITERIA.md) section 2                                                                                | None found.                                                                                |
| EXE-008 | Not verified |                                                                                                                                                                                                                                         | Not checked in this pass.                                                                  |

## 4. PROVEN

| ID      | Status  | Evidence                                                                                                                            | Gap                                                                                                                                                                                               |
| ------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PRV-001 | Met     | `packages/api/tests/integration/postgres-execution-audit-sink.integration.test.ts`                                                  | None found.                                                                                                                                                                                       |
| PRV-002 | Partial | Authorization carries `policyVersion` and `authorityGrant` (`packages/shared/src/domain/execution-authorization.ts`)                | Grants have a `grantId` but no version of their own, so the authority version is not recorded separately.                                                                                         |
| PRV-003 | Partial | Evidence carries `authorizedContentHash` and `dispatchedContentHash` (`packages/shared/src/domain/execution-evidence.ts`)           | The proposed intent is not recorded in the evidence, only the hashes.                                                                                                                             |
| PRV-004 | Partial | Evidence carries `success: boolean` (`execution-evidence.ts`)                                                                       | A boolean cannot record an unknown outcome. The in-flight and failed states are kept in the outcome store (`packages/execution-gateway/src/MemoryExecutionOutcomeStore.ts`), not in the evidence. |
| PRV-005 | Met     | `packages/crypto/src/AuthorizationSigner.ts`; `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`                     | None found.                                                                                                                                                                                       |
| PRV-006 | Met     | `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`                                                                   | None found.                                                                                                                                                                                       |
| PRV-007 | Met     | Independent verifier in `packages/envelope-verifier`; Python parity in `python/tests/test_executable_content_parity.py`             | None found.                                                                                                                                                                                       |
| PRV-008 | Partial | Tampering is tested in `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`; a missing authorization returns 401 there | Detection of a missing record in the evidence chain is not traced.                                                                                                                                |
| PRV-009 | Met     | `packages/crypto/tests/unit/execution-chain-crypto.test.ts`                                                                         | None found.                                                                                                                                                                                       |

## 5. CROSS-CUTTING

| ID      | Status       | Evidence                                                                                                | Gap                                                                                                         |
| ------- | ------------ | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| SYS-001 | Partial      | `AuthorityGrantEvaluator.ts` fails closed for authority (see AUT-008); `authority-gap-closures.test.ts` | Fail-closed behaviour is tested for the evaluator only. Not confirmed across every execution path.          |
| SYS-002 | Met          | `packages/execution-gateway/tests/unit/public-api-boundary.test.ts`                                     | None found.                                                                                                 |
| SYS-003 | Partial      | `packages/replay/tests/replay.integration.test.ts` ("replays a recorded decision deterministically")    | Replay of a decision is tested. Reproduction from evidence and policy versions end to end is not confirmed. |
| SYS-004 | Met          | `packages/crypto`; `packages/envelope-verifier`                                                         | None found.                                                                                                 |
| SYS-005 | Met          | `packages/execution-gateway/tests/unit/release-recheck.test.ts`                                         | Covers subsequent actions (see open question 1).                                                            |
| SYS-006 | Not verified |                                                                                                         | Distributed traceability not checked in this pass.                                                          |
| SYS-007 | Partial      | Authorization and evidence are separate records; the outcome store records failed as a distinct state   | The evidence `success` flag is a boolean, so a failure and an unknown cannot be told apart in the evidence. |

## 6. End-to-end scenarios

| Scenario                            | Status       | Gap                                                                          |
| ----------------------------------- | ------------ | ---------------------------------------------------------------------------- |
| Agent has no authority              | Not verified | Not checked as a named test.                                                 |
| Agent exceeds transaction limit     | Partial      | Limits exist in `packages/policy/src/v2/review.ts`; not confirmed as a test. |
| Agent requests an authorized action | Not verified | Open question 3.                                                             |
| Agent modifies approved parameters  | Met          | See EXE-003.                                                                 |
| Agent reuses an authorization       | Partial      | See EXE-006.                                                                 |
| Business revokes agent authority    | Met          | See SYS-005.                                                                 |
| Execution system reports failure    | Partial      | See SYS-007.                                                                 |
| Evidence is modified                | Met          | See PRV-006.                                                                 |
| Evidence is missing                 | Partial      | See PRV-008.                                                                 |
| Execution matches authorization     | Met          | See PRV-009.                                                                 |

## Summary

| Set                                | Met | Partial | Not met | Not verified | Total |
| ---------------------------------- | --- | ------- | ------- | ------------ | ----- |
| Criteria (DEC, AUT, EXE, PRV, SYS) | 25  | 11      | 0       | 2            | 38    |
| End-to-end scenarios               | 4   | 4       | 0       | 2            | 10    |

No criterion was found to be Not met. The gaps are Partial items, where the behaviour exists but is not traced on every path, and Not verified items that need a test. Most Met items point to existing tests. The revocation and fail-closed rows rest on authority-gap-closures.test.ts, which also found and fixed a gap: a revoked grant returned by the registry used to authorize.

## Next steps

1. Write the named tests for the Not verified rows, starting with AUT-008, SYS-001 and the "no authority" scenario.
2. Close the Partial rows by tracing each path to a test, starting with PRV-002, PRV-004 and SYS-007.
3. Decide the three open questions in the specification.
4. Reconcile the ID-based specification with [ACCEPTANCE_CRITERIA.md](../ACCEPTANCE_CRITERIA.md), which is an owner decision.
