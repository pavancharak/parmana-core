# Policy templates and drafts (not in effect)

These files are drafts for the v2 policy language (`docs/internal/design/POLICY-V2-SPEC.md`). None of them is in effect, and none is under `policies/`.

| File                                  | What it is                                                                                                  | Validates?               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------ |
| `tiers-when-each-runs.md`             | When refuse, review, tier 1, tier 2 and reject each run, for any policy.                                    | n/a                      |
| `approval-gated-action.template.json` | Reusable shape with `<placeholders>`. Not a policy until they are filled in.                                | No, by design (check 20) |
| `example-action.json`                 | Neutral example, tier 2 only. Test register only.                                                           | Yes                      |
| `example-tiered.json`                 | Neutral example with all tiers. Refused (check 21) unless the register enables tier 1 for `example:tiered`. | Yes, with tier 1 enabled |
| `payment-refund-v2.draft.json`        | Refund draft, tier 2 only. Owner is a placeholder (`TEST-OWNER`).                                           | Yes                      |

The validator's test register was written for these checks. It shows the shape is valid, not that a real source is trusted.
