# Example 09 — Per-Agent Authority

## Overview

A policy that sets `requireAuthorityGrant` decides a request only when its
authenticated caller holds an **authority grant** for the action, the grant is
in force, and the request is within the grant's limits (RFC-0023 phase 3, claim
2.55). The check runs before any business system is asked, and it fails closed.

This example runs four requests from two agents against the same policy:

1. **`agent-ops-7`, within its grant's limit:** released, and one connector call.
2. **`agent-ops-7`, above its limit** (20000 against a maximum of 10000): refused
   with `NOT_AUTHORIZED`, and nothing is released.
3. **`agent-unlisted`, with no grant:** refused with `NOT_AUTHORIZED`.
4. **`agent-expired`, whose grant ended yesterday:** refused with
   `AUTHORITY_EXPIRED`.

The runtime checks the grant when it decides, and the gateway checks it again
at release. Both use the same grant registry.

---

## Files

| File                                             | Purpose                                                     |
| ------------------------------------------------ | ----------------------------------------------------------- |
| `policies/agent-payment-limit/1.0.0/policy.json` | The payment-limit rules, with `requireAuthorityGrant: true` |
| `transaction.json`                               | An approved transaction, submitted by `agent-ops-7`         |
| `run.ts`                                         | Runs the four requests and checks each result               |

---

## Run

From the repository root:

```bash
npx tsx scripts/run-examples.ts 09-per-agent-authority
```

The runner sets `NODE_ENV=test`, the policy directory and the in-memory storage
defaults. The example exits with a non-zero status if any check fails.

---

## Limits

- The grant registry is an in-memory stand-in for the maker-checker grant
  repository. The example does not show how grants are approved.
- The limit is checked per request (`parameters.amount`). Cumulative caps
  (`cumulativeMax`) are not shown.
- The policy is a copy of the `payment-limit` fixture, with the grant requirement
  added. Its rules and signals are the fixture's.
- Revoked grants are not shown as a separate case. The registry returns only
  active grants, as the runtime's source contract requires.
