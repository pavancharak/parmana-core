# Decision: per-capability parameter schemas

- **Reference:** ACC-D2
- **Source:** Product acceptance criteria, AC-05 (parameter validation); `docs/ACCEPTANCE_CRITERIA.md` AC-05 record (2026-12-22)
- **Date recorded:** 2026-12-22
- **Owner:** Pavan Charak

## Question

Malformed parameter values (negative, string or oversized `amount`; empty or non-string `vendor`) are refused with `POLICY_DENIED` and the reason "declared signal(s) do not match the executed intent". No validator checks parameter values at the boundary. How should they be checked?

## Options considered

1. Per-policy checks only. Each policy binds every value it needs to a signal. Rejected: the policy author decides what is valid, and a value no policy binds is never checked.
2. Per-capability parameter schemas, declared by the connector, validated before policy evaluation, returning `400 PARAMETER_INVALID` that names the field.
3. Hard-code checks in the gateway for known fields. Rejected: it couples the platform to particular connectors.

## Recommendation

Option 2. The connector owns the schema, because only the connector knows what a valid value is. Policies keep the business rules on top of valid values. Rollout is opt-in: a capability with no schema keeps today's behaviour. Schemas become required once every shipped capability declares one.

## Owner decision

"Approve design." The owner did not answer the four detail questions. The defaults below were chosen under that approval and can be changed by the owner:

- **Fields and ranges:** declared per capability by the connector, not by this decision. The first schema is for `razorpay:refund` in `parmana-connectors`, in a later change, because that repository is separate.
- **Status code:** `400 PARAMETER_INVALID` for malformed input. The existing `403 POLICY_DENIED` stays for policy refusals.
- **Rollout:** opt-in now. Required later, after every shipped capability declares a schema.
- **Unknown fields:** rejected when a schema exists. Not rejected when no schema exists.
- **SDK change:** an optional schema field is added. It is non-breaking, because existing connectors do not declare one.

## Effect on the documents

| Document                      | Change                                                                |
| ----------------------------- | --------------------------------------------------------------------- |
| `docs/ACCEPTANCE_CRITERIA.md` | AC-05 stays Partial until the boundary validator is wired and tested. |

## Not changed by this decision

- Policy validation (`PolicyValidator`) and the signal-binding rules.
- The approval, hash-binding and nonce rules.
- The phase exit criteria and acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
