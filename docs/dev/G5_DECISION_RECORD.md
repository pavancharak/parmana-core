# Decision: G-5 reviewer and plan dates

- **Reference:** G5-D1 (reviewer) and G5-D2 (dates)
- **Source:** `docs/dev/G5_VALIDATION_PLAN.md` (Owner decisions table) and the requirements check in `docs/dev/G5_RUNBOOK.md`
- **Date recorded:** _to be set by the owner_
- **Owner:** Pavan Charak
- **Status:** proposed. No decision has been made.

## Question

**G5-D1.** Who verifies the G-5 evidence? The plan names the owner, which is recorded as not independent. The G-5 row and AC-20 in `docs/ACCEPTANCE_CRITERIA.md` require an independent reviewer.

**G5-D2.** What are the plan date and the target completion date? Both are placeholders in the plan, and the exit criteria depend on the target date.

## Options considered

### G5-D1 (reviewer)

1. **Owner reviews the evidence (current).** G-5 stays Not met, even after a successful live refund. AC-17 cannot be signed.
2. **Name an independent reviewer.** Someone who is neither the owner nor on the team that built Parmana, signs the evidence statement. G-5 can then be met when the run completes.
3. **Change the acceptance criteria** so an owner review counts. This changes the G-5 row and AC-20, which the plan says needs an owner decision and a PR, not a change made in the plan.

### G5-D2 (dates)

1. **Set both dates now.** The plan date is the date of this decision. The target completion date is a date the owner chooses.
2. **Leave the dates open.** The run can't be checked against a target, and the exit criteria cannot be met.

## Recommendation

- **G5-D1: option 2.** It is the only option that can meet G-5 as written. Option 1 is an honest record of the current position, but it will not close G-5. Option 3 is a change to acceptance criteria, which should not be made to get a gate passed.
- **G5-D2: option 1.** Set the target completion date explicitly. The date is the owner's choice. Without it, a run that is late cannot be recognised as late.

## Owner decision

Leave this section blank until the owner decides. Record the decision in the owner's own words.

- G5-D1: [ ] option 1 [ ] option 2 (name the reviewer: ______________) [ ] option 3
- G5-D2: [ ] option 1 (plan date: ____-**-**, target: ____-**-**) [ ] option 2

## Effect on the documents

| Document                         | Change                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| `docs/dev/G5_VALIDATION_PLAN.md` | Owner decisions table: reviewer, plan date and target completion date, from this decision. |
| `docs/dev/G5_RUNBOOK.md`         | Requirements check: update the reviewer and dates rows to match the decision.              |
| `docs/ACCEPTANCE_CRITERIA.md`    | None from this decision. AC-20 and the G-5 row stay Not met until G-5 is met.              |

## Not changed by this decision

- The G-5 exit criteria in the plan.
- The acceptance criteria for G-5 and AC-20, unless G5-D1 option 3 is chosen, which needs its own PR.
- The score policy and the acceptance principles.
- The status of AC-17, which stays Not met until G-5 is signed.
