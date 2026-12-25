# G-5 real-world validation plan (AC-20)

Gate G-5 needs a real business workflow that completes through Parmana, with evidence checked by an independent reviewer. This plan is the dated record of that work. AC-20 stays Not met until the fields below are filled in by the owner and the run is complete.

## Owner decisions needed

| Field                  | Value                                                           | Status    |
| ---------------------- | --------------------------------------------------------------- | --------- |
| Business workflow      | _to be named by the owner_                                      | Not named |
| Independent reviewer   | _to be named by the owner; must not be the author of this plan_ | Not named |
| Plan date              | _YYYY-MM-DD_                                                    | Not set   |
| Target completion date | _YYYY-MM-DD_                                                    | Not set   |

## What the run must show

1. A real transaction from the named workflow, with a real partner and a real payment, goes through Parmana's authorization.
2. Parmana approves or refuses it, and the partner acts only on an approved decision.
3. The outcome is recorded in Parmana, including unsuccessful and unresolved outcomes.
4. The independent reviewer verifies the evidence: the trust record checks offline with the published public key, and the outcome matches what happened in the business system.

## Evidence to collect

- The decision and outcome identifiers from Parmana.
- The offline verification result, using the public key from `GET /keys/default`.
- The matching record in the partner's own system.
- The reviewer's signed statement that the evidence was checked, with name and date.

## Exit criteria

G-5 passes when the owner has named the workflow and reviewer, the run has completed within the target date, and the reviewer has signed the evidence statement. Anything less keeps G-5 Not met.

## Not in scope

- The simulated refund in the public demo (`docs/dev/LIVE_DEMO.md`) does not count as G-5 evidence. It moves no money and has no real partner.
