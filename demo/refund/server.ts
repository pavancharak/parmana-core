/**
 * AC-15 live demo wrapper. Serves one page and one endpoint:
 *
 *   GET  /        the page
 *   POST /run     runs the inbound refund flow (RFC-0025) once and returns each step as JSON
 *   GET  /healthz liveness
 *
 * Each run starts its own in-memory Parmana inbound server and closes it afterwards. No money
 * moves: the refund step is a stub, as in examples/07-inbound-refund-flow.
 */
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  AUDIENCE,
  postJson,
  startInboundServer,
  verifyDecision,
  type IssuedDecision,
} from "../../examples/shared/helpers/inbound-server.js";

const here = dirname(fileURLToPath(import.meta.url));
const DECISIONS_PATH = "/v1/inbound/decisions";
const OUTCOMES_PATH = "/v1/inbound/outcomes";
const ORDER_ID = "ORD-7001";
const PAYMENT_ID = "pay_7001";
const AMOUNT_INR = 800;

interface Step {
  readonly step: string;
  readonly detail: unknown;
}

export async function runRefundFlow(): Promise<{
  steps: Step[];
  passed: boolean;
}> {
  const steps: Step[] = [];
  const server = await startInboundServer({ "partner-a": 1000 });

  try {
    const asked = await postJson(
      server.url,
      DECISIONS_PATH,
      { subjectId: PAYMENT_ID, amountInr: AMOUNT_INR, audience: AUDIENCE },
      "partner-a",
    );
    const decision = asked.body as unknown as IssuedDecision;
    steps.push({
      step: "1. Partner asks Parmana for a decision",
      detail: { http: asked.status, decision },
    });

    const checks = {
      decisionApproved: asked.status === 201 && decision.outcome === "approved",
      signatureValid:
        asked.status === 201 && verifyDecision(server.publicKey, decision),
      audienceMatches: decision.audience === AUDIENCE,
      notExpired: new Date(decision.expiresAt).getTime() > Date.now(),
      withinLimit: AMOUNT_INR <= decision.limitInr,
      paymentMatches: decision.subjectId === PAYMENT_ID,
    };
    steps.push({
      step: "2-3. Partner checks the decision before refunding",
      detail: checks,
    });
    const allPass = Object.values(checks).every((passed) => passed === true);

    const completionId = `rfnd_sim_${Date.now()}`;
    steps.push({
      step: "4. Partner refunds (simulated, no money moves)",
      detail: allPass ? { completionId } : "not made: a check failed",
    });

    let passed = allPass;
    if (allPass) {
      const reported = await postJson(
        server.url,
        OUTCOMES_PATH,
        {
          decisionId: decision.decisionId,
          orderId: ORDER_ID,
          subjectId: PAYMENT_ID,
          amountInr: AMOUNT_INR,
          status: "completed",
          completionId,
        },
        "partner-a",
      );
      steps.push({
        step: "5. Partner reports the outcome to Parmana",
        detail: { http: reported.status, body: reported.body },
      });
      passed = passed && reported.status === 201;

      const repeated = await postJson(
        server.url,
        OUTCOMES_PATH,
        {
          decisionId: decision.decisionId,
          orderId: ORDER_ID,
          subjectId: PAYMENT_ID,
          amountInr: AMOUNT_INR,
          status: "completed",
          completionId,
        },
        "partner-a",
      );
      steps.push({
        step: "5 again. The same outcome reported twice",
        detail: { http: repeated.status, body: repeated.body },
      });
      passed = passed && repeated.status === 409;
    }

    return { steps, passed };
  } finally {
    server.close();
  }
}

function send(
  res: ServerResponse,
  status: number,
  type: string,
  body: string,
): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

export function createDemoServer() {
  const page = readFileSync(join(here, "index.html"), "utf8");

  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    try {
      if (req.method === "GET" && req.url === "/") {
        return send(res, 200, "text/html; charset=utf-8", page);
      }
      if (req.method === "GET" && req.url === "/healthz") {
        return send(res, 200, "application/json", JSON.stringify({ ok: true }));
      }
      if (
        req.method === "POST" &&
        (req.url === "/run" || req.url === "/api/run")
      ) {
        const result = await runRefundFlow();
        return send(
          res,
          200,
          "application/json",
          JSON.stringify(result, null, 2),
        );
      }
      return send(
        res,
        404,
        "application/json",
        JSON.stringify({ error: "not_found" }),
      );
    } catch (error) {
      console.error("demo run failed", error);
      return send(
        res,
        500,
        "application/json",
        JSON.stringify({ error: "demo_run_failed" }),
      );
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  createDemoServer().listen(port, () => {
    console.log(`Refund demo listening on http://localhost:${port}`);
  });
}
