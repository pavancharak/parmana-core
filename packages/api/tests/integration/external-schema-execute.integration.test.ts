import { generateKeyPairSync } from "node:crypto";
import type { KeyObject } from "node:crypto";

import request from "supertest";
import { describe, expect, it } from "vitest";

import { AuthorityType } from "@parmana/shared";
import type { PolicyChangeStepUpAuthorization } from "@parmana/shared";
import { PolicyChangeStepUpAuthorizationSigner } from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type { ResolvedAddress } from "@parmana/shared";

import { createApplication } from "../../src/application.js";
import { createApp } from "../../src/app.js";
import { createParameterSchemaLookup } from "../../src/bootstrap/createParameterSchemaLookup.js";
import { hashApiKey } from "../../src/auth/hashApiKey.js";
import { StaticKeyAuthenticator } from "../../src/auth/StaticKeyAuthenticator.js";
import { InMemoryCallerAuditSink } from "../../src/auth/InMemoryCallerAuditSink.js";
import { PolicyChangeStepUpVerifier } from "../../src/auth/PolicyChangeStepUpVerifier.js";
import { externalConnectorRepository } from "../../src/repositories.js";

import { createInspectableExecutionSystem } from "../bootstrap/createInspectableExecutionSystem.js";
import { createTrustedFacts } from "../helpers/trusted-facts.js";

/**
 * AC-05 end to end (ACC-D3): a registration with a parameter schema is proposed and approved
 * over HTTP, then POST /execute checks the parameters against the approved schema. The
 * execute app reads the same external connector repository as the governance routes, as
 * startServer wires them.
 */

const trustedFacts = createTrustedFacts();

const MAKER_KEY = "ac05-external-maker-raw-key-for-tests-only";
const CHECKER_KEY = "ac05-external-checker-raw-key-for-tests-only";

const checkerStepUp = generateKeyPairSync("ed25519");
const stepUpSigner = new PolicyChangeStepUpAuthorizationSigner();

const dnsTable = new Map<string, string[]>([
  ["erp.example.com", ["203.0.114.10"]],
]);

async function lookup(hostname: string): Promise<readonly ResolvedAddress[]> {
  const addresses = dnsTable.get(hostname);
  if (addresses === undefined) {
    throw new Error("ENOTFOUND");
  }
  return addresses.map((address) => ({ address, family: 4 }));
}

function signStepUp(
  changeId: string,
  action: "approve" | "reject",
  privateKey: KeyObject = checkerStepUp.privateKey,
): Promise<PolicyChangeStepUpAuthorization> {
  return stepUpSigner.sign(
    { pendingPolicyChangeId: changeId, action },
    privateKey,
    "checker-step-up-key",
    120,
  );
}

async function governanceApp() {
  const { executionSystem } = await createInspectableExecutionSystem();

  const authenticator = new StaticKeyAuthenticator([
    {
      callerId: "ac05-maker",
      keyHash: hashApiKey(MAKER_KEY),
      credentialHolderType: AuthorityType.USER,
    },
    {
      callerId: "ac05-checker",
      keyHash: hashApiKey(CHECKER_KEY),
      credentialHolderType: AuthorityType.USER,
      stepUpPublicKey: checkerStepUp.publicKey
        .export({ format: "pem", type: "spki" })
        .toString(),
    },
  ]);

  return createApp(
    createApplication(
      executionSystem,
      undefined,
      undefined,
      undefined,
      trustedFacts.registry,
    ),
    {
      callerAuth: { authenticator, auditSink: new InMemoryCallerAuditSink() },
      stepUpVerifier: new PolicyChangeStepUpVerifier({
        nonceStore: new MemoryNonceStore(),
      }),
      externalEndpointLookup: lookup,
    },
  );
}

/** The execute app, wired as startServer wires it: the external repository feeds the lookup. */
async function executeApp() {
  const { executionSystem } = await createInspectableExecutionSystem();
  return createApp(
    createApplication(
      executionSystem,
      undefined,
      undefined,
      undefined,
      trustedFacts.registry,
    ),
    {
      callerAuth: "disabled",
      parameterSchemaFor: createParameterSchemaLookup(
        {},
        externalConnectorRepository,
      ),
    },
  );
}

let sequence = 0;
function uniqueCapability(): string {
  sequence += 1;
  return `ac05erp${Date.now()}x${sequence}:create-invoice`;
}

const schema = {
  amount: { type: "integer", required: true, min: 1, max: 100000 },
  currency: { type: "string", required: true, minLength: 3, maxLength: 3 },
};

async function propose(
  app: Awaited<ReturnType<typeof governanceApp>>,
  capability: string,
) {
  return request(app)
    .post("/external-connectors/changes")
    .set("Authorization", `Bearer ${MAKER_KEY}`)
    .send({
      reason: "AC-05 end-to-end test.",
      action: "register",
      capability,
      endpointUrl: "https://erp.example.com/parmana/release",
      policy: "erp-invoice",
      parameterSchema: schema,
    });
}

async function approve(
  app: Awaited<ReturnType<typeof governanceApp>>,
  id: string,
) {
  return request(app)
    .post(`/external-connectors/changes/${id}/approve`)
    .set("Authorization", `Bearer ${CHECKER_KEY}`)
    .send({ stepUpAuthorization: await signStepUp(id, "approve") });
}

/** A minimal transaction naming the capability and the parameters under test. */
function transaction(action: string, parameters: Record<string, unknown>) {
  const businessTransactionId = crypto.randomUUID();
  const authorityId = crypto.randomUUID();
  const authorizationId = crypto.randomUUID();
  return {
    businessTransactionId,
    metadata: {
      businessTransactionId,
      correlationId: crypto.randomUUID(),
      createdBy: "ac05-test",
      createdAt: new Date(),
    },
    authority: {
      authorityId,
      authorityType: "USER",
      principalId: "erp-agent",
      displayName: "ERP agent",
      issuedAt: new Date(),
    },
    authorization: {
      authorizationId,
      authorityId,
      purpose: "Create an invoice",
      authorizedAt: new Date(),
    },
    intent: {
      intentId: crypto.randomUUID(),
      authorizationId,
      action,
      target: "invoice/1",
      parameters: Object.freeze(parameters),
      createdAt: new Date(),
    },
    policy: { name: "erp-invoice", version: "1.0.0", schemaVersion: "1.0.0" },
    signals: {},
    decision: { outcome: "APPROVED" },
    status: "APPROVED",
    createdAt: new Date(),
  } as unknown as Record<string, unknown>;
}

describe("AC-05 end to end: an approved registration's schema is enforced on POST /execute", () => {
  it("refuses an out-of-range value against the approved schema, naming the field", async () => {
    const governance = await governanceApp();
    const capability = uniqueCapability();
    const proposed = await propose(governance, capability);
    expect(proposed.status).toBe(201);
    expect((await approve(governance, proposed.body.changeId)).status).toBe(
      200,
    );

    const response = await request(await executeApp())
      .post("/execute")
      .send(transaction(capability, { amount: 500000, currency: "USD" }));

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("PARAMETER_INVALID");
    expect(
      response.body.violations.map((v: { field: string }) => v.field),
    ).toContain("amount");
  });

  it("refuses an undeclared field against the approved schema", async () => {
    const governance = await governanceApp();
    const capability = uniqueCapability();
    const proposed = await propose(governance, capability);
    expect((await approve(governance, proposed.body.changeId)).status).toBe(
      200,
    );

    const response = await request(await executeApp())
      .post("/execute")
      .send(
        transaction(capability, { amount: 100, currency: "USD", note: "x" }),
      );

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("PARAMETER_INVALID");
  });

  it("does not refuse a value that matches the approved schema as a parameter error", async () => {
    const governance = await governanceApp();
    const capability = uniqueCapability();
    const proposed = await propose(governance, capability);
    expect((await approve(governance, proposed.body.changeId)).status).toBe(
      200,
    );

    const response = await request(await executeApp())
      .post("/execute")
      .send(transaction(capability, { amount: 100, currency: "USD" }));

    expect(response.body.code).not.toBe("PARAMETER_INVALID");
  });

  it("does not enforce a schema while the registration is only proposed", async () => {
    const governance = await governanceApp();
    const capability = uniqueCapability();
    const proposed = await propose(governance, capability);
    expect(proposed.status).toBe(201);

    const response = await request(await executeApp())
      .post("/execute")
      .send(transaction(capability, { amount: 500000, currency: "USD" }));

    expect(response.body.code).not.toBe("PARAMETER_INVALID");
  });
});
