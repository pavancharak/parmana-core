# Parmana acceptance criteria: work so far

Source: `docs/ACCEPTANCE_CRITERIA.md` in `pavancharak/parmana-core`, on `main` at `c7200d3`.

## Merged to main

| PR    | What it did                                                                                                                                                 |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #1044 | Refreshed the acceptance criteria at commit `1a6447a`, with dated entries for AC-01 to AC-06.                                                               |
| #1045 | Parameter schemas (ACC-D2, ACC-D3): validator, `POST /execute` check, external registration schema, and the `payments:refund` schema wired into the server. |
| #1046 | Release train bump to 6.0.6.                                                                                                                                |
| #1047 | AC-16 phase 1: reports capabilities that have no policy binding. Changes no behaviour.                                                                      |

## Status by criterion

| ID    | Criterion                                | Status                 | Note                                                                                                                                                     |
| ----- | ---------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | Authority declaration                    | Partial                | Policies are defined through the API. No no-code authoring flow.                                                                                         |
| AC-02 | Agent identification                     | Met                    | Integration tests pass.                                                                                                                                  |
| AC-03 | Policy binding                           | Met                    | HTTP test added: a request naming an unapproved version is refused.                                                                                      |
| AC-04 | Scope enforcement                        | Met                    | Unit and integration coverage.                                                                                                                           |
| AC-05 | Parameter validation                     | Partial                | Schema checks types and bounds before policy evaluation. Business limits depend on the policy. No end-to-end test for an approved external registration. |
| AC-06 | Human approval                           | Met (refresh)          | Approval tests pass. Open under AC-16.                                                                                                                   |
| AC-07 | Authorization binding                    | Met                    | Hash mismatch refuses execution.                                                                                                                         |
| AC-08 | Execution control                        | Partial                | Unit tests cover the boundary. Depends on deployment.                                                                                                    |
| AC-09 | Credential isolation                     | Partial                | No end-to-end test of an agent failing to reach a credential.                                                                                            |
| AC-10 | Revocation                               | Met                    | Unit coverage.                                                                                                                                           |
| AC-11 | Evidence generation                      | Met                    | Needs live Postgres for the integration test.                                                                                                            |
| AC-12 | Independent verification                 | Partial                | Proves signing, not that the decision was correct.                                                                                                       |
| AC-13 | Reference refund policy                  | Met for TC-01 to TC-05 | TC-06 to TC-08 rely on approval and hash tests.                                                                                                          |
| AC-14 | Outcome vocabulary                       | Not met                | Owner decision needed: adopt `AMBIGUOUS`, or keep `unresolved`.                                                                                          |
| AC-15 | Live demonstration linked                | Not verified           |                                                                                                                                                          |
| AC-16 | Approval tier for every protected action | Partial                | Phase 1 merged. Phase 2 (enforcement) waits for the owner to confirm the bindings.                                                                       |
| AC-17 | Owner-signed release evidence            | Not met                |                                                                                                                                                          |
| AC-18 | Named tests for three scenarios          | Partial                | No refund-specific beneficiary-change test.                                                                                                              |
| AC-19 | Signing key storage and rotation         | Not verified           |                                                                                                                                                          |
| AC-20 | Real-world validation plan               | Not met                |                                                                                                                                                          |

## Open and not yet merged

- **AC-05 end-to-end test** on `claude/ac05-refund-e2e` (commit `67de66b`). No PR yet. It sends `payments:refund` through `POST /execute` and passes 8 tests.
- **AC-16 phase 2**: enforcement. Needs the owner to confirm each binding. The suggested first binding is `payments:refund` → `refund-authorization` 1.0.0.

## Decisions needed from the owner

1. AC-14: adopt `AMBIGUOUS`, or keep `unresolved`.
2. AC-16: confirm the bindings, starting with `payments:refund`.
3. The refund pilot limits in section 5 of the doc.
4. The owner for G-5 and the reviewer for evidence sign-off.
