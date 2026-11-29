# Proposal: pin the readiness engine to release tags, and record the commit each tag names

- **Reference:** PRG-D7
- **Status:** Accepted by the owner, 2026-11-29. Not in effect until the owner creates the first tag, protects `prg-v*`, and a pin move names that tag.
- **Source:** PRG-D2 approved pinning to a commit, with the tag `prg-v1.0.0` to follow. No `prg-v` tag exists on the remote. The pin has moved five times since (PRG-D2 to PRG-D6), each time by a commit SHA, and each move needed a pull request that also rewrote the history comment. Dependabot pull requests lag each move (see PRG-D5 and PRG-D6 pull requests #820, #821 and #823).
- **Owner:** Pavan Charak

## Question

The engine and policy are pinned by a commit SHA in `ENGINE_SHA`. A SHA is exact, but it is hard to read: nobody can tell from the workflow which rules a pull request is judged by, or whether two pins are the same release. The owner planned a tag (`prg-v1.0.0`) in PRG-D2, and it has not been created. Can the pin name a tag, without weakening the trust model?

## Options considered

1. **Pin the tag only.** The workflow checks out `prg-v1.0.0`. Rejected: a tag can be moved if its protection is wrong, and nothing in the pull request shows which commit it names.
2. **Keep the SHA only.** The status quo. Clear and exact, but nothing says which release it is, and each pin move needs a history comment rewritten by hand.
3. **Pin the tag and the SHA together.** This proposal. The workflow checks out the SHA, which cannot move. A step before the gate fails if the tag does not resolve to that SHA. The tag names the release, and the SHA is what the gate runs.

## Recommendation

Option 3.

- The **SHA** is the trust anchor. The workflow checks out `ENGINE_SHA`, so a moved tag cannot change what runs.
- The **tag** names the release. A check fails the job if `prg-vX.Y.Z` does not resolve to `ENGINE_SHA`. A moved tag is then visible, and the gate does not run.
- The **decision record** names both. Each pin move cites its tag and SHA, and the history comment is replaced by a link to the records.

## Plan

1. **Owner creates the first tag.** `prg-v1.0.0`, an annotated tag, on `b33462e` (the current pin, PRG-D6). Creating it is an owner action, because the build environment cannot push tags.
2. **Protect release tags.** In the repository's tag rules, protect `prg-v*` so only the owner can create or move a tag. Check that the rule is active before step 3.
3. **Pin tag and SHA together.** In `production-readiness.yml`:
   - `ENGINE_REF: prg-v1.0.0` next to `ENGINE_SHA`.
   - In the "Confirm the pinned engine exists" step, resolve `$ENGINE_REF^{commit}` and fail unless it equals `$ENGINE_SHA`. The checkout keeps using the SHA.
4. **Versioning rules.**
   - Patch (`prg-vX.Y.Z+1`): a fix that changes no rule.
   - Minor: a new check or a new option, with the old rules unchanged.
   - Major: a change in what a passing gate means. Requires its own decision record and owner acceptance.
5. **Each pin move names its tag.** The pull request changes `ENGINE_REF` and `ENGINE_SHA` together, and its decision record cites the tag.
6. **Dependabot follow-up.** A separate decision (not in this record) covers rebasing Dependabot pull requests after a pin move.

## Risks

- **A tag could be created at the wrong commit.** Step 3's check fails the job, so it cannot silently change the pinned engine.
- **A tag could be moved after the owner creates it.** Step 2's protection rule prevents this, and step 3's check would catch it.
- **Protection could be missing.** The owner must confirm the rule before step 3. Without it, the check still stops a move from changing the engine, but the tag itself could be replaced.
- **More places to keep in step.** The tag, the SHA and the decision record must match. The check in step 3 covers the first two, and reviewers check the record.

## Decision needed

- [x] Accept PRG-D7. The owner creates `prg-v1.0.0` on `b33462e`, protects `prg-v*`, and approves the pin change that names it.
- [ ] Reject PRG-D7. Keep pinning by SHA only.
- [ ] Accept with changes: ______

Owner decision: accepted on 2026-11-29 by the owner's instruction, given in a Claude Code session. The tag `prg-v1.0.0` still has to be created by the owner, the `prg-v*` protection rule confirmed, and the pin change that names the tag approved. Reason: a pinned SHA alone does not say which release the gate runs, and the pin has moved five times without a named release.
