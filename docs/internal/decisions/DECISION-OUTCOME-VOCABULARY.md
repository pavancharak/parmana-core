# Decision: outcome vocabulary for an unconfirmed execution

- **Reference:** ACC-D4
- **Source:** `docs/ACCEPTANCE_CRITERIA.md`, AC-14 and section 2 ("Provider reports uncertain status")
- **Date recorded:** 2026-12-24
- **Owner:** Pavan Charak

## Question

When a provider's outcome is uncertain, the spec names the state `AMBIGUOUS`. The code and the API use `unresolved` and `EXECUTION_OUTCOME_UNKNOWN`. Which name is the contract?

## Options considered

1. **Adopt `AMBIGUOUS`.** Add `AMBIGUOUS` to `BusinessTransactionStatus`, map `unresolved` to it in the reconciler and the API, and change the 502 response code. This is a breaking change to the API, to stored records and to clients that read `EXECUTION_OUTCOME_UNKNOWN`.
2. **Keep `unresolved`, and amend the spec to say so.** Change AC-14 and the section 2 row in the acceptance criteria to name `unresolved` and `EXECUTION_OUTCOME_UNKNOWN`. No code, API or stored data changes.

## Recommendation

Option 2. The code, the outcome reconciler, the API contract and the tests already use `unresolved` and `EXECUTION_UNKNOWN`. A passing refund test (`reports a provider timeout as unknown`, TC-10) depends on those names. Option 1 changes the API and stored records for a naming difference, and the meaning is the same either way. Option 2 fixes the spec, not the product.

## Owner decision

**Option 2: keep `unresolved` only.** The owner's words: "unresolved only" (2026-12-24).

The spec is amended to say `unresolved`. `AMBIGUOUS` is not adopted.

## Effect on the documents

| Document                      | Change                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| `docs/ACCEPTANCE_CRITERIA.md` | AC-14 and section 2 row: update to the chosen name once decided. Status stays Not met until then. |

## Not changed by this decision

- The behaviour of a timed-out or uncertain execution: it is recorded as unresolved, and the caller is told not to retry, under either option.
- The score policy, the phase exit criteria and the acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
- The API response code and the stored status values, under option 2.
