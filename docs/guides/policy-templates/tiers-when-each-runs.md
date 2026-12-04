# When each tier runs (generic, any policy)

Rules are checked in tier order. The first matching rule decides. Every rule reads facts with a provenance:

- **sourced**: a registered source answered, and Parmana verified the answer.
- **approved**: a signed approver approval covers this exact resource and value.
- **untrusted** / **ai**: the caller or an AI supplied it. It can cause a refusal or a review, never an approval.

| Tier   | Runs when                                                                    | Reads allowed       | Outcome                            |
| ------ | ---------------------------------------------------------------------------- | ------------------- | ---------------------------------- |
| refuse | a sourced or approved fact says no, or a required trusted fact is missing    | any                 | reject                             |
| review | an untrusted or ai value would change the outcome                            | any                 | opens a review record for a person |
| tier1  | every fact read is sourced, within an owner-approved threshold               | sourced only        | approve automatically              |
| tier2  | sourced or approved facts pass, and a signed approval covers the exact value | sourced or approved | approve                            |
| reject | nothing else matched                                                         | any                 | reject (always last)               |

Tier 1 needs a threshold. A threshold has an owner, a second approver, a reason and a review date. Without an approved threshold, tier 1 cannot run.

Decide per action which tiers apply:

- Routine, fully sourced, within threshold: tier 1.
- Routine but needs a human sign-off: tier 2.
- Anything unverified that changes the outcome: review.
- Anything the trusted source denies: refuse.
- Everything else: reject.
