# Proposal: read the dependency review from the pull request that merged

- **Reference:** PRG-D4
- **Status:** Proposed. Awaiting the owner's decision. Not in effect until the owner accepts it and the engine pin moves.
- **Source:** Gate run 111 on `main` at 3ab0424 (28 November 2026): G3 Security failed.
- **Owner:** Pavan Charak

## Question

G3 requires `dependency-review` to have passed for the commit the gate evaluates. That workflow runs only on
`pull_request`, so no run exists for a commit on `main`. G3 therefore fails on every push to `main`, even when
the pull request's review passed. The other two G3 checks, CodeQL and Scorecard, run on pushes and pass.

## Options considered

1. **Read the review from the merged pull request** (this proposal). A check marked `from_merged_pull_request`
   reads the named check runs on the head commit of the pull request whose merge commit is the evaluated commit.
   The evidence records the pull request number and head commit. The same pass/fail rule applies.
2. **Run dependency review on every push to `main`.** The action is designed for pull requests, so this may not
   work, and it changes the workflow.
3. **Remove the dependency check from G3.** Rejected: it is a real control.

## Recommendation

Option 1. It uses the review that already runs and passes on each pull request, and it records which review was used.

## What changes

- `production-readiness/scripts/evaluate-gates.py`: the new `from_merged_pull_request` option and its tests.
- `production-readiness/policies/readiness-policy.json`: `G3.dependency-review` sets the option.
- `.github/workflows/production-readiness.yml`: `ENGINE_SHA` moves to the commit that contains the change. This
  is a separate, reviewed commit, made after the engine commit exists on the remote.

## Risk

A pull request's check is judged on its own head commit, not on the merge result. A change merged into `main`
after its review could carry code the review did not see. The mitigation is that merges to `main` are done
from the reviewed pull request head, and the evidence names that head commit.
