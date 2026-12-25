# G-1 authority matrix: refund policy 2.0.0

G-1 asks that all valid and invalid authority conditions give an expected, deterministic decision. This matrix covers the refund policy `policies/refund-authorization/2.0.0/policy.json`. The rules are checked in order, and the first match decides.

## Rules, in order

| #   | Rule id                      | Condition                                       | Decision                                 |
| --- | ---------------------------- | ----------------------------------------------- | ---------------------------------------- |
| 1   | `refuse-not-eligible`        | payment `eligible` is false                     | REJECT: payment not confirmed refundable |
| 2   | `refuse-above-maximum`       | `amount` > 50000                                | REJECT: above the maximum refund         |
| 3   | `tier-2-with-exact-approval` | `eligible` is true and `signedApproval` is true | APPROVE                                  |
| 4   | `approval-required`          | anything else                                   | REJECT: approval required                |

## Matrix (16 cases)

Each case is asserted in `packages/policy/tests/unit/refund-policy-2-0-0-authority-matrix.test.ts`, which runs the real `PolicyEngine`. The test passes 16 of 16.

| amount | eligible | signedApproval | Decision | Rule |
| ------ | -------- | -------------- | -------- | ---- |
| 100    | true     | false          | REJECT   | 4    |
| 100    | true     | true           | APPROVE  | 3    |
| 100    | false    | false          | REJECT   | 1    |
| 100    | false    | true           | REJECT   | 1    |
| 5000   | true     | false          | REJECT   | 4    |
| 5000   | true     | true           | APPROVE  | 3    |
| 5000   | false    | false          | REJECT   | 1    |
| 5000   | false    | true           | REJECT   | 1    |
| 50000  | true     | false          | REJECT   | 4    |
| 50000  | true     | true           | APPROVE  | 3    |
| 50000  | false    | false          | REJECT   | 1    |
| 50000  | false    | true           | REJECT   | 1    |
| 50001  | true     | false          | REJECT   | 2    |
| 50001  | true     | true           | REJECT   | 2    |
| 50001  | false    | false          | REJECT   | 1    |
| 50001  | false    | true           | REJECT   | 1    |

Rule 2 is above rule 3, so an amount above 50000 is refused even with a signed approval. Rule 1 is above rule 2, so an ineligible payment is refused whatever the amount.

## Not covered by this matrix

These conditions are not decided by the policy alone, so they are not in the matrix. Each is covered elsewhere or is still open.

- **Signed approval covers this exact amount.** The policy receives `signedApproval` as a verified boolean. The amount binding is checked by the approval verifier (AC-06, `packages/approval`), not by the policy rule.
- **Missing or non-boolean facts** (for example, no `eligible` field, or an amount that is not a number). Not tested in this matrix. Open.
- **Amount of zero or below, or a non-integer amount.** Not tested in this matrix. Open.
- **Policy versions 1.0.0 and 1.1.0.** Not in this matrix. The earlier version tests are listed under AC-13.

## Status

G-1 stays Partial. This matrix closes the "no complete condition matrix" gap for the 2.0.0 refund policy only. Open items are the missing-fact and amount-edge cases above, and whether the matrix extends to other policies that are in use.

## Missing and wrong-type facts (tested)

`packages/policy/tests/unit/refund-policy-2-0-0-missing-facts.test.ts` checks these. All 9 pass.

- **Missing:** `eligible`, `signedApproval`, `amount`, or all of them. Each is refused with "signal(s) the decision depends on were not sent".
- **Wrong type:** `eligible` is null or a string, `signedApproval` is a string, `amount` is a string or NaN. Each is refused with "do not have the type the policy declares".

## Amount edge cases (open, found by probing)

The policy has no lower bound on `amount`, and nothing before it sets one. With a valid signed approval:

- an amount of **0** is APPROVED
- a **negative** amount (for example -5) is APPROVED
- a **fractional** amount (for example 1.5) is APPROVED

These are recorded as pending todos in the test file. They are not locked in as correct. Closing them needs an owner decision: a lower bound, and whether amounts must be whole units. That is a change to the policy's rules, so it goes in a new policy version, not a patch to 2.0.0.

## Version 2.1.0: minimum amount (draft, not bound)

`fixtures/proposed/refund-authorization/2.1.0/policy.json` is 2.0.0 with one rule added first: an amount below 1 is refused. `packages/policy/tests/unit/refund-policy-2-1-0-minimum.test.ts` checks it: 8 tests pass, and the policy validates.

- Amounts 0, -5 and 0.5 are refused. 1, 100 and 50000 are approved with a signed approval. 50001 is still refused.
- **Not rebound.** The live capability still uses 2.0.0. Rebinding changes what the live system approves, so it needs the owner's decision.
- **Whole-unit check not included.** The engine has no whole-number operator. A fractional amount such as 1.5 still approves in 2.1.0. Closing that needs an engine or schema change.
