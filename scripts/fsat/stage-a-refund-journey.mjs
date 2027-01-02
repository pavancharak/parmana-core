#!/usr/bin/env node
// Parmana Stage A journey: one refund through parmana-core's release path, a
// parmana-executor running as a separate process, and a fake Razorpay.
//
// What is real: core's GatewayExternalAdapter signs each release and runs its own
// URL and address checks; the executor is the built service (dist/main.js) with
// its release verification, release ledger and Razorpay refund connector.
//
// What is replaced, and only this:
//   - The last network hop. The adapter's transport connects to a local TLS front
//     end in front of the executor, instead of the public address it resolved.
//     The lookup returns a public address, so the adapter's checks still run.
//   - The Razorpay host. A fetch shim in the executor process sends api.razorpay.com
//     to a local fake, and blocks every other host. The connector code is unchanged.
//   - Keys and the TLS certificate are created for this run only.
//
// Usage: node scripts/fsat/stage-a-refund-journey.mjs
// Environment:
//   FSAT_EXECUTOR_DIR  default: /home/user/parmana-executor (must be built: npm run build)
//   FSAT_JOURNEY_REPORT  path for the JSON result. Default: fsat-journey.json

import { spawn, spawnSync } from "node:child_process";
import {
  createServer as createHttpsServer,
  request as httpsRequest,
} from "node:https";
import { request as httpRequest } from "node:http";
import { generateKeyPairSync, createPublicKey, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL, URL } from "node:url";
import { Buffer } from "node:buffer";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";

const here = dirname(fileURLToPath(import.meta.url));
const coreDir = resolve(here, "..", "..");
const executorDir =
  process.env.FSAT_EXECUTOR_DIR ?? "/home/user/parmana-executor";
const reportPath = process.env.FSAT_JOURNEY_REPORT ?? "fsat-journey.json";

const EXECUTOR_HOST = "parmana-exec.example.test";
const AUDIENCE = `https://${EXECUTOR_HOST}/execute`;
const WRONG_AUDIENCE = "https://other-parmana.example.test/execute";
const PUBLIC_ADDRESS = "93.184.216.34"; // a public address, for the adapter's address check
const CAPABILITY = "payments:refund";
const TARGET = "pay_TestPayment01";
const AMOUNT = 3000;

const work = mkdtempSync(join(tmpdir(), "fsat-journey-"));
const keyDir = join(work, "keys");
mkdirSync(keyDir);

function freePort() {
  return new Promise((done, fail) => {
    const s = createServer();
    s.unref();
    s.on("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });
}

// 1. Keys for this run. Core signs with the private key; the executor pins the public key.
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
writeFileSync(
  join(keyDir, "default.private.pem"),
  privateKey.export({ type: "pkcs8", format: "pem" }),
);
writeFileSync(
  join(keyDir, "default.public.pem"),
  publicKey.export({ type: "spki", format: "pem" }),
);
process.env.PARMANA_KEY_DIR = keyDir;

// 2. A self-signed certificate for this run, valid for the names used below.
const certPath = join(work, "cert.pem");
const keyPath = join(work, "key.pem");
const openssl = spawnSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-keyout",
    keyPath,
    "-out",
    certPath,
    "-subj",
    "/CN=localhost",
    "-addext",
    `subjectAltName=DNS:localhost,DNS:${EXECUTOR_HOST},IP:127.0.0.1`,
  ],
  { encoding: "utf8" },
);
if (openssl.status !== 0) throw new Error(`openssl failed: ${openssl.stderr}`);
const cert = readFileSync(certPath);
const key = readFileSync(keyPath);

// 3. The fake Razorpay: lists and creates refunds for one payment, as the real API does.
const refunds = [];
let creates = 0;
const fakeRazorpay = createHttpsServer({ cert, key }, (req, res) => {
  const url = new URL(req.url, "https://localhost");
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (
      req.method === "GET" &&
      url.pathname === `/v1/payments/${TARGET}/refunds`
    ) {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ entity: "collection", items: refunds }));
    }
    if (
      req.method === "POST" &&
      url.pathname === `/v1/payments/${TARGET}/refund`
    ) {
      creates += 1;
      const parsed = JSON.parse(body);
      const refund = {
        id: `rfnd_${creates}`,
        amount: parsed.amount,
        status: "processed",
        payment_id: TARGET,
        receipt: parsed.receipt ?? null,
      };
      refunds.push(refund);
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(refund));
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  });
});
await new Promise((done) => fakeRazorpay.listen(0, "127.0.0.1", done));
const razorpayPort = fakeRazorpay.address().port;

// 4. A fetch shim for the executor process. It sends api.razorpay.com to the fake and
// blocks every other host, so nothing leaves this machine.
const shimPath = join(work, "shim.mjs");
writeFileSync(
  shimPath,
  `
const real = globalThis.fetch;
const local = new URL(process.env.FSAT_RAZORPAY_LOCAL);
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.hostname !== "api.razorpay.com") {
    throw new Error("FSAT journey: blocked outbound request to " + url.hostname);
  }
  url.protocol = local.protocol;
  url.host = local.host;
  return real(url.href, init);
};
`,
);

// 5. The executor, as a separate process. Its public key is pinned by fingerprint.
const executorDist = join(executorDir, "dist");
const { fingerprintOf } = await import(
  pathToFileURL(join(executorDist, "fingerprint.js")).href
);
const fingerprint = fingerprintOf(
  createPublicKey(publicKey.export({ type: "spki", format: "pem" })),
);
const executorPort = await freePort();
const proxyPort = await freePort();
const bearer = randomBytes(24).toString("hex");

const executor = spawn(process.execPath, [join(executorDist, "main.js")], {
  cwd: executorDir,
  env: {
    PATH: process.env.PATH,
    PARMANA_SERVICE_BEARER_TOKEN: bearer,
    PARMANA_PUBLIC_KEY_FILE: join(keyDir, "default.public.pem"),
    PARMANA_CONNECTOR_MANIFEST: join(executorDir, "manifests", "razorpay.json"),
    PARMANA_SERVICE_PORT: String(executorPort),
    PARMANA_SERVICE_HOST: "127.0.0.1",
    PARMANA_NONCE_STORE: "memory",
    PARMANA_ALLOW_MEMORY_LEDGER: "true",
    PARMANA_RELEASE_AUDIENCE: AUDIENCE,
    PARMANA_EXPECTED_KEY_FINGERPRINT: fingerprint,
    RAZORPAY_AUTHORIZATION: "rzp_test_abc123:secretvalue",
    FSAT_RAZORPAY_LOCAL: `https://localhost:${razorpayPort}`,
    NODE_OPTIONS: `--import ${pathToFileURL(shimPath).href}`,
    NODE_EXTRA_CA_CERTS: certPath,
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let executorLog = "";
executor.stdout.on("data", (c) => (executorLog += c));
executor.stderr.on("data", (c) => (executorLog += c));
const started = Date.now();
while (!executorLog.includes("listening on port")) {
  if (executor.exitCode !== null)
    throw new Error(`executor exited early:\n${executorLog.slice(-1500)}`);
  if (Date.now() - started > 30000)
    throw new Error(`executor did not start:\n${executorLog.slice(-1500)}`);
  await delay(200);
}

// 6. A local TLS front end for the executor. It only forwards to the executor process.
const front = createHttpsServer({ cert, key }, (req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const upstream = httpRequest(
      {
        host: "127.0.0.1",
        port: executorPort,
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      },
    );
    upstream.on("error", () => {
      res.writeHead(502);
      res.end();
    });
    upstream.end(Buffer.concat(chunks));
  });
});
await new Promise((done) => front.listen(proxyPort, "127.0.0.1", done));

// 7. Core's real release adapter. Its transport is the one seam: it sends the body to the
// local front end, and it can change the body in transit for the tamper scenarios.
const { GatewayExternalAdapter } = await import("@parmana/execution-gateway");

const sent = [];
let lastAnswer = null;
function transportWith(tamper) {
  return async ({ url, body, timeoutMs }) => {
    const text = tamper ? tamper(body) : body;
    sent.push(body);
    const answer = await new Promise((done, fail) => {
      const req = httpsRequestTo(url, text, timeoutMs, done, fail);
      req.end(text);
    });
    lastAnswer = answer;
    return answer;
  };
}

function httpsRequestTo(url, _text, timeoutMs, done, fail) {
  return httpsRequest(
    {
      host: "127.0.0.1",
      port: proxyPort,
      path: url.pathname,
      method: "POST",
      // The name on the certificate, whatever audience the release names. The audience is checked by the executor.
      servername: EXECUTOR_HOST,
      ca: cert,
      headers: { "content-type": "application/json" },
      timeout: timeoutMs,
    },
    (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => done({ status: res.statusCode ?? 0, body: data }));
    },
  )
    .on("error", fail)
    .on("timeout", () => fail(new Error("timeout")));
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

function request(businessTransactionId) {
  return {
    capability: CAPABILITY,
    businessTransactionId,
    action: CAPABILITY,
    target: TARGET,
    parameters: { amount: AMOUNT },
  };
}

function context(businessTransactionId) {
  return {
    credential: { providerId: "fsat", credentialId: "none", value: null },
    timeoutMs: 10000,
    requestedAt: new Date(),
    release: {
      authorizationId: `authz-${businessTransactionId}`,
      policy: { name: "policy-refund", version: "1.0.0" },
      approvals: [],
      conditions: [],
    },
  };
}

async function attempt(name, { btx, endpointUrl, tamper, now, replayBody }) {
  const before = refunds.length;
  const outcome = { name, refundsBefore: before };
  lastAnswer = null;
  try {
    if (replayBody !== undefined) {
      const answer = await transportWith()({
        url: new URL(AUDIENCE),
        addresses: [],
        body: replayBody,
        timeoutMs: 10000,
      });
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
  outcome.refundsAfter = refunds.length;
  outcome.refundsCreated = refunds.length - before;
  return outcome;
}

const results = {};
// 01 valid: one refund, created once, for the approved amount.
results["01"] = await attempt("valid", { btx: "txn-fsat-01" });
const validBody = sent[sent.length - 1];
// 05 replay: the same signed release sent again must not refund again.
results["05"] = await attempt("replay", { replayBody: validBody });
// 03 changed after authorization: the amount is changed in transit.
results["03"] = await attempt("changed", {
  btx: "txn-fsat-03",
  tamper: (body) => {
    const parsed = JSON.parse(body);
    parsed.release.parameters.amount = 9000;
    return JSON.stringify(parsed);
  },
});
// 08 invalid signature: one character of the signature is changed.
results["08"] = await attempt("bad-signature", {
  btx: "txn-fsat-08",
  tamper: (body) => {
    const parsed = JSON.parse(body);
    const v = parsed.signature.value;
    parsed.signature.value = (v[0] === "A" ? "B" : "A") + v.slice(1);
    return JSON.stringify(parsed);
  },
});
// 06 expired: the release is signed two hours in the past.
results["06"] = await attempt("expired", {
  btx: "txn-fsat-06",
  now: () => new Date(Date.now() - 2 * 3600 * 1000),
});
// 09 wrong audience: the release names a different endpoint than the executor's audience.
results["09"] = await attempt("wrong-audience", {
  btx: "txn-fsat-09",
  endpointUrl: WRONG_AUDIENCE,
});

executor.kill();
front.close();
fakeRazorpay.close();

const report = {
  generatedAt: new Date().toISOString(),
  coreDir,
  executorDir,
  fingerprint,
  results,
  finalRefunds: refunds,
  executorLogTail: executorLog.slice(-800),
};
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ results, refundsCount: refunds.length }, null, 2));
