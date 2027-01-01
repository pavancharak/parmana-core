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

| ID      | Status  | Evidence                                                                                                                                                                            | Gap                                                                            |
| ------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| DEC-001 | Met     | `packages/shared/src/errors/authority-required-error.ts`; `packages/shared/src/repositories/authority-grant-repository.ts`                                                          | None found.                                                                    |
| DEC-002 | Partial | `packages/shared/src/domain/authority.ts`; `packages/policy/src/types/Policy.ts`                                                                                                    | Resource boundaries are not confirmed to be enforced in the authority model.   |
| DEC-003 | Partial | `packages/shared/src/domain/authority-grant.ts`; `packages/policy/src/v2/review.ts`                                                                                                 | Transaction limits exist; the wider business constraints are not confirmed.    |
| DEC-004 | Met     | `packages/api/tests/unit/GovernedPolicyVersion.test.ts`; `packages/policy/src/types/PolicyGovernanceAnchor.ts`                                                                      | None found.                                                                    |
| DEC-005 | Partial | `packages/shared/src/domain/pending-policy-change.ts`; `packages/shared/src/domain/policy-change-approval-record.ts`                                                                | The check that the change is made by an authorized principal is not confirmed. |
| DEC-006 | Met     | `packages/runtime/src/authority/AuthorityGrantEvaluator.ts` (no grant, no registry, or a failing registry is refused); `packages/runtime/tests/unit/authority-gap-closures.test.ts` | None found for the evaluator. Tested at the evaluator level only.              |

## 2. AUTHORIZED

| ID      | Status  | Evidence                                                                                                                                                                                                                                | Gap                                                                          |
| ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| AUT-001 | Met     | `packages/api/src/routes/policy-v2-decisions.ts`; `packages/api/tests/unit/policy-v2-decisions.test.ts`                                                                                                                                 | None found.                                                                  |
| AUT-002 | Met     | `packages/api/tests/integration/caller-principal-scoping.integration.test.ts`                                                                                                                                                           | None found.                                                                  |
| AUT-003 | Partial | `packages/policy/src/v2/`                                                                                                                                                                                                               | Evaluation against business policy exists; not traced for every action type. |
| AUT-004 | Partial | `packages/policy/src/v2/review.ts`; `packages/policy/src/v2/register.ts`                                                                                                                                                                | Amount limits exist; resource boundaries not confirmed.                      |
| AUT-005 | Met     | `packages/execution-gateway/tests/unit/enforcement-invariants.test.ts`; `packages/api/tests/unit/policy-v2-decisions.test.ts`                                                                                                           | None found.                                                                  |
| AUT-006 | Met     | `AuthorityGrantEvaluator.ts` (expiry returns AUTHORITY_EXPIRED; a revoked grant returns NOT_AUTHORIZED, also when the registry returns it); `authority-grant-evaluator.test.ts` (expiry); `authority-gap-closures.test.ts` (revocation) | None found for the evaluator.                                                |
| AUT-007 | Met     | Hash comparison in `packages/execution-gateway/src/ExecutionGateway.ts` (`hashMismatch`); `packages/execution-gateway/tests/unit/execution-gateway.test.ts`                                                                             | None found.                                                                  |
| AUT-008 | Met     | `AuthorityGrantEvaluator.ts` (no registry or a failing registry returns AUTHORITY_UNCLEAR); `packages/runtime/tests/unit/authority-gap-closures.test.ts`                                                                                | Tested at the evaluator level. Not traced through the whole execution path.  |

## 3. EXECUTED

| ID      | Status       | Evidence                                                                                                                                                 | Gap                                                               |
| ------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| EXE-001 | Met          | `packages/execution-gateway/tests/unit/public-api-boundary.test.ts`                                                                                      | None found.                                                       |
| EXE-002 | Met          | Hash binding in `packages/execution-gateway/src/ExecutionGateway.ts`                                                                                     | None found.                                                       |
| EXE-003 | Met          | `hashMismatch` check in `ExecutionGateway.ts`, with the tests named for AC-05 and AC-07                                                                  | None found.                                                       |
| EXE-004 | Met          | `packages/execution-gateway/tests/unit/public-api-boundary.test.ts`                                                                                      | None found.                                                       |
| EXE-005 | Partial      | `packages/shared/src/domain/execution-correspondence.ts`                                                                                                 | The link from execution to authorization reference is not traced. |
| EXE-006 | Partial      | `Idempotency-Key` handling in `packages/api/src/routes/policy-v2-decisions.ts`                                                                           | Found for decisions; not confirmed for the execution path.        |
| EXE-007 | Met          | `packages/shared/src/errors/outcome-unknown-error.ts`; the three outcomes are described in [ACCEPTANCE_CRITERIA.md](../ACCEPTANCE_CRITERIA.md) section 2 | None found.                                                       |
| EXE-008 | Not verified |                                                                                                                                                          | Not checked in this pass.                                         |

## 4. PROVEN

| ID      | Status  | Evidence                                                                                                                | Gap                                                                      |
| ------- | ------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| PRV-001 | Met     | `packages/api/tests/integration/postgres-execution-audit-sink.integration.test.ts`                                      | None found.                                                              |
| PRV-002 | Partial | `packages/shared/src/domain/execution-authorization.ts` records a policy version                                        | Authority version on the evidence not confirmed.                         |
| PRV-003 | Partial | `packages/shared/src/domain/execution-intent.ts`                                                                        | Not confirmed that both the proposed and authorized action are recorded. |
| PRV-004 | Partial | `packages/shared/src/domain/execution-evidence.ts`                                                                      | Outcome recording not confirmed.                                         |
| PRV-005 | Met     | `packages/crypto/src/AuthorizationSigner.ts`; `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`         | None found.                                                              |
| PRV-006 | Met     | `packages/envelope-verifier/tests/unit/envelope-verifier.test.ts`                                                       | None found.                                                              |
| PRV-007 | Met     | Independent verifier in `packages/envelope-verifier`; Python parity in `python/tests/test_executable_content_parity.py` | None found.                                                              |
| PRV-008 | Partial | `packages/replay/src/ReplayVerifier.ts`                                                                                 | Detection of missing evidence not confirmed.                             |
| PRV-009 | Met     | `packages/crypto/tests/unit/execution-chain-crypto.test.ts`                                                             | None found.                                                              |

## 5. CROSS-CUTTING

| ID      | Status       | Evidence                                                                                                 | Gap                                                                                                |
| ------- | ------------ | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| SYS-001 | Partial      | `AuthorityGrantEvaluator.ts` fails closed for authority (see AUT-008); `authority-gap-closures.test.ts`  | Fail-closed behaviour is tested for the evaluator only. Not confirmed across every execution path. |
| SYS-002 | Met          | `packages/execution-gateway/tests/unit/public-api-boundary.test.ts`                                      | None found.                                                                                        |
| SYS-003 | Partial      | `packages/replay/src/ReplayBuilder.ts`, `ReplayEngine.ts`                                                | Reproduction from evidence and policy versions not confirmed end to end.                           |
| SYS-004 | Met          | `packages/crypto`; `packages/envelope-verifier`                                                          | None found.                                                                                        |
| SYS-005 | Met          | `packages/execution-gateway/tests/unit/release-recheck.test.ts`                                          | Covers subsequent actions (see open question 1).                                                   |
| SYS-006 | Not verified |                                                                                                          | Distributed traceability not checked in this pass.                                                 |
| SYS-007 | Partial      | `packages/shared/src/domain/execution-authorization.ts` and `execution-evidence.ts` are separate records | Not confirmed that a failed execution is never reported as a success.                              |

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
| Criteria (DEC, AUT, EXE, PRV, SYS) | 22  | 14      | 0       | 2            | 38    |
| End-to-end scenarios               | 4   | 4       | 0       | 2            | 10    |

No criterion was found to be Not met. The gaps are Partial items, where the behaviour exists but is not traced on every path, and Not verified items that need a test. Most Met items point to existing tests. The revocation and fail-closed rows rest on `authority-gap-closures.test.ts`, which also found and fixed a gap: a revoked grant returned by the registry used to authorize.

## Next steps

1. Write the named tests for the Not verified rows, starting with AUT-008, SYS-001 and the "no authority" scenario.
2. Close the Partial rows by tracing each path to a test, starting with PRV-002, PRV-004 and SYS-007.
3. Decide the three open questions in the specification.
4. Reconcile the ID-based specification with [ACCEPTANCE_CRITERIA.md](../ACCEPTANCE_CRITERIA.md), which is an owner decision.
