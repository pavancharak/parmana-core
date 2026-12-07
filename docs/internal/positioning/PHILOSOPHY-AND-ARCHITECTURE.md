# Parmana: philosophy and architecture

- **Status:** draft for owner review. Not approved for public use. Public copy stays governed by [POSITIONING-FOUNDATION.md](POSITIONING-FOUNDATION.md).
- **Date:** 2026-12-06
- **Checked against:** `origin/main` at `c260f03`. Each mechanism in section 4 is cited to a file on that commit, and section 7 records which parts were checked and which were not.
- **Evidence rule:** a claim that is not built, or is only partly built, is marked as such. Gap IDs refer to [VERIFICATION-GAPS.md](../VERIFICATION-GAPS.md).

## 1. Core belief

**An AI agent should not be trusted to decide what it may do. The institution should enforce the authority it has delegated.**

Agents can be unpredictable, manipulated, compromised, replaced or wrong. None of these should give an agent authority beyond what the institution has explicitly delegated. Access is not authority. An agent that can reach a system is not thereby permitted to make a particular decision in it.

Parmana does not replace identity, access control, guardrails or model evaluation. It answers a question those do not answer: **was this action within the authority the institution delegated, and can that be verified afterwards?**

## 2. What Parmana relies on, and what it does not

| Common assumption         | Parmana's position                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Secure the agent          | Control which actions pass the execution boundary                                                                 |
| Trust agent identity      | Identity establishes who is acting, not what they may decide                                                      |
| Trust credentials         | Access does not establish delegated authority                                                                     |
| Rely on guardrails        | Guardrails are supporting controls. Authority is checked at execution                                             |
| Rely on model evaluations | Evaluation scores are not authorization                                                                           |
| Rely on approval alone    | An approval covers one action and one resource, and is usable once (see section 6 for the limit on what it binds) |
| Trust policy declarations | The live policy hash must match the hash signed into the authorization at release                                 |
| Trust application logs    | Signed records that anyone can verify offline. These show relationships between recorded items                    |

## 3. Technology stance

- **Vendor-neutral:** not tied to one AI provider.
- **Model-neutral:** not tied to one model family.
- **Deployment-flexible:** supports hosted and self-hosted deployment. Enforcement is in software, not in the network (see section 6).

Neutrality about technology does not mean shallow integration. Enforcement only happens where Parmana sits in the execution path. Each connected system needs its own connector, and credentials stay inside the gateway only on supported paths.

**Authority is independent of the technology. Enforcement is specific to each connected system.**

## 4. Architecture

Parmana runs in three stages. Each stage below names the code that implements it.

### Stage 1: declare and authorize (before execution)

- The institution writes authority as versioned, ordered rules. The first matching rule decides. If no rule matches, the action is refused (`packages/policy`).
- Each proposed action is evaluated against those rules. The decision path contains no model call.
- A rule that needs a person waits for a signed approval for that action and resource, from a trusted approver, usable once (`packages/approval`, `packages/crypto`).
- The authorization is signed and bound to the canonical hash of the request, to the policy content hash, and to the signals it was decided on.
- Policy changes are made by one person and approved by a different person, with a step-up signature (`packages/api/src/governance/PolicyChangeApprovalService.ts`). Published policy versions cannot be overwritten in place; a different body for the same version is refused (`PolicyVersionImmutableError`, G-106).

### Stage 2: enforce at release (during execution)

The gateway (`packages/execution-gateway/src/ExecutionGateway.ts`) releases an action only after it has checked, on that release:

- the authorization signature, expiry and single use (nonce);
- that the decision was approved (`decisionOutcome` is signed into the authorization and checked, G-103);
- that the policy is still the approved version, comparing the live policy hash with the hash signed into the authorization;
- that the signals are still current, when a signal state verifier is configured;
- that the authorization has not been revoked (`createAuthorizationRevocationList.ts`, G-110).

Four properties hold by construction:

- The gateway refuses to start without a policy verifier and a signal verifier, unless an explicit override is set. A missing binding causes a refusal, not a silent pass.
- Connector credentials stay inside the gateway on supported paths. The caller never receives them.
- A connector registered without the session credential and audit requirement is refused outside tests (`legacyInsecure`, G-114).
- If an earlier attempt consumed the authorization and its outcome was not recorded, the gateway refuses to retry and returns an outcome-unknown error (`OutcomeUnknownError`, HTTP 409). The caller must check the external system first. This is the protection against a second effect. It does not recover the first outcome (see section 6).

### Stage 3: record evidence (after execution)

- Signed records capture the decision, the authorization, the release and the outcome. Anyone can verify them offline with the public key they choose to trust.
- The correspondence check compares the dispatched content with the authorization. A missing or mismatched field fails. A record with no correspondence fields is reported as "not checked", never as passed (`packages/shared/src/domain/execution-correspondence.ts`).
- Records are tamper-evident, not tamper-proof. A chain of caller audit records detects edits and deletions in the middle of the chain. Deleting the newest row is detected only against an anchor kept outside the database (G-108).

## 5. The integrity chain

1. **Delegated authority:** what the institution permits, written as rules.
2. **Authorization:** a signed decision that a specific action falls within that authority.
3. **Execution:** the release, checked against that authorization on the release path.
4. **Evidence:** signed records that link the authorization, the executed content and the recorded outcome, verifiable offline.

Evidence shows what was recorded and whether the recorded items relate correctly. It cannot prove facts that were never captured.

## 6. Limits

These are part of the design, and they apply to every public statement.

- **Scope.** Only actions routed through the gateway are governed. An agent that holds its own credential and calls a downstream system directly is not governed, and the downstream system must refuse calls that lack a Parmana release. The register tracks this as G-129, with a design decision in RFC-0024 and the check endpoint built but not yet called by any business system.
- **Prompt injection.** Parmana does not detect injected instructions and does not read model output. It limits what an agent may do, not what it says. Removing the dangerous combination of capabilities from an agent is the deployer's control (G-141).
- **Approval depth.** An approval in the artifact format binds the action, the target and every parameter; a changed parameter is refused at release. An approval given in the policy review queue binds only the displayed values. RFC-0027 is partly built.
- **Software-only enforcement.** Code on the same host can read connector credentials from the server's environment (G-128). Keys are loaded from a secret manager at startup, and can sit in AWS KMS, but the attestation key still lives in the process that calls the release path (G-118).
- **Outcome recovery.** The outcome of an attempt is recorded per nonce (Part 1 of G-125). The production HTTP adapter sends an `Idempotency-Key` equal to the authorization id (Part 2). That protects against a second effect only where the receiving system honours the header. A reconciler runs on a schedule in the API and records each stuck execution's connector. It settles a stuck execution only when that connector's resolver proves the outcome (Part 3). No connector has a resolver yet, so stuck executions are reported and logged for a person to check, not settled. A lost response is protected from a second effect, but its outcome is not recovered automatically.
- **Kill switch.** It refuses new execution. It does not recall actions already released, and it stops every caller at once, not one agent.
- **Governance.** One approver key is trusted in production, and one person has held both the maker and checker roles in the current deployment (T3, T11).
- **Maturity.** No independent audit has been completed. Readiness is an internal assessment. Live connector runs and key pinning for the connector are still open (G-133, G-134).

## 7. Verification record (2026-12-06)

Gap fixes G-100 to G-114 were recorded in the register as fixed on branches that were no longer in the repository, so whether they reached `main` was not verified. This section records what was checked on `origin/main` at `c260f03`. The original commit `ddb6009` is not present in this clone, so the check is by behaviour in the code, not by commit.

| Gap   | Fix                                                                                    | On `main`         | Evidence                                                                                                                                                                                                            |
| ----- | -------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G-100 | Connector base URL must be https, loopback http only in tests, no embedded credentials | Yes               | `packages/api/src/bootstrap/readConnectorBaseUrl.ts` and its test. Non-JSON 2xx body handling was not checked                                                                                                       |
| G-101 | SDK endpoint guard                                                                     | Partly            | `typescript/src/config/assertSafeEndpoint.ts` enforces https. Key redaction and path encoding were not checked                                                                                                      |
| G-102 | Smaller leaks and gaps                                                                 | Not checked       | Items were not checked individually                                                                                                                                                                                 |
| G-103 | Signed `decisionOutcome`, refused unless approved                                      | Yes               | `ExecutionGateway.ts` `decisionApproved` check; `RuntimeEngine.ts` signs `APPROVED`                                                                                                                                 |
| G-104 | In-process release re-verifies the authorization                                       | Yes               | `createExecutionControl.ts` wires `verifyRelease`; `createReleaseVerifier.ts` checks signature, outcome and content hash                                                                                            |
| G-105 | Ungoverned policy only under explicit opt-in                                           | Yes               | `PARMANA_ALLOW_UNGOVERNED_POLICY` present; the policy-governance check was not read                                                                                                                                 |
| G-106 | Policy versions immutable                                                              | Partly            | `PolicyChangeApprovalService.ts` throws `PolicyVersionImmutableError`. The repository `save` path was not read                                                                                                      |
| G-107 | HubSpot verification fetch bound to a policy hash                                      | Not checked       | Not checked                                                                                                                                                                                                         |
| G-108 | Caller audit chain anchor                                                              | Yes, optional     | `packages/crypto/src/CallerAuditChainVerifier.ts` takes an anchor. Without one, tail truncation is not detected, as the register says                                                                               |
| G-109 | Auth-disabled and sandbox refused in production                                        | Partly            | `createCallerAuthenticator.ts` refuses `PARMANA_AUTH_DISABLED` outside local mode. The sandbox refusal was not read                                                                                                 |
| G-110 | Single-authorization revocation                                                        | Yes               | `createAuthorizationRevocationList.ts` reads `revoked-authorizations.json` on each check. The file is maintained by hand                                                                                            |
| G-111 | HubSpot helper approves its own read                                                   | **Not on `main`** | `verificationOnlyKeys` is on `main`, which contains the containment. The helper that signed its own `APPROVED` was not found on `main`. The register says the fix is on `fix/hubspot-self-approval`, unmerged. Open |
| G-112 | Verifier does not load `.env` on import                                                | Partly            | `packages/shared/src/config/Config.ts` imports dotenv. The import-time behaviour was not read                                                                                                                       |
| G-113 | Signal check throws before bind                                                        | Yes               | `executionGatewaySignalStateVerifier.ts` throws until `bind()`                                                                                                                                                      |
| G-114 | `legacyInsecure` refused outside tests                                                 | Yes               | `GatewayConnectorRegistry.ts` throws unless `NODE_ENV` is `test`                                                                                                                                                    |

Open after this check: G-111 (the unmerged part), G-102 and G-107 (not checked), and the parts marked "Partly" above.

## 8. Positioning statement

> Parmana checks each action an autonomous system proposes against the authority the institution delegated, before the action runs. It releases only authorized actions through its execution boundary, and keeps signed records that anyone can verify. Within the scope it governs, and stated where that scope ends.

**Check before. Enforce at release. Record, and verify afterwards.**

## 9. Terms to avoid

These are not supported by the code. See also the list in POSITIONING-FOUNDATION.md section 11.

- "Controls the complete execution lifecycle." Only gateway-routed actions are governed.
- "Absolute" authority, or "guaranteed" enforcement.
- "Cryptographic proof of what happened." Say "signed, offline-verifiable records", and state what they do not prove.
- "Not an API gateway." Say it is not a general-purpose API gateway. The execution gateway does sit in front of governed actions.
- "Tamper-proof." Say "tamper-evident".
