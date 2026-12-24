# Decision: how a business defines its authority (AC-01 and B-1)

- **Reference:** ACC-D5
- **Source:** `docs/ACCEPTANCE_CRITERIA.md`, AC-01 and B-1
- **Date recorded:** 2026-12-24
- **Owner:** Pavan Charak

## Question

AC-01 says a business can define permitted actions and limits. Policies are written today as JSON through the API, with a maker and checker. The governance UI reviews pending changes but has no policy editor. Does a business user need a no-code way to write a policy, or does the API-defined JSON count?

## Options considered

1. **Accept the API-defined JSON as meeting AC-01.** The criterion means: a policy can be defined, versioned and approved by the business's own process, without a code change in the product. The current maker and checker flow already does that. AC-01 becomes Met, and B-1 (no-code flow) is recorded as a later product item.
2. **Require a no-code editor before AC-01 is Met.** A business user writes a policy in a UI. This is product work: a new editor, its validation, and its own tests. AC-01 stays Partial until it exists.

## Recommendation

Option 1 for the acceptance status, with B-1 kept open as a separate product item. The JSON policy and its maker and checker flow are tested (`policies-api.test.ts`, `pending-policy-changes-governance.integration.test.ts`, 37 tests). A no-code editor is a product decision with its own scope and is not needed for the acceptance principle that a business controls its limits. If the owner wants a no-code editor as a release condition, choose option 2 and it becomes a plan item.

## Owner decision

**Option 1: accept the API-defined JSON policies as meeting AC-01.** The owner's words: "best long term permanent fix" (2026-12-24), accepting the recommendation. B-1 (no-code authoring) stays open as a separate product item.

## Effect on the documents

| Document                      | Change                                    |
| ----------------------------- | ----------------------------------------- |
| `docs/ACCEPTANCE_CRITERIA.md` | AC-01 set to Met. B-1 stays Not verified. |

## Not changed by this decision

- The policy format, the maker and checker rules and the governance UI.
- B-1 as a product item, under either option.
- The score policy, the phase exit criteria and the acceptance principles in `docs/ASSURANCE_TESTING_PLAN.md`.
