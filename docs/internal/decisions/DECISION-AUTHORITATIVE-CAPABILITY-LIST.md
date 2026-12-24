# Decision: the authoritative list of capabilities (AC-16 phase 2)

- **Reference:** ACC-D6
- **Source:** `docs/ACCEPTANCE_CRITERIA.md`, AC-16 and TC-07 context; `scripts/report-unbound-capabilities.ts`
- **Date recorded:** 2026-12-24
- **Owner:** Pavan Charak

## Question

AC-16 says an approval-required tier is enforced for every protected action. The phase 1 report lists capabilities from two sources: the built-in refund schema and the canonical binding table. That makes it circular. A capability that is in neither source, such as a connector registered in the database, never appears in the report. Which list is authoritative, and should execution refuse a capability without a binding?

## Options considered

1. **Report-only, deferred.** Keep the phase 1 report. Enforcement waits until a later decision. AC-16 stays Partial.
2. **One authoritative list, enforced at execution.** The list is built from the canonical bindings, the built-in capability schemas and every active or pending external registration in the database. `POST /execute` refuses any capability on that list that has no policy binding. The report reads the same list, so it cannot miss a capability the server can execute.

## Recommendation

Option 2. The phase 1 report cannot show that every protected action is bound, because it only sees what it is told about. The acceptance criterion says "every protected action", so a single list read by both the report and the execution path is the only way to make the claim checkable. Option 1 leaves the gap in place. Option 2 changes execution behaviour, so it needs its own change request, tests and a rollout plan. The refund binding on `main` (2.0.0) is unaffected.

## Owner decision

**Option 2: one authoritative list, enforced at execution.** The owner's words: "yes, confirm option 2" (2026-12-24).

The list covers the canonical bindings, the built-in schemas and every external registration in the database. Execution refuses a capability on that list that has no policy binding. The report reads the same list. AC-16 stays Partial until the enforcement and its tests exist.

## Effect on the documents

| Document                      | Change                                                      |
| ----------------------------- | ----------------------------------------------------------- |
| `docs/ACCEPTANCE_CRITERIA.md` | AC-16: stays Partial until enforcement and its tests exist. |

## Not changed by this decision

- The refund binding to `refund-authorization` 2.0.0.
- The policy format, the maker and checker rules and the approval tier semantics.
- The score policy, the phase exit criteria and the acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
