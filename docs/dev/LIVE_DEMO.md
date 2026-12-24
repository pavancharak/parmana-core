# Refund demo: how to reproduce it (AC-15)

AC-15 asks for a published live integration demo that is linked from this repository and reproducible from a clean checkout.

## Status

- **Reproducible locally: yes.** The inbound refund flow runs from this repository.
- **Published live: no.** No public instance exists yet, and no hosting target has been chosen. AC-15 stays Not verified until one is published and its URL is linked here.

## Reproduce from a clean checkout

```bash
git clone https://github.com/pavancharak/parmana-core.git
cd parmana-core
npm ci
npm run build:packages
npx tsx examples/07-inbound-refund-flow/run.ts
```

Expected end of output: `Outcome: HTTP 201, recorded`, then `Repeat: HTTP 409, outcome_already_recorded`. The example exited 0 on the checkout used for this note (`claude/ac15-refund-demo`, 2026-12-24).

## Publishing a live demo (open items)

1. Choose a hosting target. This is an owner decision.
2. Publish the refund example behind a public URL.
3. Add the URL to this file and to the AC-15 row in `docs/ACCEPTANCE_CRITERIA.md`.
4. Confirm the published demo matches the local example.
