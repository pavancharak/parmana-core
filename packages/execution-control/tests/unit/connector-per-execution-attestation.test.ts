import { generateKeyPairSync } from "node:crypto";

import { AuthorizationSigner, CryptoBootstrap } from "@parmana/crypto";
import type { ExecutableContent, ExecutionResult } from "@parmana/shared";
import { describe, expect, it } from "vitest";

import {
  DefaultConnectorPolicy,
  ExecutionControlService,
  GATEWAY_ATTESTATION_TTL_MS,
  GatewayAttestationSigner,
  InMemoryConnectorRegistry,
  InMemoryCredentialVault,
  InMemoryGatewaySessionStore,
  InMemorySecureConnector,
  MemoryExecutionAuditSink,
  SignedTokenConnectorAuthenticator,
  type Clock,
  type ConnectorIdentity,
  type ExecutionRelease,
  type GatewayIdentity,
  type IdGenerator,
} from "../../src/index.js";

class ManualClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return this.current;
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  generate(): string {
    this.counter += 1;
    return `nonce-${this.counter}`;
  }
}

const STARTUP_AT = "2026-01-01T00:00:00Z";

const content: ExecutableContent = {
  businessTransactionId: "txn-attest-1",
  action: "CreateCharge",
  target: "stripe/account/1",
  parameters: { amount: 1000, currency: "usd" },
};

/**
 * Builds the control path as production does: a signed-attestation
 * authenticator, and a connector that holds no startup attestation of its
 * own. Each execution must carry its own attestation on the request.
 */
async function fixture() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const clock = new ManualClock(new Date(STARTUP_AT));

  const authorization = await new AuthorizationSigner(
    CryptoBootstrap.create(),
  ).sign(
    {
      decisionId: "decision-attest-1",
      decisionOutcome: "APPROVED",
      businessTransactionId: content.businessTransactionId,
      policyName: "payments",
      policyVersion: "1.0.0",
      executableContent: content,
    },
    privateKey,
    "key-1",
    3600,
  );

  const gatewayIdentity: GatewayIdentity = {
    gatewayId: "gateway-attest",
    publicIdentity: "spiffe://parmana/gateway",
    authenticationMetadata: {},
  };
  const connectorIdentity: ConnectorIdentity = {
    connectorId: "stripe",
    publicIdentity: "spiffe://parmana/connectors/stripe",
    authenticationMetadata: {},
  };

  const sessionIssuanceAuthentication = Object.freeze({
    capability: "session-issuer",
  });
  const sessions = new InMemoryGatewaySessionStore(
    sessionIssuanceAuthentication,
  );

  const authenticator = new SignedTokenConnectorAuthenticator(
    gatewayIdentity,
    publicKey,
    [connectorIdentity],
    clock,
  );

  const vault = new InMemoryCredentialVault();
  vault.setCredential("stripe", {
    value: Object.freeze({ apiKey: "connector-secret" }),
  });

  let executions = 0;
  const connector = new InMemorySecureConnector({
    identity: connectorIdentity,
    capabilities: ["CreateCharge"],
    policy: new DefaultConnectorPolicy(authenticator, sessions),
    credentialVault: vault,
    executor: {
      async execute(executableContent): Promise<ExecutionResult> {
        executions += 1;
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

  // The attestation the Gateway mints for this execution, at mint time.
  const mint = (authorizationId: string) =>
    new GatewayAttestationSigner(clock, new SequentialIdGenerator()).sign(
      gatewayIdentity.gatewayId,
      authorizationId,
      privateKey,
    );

  return {
    clock,
    release,
    service,
    mint,
    authorizationId: authorization.payload.authorizationId,
    executions: () => executions,
  };
}

describe("per-execution Gateway attestation", () => {
  it("accepts an attestation minted long after startup, which a static startup value could not", async () => {
    const f = await fixture();

    // Well past the attestation TTL: a static startup attestation would
    // have expired by now and been refused on every execution.
    f.clock.advanceMs(GATEWAY_ATTESTATION_TTL_MS * 10);

    const attestation = await f.mint(f.authorizationId);
    await expect(
      f.service.execute(f.release, attestation),
    ).resolves.toMatchObject({ success: true });
    expect(f.executions()).toBe(1);
  });

  it("refuses an attestation that has itself expired", async () => {
    const f = await fixture();

    const attestation = await f.mint(f.authorizationId);
    f.clock.advanceMs(GATEWAY_ATTESTATION_TTL_MS + 1_000);

    await expect(f.service.execute(f.release, attestation)).rejects.toThrow(
      /unauthenticated Gateway/,
    );
    expect(f.executions()).toBe(0);
  });

  it("refuses a Promise passed where an attestation is expected", async () => {
    const f = await fixture();

    // Forgetting to await the mint stores a Promise, not an attestation.
    const unawaited = f.mint(f.authorizationId);

    await expect(f.service.execute(f.release, unawaited)).rejects.toThrow(
      /unauthenticated Gateway/,
    );
    expect(f.executions()).toBe(0);
    await unawaited;
  });
});
