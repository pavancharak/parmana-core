# Decision: G-5 reviewer and plan dates

- **Reference:** G5-D1 (reviewer) and G5-D2 (dates)
- **Source:** `docs/dev/G5_VALIDATION_PLAN.md` (Owner decisions table) and the requirements check in `docs/dev/G5_RUNBOOK.md`
- **Date recorded:** 2026-12-26 (G5-D1). G5-D2 is still open.
- **Owner:** Pavan Charak
- **Status:** G5-D1 decided: option 4, the standing independent reviewer roster. G5-D2 is open. No reviewer is named yet.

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

### G5-D1, option 4: a standing independent reviewer (long-term)

This option makes the reviewer rule permanent, so it does not depend on one person each time G-5 runs. It is a proposal only. It changes the acceptance criteria, so it needs its own PR after the owner decides.

1. **Role.** Parmana keeps a named roster of two or more reviewers. A reviewer signs the G-5 evidence statement. The owner does not sign it.
2. **Independence.** A reviewer must not be the owner, must not have written or operated the code under review, and must not have approved the same run. The reviewer records any conflict before signing. The owner decides whether the conflict is disqualifying.
3. **Record.** Each signing is recorded in `docs/internal/DECISION-REGISTER.md` with the reviewer's name, the date, the run identifier and the evidence file. A signing is not changed afterwards. A correction is a new dated entry.
4. **Change to the criteria.** The G-5 row and AC-20 in `docs/ACCEPTANCE_CRITERIA.md` state the reviewer rule in these terms. Until that PR is merged, G-5 stays Not met.
5. **Review of the roster.** The owner reviews the roster at each release gate. Removing a reviewer is recorded the same way as signing one.

**Why this is the long-term fix.** Option 2 names one reviewer for one run. Option 4 makes the rule the same for every run, so a later release does not need a new decision about who signs.

**Cost.** It needs at least two people who are not on the build team. If none is available, G-5 stays Not met until they are.

## Recommendation

- **G5-D1: option 2.** It is the only option that can meet G-5 as written. Option 1 is an honest record of the current position, but it will not close G-5. Option 3 is a change to acceptance criteria, which should not be made to get a gate passed.
- **G5-D2: option 1.** Set the target completion date explicitly. The date is the owner's choice. Without it, a run that is late cannot be recognised as late.

## Owner decision

Leave this section blank until the owner decides. Record the decision in the owner's own words.

- G5-D1: [ ] option 1 [ ] option 2 (name the reviewer: ______________) [ ] option 3 [x] option 4 (owner's words, 2026-12-26: "adopt option 4"). Roster members: none named yet.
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
