# Proposed acceptance criteria for open parmana-core issues

- **Date:** 2026-12-21
- **Status:** proposals only. No issue has been changed. The owner reviews each criterion, and an issue is updated only after review.
- **Coverage:** one proposed criterion for each of the 90 open issues.
- **Where some assume a design:** a criterion that names a specific mechanism (for example, a limit per window or a pause state) assumes that design was chosen. Where the owner chooses otherwise, the criterion changes with the choice.
- **Format:** each criterion states a result a test or check can observe. Where a criterion names evidence, that evidence is what closes the issue.

## #181 [P3] Record the SEBI circular review reference for live Zerodha trading

- **Proposed criterion:** The SEBI circular review reference is written in the approval record, outside the repo. The runbook item links to that record. A check confirms the runbook item is ticked only when the reference exists.

## #182 [P3] Obtain Zerodha written API approval for live algo use

- **Proposed criterion:** Zerodha's written API approval reference is recorded outside the repo. The runbook item is ticked only with that reference.

## #183 [P3] Design a recovery path for a lost response on a gated execution

- **Proposed criterion:** A recovery design for a lost response on a gated execution is written and merged. It states the nonce-store and audit-log impact, and it records one chosen approach.

## #184 [P3] Publish a public reproduction fixture for the MCP lost-response thread

- **Proposed criterion:** A public fixture reproduces a lost-response retry on a mutating tools/call. It has a README and a recorded result, labelled verified or contributor-reported.

## #186 [bug] HubSpot deal read approves itself; read-approval change would refuse every update until a policy version ships

- **Proposed criterion:** The HubSpot deal read is no longer approved by its own fetch. The four integration tests and proof-audit test9-hubspot pass with the policy-version change applied. G-111 is closed with a link to the passing run.

## #189 Backlog tracker: work through open items one at a time

- **Proposed criterion:** Each open backlog item named in the tracker has either a recorded decision or a re-scoped issue with a next step. Items with neither are listed.

## #217 [P2] G-125 Part 2: provider idempotency keys derived from the nonce

- **Proposed criterion:** Each provider call that accepts an idempotency key sends one derived from the nonce. A test checks that the same nonce yields the same key on retry.

## #218 [P2] G-125 Part 3: reconciler for stale in_flight rows

- **Proposed criterion:** A reconciler marks in_flight rows older than the agreed bound as resolved or failed. Tests cover a stale row being resolved and a fresh row being left alone.

## #220 [P2] G-115: run the proof audit against a live external connector endpoint

- **Proposed criterion:** The proof audit runs against a live example connector endpoint. The run is recorded with its date and a link to its output.

## #221 [P2] G-117: run proof-audit cases against a KMS key in a staging account

- **Proposed criterion:** The proof-audit cases run against a KMS key in a staging account. The audit entry records the run date and evidence link, or the issue is closed as not a gap with the reason.

## #223 [P2] Investigate 24 to 32 second latency for an approved external request

- **Proposed criterion:** The latency cause for an approved external request is identified and recorded. A timed run shows the request completes within the agreed bound.

## #224 [P2] Confirm gap statuses G-95 to G-114 on main

- **Proposed criterion:** Each of gaps G-95 to G-114 is checked against main. Each is recorded as confirmed, or reopened with the reason.

## #226 [P3] G-93: daily and cumulative grant limits

- **Proposed criterion:** A per-agent grant enforces a daily and a cumulative limit. Tests show a request over either limit is refused.

## #227 [P3] G-94: refusal at release through POST /execute needs a test hook

- **Proposed criterion:** An end-to-end test refuses a release through POST /execute when its conditions fail. The test hook is added to the test suite.

## #228 [P3] G-94: built-in connectors re-check conditions at release

- **Proposed criterion:** Built-in connectors re-check their conditions at release. A test shows a connector whose condition has changed is refused.

## #229 [P3] G-93: check that a grant's caller ID exists

- **Proposed criterion:** A grant whose caller ID does not exist is refused. A test covers an unknown caller ID.

## #230 [P3] G-92: limit which claims a source may answer, per policy

- **Proposed criterion:** A source may answer only the claims its policy allows. A test shows a claim outside the allowed set is refused.

## #231 [P3] Public sandbox: in-browser record check on the Playground

- **Proposed criterion:** The Playground page runs an in-browser record check. The page is built, and a test loads it and checks one known record.

## #232 [P3] Tooling: mint validate, score and broken-links on Linux

- **Proposed criterion:** The mint validate, score and broken-links checks run on Linux. Their false positives are fixed, and a CI run on Linux shows them passing.

## #233 [P3] AgenTrust Verified tier for integrations/parmana-server

- **Proposed criterion:** The AgenTrust Verified tier decision is recorded in the issue. The issue is closed or re-scoped with a next step.

## #234 [P3] Design: three-role approval, tiered approval, freeze after repeated denials

- **Proposed criterion:** The three-role approval, tiered approval and freeze-after-denials design is written and decided. The decision is recorded in the issue.

## #236 [P3] Step-up nonce is spent before the approval action runs (known limitation)

- **Proposed criterion:** The step-up nonce design is chosen and recorded. If the reserve or transaction option is chosen, a test shows a failed action does not spend the nonce.

## #291 Roll out schema v3 readers before enabling v3 records (blocks ADR-0020 decision link)

- **Proposed criterion:** The v3 readers are rolled out before v3 records are enabled. ADR-0020 links to the decision, and a test shows a v2 reader can read a v3 record.

## #363 G-65: A refused request cannot be escalated to a person and then approved

- **Proposed criterion:** A refused request can be escalated to a person and then approved. A test shows the escalation and the approval are both recorded.

## #364 G-81: A registered external connector receives no release, and its policy is not bound yet

- **Proposed criterion:** A registered external connector receives a release and has a bound policy. A test shows the policy is applied to its release.

## #365 G-92: Business validation sources are registered and verified, but none is connected

- **Proposed criterion:** A business validation source is connected to a live check. A test shows the check result is used in a decision.

## #366 G-93: Per-agent authority grants are opt-in, and their limits are per request

- **Proposed criterion:** A per-agent authority grant applies to every request by default, not only when opted in. Its limits apply across requests. A test shows a limit is enforced over several requests.

## #367 G-94: Execute only if the decision is still valid is not enforced at the system

- **Proposed criterion:** Execution is refused when the decision is no longer valid. A test shows an execution after the decision has expired is refused.

## #368 G-51: Most policy signals are caller-declared, with no independent verifier

- **Proposed criterion:** Each policy signal has an independent verifier or is marked as caller-declared in the policy text. A test shows an unverified signal is not treated as verified.

## #369 G-4: Hybrid and post-quantum signing is partly closed

- **Proposed criterion:** Hybrid and post-quantum signing is enabled on at least one deployment. A test verifies a record carrying both signatures.

## #373 G-11: Configuration gaps, partly closed on 2026-07-17

- **Proposed criterion:** Each configuration gap is closed in code or marked as not a gap, with a check date. The config validation tests cover each closed gap.

## #381 G-108: The caller audit chain cannot detect deleting its newest row

- **Proposed criterion:** Deleting the newest row of the caller audit chain is detected. A test removes the newest row and shows verification fails.

## #384 G-115: The end-to-end proof audit covered only the Paytm refund path

- **Proposed criterion:** The end-to-end proof audit covers at least one path other than the Paytm refund path. The run output is recorded with its date.

## #385 G-118: The attestation key lives in the process that calls release

- **Proposed criterion:** The attestation key is held outside the process that calls release. A test shows release fails when the key process is unavailable.

## #386 G-120: A schema version 2 record can be downgraded

- **Proposed criterion:** A schema version 2 record cannot be accepted as a downgrade of a version 3 record. A test shows the downgrade is refused.

## #389 G-125: A retry after a lost response cannot recover the outcome of a mutating call

- **Proposed criterion:** A retry after a lost response recovers the outcome of the mutating call. A test shows the outcome is returned on retry, with no second effect.

## #392 G-8: Several error branches remain untested, reachable only via direct library use

- **Proposed criterion:** The untested error branches are covered by tests, and each is reachable from the public API or documented as internal. Coverage for those branches is reported.

## #393 G-9: Execution Control and the secure connector each write an audit record for the same execution

- **Proposed criterion:** Each execution writes one audit record, not two. A test shows a single record for one execution.

## #394 G-10: CLAIMS.md citations that are vague or indirect

- **Proposed criterion:** Each CLAIMS.md citation names a file and a line, or a test. A check shows no vague citation remains.

## #397 G-50: Policy approver authority is not scoped

- **Proposed criterion:** Policy approver authority is scoped to the policies a person may approve. A test shows an approver outside their scope is refused.

## #398 G-53: No way to rebuild a missing Execution Trust Record

- **Proposed criterion:** A missing Execution Trust Record can be rebuilt from its inputs. A test rebuilds a deleted record and verifies it.

## #399 G-66: The policy version for each action is fixed in code

- **Proposed criterion:** The policy version for each action is read from policy data, not fixed in code. A test shows a changed version is applied without a code change.

## #400 G-82: What an external endpoint answers is its claim, not proof

- **Proposed criterion:** An external endpoint's answer is recorded as a claim, with its source. A test shows an unverified answer is labelled as a claim.

## #401 G-84: An approved request takes 24 to 32 seconds in production

- **Proposed criterion:** An approved request completes within the agreed bound in production. A timed production run is recorded.

## #402 G-86: Visitor data in the public sandbox was deleted around the retention job's first run

- **Proposed criterion:** Visitor data in the public sandbox is retained or deleted only as the retention policy states. A test covers the retention job's first run.

## #404 G-100: Connector credentials could be sent to an unchecked base URL

- **Proposed criterion:** Connector credentials are sent only to a checked base URL. A test shows a credential sent to an unchecked URL is refused.

## #405 G-101: The TypeScript SDK accepted any endpoint and printed its API key

- **Proposed criterion:** The TypeScript SDK refuses an endpoint outside its allowed set and never prints the API key. A test covers both.

## #406 G-102: Smaller leaks and gaps found by the audit

- **Proposed criterion:** Each smaller leak or gap listed in the issue is fixed, or recorded as not a gap. Each fix has a test.

## #408 G-107: The HubSpot verification fetch carried no policy hash

- **Proposed criterion:** The HubSpot verification fetch carries the policy hash. A test shows a fetch without the hash is refused.

## #411 G-111: The HubSpot verification helper approves its own fetch

- **Proposed criterion:** The HubSpot verification helper does not approve its own fetch. A test shows a self-approved fetch is refused.

## #413 G-116: The startup governance integrity check was not exercised by the proof audit

- **Proposed criterion:** The proof audit exercises the startup governance integrity check. Its run output is recorded.

## #414 G-117: The production stores and signing backends were not exercised by the proof audit

- **Proposed criterion:** The proof audit exercises the production stores and signing backends. Its run output is recorded.

## #415 G-119: Hybrid signing is not live on any deployment

- **Proposed criterion:** Hybrid signing is live on at least one deployment. A test verifies a live record with both signatures.

## #420 G-128: Connector credentials are readable by code on the same host

- **Proposed criterion:** Connector credentials are not readable by code on the same host. A test shows a process cannot read another connector's credential.

## #421 G-129: Agents that reach your systems directly are not checked or recorded by Parmana

- **Proposed criterion:** Agents that reach systems directly are checked and recorded by Parmana. A test shows a direct call is recorded.

## #427 G-135: Approval fatigue: reviewers can rubber-stamp approvals

- **Proposed criterion:** Approval fatigue is mitigated, by limiting approvals per reviewer per window. A test shows approvals beyond the limit are refused or escalated.

## #428 G-136: Kill switch has no safe pause state: only all-or-nothing stop

- **Proposed criterion:** The kill switch has a safe pause state, distinct from stop. A test shows pause holds execution and resume restores it.

## #429 G-137: No risk-class assignment: add policy templates for low, moderate, high and critical

- **Proposed criterion:** Policy templates exist for low, moderate, high and critical risk classes. A test loads each template.

## #431 G-139: No export designed for a six-hour incident reporting window

- **Proposed criterion:** An export exists for a six-hour incident reporting window. A test produces the export for a six-hour range.

## #432 G-140: Memory and reasoning are not recorded: decide retention policy

- **Proposed criterion:** The retention policy for memory and reasoning records is written and enforced. A test shows a record past retention is removed.

## #452 G-148: Decision records do not name the comparison method or version behind the verdict (R3)

- **Proposed criterion:** Decision records name the comparison method and its version. A test shows a record missing either is refused.

## #461 G-151: No approved inventory of tool and MCP connections for agents

- **Proposed criterion:** An approved inventory lists every tool and MCP connection an agent may use. A test shows an unlisted connection is refused.

## #462 G-152: Log retention of 180 days is not defined or enforced

- **Proposed criterion:** The 180-day log retention is defined and enforced. A test shows a record past 180 days is removed.

## #463 G-153: No agent rollback, and no guard against automatic restart after an emergency stop

- **Proposed criterion:** An agent can be rolled back. A test shows an automatic restart after an emergency stop is refused.

## #464 G-154: No AI bill of materials (AIBOM) or model-artifact integrity check

- **Proposed criterion:** An AI bill of materials is recorded and checked. A test shows a model artifact with a changed hash is refused.

## #465 G-155: No review-and-challenge flow for AI decisions (contestability)

- **Proposed criterion:** A review-and-challenge flow for AI decisions exists. A test shows a decision can be challenged and the challenge is recorded.

## #782 Confirm Core service contract for Parmana GitHub App (decision D2)

- **Proposed criterion:** The Core service contract for the GitHub App is decided and recorded (D2). The issue is closed or re-scoped with a next step.

## #860 [G-163] Policy v2 evidence log is hash-chained but not signed

- **Proposed criterion:** The policy v2 evidence log is signed, not only hash-chained. A test shows a modified log entry fails signature verification.

## #861 [G-164] Truncation of the latest policy v2 evidence records is undetected

- **Proposed criterion:** Truncation of the latest policy v2 evidence records is detected. A test removes the newest records and shows verification fails.

## #862 [G-165] No single-record inclusion proof for policy v2 evidence

- **Proposed criterion:** A single record of policy v2 evidence has an inclusion proof. A test verifies one record against the proof.

## #863 [G-166] Checker step-up key has no status or effective date

- **Proposed criterion:** The checker step-up key has a status and an effective date. A test shows a key outside its effective date is refused.

## #864 [G-167] Map each registered step-up key to a named person

- **Proposed criterion:** Each registered step-up key is mapped to a named person. A check shows no key is unmapped.

## #865 [G-168] Run and add tests for the approver-key fingerprint change

- **Proposed criterion:** The approver-key fingerprint change is tested. A test shows a changed fingerprint is refused until approved.

## #866 [G-169] Set POLICY_CHANGE_CHECKERS for the named checker

- **Proposed criterion:** POLICY_CHANGE_CHECKERS is set for the named checker. A test shows a policy change without that checker is refused.

## #867 [G-170] Gateway and key custody are the first single point of failure

- **Proposed criterion:** The gateway and key custody have no single point of failure. A test shows the system stays available when one custodian is down.

## #868 [G-171] Personal data in evidence records conflicts with erasure

- **Proposed criterion:** Personal data in evidence records can be erased without breaking the evidence chain. A test shows an erased record leaves the chain verifiable.

## #869 [G-172] Describe signals as attested claims, not verified facts

- **Proposed criterion:** Signals are described as attested claims, not verified facts, in the docs and API. A check finds no remaining 'verified' wording for a signal.

## #870 [G-173] Design how partners obtain and trust Parmana's public key

- **Proposed criterion:** Partners obtain and trust Parmana's public key through a documented, verified channel. A test verifies a key fetched through that channel.

## #871 [G-174] Shared decision format and verifier for many partners

- **Proposed criterion:** A shared decision format and verifier exist for many partners. A test verifies a decision from two partners.

## #872 [G-175] Decide whether checker and partner identities should be DIDs

- **Proposed criterion:** A decision on whether checker and partner identities should be DIDs is recorded. The issue is closed with the decision.

## #989 SQLite storage is accepted by configuration but throws at startup

- **Proposed criterion:** A configuration naming sqlite is refused at validation with a clear message, or the provider works and has a test. No configuration that passes validation throws at startup.

## #990 Python SDK claims Python 3.10 support but CI never tests it

- **Proposed criterion:** The declared minimum Python version is tested in CI, and the packages' metadata matches what CI runs.

## #991 funding.json is published with TODO placeholders

- **Proposed criterion:** No TODO: remains in funding.json, and the entity details are correct. (#991)

## #992 Broken internal links in docs (19)

- **Proposed criterion:** A link check over docs/ reports no broken internal links.

## #993 Unfinished markers (TODO, TBD, coming soon) in docs (12)

- **Proposed criterion:** A search for these markers in the docs finds none, or each remaining one is explained next to it.

## #1035 [Verifier review] P2: key validity is opt-in in both offline verifiers

- **Proposed criterion:** Calling the verifier with no options refuses a record whose key is outside its window. The opt-out is documented, and its result field is present in both languages.

## #1036 [Verifier review] P3: execution trust records have no witness or inclusion proof

- **Proposed criterion:** A record verifies offline against a signed checkpoint with no server call. A record removed from the log fails inclusion, and a rewritten head fails the checkpoint signature.

## #1037 [Verifier review] P4: boolean valid hides skipped checks; add tiered verdicts

- **Proposed criterion:** A record that passes the signature but has no key-validity or witness check returns VALID_PARTIAL, not valid true. Callers reading valid keep working, and the change of meaning is documented.

## #1038 [Verifier review] P5: no independent anchor for the verifying key set

- **Proposed criterion:** The verifier checks a key set against an independent anchor and refuses a key not in it. A fetched key is trusted only after its fingerprint is confirmed on a second channel.

## #1039 [Verifier review] P6: no chain continuity check between records

- **Proposed criterion:** Deleting a record from the middle of a sequence fails the continuity check in both languages. The check is independent of the key-validity and witness checks.
