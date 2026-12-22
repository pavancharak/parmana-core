# Open gap report

- **Generated:** 2026-12-21
- **Source:** open issues in `pavancharak/parmana-core` (issues only, pull requests excluded).
- **Acceptance criteria:** each issue shows its proposed criterion from `docs/internal/acceptance-criteria-2026-12-21.md`, with the issue's current `Done when` text beside it. The proposed criteria are pending owner review. No issue has been changed.
- **Count:** 90 open issues.

## Counts by level

- medium: 59
- low: 16
- high: 10
- unspecified: 5

## Verifier review (P-series) (5)

### #1035 [Verifier review] P2: key validity is opt-in in both offline verifiers
- Labels: none
- Level: unspecified
- Proposed acceptance criterion (pending review): Calling the verifier with no options refuses a record whose key is outside its window. The opt-out is documented, and its result field is present in both languages.
- Current Done when: Calling the verifier with no options refuses a record whose key is outside its window. The explicit opt-out is documented, and its result field is present in both languages.

### #1036 [Verifier review] P3: execution trust records have no witness or inclusion proof
- Labels: none
- Level: unspecified
- Proposed acceptance criterion (pending review): A record verifies offline against a signed checkpoint with no server call. A record removed from the log fails inclusion, and a rewritten head fails the checkpoint signature.
- Current Done when: A record can be verified offline against a signed checkpoint with no server call. A record removed from the log fails inclusion, and a rewritten head fails the checkpoint signature.

### #1037 [Verifier review] P4: boolean valid hides skipped checks; add tiered verdicts
- Labels: none
- Level: unspecified
- Proposed acceptance criterion (pending review): A record that passes the signature but has no key-validity or witness check returns VALID_PARTIAL, not valid true. Callers reading valid keep working, and the change of meaning is documented.
- Current Done when: A record that passes the signature but has no key validity or witness check returns `VALID_PARTIAL`, not `valid: true`. Existing callers that read `valid` keep working, documented as a change of meaning, or a new field is added.

### #1038 [Verifier review] P5: no independent anchor for the verifying key set
- Labels: none
- Level: unspecified
- Proposed acceptance criterion (pending review): The verifier checks a key set against an independent anchor and refuses a key not in it. A fetched key is trusted only after its fingerprint is confirmed on a second channel.
- Current Done when: The verifier can check a key set against the anchor and refuses a key not in it. Tutorial 108 states that a fetched key is trusted only after its fingerprint is confirmed through a second channel.

### #1039 [Verifier review] P6: no chain continuity check between records
- Labels: none
- Level: unspecified
- Proposed acceptance criterion (pending review): Deleting a record from the middle of a sequence fails the continuity check in both languages. The check is independent of the key-validity and witness checks.
- Current Done when: Deleting a record from the middle of a sequence fails the continuity check in both languages. The check is independent of the key-validity and witness checks.

## Gap register (G-xx) and security/design items (66)

### #217 [P2] G-125 Part 2: provider idempotency keys derived from the nonce
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Each provider call that accepts an idempotency key sends one derived from the nonce. A test checks that the same nonce yields the same key on retry.
- Current Done when: each provider call that accepts a key sends one, and tests cover it.

### #218 [P2] G-125 Part 3: reconciler for stale in_flight rows
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): A reconciler marks in_flight rows older than the agreed bound as resolved or failed. Tests cover a stale row being resolved and a fresh row being left alone.
- Current Done when: the reconciler is tested and stale rows are resolved.

### #220 [P2] G-115: run the proof audit against a live external connector endpoint
- Labels: testing, medium
- Level: medium
- Proposed acceptance criterion (pending review): The proof audit runs against a live example connector endpoint. The run is recorded with its date and a link to its output.
- Current Done when: the proof audit runs against a live example endpoint.

### #221 [P2] G-117: run proof-audit cases against a KMS key in a staging account
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The proof-audit cases run against a KMS key in a staging account. The audit entry records the run date and evidence link, or the issue is closed as not a gap with the reason.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #224 [P2] Confirm gap statuses G-95 to G-114 on main
- Labels: backlog, medium
- Level: medium
- Proposed acceptance criterion (pending review): Each of gaps G-95 to G-114 is checked against main. Each is recorded as confirmed, or reopened with the reason.
- Current Done when: each gap is confirmed on `main`, or reopened.

### #226 [P3] G-93: daily and cumulative grant limits
- Labels: security, low
- Level: low
- Proposed acceptance criterion (pending review): A per-agent grant enforces a daily and a cumulative limit. Tests show a request over either limit is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #227 [P3] G-94: refusal at release through POST /execute needs a test hook
- Labels: testing, low
- Level: low
- Proposed acceptance criterion (pending review): An end-to-end test refuses a release through POST /execute when its conditions fail. The test hook is added to the test suite.
- Current Done when: an end-to-end test passes, and the state is added.

### #228 [P3] G-94: built-in connectors re-check conditions at release
- Labels: security, low
- Level: low
- Proposed acceptance criterion (pending review): Built-in connectors re-check their conditions at release. A test shows a connector whose condition has changed is refused.
- Current Done when: built-in connectors re-check at release.

### #229 [P3] G-93: check that a grant's caller ID exists
- Labels: security, low
- Level: low
- Proposed acceptance criterion (pending review): A grant whose caller ID does not exist is refused. A test covers an unknown caller ID.
- Current Done when: an unknown caller is refused, with a test.

### #230 [P3] G-92: limit which claims a source may answer, per policy
- Labels: security, low
- Level: low
- Proposed acceptance criterion (pending review): A source may answer only the claims its policy allows. A test shows a claim outside the allowed set is refused.
- Current Done when: the limit is enforced, with a test.

### #363 G-65: A refused request cannot be escalated to a person and then approved
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): A refused request can be escalated to a person and then approved. A test shows the escalation and the approval are both recorded.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #364 G-81: A registered external connector receives no release, and its policy is not bound yet
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): A registered external connector receives a release and has a bound policy. A test shows the policy is applied to its release.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #365 G-92: Business validation sources are registered and verified, but none is connected
- Labels: P1, high
- Level: high
- Proposed acceptance criterion (pending review): A business validation source is connected to a live check. A test shows the check result is used in a decision.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #366 G-93: Per-agent authority grants are opt-in, and their limits are per request
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): A per-agent authority grant applies to every request by default, not only when opted in. Its limits apply across requests. A test shows a limit is enforced over several requests.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #367 G-94: Execute only if the decision is still valid is not enforced at the system
- Labels: P2, design, medium
- Level: medium
- Proposed acceptance criterion (pending review): Execution is refused when the decision is no longer valid. A test shows an execution after the decision has expired is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #368 G-51: Most policy signals are caller-declared, with no independent verifier
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): Each policy signal has an independent verifier or is marked as caller-declared in the policy text. A test shows an unverified signal is not treated as verified.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #369 G-4: Hybrid and post-quantum signing is partly closed
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Hybrid and post-quantum signing is enabled on at least one deployment. A test verifies a record carrying both signatures.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #373 G-11: Configuration gaps, partly closed on 2026-07-17
- Labels: P2, medium
- Level: medium
- Proposed acceptance criterion (pending review): Each configuration gap is closed in code or marked as not a gap, with a check date. The config validation tests cover each closed gap.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #381 G-108: The caller audit chain cannot detect deleting its newest row
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): Deleting the newest row of the caller audit chain is detected. A test removes the newest row and shows verification fails.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #384 G-115: The end-to-end proof audit covered only the Paytm refund path
- Labels: P2, medium
- Level: medium
- Proposed acceptance criterion (pending review): The end-to-end proof audit covers at least one path other than the Paytm refund path. The run output is recorded with its date.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #385 G-118: The attestation key lives in the process that calls release
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): The attestation key is held outside the process that calls release. A test shows release fails when the key process is unavailable.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #386 G-120: A schema version 2 record can be downgraded
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): A schema version 2 record cannot be accepted as a downgrade of a version 3 record. A test shows the downgrade is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #389 G-125: A retry after a lost response cannot recover the outcome of a mutating call
- Labels: P2, medium
- Level: medium
- Proposed acceptance criterion (pending review): A retry after a lost response recovers the outcome of the mutating call. A test shows the outcome is returned on retry, with no second effect.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #392 G-8: Several error branches remain untested, reachable only via direct library use
- Labels: P2, testing, medium
- Level: medium
- Proposed acceptance criterion (pending review): The untested error branches are covered by tests, and each is reachable from the public API or documented as internal. Coverage for those branches is reported.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #393 G-9: Execution Control and the secure connector each write an audit record for the same execution
- Labels: P3, design, low
- Level: low
- Proposed acceptance criterion (pending review): Each execution writes one audit record, not two. A test shows a single record for one execution.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #394 G-10: CLAIMS.md citations that are vague or indirect
- Labels: documentation, P2, medium
- Level: medium
- Proposed acceptance criterion (pending review): Each CLAIMS.md citation names a file and a line, or a test. A check shows no vague citation remains.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #397 G-50: Policy approver authority is not scoped
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Policy approver authority is scoped to the policies a person may approve. A test shows an approver outside their scope is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #398 G-53: No way to rebuild a missing Execution Trust Record
- Labels: P2, design, medium
- Level: medium
- Proposed acceptance criterion (pending review): A missing Execution Trust Record can be rebuilt from its inputs. A test rebuilds a deleted record and verifies it.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #399 G-66: The policy version for each action is fixed in code
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The policy version for each action is read from policy data, not fixed in code. A test shows a changed version is applied without a code change.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #400 G-82: What an external endpoint answers is its claim, not proof
- Labels: documentation, P2, medium
- Level: medium
- Proposed acceptance criterion (pending review): An external endpoint's answer is recorded as a claim, with its source. A test shows an unverified answer is labelled as a claim.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #401 G-84: An approved request takes 24 to 32 seconds in production
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): An approved request completes within the agreed bound in production. A timed production run is recorded.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #402 G-86: Visitor data in the public sandbox was deleted around the retention job's first run
- Labels: P2, medium
- Level: medium
- Proposed acceptance criterion (pending review): Visitor data in the public sandbox is retained or deleted only as the retention policy states. A test covers the retention job's first run.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #404 G-100: Connector credentials could be sent to an unchecked base URL
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Connector credentials are sent only to a checked base URL. A test shows a credential sent to an unchecked URL is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #405 G-101: The TypeScript SDK accepted any endpoint and printed its API key
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The TypeScript SDK refuses an endpoint outside its allowed set and never prints the API key. A test covers both.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #406 G-102: Smaller leaks and gaps found by the audit
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Each smaller leak or gap listed in the issue is fixed, or recorded as not a gap. Each fix has a test.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #408 G-107: The HubSpot verification fetch carried no policy hash
- Labels: P2, hubspot, medium
- Level: medium
- Proposed acceptance criterion (pending review): The HubSpot verification fetch carries the policy hash. A test shows a fetch without the hash is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #411 G-111: The HubSpot verification helper approves its own fetch
- Labels: P2, hubspot, medium
- Level: medium
- Proposed acceptance criterion (pending review): The HubSpot verification helper does not approve its own fetch. A test shows a self-approved fetch is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #413 G-116: The startup governance integrity check was not exercised by the proof audit
- Labels: P2, medium
- Level: medium
- Proposed acceptance criterion (pending review): The proof audit exercises the startup governance integrity check. Its run output is recorded.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #414 G-117: The production stores and signing backends were not exercised by the proof audit
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The proof audit exercises the production stores and signing backends. Its run output is recorded.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #415 G-119: Hybrid signing is not live on any deployment
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Hybrid signing is live on at least one deployment. A test verifies a live record with both signatures.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #420 G-128: Connector credentials are readable by code on the same host
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Connector credentials are not readable by code on the same host. A test shows a process cannot read another connector's credential.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #421 G-129: Agents that reach your systems directly are not checked or recorded by Parmana
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): Agents that reach systems directly are checked and recorded by Parmana. A test shows a direct call is recorded.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #427 G-135: Approval fatigue: reviewers can rubber-stamp approvals
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Approval fatigue is mitigated, by limiting approvals per reviewer per window. A test shows approvals beyond the limit are refused or escalated.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #428 G-136: Kill switch has no safe pause state: only all-or-nothing stop
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The kill switch has a safe pause state, distinct from stop. A test shows pause holds execution and resume restores it.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #429 G-137: No risk-class assignment: add policy templates for low, moderate, high and critical
- Labels: P3, security, low
- Level: low
- Proposed acceptance criterion (pending review): Policy templates exist for low, moderate, high and critical risk classes. A test loads each template.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #431 G-139: No export designed for a six-hour incident reporting window
- Labels: P1, security, high
- Level: high
- Proposed acceptance criterion (pending review): An export exists for a six-hour incident reporting window. A test produces the export for a six-hour range.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #432 G-140: Memory and reasoning are not recorded: decide retention policy
- Labels: P2, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The retention policy for memory and reasoning records is written and enforced. A test shows a record past retention is removed.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #452 G-148: Decision records do not name the comparison method or version behind the verdict (R3)
- Labels: design, medium
- Level: medium
- Proposed acceptance criterion (pending review): Decision records name the comparison method and its version. A test shows a record missing either is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #461 G-151: No approved inventory of tool and MCP connections for agents
- Labels: mcp, medium
- Level: medium
- Proposed acceptance criterion (pending review): An approved inventory lists every tool and MCP connection an agent may use. A test shows an unlisted connection is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #462 G-152: Log retention of 180 days is not defined or enforced
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The 180-day log retention is defined and enforced. A test shows a record past 180 days is removed.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #463 G-153: No agent rollback, and no guard against automatic restart after an emergency stop
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): An agent can be rolled back. A test shows an automatic restart after an emergency stop is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #464 G-154: No AI bill of materials (AIBOM) or model-artifact integrity check
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): An AI bill of materials is recorded and checked. A test shows a model artifact with a changed hash is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #465 G-155: No review-and-challenge flow for AI decisions (contestability)
- Labels: design, medium
- Level: medium
- Proposed acceptance criterion (pending review): A review-and-challenge flow for AI decisions exists. A test shows a decision can be challenged and the challenge is recorded.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #860 [G-163] Policy v2 evidence log is hash-chained but not signed
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The policy v2 evidence log is signed, not only hash-chained. A test shows a modified log entry fails signature verification.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #861 [G-164] Truncation of the latest policy v2 evidence records is undetected
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Truncation of the latest policy v2 evidence records is detected. A test removes the newest records and shows verification fails.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #862 [G-165] No single-record inclusion proof for policy v2 evidence
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): A single record of policy v2 evidence has an inclusion proof. A test verifies one record against the proof.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #863 [G-166] Checker step-up key has no status or effective date
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The checker step-up key has a status and an effective date. A test shows a key outside its effective date is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #864 [G-167] Map each registered step-up key to a named person
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Each registered step-up key is mapped to a named person. A check shows no key is unmapped.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #865 [G-168] Run and add tests for the approver-key fingerprint change
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The approver-key fingerprint change is tested. A test shows a changed fingerprint is refused until approved.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #866 [G-169] Set POLICY_CHANGE_CHECKERS for the named checker
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): POLICY_CHANGE_CHECKERS is set for the named checker. A test shows a policy change without that checker is refused.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #867 [G-170] Gateway and key custody are the first single point of failure
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The gateway and key custody have no single point of failure. A test shows the system stays available when one custodian is down.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #868 [G-171] Personal data in evidence records conflicts with erasure
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Personal data in evidence records can be erased without breaking the evidence chain. A test shows an erased record leaves the chain verifiable.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #869 [G-172] Describe signals as attested claims, not verified facts
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Signals are described as attested claims, not verified facts, in the docs and API. A check finds no remaining 'verified' wording for a signal.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #870 [G-173] Design how partners obtain and trust Parmana's public key
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): Partners obtain and trust Parmana's public key through a documented, verified channel. A test verifies a key fetched through that channel.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #871 [G-174] Shared decision format and verifier for many partners
- Labels: design, medium
- Level: medium
- Proposed acceptance criterion (pending review): A shared decision format and verifier exist for many partners. A test verifies a decision from two partners.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

### #872 [G-175] Decide whether checker and partner identities should be DIDs
- Labels: design, medium
- Level: medium
- Proposed acceptance criterion (pending review): A decision on whether checker and partner identities should be DIDs is recorded. The issue is closed with the decision.
- Current Done when: the gap is closed in code, or the issue is closed as not a gap, and the audit entry records the check date and a link to the evidence. <!-- work-item:end -->

## Other open items (19)

### #181 [P3] Record the SEBI circular review reference for live Zerodha trading
- Labels: backlog, zerodha, P3, compliance, low
- Level: low
- Proposed acceptance criterion (pending review): The SEBI circular review reference is written in the approval record, outside the repo. The runbook item links to that record. A check confirms the runbook item is ticked only when the reference exists.
- Current Done when: The review reference is recorded in the approval record, outside the repo. The runbook item is checked off.

### #182 [P3] Obtain Zerodha written API approval for live algo use
- Labels: backlog, zerodha, P3, low
- Level: low
- Proposed acceptance criterion (pending review): Zerodha's written API approval reference is recorded outside the repo. The runbook item is ticked only with that reference.
- Current Done when: The approval reference is recorded outside the repo, and the runbook item is checked off.

### #183 [P3] Design a recovery path for a lost response on a gated execution
- Labels: backlog, P3, design, low
- Level: low
- Proposed acceptance criterion (pending review): A recovery design for a lost response on a gated execution is written and merged. It states the nonce-store and audit-log impact, and it records one chosen approach.
- Current Done when: The design choice is written up, with the impact on the nonce store and on the audit log. A decision is recorded here.

### #184 [P3] Publish a public reproduction fixture for the MCP lost-response thread
- Labels: backlog, P3, mcp, low
- Level: low
- Proposed acceptance criterion (pending review): A public fixture reproduces a lost-response retry on a mutating tools/call. It has a README and a recorded result, labelled verified or contributor-reported.
- Current Done when: A public fixture reproduces the lost-response retry on a mutating `tools/call`, with a README, and its results are either verified or labelled as contributor-reported. Link it from issue #3394.

### #186 [bug] HubSpot deal read approves itself; read-approval change would refuse every update until a policy version ships
- Labels: bug, P2, hubspot, security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The HubSpot deal read is no longer approved by its own fetch. The four integration tests and proof-audit test9-hubspot pass with the policy-version change applied. G-111 is closed with a link to the passing run.
- Current Done when: The policy version is approved through governance. The four integration tests and `proof-audit/tests/test9-hubspot.test.ts` pass with the change applied. The change is merged, and G-111 is closed.

### #189 Backlog tracker: work through open items one at a time
- Labels: backlog, tracker, medium
- Level: medium
- Proposed acceptance criterion (pending review): Each open backlog item named in the tracker has either a recorded decision or a re-scoped issue with a next step. Items with neither are listed.
- Current Done when: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #223 [P2] Investigate 24 to 32 second latency for an approved external request
- Labels: security, medium
- Level: medium
- Proposed acceptance criterion (pending review): The latency cause for an approved external request is identified and recorded. A timed run shows the request completes within the agreed bound.
- Current Done when: the cause is found, and the time is brought within the agreed bound.

### #231 [P3] Public sandbox: in-browser record check on the Playground
- Labels: design, low
- Level: low
- Proposed acceptance criterion (pending review): The Playground page runs an in-browser record check. The page is built, and a test loads it and checks one known record.
- Current Done when: the page is built.

### #232 [P3] Tooling: mint validate, score and broken-links on Linux
- Labels: backlog, low
- Level: low
- Proposed acceptance criterion (pending review): The mint validate, score and broken-links checks run on Linux. Their false positives are fixed, and a CI run on Linux shows them passing.
- Current Done when: the checks run on Linux, and the false positives are fixed.

### #233 [P3] AgenTrust Verified tier for integrations/parmana-server
- Labels: design, low
- Level: low
- Proposed acceptance criterion (pending review): The AgenTrust Verified tier decision is recorded in the issue. The issue is closed or re-scoped with a next step.
- Current Done when: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #234 [P3] Design: three-role approval, tiered approval, freeze after repeated denials
- Labels: security, low
- Level: low
- Proposed acceptance criterion (pending review): The three-role approval, tiered approval and freeze-after-denials design is written and decided. The decision is recorded in the issue.
- Current Done when: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #236 [P3] Step-up nonce is spent before the approval action runs (known limitation)
- Labels: security, low
- Level: low
- Proposed acceptance criterion (pending review): The step-up nonce design is chosen and recorded. If the reserve or transaction option is chosen, a test shows a failed action does not spend the nonce.
- Current Done when: a design is chosen and recorded. If the reserve or transaction option is chosen, a failed action is tested against it.

### #291 Roll out schema v3 readers before enabling v3 records (blocks ADR-0020 decision link)
- Labels: P1, design, priority: high, high
- Level: high
- Proposed acceptance criterion (pending review): The v3 readers are rolled out before v3 records are enabled. ADR-0020 links to the decision, and a test shows a v2 reader can read a v3 record.
- Current Done when: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #782 Confirm Core service contract for Parmana GitHub App (decision D2)
- Labels: design, medium
- Level: medium
- Proposed acceptance criterion (pending review): The Core service contract for the GitHub App is decided and recorded (D2). The issue is closed or re-scoped with a next step.
- Current Done when: the decision or task named in the title is recorded in this issue, and the issue is closed or re-scoped with a clear next step. <!-- work-item:end -->

### #989 SQLite storage is accepted by configuration but throws at startup
- Labels: design, medium
- Level: medium
- Proposed acceptance criterion (pending review): A configuration naming sqlite is refused at validation with a clear message, or the provider works and has a test. No configuration that passes validation throws at startup.
- Current Done when: a configuration naming `sqlite` is either refused at validation with a clear message, or the provider works and has a test. No configuration that passes validation throws at startup.

### #990 Python SDK claims Python 3.10 support but CI never tests it
- Labels: good first issue, testing, medium
- Level: medium
- Proposed acceptance criterion (pending review): The declared minimum Python version is tested in CI, and the packages' metadata matches what CI runs.
- Current Done when: the declared minimum Python version is tested in CI, and the packages' metadata matches what CI runs.

### #991 funding.json is published with TODO placeholders
- Labels: documentation, medium
- Level: medium
- Proposed acceptance criterion (pending review): No TODO: remains in funding.json, and the entity details are correct. (#991)
- Current Done when: no `TODO:` remains in `funding.json`, and the entity details are correct. (#991)

### #992 Broken internal links in docs (19)
- Labels: documentation, good first issue, medium
- Level: medium
- Proposed acceptance criterion (pending review): A link check over docs/ reports no broken internal links.
- Current Done when: a link check over `docs/` reports no broken internal links.

### #993 Unfinished markers (TODO, TBD, coming soon) in docs (12)
- Labels: documentation, good first issue, medium
- Level: medium
- Proposed acceptance criterion (pending review): A search for these markers in the docs finds none, or each remaining one is explained next to it.
- Current Done when: a search for these markers in the docs finds none, or each remaining one is explained in the text next to it.
