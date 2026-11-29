# Proposal: read the dependency review from the pull request head before it merges

- **Reference:** PRG-D5
- **Status:** Accepted by the owner, 2026-11-29. Not in effect until the engine change merges to `main` and the engine pin moves to a commit that contains it.
- **Source:** Pull request #818 (pin move to PRG-D4). Its `production-readiness` run failed at G3 Security on the pull request itself, before any merge. The other gates passed.
- **Owner:** Pavan Charak

## Question

PRG-D4 makes G3 read `dependency-review` from the pull request that merged the commit being gated. That works on a push to `main`, after the merge. It cannot work on the pull request that is still open, because no pull request has the open head as its merge commit. The gate therefore fails on every pull request until it has merged, and a pull request cannot merge while its own gate fails. PRG-D4 does not cover this case.

## Options considered

1. **On a `pull_request` run, read the check runs on the pull request head** when no merged pull request has the gated commit as its merge commit. A push run still fails in that case. The evidence records the basis: `pre-merge: head of the open pull request`. After the merge, the existing rule applies and reads the merged pull request's head. This proposal.
2. **Read the review from the base branch or from a different pull request.** Rejected: it lets a review that was not run on this change count for it.
3. **Skip G3 on pull requests.** Rejected: the gate would then pass pull requests whose security review failed, and the control would apply only after the merge.

## Recommendation

Option 1. The check runs on the pull request head are the same record that the merged lookup reads after the merge, because the merged lookup also reads the head of the pull request. Only the time of the read changes, from after the merge to before it. The same pass and fail rule applies.

## What changes

- `production-readiness/scripts/evaluate-gates.py`: `check_check_runs`. When the event is `pull_request`, no merged pull request exists for the gated commit, and the check is marked `from_merged_pull_request`, the check reads the gated commit (the pull request head). Any other case still fails with the same message as before.
- `production-readiness/tests/test_evaluate_gates.py`: four tests. A pull request run reads the head and passes; a failed review fails; no review fails; a push run without a merged pull request still fails.
- `production-readiness/policies/readiness-policy.json`: unchanged. The check keeps `from_merged_pull_request`.
- `.github/workflows/production-readiness.yml`: `ENGINE_SHA` moves to the commit that contains this change. This is a separate, reviewed pull request, made after this change is merged. This change cannot make its own pull request's gate pass, because that gate runs the pinned engine, not the code under review.

## Risk

- **A review on the head can pass while the merge brings in changes from the base.** Mitigation: the pull request must be up to date with its base before it merges. Check that branch protection requires this for `main`.
- **A squash or rebase merge creates a new commit.** The post-merge check still reads the pull request head, so the record is the same as before the merge. The evidence names the head commit.
- **The gate is judged by the pinned engine.** Until the pin moves, pull requests keep failing G3 pre-merge. That is the current behaviour, so nothing becomes less strict before the owner accepts this.

## Decision needed

- [x] Accept PRG-D5 and approve the engine change. Then approve the separate pin-move pull request.
- [ ] Reject PRG-D5. Choose another way to unblock pull requests before merge.
- [ ] Accept with changes: ______

Owner decision: accepted on 2026-11-29 by the owner's instruction, given in a Claude Code session. The GitHub review on the engine change and the separate pin-move pull request are still required. Reason: a pull request cannot pass G3 before it merges, so the gate blocks every pull request; PRG-D5 is the smallest change that fixes this without weakening the rule.
