import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  PAYMENTS_REFUND_CAPABILITY,
  PAYMENTS_REFUND_PARAMETER_SCHEMA,
} from "@parmana/sdk";

import { createApplication } from "../../src/application.js";
import { createApp } from "../../src/app.js";
import { hashApiKey } from "../../src/auth/hashApiKey.js";
import { StaticKeyAuthenticator } from "../../src/auth/StaticKeyAuthenticator.js";
import { InMemoryCallerAuditSink } from "../../src/auth/InMemoryCallerAuditSink.js";
import { createParameterSchemaLookup } from "../../src/bootstrap/createParameterSchemaLookup.js";
import { MemoryExternalConnectorRepository } from "@parmana/storage";

import { createBusinessTransaction } from "../fixtures/business-transaction.js";
import { createInspectableExecutionSystem } from "../bootstrap/createInspectableExecutionSystem.js";
import { seedPolicyGovernanceApprovals } from "../../../../test-support/policy-governance.js";
import { createTrustedFacts } from "../helpers/trusted-facts.js";

const trustedFacts = createTrustedFacts();

/**
 * AC-05, end to end. The payments:refund schema from @parmana/sdk is supplied the same way
 * startServer.ts supplies it: a built-in map passed to createParameterSchemaLookup. A refund with
 * an invalid amount is refused over POST /execute before policy evaluation.
 */

const KEY = "payments-refund-schema-raw-key-for-tests-only";

async function buildApp() {
  await seedPolicyGovernanceApprovals();
  const { executionSystem } = await createInspectableExecutionSystem();
  const application = createApplication(
    executionSystem,
    undefined,
    undefined,
    undefined,
    trustedFacts.registry,
  );
  const authenticator = new StaticKeyAuthenticator([
    {
      callerId: "refund-caller",
      keyHash: hashApiKey(KEY),
      allowedPrincipalIds: ["refund-caller"],
      allowedCapabilities: [PAYMENTS_REFUND_CAPABILITY],
    },
  ]);
  const auditSink = new InMemoryCallerAuditSink();
  const parameterSchemaFor = createParameterSchemaLookup(
    { [PAYMENTS_REFUND_CAPABILITY]: PAYMENTS_REFUND_PARAMETER_SCHEMA },
    new MemoryExternalConnectorRepository(),
  );
  const app = createApp(application, {
    callerAuth: { authenticator, auditSink },
    parameterSchemaFor,
  });
  return { app, auditSink };
}

async function refundWithParameters(parameters: Record<string, unknown>) {
  const base = await createBusinessTransaction();
  const businessTransactionId = crypto.randomUUID();
  return {
    ...base,
    businessTransactionId,
    metadata: { ...base.metadata, businessTransactionId },
    authority: { ...base.authority, principalId: "refund-caller" },
    intent: {
      ...base.intent,
      action: PAYMENTS_REFUND_CAPABILITY,
      parameters,
    },
  };
}

describe("payments:refund parameter schema (HTTP, AC-05)", () => {
  it.each([
    ["zero paise", { amount: 0 }],
    ["a fractional amount", { amount: 10.5 }],
    ["a string amount", { amount: "1000" }],
    ["an amount over the sanity maximum", { amount: 100000001 }],
    ["an undeclared field", { amount: 1000, beneficiary: "acct-9" }],
  ])(
    "refuses %s with PARAMETER_INVALID before policy evaluation",
    async (_label, parameters) => {
      const { app } = await buildApp();
      const response = await request(app)
        .post("/execute")
        .set("Authorization", `Bearer ${KEY}`)
        .send(await refundWithParameters(parameters));

      expect(response.status).toBe(400);
      expect(response.body.code).toBe("PARAMETER_INVALID");
      expect(response.body.violations.length).toBeGreaterThan(0);
    },
  );

  it("names the amount field when the amount is invalid", async () => {
    const { app } = await buildApp();
    const response = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(await refundWithParameters({ amount: 0 }));

    expect(
      response.body.violations.map((v: { field: string }) => v.field),
    ).toContain("amount");
  });

  it("does not refuse a valid amount as a parameter error", async () => {
    const { app } = await buildApp();
    const response = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(await refundWithParameters({ amount: 1000 }));

    expect(response.body.code).not.toBe("PARAMETER_INVALID");
  });

  it("writes an audit record for a refused refund amount", async () => {
    const { app, auditSink } = await buildApp();
    await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(await refundWithParameters({ amount: 0 }));

    expect(
      auditSink.events.some(
        (e) => "reason" in e && String(e.reason).includes("declared schema"),
      ),
    ).toBe(true);
  });
});
