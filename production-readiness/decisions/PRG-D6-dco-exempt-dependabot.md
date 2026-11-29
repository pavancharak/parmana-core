# Proposal: exempt dependency-update pull requests from the DCO check, and read it from the merged pull request

- **Reference:** PRG-D6
- **Status:** Accepted by the owner, 2026-11-29. Not in effect until the engine change merges to `main` and the engine pin moves to a commit that contains it.
- **Source:** Pull request #820 (Dependabot, Node bump). Its readiness gate failed at G8 Release. The gate's `G8.dco-and-signatures` check requires the DCO check to succeed, and `dco.yml` skips DCO for `dependabot[bot]` on purpose, so the check was reported as skipped and did not count as a pass. The owner records that G8 also needs are scoped to `release` and do not apply to pull requests.
- **Owner:** Pavan Charak

## Question

G8 requires the DCO check and the commit-signature check to succeed for the commit under evaluation. Both workflows run only on `pull_request`, so:

1. On a pull request opened by Dependabot, DCO is skipped by design (`dco.yml`, comment: Dependabot's commits carry no sign-off, and dependency pull requests are reviewed under the dependency rules). G8 then fails on every Dependabot update.
2. On a push to `main`, neither check runs, so G8 has no result to read. It fails for the same reason G3 did before PRG-D4.

## Options considered

1. **Require sign-off on every commit, and have Dependabot add it.** Not feasible as stated. Dependabot has no option that adds a `Signed-off-by` line. The workarounds need a workflow that pushes to Dependabot's branches, which requires `pull_request_target`, a pattern this repository avoids. Rejected.
2. **Exempt `dependabot[bot]` pull requests from the DCO check only, and read the DCO and signature checks from the merged pull request on a push.** This proposal. It matches what `dco.yml` already intends. Human commits keep the sign-off requirement, and the signature check is not exempt for anyone.
3. **Remove G8's DCO and signature checks.** Rejected: they are real controls for human commits.

## Recommendation

Option 2. The split keeps the exemption narrow: it covers only the DCO sign-off, only for one bot account, and only on pull requests that GitHub reports as opened by that account. The author is read from the event payload that GitHub writes for the run, so a human cannot make a pull request appear to come from the bot. On a push, the author is read from the merged pull request. If the author cannot be read, the exemption does not apply.

## What changes

- `production-readiness/scripts/evaluate-gates.py`: a check may list `exempt_authors`. If the pull request's author is listed, the check is not applicable and the evidence names the author. If the author cannot be read, the check applies in full. The merged pull request lookup now also returns the author.
- `production-readiness/tests/test_evaluate_gates.py`: eight tests. An exempt author on a pull request, a human author who must still pass, an unreadable payload, no event path, a push with an exempt merged author, a push with a human merged author, and a push with no merged pull request.
- `production-readiness/policies/readiness-policy.json`: `G8.dco-and-signatures` is split into `G8.dco` (exempt author list, reads the merged pull request) and `G8.signatures` (no exemption, reads the merged pull request).
- `docs/PRODUCTION_READINESS.md`: the G8 table rows.
- `.github/workflows/production-readiness.yml`: `ENGINE_SHA` moves to the commit that contains this change. This is a separate, reviewed commit, made after the change is merged.

## Risk

- **A bot account's pull request skips the DCO sign-off.** That is the intent. Dependency updates are still reviewed under the dependency rules (G3), and their commits are still signed by GitHub's web flow where that applies. The owner should confirm that a dependency update is an acceptable change to ship without a sign-off.
- **A bot account could be compromised.** A change pushed through a compromised Dependabot account would not need a sign-off. The mitigation is that the dependency review still runs, and that the owner reviews each Dependabot pull request before merge (CODEOWNERS).
- **Effect on pushes to `main`.** G8 now reads results from the merged pull request on a push. With the split, G8 on `main` depends on the DCO and signature checks of the merged pull request. The owner should confirm that this is the intended release evidence, and that G8 on a push is expected to pass without the owner records, which only apply on `release`.

## Decision needed

- [x] Accept PRG-D6 and approve the engine and policy change. Then approve the separate pin-move pull request.
- [ ] Reject PRG-D6. Choose another way to unblock Dependabot pull requests.
- [ ] Accept with changes: ______

Owner decision: accepted on 2026-11-29 by the owner's instruction, given in a Claude Code session. The GitHub review of the engine and policy change (pull request #830) and the separate pin-move pull request are still required. Reason: G8 fails on every Dependabot pull request because the DCO check is skipped on purpose for `dependabot[bot]`, and G8 has no result on a push to `main`. PRG-D6 exempts only the DCO sign-off for that account, keeps the signature check for everyone, and reads both from the merged pull request on a push.
