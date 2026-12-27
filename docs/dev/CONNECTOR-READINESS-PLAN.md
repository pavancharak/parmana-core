# Connector readiness plan (core side)

- **Status:** Proposed. Not yet accepted by the owner.
- **Owner:** Pavan Charak
- **Date:** 2026-12-27

## Goal

Core holds one registry of connectors. Each entry is generated from the connector's checklist, not written by hand. A connector can be registered in **test or staging mode** only when its checklist in `parmana-connectors` passes. Live registration needs a separate, recorded decision.

## What this repository changes

1. **A single registry file** listing, for each connector: its capabilities, its policy binding, its mode (test, staging or live), and a link to its readiness row.
2. **Tests that enforce it.**
   - A connector in `parmana-connectors` with no registry entry fails.
   - A registry entry with no passing connector fails.
   - A `live` entry fails unless the live-use decision for that vendor is recorded.
3. **Registration as a generated step.** Core's per-vendor setup (for example the Razorpay policy binding) is produced from the registry, so it is not edited by hand.

## What this repository does not change

- Approvals. The maker-checker flow and the step-up key stay as they are.
- The vendor credentials. Core holds none (RFC-0028).
- Live mode. It stays off until the owner decides.

## Dependencies

- The checklist and status rows in `parmana-connectors` (its plan).
- For Razorpay, Slack, GitHub, HubSpot and Zoho: a deployed `parmana-connect` endpoint or accepted module interface (its plan). Until then those connectors stay unregistered.

## Order

1. Define the registry schema and the three tests, with the registry empty except Paytm.
2. Register Paytm in test or staging mode, once its checklist passes.
3. Add each other connector as its endpoint and checklist are ready.

## Owner decisions needed

- Accept this plan.
- Name the second approver for registrations. One named member of the standing roster is the candidate; the name is recorded privately, not here.
- Decide whether `.env.example`'s `alias/parmana-prod` stays or is removed.
