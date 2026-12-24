import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ConnectorExecutor } from "@parmana/execution-control";

import { createApplication } from "../../src/application.js";
import { createApp } from "../../src/app.js";
import { hashApiKey } from "../../src/auth/hashApiKey.js";
import { StaticKeyAuthenticator } from "../../src/auth/StaticKeyAuthenticator.js";
import { InMemoryCallerAuditSink } from "../../src/auth/InMemoryCallerAuditSink.js";

import { createBusinessTransaction } from "../fixtures/business-transaction.js";
import { createInspectableExecutionSystem } from "../bootstrap/createInspectableExecutionSystem.js";
import { seedPolicyGovernanceApprovals } from "../../../../test-support/policy-governance.js";
import { createTrustedFacts } from "../helpers/trusted-facts.js";

/**
 * AC-09, end to end with a fake connector endpoint. The connector's secret is held only by the
 * server side (here, a test-only CredentialProvider) and by the fake endpoint that checks it. The
 * agent holds a Parmana API key and nothing else. The test shows that the agent cannot reach the
 * endpoint without the secret, and that the secret never appears in anything the agent receives.
 */

const trustedFacts = createTrustedFacts();
/**
 * The harness's own capability. The payments:refund policy needs a real signed human approval that
 * the shared fixture does not supply, so the accepted path uses this capability instead.
 */
const CAPABILITY = "test:fixture-execute";
const AGENT_KEY = "credential-isolation-agent-key-for-tests-only";
const CONNECTOR_SECRET = "ac09-connector-secret-7f3a9c1e-do-not-leak";

let endpoint: Server;
let endpointUrl: string;
let authorizedCalls = 0;

beforeAll(async () => {
  endpoint = createServer((req, res) => {
    if (req.headers.authorization !== `Bearer ${CONNECTOR_SECRET}`) {
      res.writeHead(401, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    authorizedCalls += 1;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise<void>((resolve) =>
    endpoint.listen(0, "127.0.0.1", resolve),
  );
  const { port } = endpoint.address() as AddressInfo;
  endpointUrl = `http://127.0.0.1:${port}/refunds`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => endpoint.close(() => resolve()));
});

/**
 * The connector, as a real one would: it takes the credential the gateway resolved and calls the
 * endpoint with it. The server holds CONNECTOR_SECRET in its vault; the agent never does.
 */
const connectorExecutor: ConnectorExecutor = {
  async execute(content, credential) {
    const token = (credential.value as { token: string }).token;
    const response = await fetch(endpointUrl, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
    });
    return {
      ...content,
      success: response.status === 200,
      executedAt: new Date(),
      metadata: { connectorStatus: response.status },
    } as Awaited<ReturnType<ConnectorExecutor["execute"]>>;
  },
};

async function buildApp() {
  await seedPolicyGovernanceApprovals();
  const { executionSystem } = await createInspectableExecutionSystem({
    connectorToken: CONNECTOR_SECRET,
    executor: connectorExecutor,
  });
  const application = createApplication(
    executionSystem,
    undefined,
    undefined,
    undefined,
    trustedFacts.registry,
  );
  const authenticator = new StaticKeyAuthenticator([
    {
      callerId: "schema-caller",
      keyHash: hashApiKey(AGENT_KEY),
      allowedPrincipalIds: ["schema-caller"],
      allowedCapabilities: [CAPABILITY],
    },
  ]);
  const auditSink = new InMemoryCallerAuditSink();
  const app = createApp(application, {
    callerAuth: { authenticator, auditSink },
  });
  return { app, auditSink };
}

async function refundRequest(parameters: Record<string, unknown>) {
  const base = await createBusinessTransaction();
  const businessTransactionId = crypto.randomUUID();
  return {
    ...base,
    businessTransactionId,
    metadata: { ...base.metadata, businessTransactionId },
    authority: { ...base.authority, principalId: "schema-caller" },
    intent: {
      ...base.intent,
      action: CAPABILITY,
      parameters,
    },
  };
}

describe("credential isolation (AC-09, end to end)", () => {
  it("the fake endpoint refuses an agent that holds only its Parmana key", async () => {
    const response = await fetch(endpointUrl, {
      method: "POST",
      headers: { authorization: `Bearer ${AGENT_KEY}` },
    });
    expect(response.status).toBe(401);
  });

  it("the fake endpoint refuses an agent that sends no credential", async () => {
    const response = await fetch(endpointUrl, { method: "POST" });
    expect(response.status).toBe(401);
  });

  it("the server's vault secret reaches the connector and the endpoint accepts it", async () => {
    const { app } = await buildApp();
    const before = authorizedCalls;
    const r = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${AGENT_KEY}`)
      .send(await refundRequest({ subjectId: "payment-001", amount: 1000 }));
    expect(r.status).toBe(200);

    expect(authorizedCalls).toBeGreaterThan(before);
  });

  it("the connector secret never appears in any response the agent receives", async () => {
    const { app } = await buildApp();
    const accepted = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${AGENT_KEY}`)
      .send(await refundRequest({ subjectId: "payment-001", amount: 1000 }));
    const refused = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${AGENT_KEY}`)
      .send(await refundRequest({ subjectId: "payment-001", amount: 0 }));

    for (const response of [accepted, refused]) {
      expect(JSON.stringify(response.body)).not.toContain(CONNECTOR_SECRET);
      expect(JSON.stringify(response.headers)).not.toContain(CONNECTOR_SECRET);
    }
  });

  it("the connector secret never appears in the audit records", async () => {
    const { app, auditSink } = await buildApp();
    await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${AGENT_KEY}`)
      .send(await refundRequest({ subjectId: "payment-001", amount: 0 }));

    expect(JSON.stringify(auditSink.events)).not.toContain(CONNECTOR_SECRET);
  });
});
