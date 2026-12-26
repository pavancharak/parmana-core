/**
 * G-5 partner script (AC-20): one live Razorpay refund through Parmana, steps 1 to 4.
 *
 *   1. Ask Parmana for a decision on the refund (POST /v1/inbound/decisions).
 *   2. Check the decision offline with the published public key (/.well-known/jwks.json):
 *      signature, audience, expiry, limit. Stop if any check fails.
 *   3. Refund through Razorpay, live mode. Only with --refund.
 *   4. Report the outcome to Parmana (POST /v1/inbound/outcomes). Only with --refund.
 *
 * Without --refund the script runs steps 1 and 2 only. It moves no money.
 *
 * Run it yourself. Keys are read from environment variables, never from arguments or chat:
 *   PARMANA_BASE_URL        the live Parmana API, e.g. https://parmana-api-real.vercel.app
 *   PARMANA_PARTNER_KEY     this partner's caller key (sent as a Bearer token)
 *   RAZORPAY_KEY_ID         a live key id, rzp_live_...
 *   RAZORPAY_KEY_SECRET     the matching live secret
 *   RAZORPAY_PAYMENT_ID     the captured payment to refund, pay_...
 *   ORDER_ID                your order id for this refund (unique per run)
 *   AMOUNT_INR              the refund amount in whole rupees, at most the partner limit
 *   PARMANA_AUDIENCE        optional; the audience your partner registration uses
 *
 * Usage:
 *   npx tsx scripts/g5/partner-refund.ts            # steps 1 and 2 only
 *   npx tsx scripts/g5/partner-refund.ts --refund   # steps 1 to 4, moves real money
 */
import { createPublicKey, verify } from "node:crypto";

import { canonicalDecisionBytes } from "../../packages/api/src/routes/inbound-decisions.js";

// The audience this partner's decisions are issued for. Set PARMANA_AUDIENCE to the value the
// live partner registration uses; the default matches the local example only.
const AUDIENCE = process.env.PARMANA_AUDIENCE?.trim() || "refunds.example";

interface IssuedDecision {
  readonly decisionId: string;
  readonly outcome: string;
  readonly partnerId: string;
  readonly audience: string;
  readonly subjectId: string;
  readonly limitInr: number;
  readonly expiresAt: string;
  readonly signature: string;
  readonly [field: string]: unknown;
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} is not set. Set it in your shell; do not paste it in chat.`,
    );
  }
  return value;
}

function say(label: string, value: unknown): void {
  console.log(
    `${label}: ${typeof value === "string" ? value : JSON.stringify(value)}`,
  );
}

async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  try {
    return {
      status: response.status,
      body: JSON.parse(text) as Record<string, unknown>,
    };
  } catch {
    return { status: response.status, body: { raw: text } };
  }
}

async function main(): Promise<void> {
  const refund = process.argv.includes("--refund");

  const base = requireEnv("PARMANA_BASE_URL").replace(/\/+$/, "");
  const partnerKey = requireEnv("PARMANA_PARTNER_KEY");
  const paymentId = requireEnv("RAZORPAY_PAYMENT_ID");
  const orderId = requireEnv("ORDER_ID");
  const amountInr = Number(requireEnv("AMOUNT_INR"));

  if (!Number.isInteger(amountInr) || amountInr < 1) {
    throw new Error("AMOUNT_INR must be a whole number of rupees, at least 1.");
  }

  const keyId = refund ? requireEnv("RAZORPAY_KEY_ID") : undefined;
  const keySecret = refund ? requireEnv("RAZORPAY_KEY_SECRET") : undefined;
  if (refund && !keyId!.startsWith("rzp_live_")) {
    throw new Error(
      "RAZORPAY_KEY_ID must be a live key (rzp_live_...). G-5 needs a live refund.",
    );
  }

  say(
    "Mode",
    refund
      ? "LIVE: steps 1 to 4, moves real money"
      : "check only: steps 1 and 2",
  );
  say("Payment", paymentId);
  say("Order", orderId);
  say("Amount INR", amountInr);

  // Step 1: ask Parmana for a decision.
  console.log("\nStep 1: ask Parmana for a decision");
  const asked = await postJson(
    `${base}/v1/inbound/decisions`,
    { subjectId: paymentId, amountInr, audience: AUDIENCE },
    { Authorization: `Bearer ${partnerKey}` },
  );
  say("HTTP", asked.status);
  say("Decision", asked.body);

  const decision = asked.body as unknown as IssuedDecision;
  if (asked.status !== 201 || decision.outcome !== "approved") {
    console.log("\nParmana did not approve the refund. No refund is made.");
    console.log(
      `Record this result in the G-5 evidence record: outcome ${String(decision.outcome)}.`,
    );
    return;
  }

  // Step 2: check the decision offline with the published public key.
  console.log("\nStep 2: check the decision offline");
  // The live API publishes its keys at /.well-known/jwks.json (the key id is
  // alias/parmana-prod; there is no "default" key on the live deployment). Use the key
  // named by the decision when it names one, otherwise the only published key.
  const jwksResponse = await fetch(`${base}/.well-known/jwks.json`);
  const jwks = (await jwksResponse.json()) as {
    keys?: { keyId: string; algorithm: string; pem?: string }[];
  };
  const decisionKeyId = (decision as { keyId?: string }).keyId;
  const keyBody = decisionKeyId
    ? jwks.keys?.find((key) => key.keyId === decisionKeyId)
    : jwks.keys?.length === 1
      ? jwks.keys[0]
      : undefined;
  if (!keyBody?.pem) {
    throw new Error(
      "No matching public key in /.well-known/jwks.json. Do not refund. Send the JWKS output to the owner.",
    );
  }
  if (keyBody.algorithm.toLowerCase() !== "ed25519") {
    throw new Error(
      `Unexpected key algorithm ${keyBody.algorithm}; this check supports Ed25519 only.`,
    );
  }
  say("Key used", keyBody.keyId);

  const { signature, ...fields } = decision;
  const signatureValid = verify(
    null,
    canonicalDecisionBytes(fields as never),
    createPublicKey({ key: keyBody.pem, format: "pem" }),
    Buffer.from(signature, "base64"),
  );
  const checks = {
    signature: signatureValid,
    audience: decision.audience === AUDIENCE,
    notExpired: new Date(decision.expiresAt).getTime() > Date.now(),
    withinLimit: amountInr <= decision.limitInr,
    paymentMatches: decision.subjectId === paymentId,
  };
  say("Offline checks", checks);

  if (!Object.values(checks).every(Boolean)) {
    throw new Error(
      "A decision check failed. Do not refund. Record the failure as it is.",
    );
  }
  console.log("All checks pass.");

  if (!refund) {
    console.log(
      "\nStopping before the refund. Run again with --refund to make the live refund and report it.",
    );
    return;
  }

  // Step 3: refund through Razorpay, live mode. Amount is in paise.
  console.log("\nStep 3: refund through Razorpay (live)");
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const razorpay = await fetch(
    `https://api.razorpay.com/v1/payments/${paymentId}/refund`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${auth}`,
      },
      body: JSON.stringify({ amount: amountInr * 100 }),
    },
  );
  const refundBody = (await razorpay.json()) as {
    id?: string;
    status?: string;
    error?: unknown;
  };
  say("Razorpay HTTP", razorpay.status);
  say("Razorpay refund", refundBody);
  if (razorpay.status >= 300 || !refundBody.id) {
    throw new Error(
      "Razorpay did not create the refund. Parmana is not told. Check the dashboard before running again.",
    );
  }

  // Step 4: report the outcome to Parmana.
  console.log("\nStep 4: report the outcome to Parmana");
  const reported = await postJson(
    `${base}/v1/inbound/outcomes`,
    {
      decisionId: decision.decisionId,
      orderId,
      subjectId: paymentId,
      amountInr,
      status: "completed",
      completionId: refundBody.id,
    },
    { Authorization: `Bearer ${partnerKey}` },
  );
  say("HTTP", reported.status);
  say("Outcome", reported.body);

  console.log("\nEvidence to record in docs/dev/G5_VALIDATION_PLAN.md:");
  console.log(`Parmana decision ID: ${decision.decisionId}`);
  console.log(
    `Parmana outcome ID: ${String(reported.body.outcomeId ?? reported.body.id ?? "see output above")}`,
  );
  console.log(`Razorpay payment ID: ${paymentId}`);
  console.log(`Razorpay refund ID: ${refundBody.id}`);
  console.log(`Offline verification: pass (all checks above)`);
  console.log(`Verification date: ${new Date().toISOString().slice(0, 10)}`);
}

main().catch((error: unknown) => {
  console.error(
    `\nFailed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
