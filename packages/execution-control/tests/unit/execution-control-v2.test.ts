import { generateKeyPairSync } from "node:crypto";

import {
  AuthorizationSigner,
  CryptoBootstrap,
  Ed25519SignatureProvider,
} from "@parmana/crypto";
import type {
  AnySignedExecutionAuthorization,
  ExecutableContent,
  ExecutionResult,
} from "@parmana/shared";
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

/**
 * D29 step 9: a version 2 release creates a session and runs the connector
 * through ExecutionControlService, the same as a version 1 release. This is
 * the session path the flag-on production configuration takes.
 */

const content: ExecutableContent = {
  businessTransactionId: "txn-v2-control",
  action: "CreateCharge",
  target: "stripe/account/1",
  parameters: { amount: 1000, currency: "usd" },
};

async function fixture(version: 1 | 2) {
  const { privateKey } = generateKeyPairSync("ed25519");
  const input = {
    decisionId: "decision-v2-control",
    decisionOutcome: "APPROVED" as const,
    businessTransactionId: content.businessTransactionId,
    policyName: "payments",
    policyVersion: "1.0.0",
    executableContent: content,
  };
  const signer = new AuthorizationSigner(CryptoBootstrap.create());
  const authorization: AnySignedExecutionAuthorization =
    version === 2
      ? ((await signer.signVersion2(
          input,
          [
            {
              keyId: "key-1",
              provider: new Ed25519SignatureProvider(),
              privateKey,
            },
          ],
          60,
        )) as unknown as AnySignedExecutionAuthorization)
      : ((await signer.sign(
          input,
          privateKey,
          "key-1",
          60,
        )) as AnySignedExecutionAuthorization);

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
    gatewayAuthentication,
    credentialVault: vault,
    executor: {
      async execute(executableContent): Promise<ExecutionResult> {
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
  const service = new ExecutionControlService({
    // Unit test of control logic; release verification is tested elsewhere.
    verifyRelease: async () => {},
    gatewayIdentity,
    authenticator,
    registry: new InMemoryConnectorRegistry([connector]),
    sessions,
    audit: new MemoryExecutionAuditSink(),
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
    service,
    release,
    credentialUses: () => credentialUses,
  };
}

function connectorRequest(
  f: Awaited<ReturnType<typeof fixture>>,
): GatewayExecutionRequest {
  const session = f.sessions.create(
    f.release,
    "stripe",
    30_000,
    f.sessionIssuanceAuthentication,
  );
  return {
    authorization: f.authorization,
    executableContent: content,
    verifiedTransaction: f.release.verifiedTransaction,
    executionTimestamp: f.release.executionTimestamp,
    gatewayIdentity: f.gatewayIdentity,
    gatewaySession: session,
  } as GatewayExecutionRequest;
}

describe("execution control, version 2 releases (D29 step 9)", () => {
  it("runs a version 2 release through the connector and uses the credential once", async () => {
    const f = await fixture(2);

    await expect(
      f.service.execute(f.release, f.gatewayAuthentication),
    ).resolves.toMatchObject({ success: true });
    expect(f.release.authorization.payload.version).toBe(2);
    expect(f.credentialUses()).toBe(1);
    expect(JSON.stringify(f.release)).not.toContain("connector-secret");
  });

  it("rejects an unauthenticated gateway for a version 2 release", async () => {
    const f = await fixture(2);

    await expect(
      f.service.execute(f.release, { token: "gateway-only" }),
    ).rejects.toThrow("unauthenticated Gateway");
    expect(f.credentialUses()).toBe(0);
  });

  it("refuses a reused session for a version 2 release", async () => {
    const f = await fixture(2);
    const request = connectorRequest(f);

    await f.connector.execute(request, f.gatewayAuthentication);
    await expect(
      f.connector.execute(request, f.gatewayAuthentication),
    ).rejects.toThrow("reused");
    expect(f.credentialUses()).toBe(1);
  });

  it("still runs a version 1 release through the same service", async () => {
    const f = await fixture(1);

    await expect(
      f.service.execute(f.release, f.gatewayAuthentication),
    ).resolves.toMatchObject({ success: true });
    expect(f.credentialUses()).toBe(1);
  });
});
