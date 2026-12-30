# G-5 real-world validation plan (AC-20)

Gate G-5 needs a real business workflow that completes through Parmana, with evidence checked by an independent reviewer. This plan is the dated record of that work. AC-20 stays Not met until the fields below are filled in by the owner and the run is complete.

## Owner decisions needed

| Field                  | Value                                                                                                                         | Status                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Business workflow      | Live Razorpay refund, processed through Parmana (live mode, real money)                                                       | Named by the owner, 2026-12-25 |
| Reviewer               | Standing roster of independent reviewers (G5-D1, option 4). One member is named, recorded privately. The owner does not sign. | Owner decision, 2026-12-26     |
| Plan date              | 2027-01-31                                                                                                                    | Owner decision                 |
| Target completion date | 2027-05-31                                                                                                                    | Owner decision                 |

## What the run must show

1. A real transaction from the named workflow, with a real partner and a real payment, goes through Parmana's authorization.
2. Parmana approves or refuses it, and the partner acts only on an approved decision.
3. The outcome is recorded in Parmana, including unsuccessful and unresolved outcomes.
4. The independent reviewer verifies the evidence: the trust record checks offline with the published public key, and the outcome matches what happened in the business system.

## Evidence to collect

- The decision and outcome identifiers from Parmana.
- The offline verification result, using the public key from `/.well-known/jwks.json` (the live key is `alias/parmana-prod`).
- The matching record in the partner's own system.
- The reviewer's signed statement that the evidence was checked, with name and date.

## Exit criteria

G-5 passes when the owner has named the workflow and reviewer, the run has completed within the target date, and the reviewer has signed the evidence statement. Anything less keeps G-5 Not met.

## Not in scope

- The simulated refund in the public demo (`docs/dev/LIVE_DEMO.md`) does not count as G-5 evidence. It moves no money and has no real partner.

## Owner decision, 2026-12-25

The owner, Pavan Charak, decided that he will review the evidence for this pilot. The review is not an independent review under the acceptance criteria, and this plan does not treat it as one. G-5 can be marked Met only with this decision on record and with the evidence listed above (decision ID, outcome ID, Razorpay refund ID, offline verification result) filled in. Until then, G-5 stays Not met.

## Evidence record (to fill in)

Replace each placeholder with the real value. Do not include API keys, passwords, or account login strings.

```
G-5 evidence, live Razorpay refund
Workflow: live Razorpay refund through Parmana (live mode)
Partner: <partner id>
Date of refund: <YYYY-MM-DD>

Parmana decision ID: <dec-...>
Parmana outcome ID: <...>
Razorpay payment ID: <pay_...>
Razorpay refund ID: <rfnd_...>
Razorpay dashboard entry checked: <yes/no, date>

Offline verification of the trust record (public key from /.well-known/jwks.json): <pass/fail>
Verified by: Pavan Charak (owner, not independent)
Verification date: <YYYY-MM-DD>
```

If the offline verification fails, record the failure as it is. G-5 is not met by a failed check.

## Status, 2026-12-25

G-5 is **pending**. The owner will run the live Razorpay refund later, through Parmana in live mode, and send the evidence listed in the record above. Until the evidence is recorded and verified, G-5 and AC-20 stay Not met.
