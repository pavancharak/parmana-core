import { describe, expect, it } from "vitest";
import express from "express";
import request from "supertest";

import { requireInboundDecision } from "../../../src/inbound/requireInboundDecision.js";
import {
  classifyBypassStatus,
  runBypassProbe,
  type BypassProbeRecord,
} from "../../../src/inbound/bypass-probe.js";

const PARMANA = "https://parmana.example.com";

interface Call {
  url: string;
  method: string;
  authorization?: string;
  body?: string;
}

/** A fake Parmana: answers the check and the redeem from the given responders. */
function fakeParmana(
  check: () => Response | Promise<Response>,
  redeem: () => Response | Promise<Response> = () =>
    new Response("{}", { status: 200 }),
) {
  const calls: Call[] = [];
  const fetchFn = async (url: string, init: RequestInit): Promise<Response> => {
    const headers = new Headers(init.headers);
    calls.push({
      url,
      method: init.method ?? "GET",
      authorization: headers.get("authorization") ?? undefined,
      body: typeof init.body === "string" ? init.body : undefined,
    });
    return url.endsWith("/redeem") ? redeem() : check();
  };
  return { calls, fetchFn };
}

const approved = () =>
  new Response(
    JSON.stringify({
      decisionId: "dec-1",
      outcome: "approved",
      expiresAt: "2099-01-01T00:00:00.000Z",
    }),
    { status: 201, headers: { "content-type": "application/json" } },
  );

const rejected = () =>
  new Response(
    JSON.stringify({
      decisionId: "dec-2",
      outcome: "rejected",
      reason: "amount_over_limit",
    }),
    { status: 201, headers: { "content-type": "application/json" } },
  );

function appWith(
  fetchFn: (url: string, init: RequestInit) => Promise<Response>,
) {
  const app = express();
  app.use(express.json());
  app.post(
    "/refunds",
    requireInboundDecision({
      parmanaBaseUrl: PARMANA,
      capability: "billing:refund",
      facts: (req) => ({
        target:
          typeof req.body?.orderId === "string" ? req.body.orderId : undefined,
        amount:
          typeof req.body?.amount === "number" ? req.body.amount : undefined,
      }),
      fetch: fetchFn,
    }),
    (_req, res) => {
      res
        .status(200)
        .json({ ran: true, decisionId: res.locals.inboundDecision.decisionId });
    },
  );
  return app;
}

describe("requireInboundDecision", () => {
  it("refuses a request with no partner credential, without contacting Parmana", async () => {
    const parmana = fakeParmana(approved);
    const res = await request(appWith(parmana.fetchFn))
      .post("/refunds")
      .send({ orderId: "o-1", amount: 10 });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "no_parmana_decision" });
    expect(parmana.calls).toHaveLength(0);
  });

  it("runs the route after Parmana approves and the decision is redeemed", async () => {
    const parmana = fakeParmana(approved);
    const res = await request(appWith(parmana.fetchFn))
      .post("/refunds")
      .set("authorization", "Bearer partner-key")
      .send({ orderId: "o-1", amount: 10 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ran: true, decisionId: "dec-1" });
    expect(parmana.calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      `POST ${PARMANA}/v1/inbound/checks`,
      `POST ${PARMANA}/v1/inbound/checks/dec-1/redeem`,
    ]);
  });

  it("forwards the partner's credential and sends the capability and facts", async () => {
    const parmana = fakeParmana(approved);
    await request(appWith(parmana.fetchFn))
      .post("/refunds")
      .set("authorization", "Bearer partner-key")
      .send({ orderId: "o-1", amount: 10 });
    expect(parmana.calls[0]!.authorization).toBe("Bearer partner-key");
    expect(parmana.calls[1]!.authorization).toBe("Bearer partner-key");
    expect(JSON.parse(parmana.calls[0]!.body!)).toEqual({
      capability: "billing:refund",
      target: "o-1",
      amount: 10,
    });
  });

  it("refuses and does not run the route when Parmana rejects the request", async () => {
    const parmana = fakeParmana(rejected);
    const res = await request(appWith(parmana.fetchFn))
      .post("/refunds")
      .set("authorization", "Bearer partner-key")
      .send({ orderId: "o-1", amount: 9000 });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: "not_approved",
      reason: "amount_over_limit",
    });
    expect(parmana.calls.map((c) => c.url)).toEqual([
      `${PARMANA}/v1/inbound/checks`,
    ]);
  });

  it("fails closed when Parmana cannot be reached", async () => {
    const res = await request(
      appWith(async () => {
        throw new Error("network down");
      }),
    )
      .post("/refunds")
      .set("authorization", "Bearer partner-key")
      .send({ orderId: "o-1", amount: 10 });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: "decision_unavailable" });
  });

  it("refuses when the check answers with a server error, rather than approving", async () => {
    const parmana = fakeParmana(() => new Response("oops", { status: 500 }));
    const res = await request(appWith(parmana.fetchFn))
      .post("/refunds")
      .set("authorization", "Bearer partner-key")
      .send({ orderId: "o-1", amount: 10 });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: "decision_unavailable" });
  });

  it("refuses when the approved decision cannot be redeemed", async () => {
    const parmana = fakeParmana(
      approved,
      () => new Response("{}", { status: 409 }),
    );
    const res = await request(appWith(parmana.fetchFn))
      .post("/refunds")
      .set("authorization", "Bearer partner-key")
      .send({ orderId: "o-1", amount: 10 });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "redemption_refused" });
  });

  it("refuses a Parmana URL that is not https, unless it is localhost", () => {
    expect(() =>
      requireInboundDecision({
        parmanaBaseUrl: "http://parmana.example.com",
        capability: "billing:refund",
      }),
    ).toThrow(/must be https/);
    expect(() =>
      requireInboundDecision({
        parmanaBaseUrl: "http://localhost:3000",
        capability: "billing:refund",
      }),
    ).not.toThrow();
  });

  it("refuses a capability that is not namespace:verb", () => {
    expect(() =>
      requireInboundDecision({ parmanaBaseUrl: PARMANA, capability: "Refund" }),
    ).toThrow(/namespace:verb/);
  });
});

describe("no-bypass probe against a guarded route (G-146)", () => {
  /** Runs the probe with its fetch routed to the in-process app. The probe sends no credential. */
  async function probe(
    app: express.Express,
  ): Promise<{ record: BypassProbeRecord; alerts: BypassProbeRecord[] }> {
    const logged: unknown[] = [];
    const alerts: BypassProbeRecord[] = [];
    const record = await runBypassProbe(
      {
        name: "billing-refund",
        url: "https://billing.example.com/refunds",
        method: "POST",
        body: '{"orderId":"probe","amount":1}',
      },
      {
        fetch: async (url, init) => {
          const path = new URL(url).pathname;
          const res = await request(app)
            .post(path)
            .set("content-type", "application/json")
            .send(init.body as string);
          return new Response(res.text, { status: res.status });
        },
        sign: async () => "sig",
        log: { record: async (r) => void logged.push(r) },
        alert: async (r) => void alerts.push(r),
        newId: () => "probe-1",
      },
    );
    return { record, alerts };
  }

  it("reports refused for a guarded route, because the probe carries no credential", async () => {
    const parmana = fakeParmana(approved);
    const { record, alerts } = await probe(appWith(parmana.fetchFn));
    expect(record.outcome).toBe("refused");
    expect(record.status).toBe(401);
    expect(alerts).toHaveLength(0);
    expect(parmana.calls).toHaveLength(0);
  });

  it("reports bypass for an unguarded route that accepts the request", async () => {
    const app = express();
    app.use(express.json());
    app.post("/refunds", (_req, res) => {
      res.status(200).json({ ran: true });
    });
    const { record, alerts } = await probe(app);
    expect(record.outcome).toBe("bypass");
    expect(alerts).toHaveLength(1);
    expect(classifyBypassStatus(200)).toBe("bypass");
  });
});
