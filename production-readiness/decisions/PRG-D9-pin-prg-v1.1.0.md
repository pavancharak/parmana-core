# Proposal: move the readiness engine pin to 88497cc under the release tag prg-v1.1.0

- **Reference:** PRG-D9
- **Status:** Proposed. Not in effect until the owner creates the annotated tag `prg-v1.1.0` on `88497cc3f2281e6fd7862700acabc8410abfc084`, confirms that `prg-v*` is protected, and this pull request merges. Until the tag exists, the workflow's tag check fails, as PRG-D7 requires.
- **Source:** Pull requests #1026 to #1029 and the readiness branches on `main`. Three engine changes are not in the pinned engine (`b33462e`, tag `prg-v1.0.0`):
  - the licence check excludes optional platform builds that npm did not install (#1027; the G4 false positive)
  - G2 reads one test database variable, `TEST_DATABASE_URL` (#1028)
  - the cross-language parity tests for executable content hashing (#1029)
- **Owner:** Pavan Charak

## Question

CI runs the gate with the engine pinned in `production-readiness.yml`. The pin is `b33462e`, so CI still uses the licence check that reports platform-only builds as unverifiable, and the G2 setup that needs two database variables. Should the pin move to current `main`, and under which release tag?

## Options considered

1. **Leave the pin at `b33462e`.** Rejected: CI keeps the known false positive in G4, and G2 keeps the two-variable setup.
2. **Move the pin to `88497cc` under `prg-v1.1.0`.** This proposal. The change alters which packages count toward G4, so it is a minor release under PRG-D7, not a patch.
3. **Move the pin to `88497cc` under `prg-v1.0.1`.** Rejected: PRG-D7 treats a patch as a fix that changes no rule. This change does change what the licence check counts.

## Recommendation

Option 2.

- `88497cc` is the commit at which the full gate passed on `main`, with all 8 gates passing (local run, recorded in `production-readiness/evidence/runs/2026-12-21-main-88497cc.md`).
- The licence exclusion is limited to optional packages that npm did not install on the running platform. Required packages, matching optional packages and unknown platform values stay in scope, so the check still fails closed (see the tests added in #1027).

## Plan

1. **Owner confirms protection.** Check that the tag rule for `prg-v*` is active (PRG-D7, step 2).
2. **Owner creates the tag.** `git tag -a prg-v1.1.0 88497cc3f2281e6fd7862700acabc8410abfc084 -m "Readiness engine: licence platform fix, G2 single test database variable, parity tests"`, then push it. Creating the tag is an owner action.
3. **Merge this pull request** after the tag exists. The tag check in the workflow then passes.
4. **Keep `prg-v1.0.0`.** It stays as the record of the previous engine.

## Risks

- **The pull request fails until the tag exists.** The tag check fails with a clear message. This is intended: the gate does not run on an unnamed pin.
- **The engine changes what passes.** The licence exclusion can only remove false positives, not add passes. A package that is required on the running platform is still checked, and a denied licence on that platform still fails.
- **A later engine change needs its own record.** Each pin move names its tag and cites a decision record (PRG-D7, step 5).

## Decision needed

- [ ] Accept PRG-D9. The owner creates `prg-v1.1.0` on `88497cc`, confirms the `prg-v*` protection, and approves this pull request.
- [ ] Reject PRG-D9. Keep the pin at `b33462e`.
- [ ] Accept with changes: ______
