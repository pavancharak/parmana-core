# G-5 runbook: one live refund through Parmana (AC-20)

This runbook explains what the G-5 run is for, why it is shaped this way, and the commands to run it. The plan and the evidence record live in [G5_VALIDATION_PLAN.md](G5_VALIDATION_PLAN.md). The partner script is `scripts/g5/partner-refund.ts`.

## What we are trying to achieve

Show, with a real payment and real money, that one refund can go through Parmana's authorization end to end and be verified afterwards by someone other than the system that made the decision.

G-5 passes when:

1. A real refund request from a real partner is decided by Parmana.
2. The partner acts only on an approved decision.
3. The outcome is recorded in Parmana.
4. The decision can be checked offline with the published public key, and the outcome matches what happened in Razorpay.

A simulated refund (the public demo) does not count. It moves no money.

## Why it is shaped this way

- **Real money, small amount.** A refund of INR 1000 or less is within the partner limit and limits exposure if something goes wrong.
- **Offline check before refunding.** The partner checks the decision's signature, audience, expiry and limit before moving money. A decision that fails a check means no refund.
- **Default mode moves no money.** The script's default run asks for a decision and checks it. Only `--refund` makes the Razorpay call. That lets the first run be repeated safely.
- **Outcome reported after the refund.** Parmana records what actually happened, including refusals and unresolved outcomes.
- **Keys from the environment.** Keys never go in a command line or in chat, so they don't end up in shell history or logs.

## Known limits

The owner runs the refund and reviews the evidence. The review is recorded as not independent (see the plan). G-5 is met only when the evidence record is complete and that decision is on record.

## Before you start

- A captured Razorpay payment (`pay_...`) of INR 1000 or less, in live mode.
- Your Parmana partner key.
- The audience value from your partner registration (`PARMANA_AUDIENCE`).
- A live Razorpay key pair (`rzp_live_...`).
- `main` checked out and up to date.

## Step 0: get the current code

```powershell
cd D:\last\parmana-core
git fetch origin
git checkout main
git pull
```

## Step 1: check the live API's public key

This checks that the key the script reads is published, before any partner call.

```powershell
Invoke-RestMethod https://parmana-api-real.vercel.app/.well-known/jwks.json | ConvertTo-Json -Depth 5
```

Expected: a `keys` entry with `keyId` `alias/parmana-prod` and `algorithm` `ed25519`. If it's missing, stop and tell the owner. The script refuses to refund without a matching key.

## Step 2: default mode (steps 1 and 2 only, no money moves)

Enter the values at the prompts. Nothing is written to disk.

```powershell
$env:PARMANA_BASE_URL = "https://parmana-api-real.vercel.app"
$env:PARMANA_PARTNER_KEY = Read-Host "Partner key" -AsSecureString | ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
$env:RAZORPAY_PAYMENT_ID = Read-Host "Razorpay payment id (pay_...)"
$env:ORDER_ID = Read-Host "Order id for this run"
$env:AMOUNT_INR = Read-Host "Amount in whole rupees (max 1000)"
$env:PARMANA_AUDIENCE = Read-Host "Audience from the partner registration"
npx tsx scripts/g5/partner-refund.ts
```

What to look for:

- `HTTP 201` and `outcome: approved` in the decision.
- `signature: true`, `audience: true`, `notExpired: true`, `withinLimit: true`, `paymentMatches: true`.
- `All checks pass.`

If the decision is refused, the script stops and says no refund is made. Record that as the result. If a check fails, the script stops and says do not refund. Record the failure as it is.

## Step 3: live run (steps 3 and 4, moves real money)

Run this only after step 2 passes, and only once you have decided to make the refund. The script refuses any Razorpay key that isn't live.

```powershell
$env:RAZORPAY_KEY_ID = Read-Host "Razorpay live key id (rzp_live_...)"
$env:RAZORPAY_KEY_SECRET = Read-Host "Razorpay live key secret" -AsSecureString | ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
npx tsx scripts/g5/partner-refund.ts --refund
```

The script asks Parmana for a new decision, checks it, refunds through Razorpay, and reports the outcome (step 4). Do not run it twice for the same payment. Razorpay does not deduplicate refunds made this way.

## Step 4: check the business system

Open the Razorpay dashboard, find the payment and confirm the refund (`rfnd_...`) is there. Note the date.

## Step 5: fill in the evidence record

Copy the printed evidence block into the record in [G5_VALIDATION_PLAN.md](G5_VALIDATION_PLAN.md):

- Parmana decision ID
- Parmana outcome ID
- Razorpay payment ID and refund ID
- Offline verification result
- Date

Do not include keys or secrets in the record.

## If something goes wrong

- **Decision refused:** no refund. Record the refusal. G-5 stays Not met until a run completes.
- **Offline check fails:** do not refund. Record the failed check.
- **Razorpay refund fails:** Parmana is not told. Check the dashboard before running again.
- **Outcome report fails after a refund:** do not run again. Record the refund ID and the Parmana error, and send both to the owner.
