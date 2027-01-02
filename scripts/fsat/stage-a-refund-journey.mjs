#!/usr/bin/env node
// Parmana Stage A journey, direct path: one refund through core's release adapter,
// the executor as a separate process, and a fake Razorpay. This path starts at the
// adapter, not at the runtime's policy decision. The runtime path is in
// stage-a-runtime-journey.mjs.
//
// What is real: core's GatewayExternalAdapter signs each release and runs its own
// URL and address checks; the executor is the built service with its release
// verification, release ledger and Razorpay refund connector.
//
// What is replaced, and only this (see lib/executor-rig.mjs for the rest):
//   - The last network hop. The adapter's transport connects to a local TLS front end,
//     not to the public address it resolved. The lookup returns a public address, so
//     the adapter's own checks still run.
//   - The Razorpay host, at a fetch shim in the executor process. Every other host is blocked.
//
// Usage: node scripts/fsat/stage-a-refund-journey.mjs
// Environment:
//   FSAT_EXECUTOR_DIR    default: /home/user/parmana-executor (must be built)
//   FSAT_JOURNEY_REPORT  path for the JSON result. Default: fsat-journey.json

import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { startRig, sendToRig, AUDIENCE } from "./lib/executor-rig.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const coreDir = resolve(here, "..", "..");
const executorDir =
  process.env.FSAT_EXECUTOR_DIR ?? "/home/user/parmana-executor";
const reportPath = process.env.FSAT_JOURNEY_REPORT ?? "fsat-journey.json";

const WRONG_AUDIENCE = "https://other-parmana.example.test/execute";
const PUBLIC_ADDRESS = "93.184.216.34";
const CAPABILITY = "payments:refund";
const TARGET = "pay_TestPayment01";
const AMOUNT = 3000;

// Keys for this run: core signs with the private key, the executor pins the public key.
const keyDir = mkdtempSync(join(tmpdir(), "fsat-keys-"));
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const publicPem = publicKey.export({ type: "spki", format: "pem" });
writeFileSync(
  join(keyDir, "default.private.pem"),
  privateKey.export({ type: "pkcs8", format: "pem" }),
);
writeFileSync(join(keyDir, "default.public.pem"), publicPem);
process.env.PARMANA_KEY_DIR = keyDir;

const rig = await startRig({ executorDir, keyDir, publicKeyPem: publicPem });

// Core's real release adapter. Its transport is the one seam: it sends the body to the rig,
// and it can change the body in transit for the tamper scenarios.
const { GatewayExternalAdapter } = await import("@parmana/execution-gateway");

const sent = [];
let lastAnswer = null;
function transportWith(tamper) {
  return async ({ body, timeoutMs }) => {
    const text = tamper ? tamper(body) : body;
    sent.push(body);
    lastAnswer = await sendToRig(rig, text, timeoutMs);
    return lastAnswer;
  };
}

function adapter({ endpointUrl = AUDIENCE, tamper, now } = {}) {
  return new GatewayExternalAdapter({
    target: {
      capability: CAPABILITY,
      endpointUrl,
      allowedParameters: ["amount"],
      timeoutMs: 10000,
    },
    lookup: async () => [{ address: PUBLIC_ADDRESS, family: 4 }],
    transport: transportWith(tamper),
    ...(now ? { now } : {}),
  });
}

function request(btx, amount = AMOUNT) {
  return {
    capability: CAPABILITY,
    businessTransactionId: btx,
    action: CAPABILITY,
    target: TARGET,
    parameters: { amount },
  };
}

function context(btx) {
  return {
    credential: { providerId: "fsat", credentialId: "none", value: null },
    timeoutMs: 10000,
    requestedAt: new Date(),
    release: {
      authorizationId: `authz-${btx}`,
      policy: { name: "policy-refund", version: "1.0.0" },
      approvals: [],
      conditions: [],
    },
  };
}

async function attempt(name, { btx, endpointUrl, tamper, now, replayBody }) {
  const before = rig.refunds.length;
  const outcome = { name, refundsBefore: before };
  lastAnswer = null;
  try {
    if (replayBody !== undefined) {
      const answer = await sendToRig(rig, replayBody);
      outcome.httpStatus = answer.status;
      outcome.refused = answer.status !== 200;
    } else {
      const response = await adapter({ endpointUrl, tamper, now }).execute(
        request(btx),
        context(btx),
      );
      outcome.refused = false;
      outcome.success = response.success;
    }
  } catch (error) {
    outcome.refused = true;
    outcome.reason = String(error.message ?? error).slice(0, 200);
  }
  outcome.executorAnswer = lastAnswer
    ? { status: lastAnswer.status, body: lastAnswer.body.slice(0, 300) }
    : null;
  outcome.refundsAfter = rig.refunds.length;
  outcome.refundsCreated = rig.refunds.length - before;
  return outcome;
}

const results = {};
results["01"] = await attempt("valid", { btx: "txn-fsat-01" });
const validBody = sent[sent.length - 1];
results["05"] = await attempt("replay", { replayBody: validBody });
results["03"] = await attempt("changed", {
  btx: "txn-fsat-03",
  tamper: (body) => {
    const parsed = JSON.parse(body);
    parsed.release.parameters.amount = 9000;
    return JSON.stringify(parsed);
  },
});
results["08"] = await attempt("bad-signature", {
  btx: "txn-fsat-08",
  tamper: (body) => {
    const parsed = JSON.parse(body);
    const v = parsed.signature.value;
    parsed.signature.value = (v[0] === "A" ? "B" : "A") + v.slice(1);
    return JSON.stringify(parsed);
  },
});
results["06"] = await attempt("expired", {
  btx: "txn-fsat-06",
  now: () => new Date(Date.now() - 2 * 3600 * 1000),
});
results["09"] = await attempt("wrong-audience", {
  btx: "txn-fsat-09",
  endpointUrl: WRONG_AUDIENCE,
});

const report = {
  generatedAt: new Date().toISOString(),
  coreDir,
  executorDir,
  fingerprint: rig.fingerprint,
  results,
  finalRefunds: rig.refunds,
};
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
await rig.stop();
console.log(
  JSON.stringify(
    { results, refundsCount: report.finalRefunds.length },
    null,
    2,
  ),
);
