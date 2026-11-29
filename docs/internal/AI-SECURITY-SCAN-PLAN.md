# AI-assisted security scan of Parmana: plan

Status: draft, not yet run. Owner: Pavan Charak.

## Purpose

Find out whether an AI code-security scanner finds anything that Parmana's existing scanners (CodeQL, OpenSSF Scorecard, the mutation and bypass-probe workflows) do not, on the code that makes authorization and evidence decisions. The result is evidence for technical maturity, whichever way it comes out.

## Scope

In scope, in this order:

1. Authorization: the policy evaluation path and the approval and grant checks it calls (`packages/policy`, `packages/approval`, `packages/capability-registry`).
2. Release and enforcement: the execution gateway and the external connector release adapter (`packages/execution-gateway`, `packages/execution-control`, `packages/execution-system`).
3. Evidence: signing, the envelope verifier and the trust-record verifier (`packages/crypto`, `packages/envelope-verifier`, `packages/replay`).
4. Auth and key handling: caller authentication, key revocation and approver checks (`packages/api/src/auth`, `packages/shared/src/repositories`).

Out of scope for this round: the website, docs, examples, and the connector SDKs.

## Method

1. Pin the commit. Record its SHA in the results.
2. Run the existing CI and the current CodeQL results on that SHA first, so there is a baseline.
3. Run the AI scanner on the same SHA, scoped to the paths above. Start in advisory mode: no automatic patches, no merge blocking.
4. Triage every finding by hand: confirmed, false positive, or duplicate of a CodeQL result. Record the reason for each.
5. Check scan completeness separately. A scan that reports nothing is not proof of security. Confirm the scanner actually covered each listed path.
6. Only after triage, decide whether any finding needs a fix. Fixes go through normal review and tests, not through automatic patch generation.

## Success criteria

- Every finding has a triage decision with a reason.
- Each in-scope path is shown as covered, or listed as not covered with the reason.
- A count of findings the AI scanner found that CodeQL did not, and the reverse.

## Not in this plan

- Merge-blocking policy. That is a later decision for the owner.
- Any claim about the scanner's capabilities that has not been checked against its official documentation.
- Publishing results outside the repository before the owner has reviewed them.

## Open items

- Confirm the scanner's current official setup and licence terms for a private repository.
- Decide who triages findings and how long a finding can stay open.
