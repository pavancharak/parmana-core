# G-5 runbook: one live refund through Parmana (AC-20)

Every step says when to run it, why it exists, and how to run it. The plan and the evidence record are in [G5_VALIDATION_PLAN.md](G5_VALIDATION_PLAN.md). The partner script is `scripts/g5/partner-refund.ts`. Step 2 is documented in full in [G5_STEP2_DEFAULT_MODE.md](G5_STEP2_DEFAULT_MODE.md).

## What G-5 is for

Show, with a real payment and real money, that one refund can go through Parmana's authorization end to end, and that someone other than the system that made the decision can verify it afterwards.

G-5 passes when:

1. A real refund request from a real partner is decided by Parmana.
2. The partner acts only on an approved decision.
3. The outcome is recorded in Parmana.
4. The decision can be checked offline with the published public key, and the outcome matches what happened in Razorpay.

A simulated refund (the public demo) does not count. It moves no money.

## Why the run is shaped this way

- **Small, real amount.** INR 1000 or less, within the partner limit.
- **Check before money moves.** The partner verifies the decision's signature, audience, expiry and limit before refunding. A failed check means no refund.
- **Two-stage script.** The default run asks for and checks a decision, and moves no money. Only `--refund` makes the Razorpay call. The first stage can be repeated safely.
- **Outcome reported after the refund.** Parmana records what actually happened, including refusals and unresolved outcomes.
- **Keys from the environment.** Keys never appear in a command line or in chat.

## Known limits

The owner runs the refund and reviews the evidence. The review is recorded as not independent in the plan. G-5 is met only when the evidence record is complete and that decision is on record.

## Before you start (applies to every step)

- A captured Razorpay payment (`pay_...`) of INR 1000 or less, in live mode, for the run.
- Your Parmana partner key, in your environment.
- The audience from your partner registration.
- A live Razorpay key pair (`rzp_live_...`), needed only for Step 3.
- `main` checked out and up to date.

---

## Step 0: get the current code

**When:** before every run, including a repeat of Step 2.

**Why:** the script and the key location must match what is merged on `main`. An older checkout can point at the wrong key endpoint.

**How:**

```powershell
cd D:\last\parmana-core
git fetch origin
git checkout main
git pull
```

---

## Step 1: check the live public key

**When:** before Step 2, and again if Step 2 reports a key problem.

**Why:** the script verifies decisions with the key published at `/.well-known/jwks.json`. If that key is missing, the script refuses to refund, so checking it first saves a failed run. The live API has no `default` key, so do not use `/keys/default`.

**How:**

```powershell
Invoke-RestMethod https://parmana-api-real.vercel.app/.well-known/jwks.json | ConvertTo-Json -Depth 5
```

**Expected:** a `keys` entry with `keyId` `alias/parmana-prod` and `algorithm` `ed25519`. If it's missing, stop and tell the owner.

---

## Step 2: default mode (check only, no money moves)

**When:** before every live refund. A pass is the condition for Step 3.

**Why:** it is the first real contact with the live API. It runs the decision request, the signature check, and the limit check, and it moves no money, so a failure costs nothing.

**How:** see [G5_STEP2_DEFAULT_MODE.md](G5_STEP2_DEFAULT_MODE.md) for the full commands, the expected output, and what to record. In short:

```powershell
$env:PARMANA_BASE_URL = "https://parmana-api-real.vercel.app"
$env:PARMANA_PARTNER_KEY = Read-Host "Partner key" -AsSecureString | ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
$env:RAZORPAY_PAYMENT_ID = Read-Host "Razorpay payment id (pay_...)"
$env:ORDER_ID = Read-Host "Order id for this run"
$env:AMOUNT_INR = Read-Host "Amount in whole rupees (max 1000)"
$env:PARMANA_AUDIENCE = Read-Host "Audience from the partner registration"
npx tsx scripts/g5/partner-refund.ts
```

**Expected:** `HTTP 201`, `outcome: approved`, every check `true`, then `Stopping before the refund`.

---

## Step 3: live refund (moves real money)

**When:** only after Step 2 passes, and only when the owner has decided to make the refund in this run.

**Why:** this is the refund itself, in Razorpay live mode. It is the only step that moves money. The script asks Parmana for a fresh decision, checks it, refunds, and reports the outcome in one run, so the decision is never older than the refund.

**How:**

```powershell
$env:RAZORPAY_KEY_ID = Read-Host "Razorpay live key id (rzp_live_...)"
$env:RAZORPAY_KEY_SECRET = Read-Host "Razorpay live key secret" -AsSecureString | ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
npx tsx scripts/g5/partner-refund.ts --refund
```

The script refuses any Razorpay key that isn't live (`rzp_live_`).

**Do not run it twice for the same payment.** Razorpay does not deduplicate refunds made this way. Check the dashboard first (Step 4) if a run was interrupted.

**Expected:** `Razorpay HTTP 200` (or 2xx) with a `rfnd_...` refund ID, then `HTTP 201` from the outcome report, then the evidence block.

---

## Step 4: check the business system

**When:** immediately after Step 3, and before you fill in the evidence record.

**Why:** the G-5 exit criteria require the outcome to match what happened in the partner's own system, not only in Parmana.

**How:** in the Razorpay live dashboard, find the payment and confirm the refund `rfnd_...` is listed with the amount. Note the date and time you checked.

---

## Step 5: fill in the evidence record

**When:** after Step 4 is confirmed.

**Why:** G-5 is met only with the evidence on record. The record is what the reviewer checks.

**How:** copy the evidence block printed at the end of Step 3 into the record in [G5_VALIDATION_PLAN.md](G5_VALIDATION_PLAN.md):

- Parmana decision ID
- Parmana outcome ID
- Razorpay payment ID and refund ID
- Offline verification result (pass or fail)
- Verification date

Do not include keys or secrets.

---

## If something goes wrong

| What happened                       | What to do                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| Decision refused (not `approved`)   | No refund. Record the outcome and reason. G-5 stays Not met until a run completes.        |
| An offline check is `false`         | Do not refund. Record the failed check and the output.                                    |
| `No matching public key`            | Do not refund. Send the JWKS output to the owner.                                         |
| Razorpay refund fails               | Parmana is not told. Check the dashboard before running again.                            |
| Outcome report fails after a refund | Do not run again. Record the refund ID and the Parmana error, and send both to the owner. |
