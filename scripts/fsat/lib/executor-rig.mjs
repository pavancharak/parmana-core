// Shared test rig for the Stage A journeys. It starts, for one run:
//   - a fake Razorpay over local TLS;
//   - the parmana-executor as a separate process (dist/main.js), release-only,
//     with its key pinned by fingerprint and its Razorpay refund connector;
//   - a local TLS front end in front of the executor.
// The executor's fetch to api.razorpay.com is sent to the fake by a shim loaded in
// the executor process, and every other host is blocked. Nothing leaves the machine.
//
// The certificate, the keys and the ports are made for each run and removed by stop().

import { spawn, spawnSync } from "node:child_process";
import { createServer as createHttpsServer } from "node:https";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { Buffer } from "node:buffer";
import { URL } from "node:url";
import { createPublicKey, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer as createNetServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { setTimeout as scheduleAfter } from "node:timers";

export const EXECUTOR_HOST = "parmana-exec.example.test";
export const AUDIENCE = `https://${EXECUTOR_HOST}/execute`;

function freePort() {
  return new Promise((done, fail) => {
    const s = createNetServer();
    s.unref();
    s.on("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });
}

/**
 * Starts the rig. keyDir must hold default.private.pem and default.public.pem: the
 * core side signs with the private key, and the executor pins the public key.
 */
// databaseUrl: when given, the executor keeps its release ledger and nonces in Postgres, which
// survives a restart. When absent, the memory ledger is used (development opt-in only).
export async function startRig({
  executorDir,
  keyDir,
  publicKeyPem,
  databaseUrl,
  connectorTimeoutMs,
  refundDelayMs = 0,
}) {
  const work = mkdtempSync(join(tmpdir(), "fsat-rig-"));

  // A self-signed certificate for this run.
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
  if (openssl.status !== 0)
    throw new Error(`openssl failed: ${openssl.stderr}`);
  const cert = readFileSync(certPath);
  const key = readFileSync(keyPath);

  // The fake Razorpay: lists and creates refunds for one payment, as the real API does.
  const TARGET = "pay_TestPayment01";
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
        return res.end(
          JSON.stringify({ entity: "collection", items: refunds }),
        );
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
        // A slow provider: the refund exists, but the answer comes after the executor has given up.
        if (refundDelayMs > 0) {
          scheduleAfter(() => {
            if (res.destroyed) return;
            res.writeHead(200, { "content-type": "application/json" });
            res.end(JSON.stringify(refund));
          }, refundDelayMs);
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(refund));
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not found" }));
    });
  });
  await new Promise((done) => fakeRazorpay.listen(0, "127.0.0.1", done));
  const razorpayPort = fakeRazorpay.address().port;

  // The fetch shim for the executor process: Razorpay goes to the fake, nothing else leaves.
  const shimPath = join(work, "shim.mjs");
  writeFileSync(
    shimPath,
    `const real = globalThis.fetch;
const local = new URL(process.env.FSAT_RAZORPAY_LOCAL);
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.hostname !== "api.razorpay.com") {
    throw new Error("FSAT rig: blocked outbound request to " + url.hostname);
  }
  url.protocol = local.protocol;
  url.host = local.host;
  return real(url.href, init);
};
`,
  );

  // The executor, as a separate process, with its public key pinned by fingerprint.
  const executorDist = join(executorDir, "dist");
  const { fingerprintOf } = await import(
    pathToFileURL(join(executorDist, "fingerprint.js")).href
  );
  const fingerprint = fingerprintOf(createPublicKey(publicKeyPem));
  const executorPort = await freePort();
  const proxyPort = await freePort();
  const bearer = randomBytes(24).toString("hex");

  // With a database, the executor's own migration creates its tables first. The executor fails
  // closed on a table it cannot read, so it must not start on an empty database.
  if (databaseUrl !== undefined) {
    const migrate = spawnSync(
      process.execPath,
      [join(executorDist, "migrate.js")],
      {
        encoding: "utf8",
        env: { ...process.env, PARMANA_DATABASE_URL: databaseUrl },
        timeout: 60000,
      },
    );
    if (migrate.status !== 0) {
      throw new Error(
        `executor migration failed: ${(migrate.stderr ?? "").trim().slice(-600)}`,
      );
    }
  }

  const executor = spawn(process.execPath, [join(executorDist, "main.js")], {
    cwd: executorDir,
    env: {
      PATH: process.env.PATH,
      PARMANA_SERVICE_BEARER_TOKEN: bearer,
      PARMANA_PUBLIC_KEY_FILE: join(keyDir, "default.public.pem"),
      PARMANA_CONNECTOR_MANIFEST: join(
        executorDir,
        "manifests",
        "razorpay.json",
      ),
      PARMANA_SERVICE_PORT: String(executorPort),
      PARMANA_SERVICE_HOST: "127.0.0.1",
      ...(databaseUrl === undefined
        ? { PARMANA_NONCE_STORE: "memory", PARMANA_ALLOW_MEMORY_LEDGER: "true" }
        : {
            PARMANA_NONCE_STORE: "postgres",
            PARMANA_DATABASE_URL: databaseUrl,
          }),
      PARMANA_RELEASE_AUDIENCE: AUDIENCE,
      PARMANA_EXPECTED_KEY_FINGERPRINT: fingerprint,
      ...(connectorTimeoutMs === undefined
        ? {}
        : { PARMANA_CONNECTOR_TIMEOUT_MS: String(connectorTimeoutMs) }),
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

  // A local TLS front end. It forwards to the executor process and does nothing else.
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

  return {
    cert,
    proxyPort,
    fingerprint,
    refunds,
    executorLog: () => executorLog,
    async stop() {
      executor.kill();
      front.close();
      fakeRazorpay.close();
      rmSync(work, { recursive: true, force: true });
    },
  };
}

/**
 * Sends one release body to the front end, as the adapter's transport does. The name on
 * the certificate is fixed, so the executor, not TLS, decides whether the release is accepted.
 */
export function sendToRig(rig, body, timeoutMs = 10000) {
  return new Promise((done, fail) => {
    const req = httpsRequest(
      {
        host: "127.0.0.1",
        port: rig.proxyPort,
        path: "/execute",
        method: "POST",
        servername: EXECUTOR_HOST,
        ca: rig.cert,
        headers: { "content-type": "application/json" },
        timeout: timeoutMs,
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => done({ status: res.statusCode ?? 0, body: data }));
      },
    );
    req.on("error", fail);
    req.on("timeout", () => fail(new Error("timeout")));
    req.end(body);
  });
}
