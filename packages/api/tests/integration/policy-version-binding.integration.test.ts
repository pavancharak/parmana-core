import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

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
 * HTTP-level proof of policy version binding (AC-03). A request names a policy version; the
 * version that runs must be that version, and a version that is not approved must not run.
 * Uses the same harness as caller-principal-scoping.integration.test.ts.
 */

const KEY = "policy-version-binding-raw-key-for-tests-only";
const APPROVED_VERSION = "1.0.0";
const UNAPPROVED_VERSION = "2.0.0";

/** Every value stored under a key named `policyVersion`, at any depth. */
function policyVersionsIn(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) policyVersionsIn(item, found);
  } else if (value !== null && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      if (key === "policyVersion" && typeof nested === "string")
        found.push(nested);
      policyVersionsIn(nested, found);
    }
  }
  return found;
}

async function buildApp() {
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
      callerId: "version-caller",
      keyHash: hashApiKey(KEY),
      allowedPrincipalIds: ["version-caller"],
      allowedCapabilities: ["test:fixture-execute"],
    },
  ]);
  return createApp(application, {
    callerAuth: { authenticator, auditSink: new InMemoryCallerAuditSink() },
  });
}

/** A transaction that names `version`, with a fresh ID so the requests do not collide. */
async function transactionNaming(version: string) {
  const base = await createBusinessTransaction();
  const businessTransactionId = crypto.randomUUID();
  return {
    ...base,
    businessTransactionId,
    metadata: { ...base.metadata, businessTransactionId },
    authority: { ...base.authority, principalId: "version-caller" },
    policy: { ...base.policy, version },
  };
}

describe("Policy version binding (HTTP boundary)", () => {
  beforeAll(async () => {
    await seedPolicyGovernanceApprovals();
  });

  it("runs the version the request names, and records that version in the trust record", async () => {
    const app = await buildApp();

    const response = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(await transactionNaming(APPROVED_VERSION));

    expect(response.status).toBe(200);
    expect(response.body.trustRecordId).toEqual(expect.any(String));
    const versions = policyVersionsIn(response.body);
    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions)).toEqual(new Set([APPROVED_VERSION]));
  });

  it("refuses a version that is not approved, and produces no trust record", async () => {
    const app = await buildApp();

    const response = await request(app)
      .post("/execute")
      .set("Authorization", `Bearer ${KEY}`)
      .send(await transactionNaming(UNAPPROVED_VERSION));

    expect(response.status).toBe(404);
    expect(response.body.error).toContain(UNAPPROVED_VERSION);
    expect(response.body.trustRecordId).toBeUndefined();
    expect(policyVersionsIn(response.body)).not.toContain(UNAPPROVED_VERSION);
  });
});
