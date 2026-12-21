# Open gap report and acceptance criteria

- **Generated:** 2026-12-21
- **Source:** open issues in `pavancharak/parmana-core` (issues only, pull requests excluded), with each issue's `Done when` text.
- **Scope:** 90 open issues. Each acceptance criterion is copied from its issue, not re-written. Changing one needs the issue to change first.
- **Method:** `gh api` list of open issues, then text extraction of the `Done when` block. No issue was edited.

## Counts by level

- medium: 59
- low: 16
- high: 10
- unspecified: 5

## Verifier review (P-series) (5)

### #1035 [Verifier review] P2: key validity is opt-in in both offline verifiers
- Labels: none
- Level: unspecified
- Acceptance criteria: Calling the verifier with no options refuses a record whose key is outside its window. The explicit opt-out is documented, and its result field is present in both languages.

### #1036 [Verifier review] P3: execution trust records have no witness or inclusion proof
- Labels: none
- Level: unspecified
- Acceptance criteria: A record can be verified offline against a signed checkpoint with no server call. A record removed from the log fails inclusion, and a rewritten head fails the checkpoint signature.

### #1037 [Verifier review] P4: boolean valid hides skipped checks; add tiered verdicts
- Labels: none
- Level: unspecified
- Acceptance criteria: A record that passes the signature but has no key validity or witness check returns `VALID_PARTIAL`, not `valid: true`. Existing callers that read `valid` keep working, documented as a change of meaning, or a new field is added.

### #1038 [Verifier review] P5: no independent anchor for the verifying key set
- Labels: none
- Level: unspecified
- Acceptance criteria: The verifier can check a key set against the anchor and refuses a key not in it. Tutorial 108 states that a fetched key is trusted only after its fingerprint is confirmed through a second channel.

### #1039 [Verifier review] P6: no chain continuity check between records
- Labels: none
- Level: unspecified
- Acceptance criteria: Deleting a record from the middle of a sequence fails the continuity check in both languages. The check is independent of the key-validity and witness checks.

## Gap register (G-xx) and security/design items (66)

### #217 [P2] G-125 Part 2: provider idempotency keys derived from the nonce
- Labels: security, medium
- Level: medium
- Acceptance criteria: each provider call that accepts a key sends one, and tests cover it.

### #218 [P2] G-125 Part 3: reconciler for stale in_flight rows
- Labels: security, medium
- Level: medium
- Acceptance criteria: the reconciler is tested and stale rows are resolved.

### #220 [P2] G-115: run the proof audit against a live external connector endpoint
- Labels: testing, medium
- Level: medium
- Acceptance criteria: the proof audit runs against a live example endpoint.

### #221 [P2] G-117: run proof-audit cases against a KMS key in a staging account
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #224 [P2] Confirm gap statuses G-95 to G-114 on main
- Labels: backlog, medium
- Level: medium
- Acceptance criteria: each gap is confirmed on `main`, or reopened.

### #226 [P3] G-93: daily and cumulative grant limits
- Labels: security, low
- Level: low
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #227 [P3] G-94: refusal at release through POST /execute needs a test hook
- Labels: testing, low
- Level: low
- Acceptance criteria: an end-to-end test passes, and the state is added.

### #228 [P3] G-94: built-in connectors re-check conditions at release
- Labels: security, low
- Level: low
- Acceptance criteria: built-in connectors re-check at release.

### #229 [P3] G-93: check that a grant's caller ID exists
- Labels: security, low
- Level: low
- Acceptance criteria: an unknown caller is refused, with a test.

### #230 [P3] G-92: limit which claims a source may answer, per policy
- Labels: security, low
- Level: low
- Acceptance criteria: the limit is enforced, with a test.

### #363 G-65: A refused request cannot be escalated to a person and then approved
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #364 G-81: A registered external connector receives no release, and its policy is not bound yet
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #365 G-92: Business validation sources are registered and verified, but none is connected
- Labels: P1, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #366 G-93: Per-agent authority grants are opt-in, and their limits are per request
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #367 G-94: Execute only if the decision is still valid is not enforced at the system
- Labels: P2, design, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #368 G-51: Most policy signals are caller-declared, with no independent verifier
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #369 G-4: Hybrid and post-quantum signing is partly closed
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #373 G-11: Configuration gaps, partly closed on 2026-07-17
- Labels: P2, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #381 G-108: The caller audit chain cannot detect deleting its newest row
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #384 G-115: The end-to-end proof audit covered only the Paytm refund path
- Labels: P2, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #385 G-118: The attestation key lives in the process that calls release
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #386 G-120: A schema version 2 record can be downgraded
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #389 G-125: A retry after a lost response cannot recover the outcome of a mutating call
- Labels: P2, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #392 G-8: Several error branches remain untested, reachable only via direct library use
- Labels: P2, testing, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #393 G-9: Execution Control and the secure connector each write an audit record for the same execution
- Labels: P3, design, low
- Level: low
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #394 G-10: CLAIMS.md citations that are vague or indirect
- Labels: documentation, P2, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #397 G-50: Policy approver authority is not scoped
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #398 G-53: No way to rebuild a missing Execution Trust Record
- Labels: P2, design, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #399 G-66: The policy version for each action is fixed in code
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #400 G-82: What an external endpoint answers is its claim, not proof
- Labels: documentation, P2, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #401 G-84: An approved request takes 24 to 32 seconds in production
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #402 G-86: Visitor data in the public sandbox was deleted around the retention job's first run
- Labels: P2, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #404 G-100: Connector credentials could be sent to an unchecked base URL
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #405 G-101: The TypeScript SDK accepted any endpoint and printed its API key
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #406 G-102: Smaller leaks and gaps found by the audit
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #408 G-107: The HubSpot verification fetch carried no policy hash
- Labels: P2, hubspot, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #411 G-111: The HubSpot verification helper approves its own fetch
- Labels: P2, hubspot, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #413 G-116: The startup governance integrity check was not exercised by the proof audit
- Labels: P2, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #414 G-117: The production stores and signing backends were not exercised by the proof audit
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #415 G-119: Hybrid signing is not live on any deployment
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #420 G-128: Connector credentials are readable by code on the same host
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #421 G-129: Agents that reach your systems directly are not checked or recorded by Parmana
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #427 G-135: Approval fatigue: reviewers can rubber-stamp approvals
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #428 G-136: Kill switch has no safe pause state: only all-or-nothing stop
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #429 G-137: No risk-class assignment: add policy templates for low, moderate, high and critical
- Labels: P3, security, low
- Level: low
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #431 G-139: No export designed for a six-hour incident reporting window
- Labels: P1, security, high
- Level: high
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #432 G-140: Memory and reasoning are not recorded: decide retention policy
- Labels: P2, security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #452 G-148: Decision records do not name the comparison method or version behind the verdict (R3)
- Labels: design, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #461 G-151: No approved inventory of tool and MCP connections for agents
- Labels: mcp, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #462 G-152: Log retention of 180 days is not defined or enforced
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #463 G-153: No agent rollback, and no guard against automatic restart after an emergency stop
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #464 G-154: No AI bill of materials (AIBOM) or model-artifact integrity check
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #465 G-155: No review-and-challenge flow for AI decisions (contestability)
- Labels: design, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #860 [G-163] Policy v2 evidence log is hash-chained but not signed
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #861 [G-164] Truncation of the latest policy v2 evidence records is undetected
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #862 [G-165] No single-record inclusion proof for policy v2 evidence
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #863 [G-166] Checker step-up key has no status or effective date
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #864 [G-167] Map each registered step-up key to a named person
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #865 [G-168] Run and add tests for the approver-key fingerprint change
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #866 [G-169] Set POLICY_CHANGE_CHECKERS for the named checker
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #867 [G-170] Gateway and key custody are the first single point of failure
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #868 [G-171] Personal data in evidence records conflicts with erasure
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #869 [G-172] Describe signals as attested claims, not verified facts
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #870 [G-173] Design how partners obtain and trust Parmana's public key
- Labels: security, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #871 [G-174] Shared decision format and verifier for many partners
- Labels: design, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #872 [G-175] Decide whether checker and partner identities should be DIDs
- Labels: design, medium
- Level: medium
- Acceptance criteria: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

## Other open items (19)

### #181 [P3] Record the SEBI circular review reference for live Zerodha trading
- Labels: backlog, zerodha, P3, compliance, low
- Level: low
- Acceptance criteria: The review reference is recorded in the approval record, outside the repo. The runbook item is checked off.

### #182 [P3] Obtain Zerodha written API approval for live algo use
- Labels: backlog, zerodha, P3, low
- Level: low
- Acceptance criteria: The approval reference is recorded outside the repo, and the runbook item is checked off.

### #183 [P3] Design a recovery path for a lost response on a gated execution
- Labels: backlog, P3, design, low
- Level: low
- Acceptance criteria: The design choice is written up, with the impact on the nonce store and on the audit log. A decision is recorded here.

### #184 [P3] Publish a public reproduction fixture for the MCP lost-response thread
- Labels: backlog, P3, mcp, low
- Level: low
- Acceptance criteria: A public fixture reproduces the lost-response retry on a mutating `tools/call`, with a README, and its results are either verified or labelled as contributor-reported. Link it from issue #3394.

### #186 [bug] HubSpot deal read approves itself; read-approval change would refuse every update until a policy version ships
- Labels: bug, P2, hubspot, security, medium
- Level: medium
- Acceptance criteria: The policy version is approved through governance. The four integration tests and `proof-audit/tests/test9-hubspot.test.ts` pass with the change applied. The change is merged, and G-111 is closed.

### #189 Backlog tracker: work through open items one at a time
- Labels: backlog, tracker, medium
- Level: medium
- Acceptance criteria: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #223 [P2] Investigate 24 to 32 second latency for an approved external request
- Labels: security, medium
- Level: medium
- Acceptance criteria: the cause is found, and the time is brought within the agreed bound.

### #231 [P3] Public sandbox: in-browser record check on the Playground
- Labels: design, low
- Level: low
- Acceptance criteria: the page is built.

### #232 [P3] Tooling: mint validate, score and broken-links on Linux
- Labels: backlog, low
- Level: low
- Acceptance criteria: the checks run on Linux, and the false positives are fixed.

### #233 [P3] AgenTrust Verified tier for integrations/parmana-server
- Labels: design, low
- Level: low
- Acceptance criteria: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #234 [P3] Design: three-role approval, tiered approval, freeze after repeated denials
- Labels: security, low
- Level: low
- Acceptance criteria: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #236 [P3] Step-up nonce is spent before the approval action runs (known limitation)
- Labels: security, low
- Level: low
- Acceptance criteria: a design is chosen and recorded. If the reserve or transaction option is chosen, a failed action is tested against it.

### #291 Roll out schema v3 readers before enabling v3 records (blocks ADR-0020 decision link)
- Labels: P1, design, priority: high, high
- Level: high
- Acceptance criteria: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #782 Confirm Core service contract for Parmana GitHub App (decision D2)
- Labels: design, medium
- Level: medium
- Acceptance criteria: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #989 SQLite storage is accepted by configuration but throws at startup
- Labels: design, medium
- Level: medium
- Acceptance criteria: a configuration naming `sqlite` is either refused at validation with a clear message, or the provider works and has a test. No configuration that passes validation throws at startup.

### #990 Python SDK claims Python 3.10 support but CI never tests it
- Labels: good first issue, testing, medium
- Level: medium
- Acceptance criteria: the declared minimum Python version is tested in CI, and the packages' metadata matches what CI runs.

### #991 funding.json is published with TODO placeholders
- Labels: documentation, medium
- Level: medium
- Acceptance criteria: no `TODO:` remains in `funding.json`, and the entity details are correct.

### #992 Broken internal links in docs (19)
- Labels: documentation, good first issue, medium
- Level: medium
- Acceptance criteria: a link check over `docs/` reports no broken internal links.

### #993 Unfinished markers (TODO, TBD, coming soon) in docs (12)
- Labels: documentation, good first issue, medium
- Level: medium
- Acceptance criteria: a search for these markers in the docs finds none, or each remaining one is explained in the text next to it.
