import request from "supertest";
import { describe, expect, it } from "vitest";

import {
  VerificationCrypto,
  verifyExecutionTrustRecordOffline,
} from "@parmana/crypto";
import type { ExecutionTrustRecord } from "@parmana/shared";

import { createApplication } from "../../src/application.js";
import { createApp } from "../../src/app.js";
import { createInspectableExecutionSystem } from "../bootstrap/createInspectableExecutionSystem.js";
import { hashApiKey } from "../../src/auth/hashApiKey.js";
import { StaticKeyAuthenticator } from "../../src/auth/StaticKeyAuthenticator.js";
import { InMemoryCallerAuditSink } from "../../src/auth/InMemoryCallerAuditSink.js";
import { createTrustedFacts } from "../helpers/trusted-facts.js";
const trustedFacts = createTrustedFacts();

/**
 * HTTP-level proof of the public-key discovery endpoints (PQC audit
 * RED-2, docs/internal/VERIFICATION-GAPS.md): GET /keys/:keyId and GET
 * /.well-known/jwks.json, deliberately unauthenticated (same category
 * as /refusal/verify and /audit/verify), and their combination with
 * the offline verifier (RED-1) -- fetching a key over HTTP and
 * verifying a fetched record with zero further network calls.
 */
describe("Public-key discovery (HTTP boundary)", () => {
  async function buildApp() {
    const { executionSystem } = await createInspectableExecutionSystem();
    const application = createApplication(
      executionSystem,
      undefined,
      undefined,
      undefined,
      trustedFacts.registry,
    );

    return createApp(application, {
      callerAuth: "disabled",
    });
  }

  it("GET /keys/default returns the real default public key as PEM", async () => {
    const app = await buildApp();

    const response = await request(app).get("/keys/default");

    expect(response.status).toBe(200);
    expect(response.body.keyId).toBe("default");
    expect(response.body.algorithm).toBe("ed25519");
    expect(response.body.pem).toContain("-----BEGIN PUBLIC KEY-----");
  });

  it("GET /keys/:keyId returns 404 for an unknown keyId", async () => {
    const app = await buildApp();

    const response = await request(app).get("/keys/does-not-exist");

    expect(response.status).toBe(404);
  });

  it.each([
    "..%2F..%2F..%2Fetc%2Fpasswd",
    "..%2F..%2F.env",
    "default%00.pem",
    "bad%20id",
  ])(
    "GET /keys/:keyId answers 400, not 500, for a malformed keyId (%s)",
    async (keyId) => {
      const app = await buildApp();

      const response = await request(app).get(`/keys/${keyId}`);

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("keyId has an invalid format.");
    },
  );

  it("GET /keys/alias%2F<name> accepts the alias form that the JWKS lists", async () => {
    const app = await buildApp();

    // The alias is valid, so the route looks it up. It is not configured in this test
    // deployment, so the answer is 404 for the alias itself, not 400 for the format.
    const response = await request(app).get("/keys/alias%2Fdoes-not-exist");

    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Key not found: alias/does-not-exist");
  });

  it("GET /keys/alias%2Faws%2F... refuses a reserved AWS alias as a bad format, before the provider", async () => {
    const app = await buildApp();

    // The name has two slashes, so the format rule refuses it. It never reaches the provider.
    const response = await request(app).get("/keys/alias%2Faws%2Fmanaged");

    expect(response.status).toBe(400);
  });

  it.each(["alias%2F..%2F..%2Fetc", "alias%2F..%2Fx", "x%2Fy"])(
    "GET /keys/:keyId still answers 400 for a path outside an alias (%s)",
    async (keyId) => {
      const app = await buildApp();

      const response = await request(app).get(`/keys/${keyId}`);

      expect(response.status).toBe(400);
    },
  );

  it("GET /.well-known/jwks.json lists every available key, including 'default'", async () => {
    const app = await buildApp();

    const response = await request(app).get("/.well-known/jwks.json");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.keys)).toBe(true);

    const keyIds = response.body.keys.map(
      (entry: { keyId: string }) => entry.keyId,
    );
    expect(keyIds).toContain("default");
  });

  it("does not require caller authentication", async () => {
    const { executionSystem } = await createInspectableExecutionSystem();
    const application = createApplication(
      executionSystem,
      undefined,
      undefined,
      undefined,
      trustedFacts.registry,
    );

    // Caller-auth genuinely enabled (not "disabled") to prove this
    // route is reachable with no credential even when caller-auth
    // middleware is mounted for every other route -- same proof
    // audit-verify.integration.test.ts makes for POST /audit/verify.
    const authenticator = new StaticKeyAuthenticator([
      {
        callerId: "caller-a",
        keyHash: hashApiKey("some-other-caller-raw-key"),
        allowedCapabilities: ["test:fixture-execute"],
      },
    ]);

    const app = createApp(application, {
      callerAuth: { authenticator, auditSink: new InMemoryCallerAuditSink() },
    });

    const response = await request(app).get("/keys/default");

    expect(response.status).not.toBe(401);
  });

  it("a key fetched over HTTP verifies a real Trust Record fully offline (RED-1 + RED-2 combined)", async () => {
    const app = await buildApp();

    const keyResponse = await request(app).get("/keys/default");
    expect(keyResponse.status).toBe(200);

    const crypto = new VerificationCrypto();

    const draft = {
      hashAlgorithm: "sha256" as const,
      trustRecordId: "keys-endpoint-integration",
      businessTransactionId: "keys-endpoint-integration",
      transaction: {
        businessTransactionId: "keys-endpoint-integration",
        status: "RECEIVED",
        createdAt: new Date(),
      },
      executions: [],
      verifications: [],
      receipts: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    } as unknown as ExecutionTrustRecord;

    const trustRecordHash = await crypto.hash(draft);

    const withHash = {
      ...draft,
      trustRecordHash,
      schemaVersion: 3,
    } as ExecutionTrustRecord;

    // Schema version 3: the signatures array covers the whole record (decision D24).
    const signatures = await crypto.signWholeRecord(withHash);
    const record: ExecutionTrustRecord = { ...withHash, signatures };

    const result = await verifyExecutionTrustRecordOffline(record, {
      default: keyResponse.body.pem,
    });

    expect(result.valid).toBe(true);
  });
});
