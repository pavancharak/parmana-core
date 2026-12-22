import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApplication } from "../../src/application.js";
import { createApp } from "../../src/app.js";
import { hashApiKey } from "../../src/auth/hashApiKey.js";
import { StaticKeyAuthenticator } from "../../src/auth/StaticKeyAuthenticator.js";
import { InMemoryCallerAuditSink } from "../../src/auth/InMemoryCallerAuditSink.js";

import { createBusinessTransaction } from "../fixtures/business-transaction.js";
import { createInspectableExecutionSystem } from "../bootstrap/createInspectableExecutionSystem.js";
import { seedPolicyGovernanceApprovals } from "../../../../test-support/policy-governance.js";
import { createTrustedFacts } from "../helpers/trusted-facts.js";

const trustedFacts = createTrustedFacts();

/**
 * HTTP-level proof of the parameter schema boundary (decision ACC-D2, AC-05). A capability with a
 * declared schema refuses malformed values with 400 PARAMETER_INVALID, naming the fields, before
 * policy evaluation. A capability with no schema is unchanged.
 */

const KEY = "parameter-schema-raw-key-for-tests-only";
const CAPABILITY = "test:fixture-execute";

const schemas = {
  [CAPABILITY]: {
    subjectId: {
      type: "string" as const,
      required: true,
      minLength: 1,
      maxLength: 64,
    },
    amount: { type: "integer" as const, required: true, min: 1, max: 5000000 },
  },
};

async function buildApp(withSchemas: boolean) {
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
      callerId: "schema-caller",
      keyHash: hashApiKey(KEY),
      allowedPrincipalIds: ["schema-caller"],
      allowedCapabilities: [CAPABILITY],
    },
  ]);
  const auditSink = new InMemoryCallerAuditSink();
  const app = createApp(application, {
    callerAuth: { authenticator, auditSink },
    ...(withSchemas
      ? {
          parameterSchemaFor: (capability: string) =>
            schemas[capability as keyof typeof schemas],
        }
      : {}),
  });
  return { app, auditSink };
}

async function transactionWithParameters(parameters: Record<string, unknown>) {
  const base = await createBusinessTransaction();
  const businessTransactionId = crypto.randomUUID();
  return {
    ...base,
    businessTransactionId,
    metadata: { ...base.metadata, businessTransactionId },
    authority: { ...base.authority, principalId: "schema-caller" },
    intent: { ...base.intent, parameters },
  };
}

describe("Parameter schema boundary (HTTP)", () => {
  it("accepts a value that matches the declared schema", async () => {
    const { app } = await buildApp(true);
    const response = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(
        await transactionWithParameters({
          subjectId: "payment-001",
          amount: 1000,
        }),
      );

    expect(response.status).toBe(200);
  });

  it.each([
    ["a negative amount", { subjectId: "payment-001", amount: -5 }, "amount"],
    ["a string amount", { subjectId: "payment-001", amount: "abc" }, "amount"],
    [
      "an oversized amount",
      { subjectId: "payment-001", amount: 1e15 },
      "amount",
    ],
    ["an empty subjectId", { subjectId: "", amount: 1000 }, "subjectId"],
    [
      "an undeclared field",
      { subjectId: "payment-001", amount: 1000, account: "x" },
      "account",
    ],
  ])(
    "refuses %s with PARAMETER_INVALID, naming the field, before policy evaluation",
    async (_label, parameters, field) => {
      const { app } = await buildApp(true);
      const response = await request(app)
        .post("/execute")
        .set("Authorization", `Bearer ${KEY}`)
        .send(await transactionWithParameters(parameters));

      expect(response.status).toBe(400);
      expect(response.body.code).toBe("PARAMETER_INVALID");
      expect(
        response.body.violations.map((v: { field: string }) => v.field),
      ).toContain(field);
      expect(response.body.error).not.toMatch(/signal/);
    },
  );

  it("writes a durable audit record for a refused parameter", async () => {
    const { app, auditSink } = await buildApp(true);
    await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(
        await transactionWithParameters({
          subjectId: "payment-001",
          amount: -5,
        }),
      );

    expect(
      auditSink.events.some(
        (e) => "reason" in e && String(e.reason).includes("declared schema"),
      ),
    ).toBe(true);
  });

  it("leaves a capability with no schema unchanged", async () => {
    const { app } = await buildApp(false);
    const response = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(
        await transactionWithParameters({
          subjectId: "payment-001",
          amount: -5,
        }),
      );

    expect(response.body.code).not.toBe("PARAMETER_INVALID");
  });
});
