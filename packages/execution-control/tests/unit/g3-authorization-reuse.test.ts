import { generateKeyPairSync } from "node:crypto";

import { AuthorizationSigner, CryptoBootstrap } from "@parmana/crypto";
import type { ExecutableContent, ExecutionResult } from "@parmana/shared";
import { describe, expect, it } from "vitest";

import {
  DefaultConnectorPolicy,
  ExecutionControlService,
  InMemoryConnectorAuthenticator,
  InMemoryConnectorRegistry,
  InMemoryCredentialVault,
  InMemoryGatewaySessionStore,
  InMemorySecureConnector,
  MemoryExecutionAuditSink,
  type ExecutionRelease,
  type GatewayExecutionRequest,
  type GatewayIdentity,
} from "../../src/index.js";

const content: ExecutableContent = {
  businessTransactionId: "txn-1",
  action: "CreateCharge",
  target: "stripe/account/1",
  parameters: { amount: 1000, currency: "usd" },
};

async function fixture() {
  const { privateKey } = generateKeyPairSync("ed25519");
  const authorization = await new AuthorizationSigner(
    CryptoBootstrap.create(),
  ).sign(
    {
      decisionId: "decision-1",
      decisionOutcome: "APPROVED",
      businessTransactionId: content.businessTransactionId,
      policyName: "payments",
      policyVersion: "1.0.0",
      executableContent: content,
    },
    privateKey,
    "key-1",
    60,
  );
  const gatewayIdentity: GatewayIdentity = {
    gatewayId: "gateway-1",
    publicIdentity: "spiffe://parmana/gateway",
    authenticationMetadata: { mechanism: "in-memory-token" },
  };
  const connectorIdentity = {
    connectorId: "stripe",
    publicIdentity: "spiffe://parmana/connectors/stripe",
    authenticationMetadata: { mechanism: "in-memory-registry" },
  };
  const gatewayAuthentication = Object.freeze({ token: "gateway-only" });
  const sessionIssuanceAuthentication = Object.freeze({
    capability: "session-issuer",
  });
  const sessions = new InMemoryGatewaySessionStore(
    sessionIssuanceAuthentication,
  );
  const authenticator = new InMemoryConnectorAuthenticator(
    gatewayIdentity,
    gatewayAuthentication,
    [connectorIdentity],
  );
  const policy = new DefaultConnectorPolicy(authenticator, sessions);
  const vault = new InMemoryCredentialVault();
  vault.setCredential("stripe", {
    value: Object.freeze({ apiKey: "connector-secret" }),
  });
  let credentialUses = 0;
  const connector = new InMemorySecureConnector({
    identity: connectorIdentity,
    capabilities: ["CreateCharge"],
    policy,
    credentialVault: vault,
    executor: {
      async execute(executableContent, credential): Promise<ExecutionResult> {
        expect(credential.value).toEqual({ apiKey: "connector-secret" });
        credentialUses += 1;
        return {
          ...executableContent,
          success: true,
          executedAt: new Date(),
          metadata: {},
        };
      },
    },
  });
  const registry = new InMemoryConnectorRegistry([connector]);
  const audit = new MemoryExecutionAuditSink();
  const service = new ExecutionControlService({
    // Unit test of control logic; release verification is tested elsewhere.
    verifyRelease: async () => {},
    gatewayIdentity,
    authenticator,
    registry,
    sessions,
    audit,
    sessionIssuanceAuthentication,
  });
  const release: ExecutionRelease = {
    authorization,
    executableContent: content,
    verifiedTransaction: {
      authorizationVerified: true,
      executableContentVerified: true,
      replayCheckPassed: true,
    },
    executionTimestamp: new Date().toISOString(),
  };
  return {
    authorization,
    gatewayIdentity,
    gatewayAuthentication,
    sessionIssuanceAuthentication,
    sessions,
    connector,
    registry,
    service,
    release,
    audit,
    credentialUses: () => credentialUses,
  };
}

function connectorRequest(
  f: Awaited<ReturnType<typeof fixture>>,
  session = f.sessions.create(
    f.release,
    "stripe",
    30_000,
    f.sessionIssuanceAuthentication,
  ),
): GatewayExecutionRequest {
  return {
    authorization: f.authorization,
    executableContent: content,
    verifiedTransaction: f.release.verifiedTransaction,
    executionTimestamp: f.release.executionTimestamp,
    gatewayIdentity: f.gatewayIdentity,
    gatewaySession: session,
  };
}

/**
 * G-3 (transaction integrity): an authorization is bound to one executable
 * transaction. A materially different transaction must not run on it, even when
 * the caller presents a fresh session for it.
 */
describe("G-3 authorization is not reused for a different transaction", () => {
  it("refuses a different amount on the same authorization", async () => {
    const f = await fixture();
    const session = f.sessions.create(
      f.release,
      "stripe",
      30_000,
      f.sessionIssuanceAuthentication,
    );
    const tampered = connectorRequest(f, session);
    await expect(
      f.connector.execute(
        {
          ...tampered,
          executableContent: {
            ...content,
            parameters: { amount: 9999, currency: "usd" },
          },
        },
        f.gatewayAuthentication,
      ),
    ).rejects.toThrow("modified");
    expect(f.credentialUses()).toBe(0);
  });

  it("refuses a different business transaction on the same authorization", async () => {
    const f = await fixture();
    const session = f.sessions.create(
      f.release,
      "stripe",
      30_000,
      f.sessionIssuanceAuthentication,
    );
    await expect(
      f.connector.execute(
        {
          ...connectorRequest(f, session),
          executableContent: { ...content, businessTransactionId: "txn-2" },
        },
        f.gatewayAuthentication,
      ),
    ).rejects.toThrow("modified");
    expect(f.credentialUses()).toBe(0);
  });

  it("refuses a second, different transaction after the first one succeeded", async () => {
    const f = await fixture();
    await f.connector.execute(connectorRequest(f), f.gatewayAuthentication);
    expect(f.credentialUses()).toBe(1);

    const freshSession = f.sessions.create(
      f.release,
      "stripe",
      30_000,
      f.sessionIssuanceAuthentication,
    );
    await expect(
      f.connector.execute(
        {
          ...connectorRequest(f, freshSession),
          executableContent: {
            ...content,
            parameters: { amount: 5000, currency: "usd" },
          },
        },
        f.gatewayAuthentication,
      ),
    ).rejects.toThrow("modified");
    expect(f.credentialUses()).toBe(1);
  });
});
