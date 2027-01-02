# Example 08 — Execution Intent

## Overview

Before Parmana releases an approved action to a connector, it signs an
**Execution Intent** and stores it (ADR-0012). The intent records what is about
to happen: the business transaction, the action, the target, the policy, the
authorization, and who submitted it. It does not record the raw parameters.

This example shows three things, in two scenarios:

1. **A released action always has a stored, signed intent.** After a valid
   refund-style payment is released, the intent is read back from the store.
   Its signature verifies with Parmana's public key alone, and its stored state
   is `FINALIZED`. The intent does not contain the raw parameter values.
2. **If the intent cannot be stored, nothing is released.** The intent store is
   replaced with one that fails, as a database outage would. The caller gets a
   refusal (`EXECUTION_INTENT_UNAVAILABLE`), and the connector is never called.

The example runs entirely in memory. Its connector records requests and sends
nothing over the network.

---

## Files

| File               | Purpose                                                  |
| ------------------ | -------------------------------------------------------- |
| `transaction.json` | An approved `BusinessTransaction` (payment-limit policy) |
| `run.ts`           | Runs both scenarios and checks each result               |

---

## Keys

The example uses the same keys as the rest of the repository, through
`scripts/run-examples.ts`, which generates throwaway keys for the run.

## Run

From the repository root:

```bash
npx tsx scripts/run-examples.ts 08-execution-intent
```

The runner sets `NODE_ENV=test`, the policy directory and the in-memory storage
defaults. The example exits with a non-zero status if any check fails.

---

## What the output shows

- **Scenario 1:** the stored intent (signed fields and signature), its state
  (`FINALIZED`), whether the signature verifies, and whether any raw parameter
  value appears in it (it must not). The connector receives one request.
- **Scenario 2:** the caller's refusal message, and the connector's call count
  (`0`).

---

## Limits

- The intent store is the in-memory repository. Durability (the Postgres store)
  is not exercised here.
- Scenario 2 uses a store whose `create` always fails. It does not model partial
  failures, such as a store that fails after the release.
- The repair path for intents that end in `ERRORED` (`POST
/execution-intents/{id}/resolve`) is not shown.
