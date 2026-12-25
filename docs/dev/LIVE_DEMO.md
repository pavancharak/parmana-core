# Refund demo: how to reproduce it (AC-15)

AC-15 asks for a published live integration demo that is linked from this repository and reproducible from a clean checkout.

## Status

- **Published live:** https://parmana-refund-demo.vercel.app (deployed 2026-12-25 to a Vercel project separate from the API).
- **Checked:** the owner deploy completed. The URL was not reachable from the build sandbox, so the live page and endpoint still need a browser check.
- **Reproducible locally:** yes. See the steps below.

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
npx tsx demo/refund/dev-server.ts
```

Open `http://localhost:3000`, press **Run the refund flow**. `POST /api/run` on Vercel and `POST /api/run` locally runs the same flow (`demo/refund/dev-server.ts`, `demo/refund/api/run.ts`).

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

## Using the live demo

Open https://parmana-refund-demo.vercel.app.

1. Payment ID: the payment to refund, for example `pay_7001`. Letters, digits, `_` and `-` are allowed, up to 41 characters.
2. Refund amount: a whole number of rupees from 1 to 100000.
3. Press **Run the refund**, or use a preset: INR 800 (within the limit), or INR 1500 (above it).

Each run shows:

- **Partner asks Parmana:** Parmana's decision, its approved limit and its signature reference.
- **Partner checks the decision:** six checks, each green or red: approved, signature valid, audience, not expired, within limit, same payment.
- **Partner refunds (simulated):** a reference only. No money moves.
- **Partner reports to Parmana:** whether Parmana recorded the outcome.
- **Same report again:** Parmana refuses the duplicate.

The result line says either "Completed" (approved and recorded, duplicate refused), or "Parmana refused this refund, as designed" for an amount above the limit. "Technical details" shows the raw JSON.

The partner's approved limit is INR 1000. Amounts above it are refused by design.

## API

`POST /api/run` runs one flow. Send JSON:

```json
{ "amountInr": 800, "paymentId": "pay_7001" }
```

| Status | Meaning                                                                                                                                                     |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200    | Run finished. Body: `outcome` (`completed` or `refused_by_parmana`), `passed` (true when Parmana behaved as designed), `steps` (each step with its detail). |
| 400    | Input invalid. Body: `error` naming the problem.                                                                                                            |
| 405    | Not a POST.                                                                                                                                                 |
| 500    | The run failed on the server.                                                                                                                               |

Example:

```bash
curl -X POST https://parmana-refund-demo.vercel.app/api/run \
  -H "content-type: application/json" \
  -d '{"amountInr":800,"paymentId":"pay_7001"}'
```

## What the demo does not do

- No money moves. The refund step is simulated.
- Each run starts a fresh in-memory Parmana server and closes it afterwards. Nothing is stored between runs.
- The partner's limit is fixed at INR 1000.
- It is a demonstration of the flow, not a production partner integration.

## Deploy notes

- Vercel project: `parmana-refund-demo`, under the `pavan-dev-singh-charaks-projects` team.
- Root folder: `demo/refund`. The API's root `vercel.json` is separate.
- Git is connected to `pavancharak/parmana-core`, so every push rebuilds this project. To stop that, turn off the Git connection in the Vercel project settings.
- Redeploy: run `vercel deploy --prod` from `demo\refund`.

## Publishing history (completed)

1. Choose a hosting target. This is an owner decision.
2. Publish the refund example behind a public URL.
3. Add the URL to this file and to the AC-15 row in `docs/ACCEPTANCE_CRITERIA.md`.
4. Confirm the published demo matches the local example by calling `POST /api/run` and checking `passed: true`.
