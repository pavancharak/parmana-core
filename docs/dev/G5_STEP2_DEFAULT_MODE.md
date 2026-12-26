# G-5 Step 2: default mode (check only, no money moves)

Part of the [G-5 runbook](G5_RUNBOOK.md). This step is the first real contact with the live Parmana API. It asks for a decision and checks it. It does not refund.

## When to run it

- Before any live refund, every time. A passing Step 2 is the condition for running Step 3 (`--refund`).
- Again on a later day, if the live setup may have changed (key, audience, partner registration).
- Never as a substitute for Step 3. It proves the decision path works, not that a refund happened.

## Why it is a separate step

- It moves no money, so a failure here costs nothing.
- It exercises the same code path as the live run: the decision request, the signature check against the published key, and the limit check.
- A failed check here stops the run before a refund, which is the point of the offline check.

## What it checks

1. **Decision:** Parmana approves the refund request, `HTTP 201` and `outcome: approved`.
2. **Signature:** the decision is signed by the key published at `/.well-known/jwks.json` (`alias/parmana-prod`, Ed25519).
3. **Audience:** the decision is issued for your partner's audience (`PARMANA_AUDIENCE`).
4. **Expiry:** the decision has not expired.
5. **Limit:** the amount is within the partner's limit.
6. **Payment:** the decision is for the Razorpay payment ID you gave.

## Before you start

- A captured Razorpay payment (`pay_...`) of INR 1000 or less.
- Your partner key, from your environment, not from chat.
- The audience from your partner registration.
- `main` checked out and up to date.

## How to run it

Run these in PowerShell from `D:\last\parmana-core`. You are prompted for each value, so nothing is written to disk.

```powershell
git checkout main
git pull
$env:PARMANA_BASE_URL = "https://parmana-api-real.vercel.app"
$env:PARMANA_PARTNER_KEY = Read-Host "Partner key" -AsSecureString | ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
$env:RAZORPAY_PAYMENT_ID = Read-Host "Razorpay payment id (pay_...)"
$env:ORDER_ID = Read-Host "Order id for this run"
$env:AMOUNT_INR = Read-Host "Amount in whole rupees (max 1000)"
$env:PARMANA_AUDIENCE = Read-Host "Audience from the partner registration"
npx tsx scripts/g5/partner-refund.ts
```

Use a new order ID for each run. Reusing one may be refused.

## How to read the result

A pass looks like this:

- `HTTP 201` and `outcome: approved`
- `signature`, `audience`, `notExpired`, `withinLimit` and `paymentMatches` are all `true`
- `All checks pass.`

It then stops and says `Stopping before the refund`. That is correct for this step.

## When it does not pass

- **Decision refused** (not `approved`): no refund is made. Record the decision's outcome and reason. Do not run Step 3.
- **A check is `false`**: do not refund. Record which check failed and the output.
- **`No matching public key`**: the live key has changed or is missing. Do not refund. Send the JWKS output to the owner.
- **Network or HTTP error**: nothing has been refunded. Record the error and retry later.

## What to record

- The date and time of the run
- The decision ID and the outcome shown
- Each check's result
- The order ID used

Do not record the partner key, the Razorpay secret, or any other secret.

## Next

If Step 2 passes, the run is ready for Step 3 of the [G-5 runbook](G5_RUNBOOK.md). That is the live refund, and it needs an explicit decision by the owner.
