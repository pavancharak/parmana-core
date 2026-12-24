# Tutorial 112 — Policy Freshness at Execution

## Objective

Show that a signed Execution Authorization is bound to the exact policy content it was decided under. A receiving system refuses the authorization when the policy it holds has changed since signing, or no longer exists at that name and version, even when the signature and expiry are still valid.

## What You'll Learn

- `RuntimeEngine.execute()` signs a `policyContentHash` into every authorization: a hash of the policy document that was actually loaded for the decision, not only its `(name, version)`.
- `ExecutionGateway` reloads the policy at the authorization's own `(policyName, policyVersion)`, recomputes its hash, and compares it with the signed one (`policyStillCurrent`).
- A policy edited in place keeps its name and version, so the identifier alone cannot show that it changed. The content hash can.
- A missing policy is refused the same way. The gateway treats it as "no longer verifiably current", not as a skipped check.
- Both refusals happen before the connector is invoked, and the signature still verifies. The authorization was not forged; the facts it was decided under changed.

## Running the Tutorial

```bash
npx tsx examples/tutorials/112-policy-freshness-at-execution/run.ts
```

## Why This Matters

A signed authorization is meant to be executed later, by a system that checks it independently (see Tutorial 98). If that system only checks the signature, a policy that has since been tightened, withdrawn, or edited still authorizes the action. Binding the authorization to the policy content closes that gap. See `docs/internal/CLAIMS.md` §2.27 (Policy-Freshness Enforcement at Execution Time) for the implementation and its tests.

## Reading the Output

`Policy Still Current` is the check. `Mismatch` shows the hash Parmana signed (`expected`) and the hash the receiving system holds (`actual`), or `policy not found`. The rejection message can also list `nonceUnseen`. That entry is reported as `false` whenever an earlier check fails, so the policy mismatch is the real cause.

## Next Tutorial

Continue with **Tutorial 113 – KMS Key ID Resolution**.
