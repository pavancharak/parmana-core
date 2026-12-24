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

## Run the web demo locally

```bash
npm ci
npm run build:packages
npx tsx demo/refund/server.ts
```

Open `http://localhost:3000`, press **Run the refund flow**. `POST /api/run` on Vercel and `POST /run` locally run the same flow (`demo/refund/server.ts`, `demo/refund/api/run.ts`).

## Deploy to Vercel (owner runs these)

The demo lives in `demo/refund/` with its own `vercel.json`. Do not deploy from the repository root: the root `vercel.json` deploys the Parmana API.

```bash
npm i -g vercel
cd demo/refund
vercel login
vercel link
vercel deploy
vercel deploy --prod
```

`vercel link` asks for a new project name. Use a name that is not the API's project. Then send the production URL, and it will be linked here. Note: the Vercel deploy has not been run from this sandbox, so the first deploy may need a config adjustment.

## Publishing a live demo (open items)

1. Choose a hosting target. This is an owner decision.
2. Publish the refund example behind a public URL.
3. Add the URL to this file and to the AC-15 row in `docs/ACCEPTANCE_CRITERIA.md`.
4. Confirm the published demo matches the local example by calling `POST /api/run` and checking `passed: true`.
