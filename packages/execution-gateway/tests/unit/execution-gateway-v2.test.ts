import { generateKeyPairSync, type KeyObject } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  AuthorizationSigner,
  CryptoBootstrap,
  Dilithium3SignatureProvider,
  Ed25519SignatureProvider,
  TrustRecordHasher,
  type KeyProvider,
} from "@parmana/crypto";

import { MemoryNonceStore } from "@parmana/envelope-verifier";

import type { ExecutionRequest } from "@parmana/execution-system";

import type {
  AnySignedExecutionAuthorization,
  ExecutableContent,
  ExecutionResult,
} from "@parmana/shared";

import type { Connector, ConnectorRequest } from "../../src/index.js";
import { ExecutionGateway } from "../../src/index.js";

/**
 * D29 step 2c: the gateway accepts a version-2 authorization end to end.
 * A hybrid (ed25519 + ml-dsa-65) envelope is verified per entry through
 * keyProvider and released to the connector.
 */

const CONTENT: ExecutableContent = {
  businessTransactionId: "txn-gateway-v2",
  action: "TransferFunds",
  target: "account/12345",
  parameters: { amount: 100 },
};

class RecordingConnector implements Connector {
  public lastRequest?: ConnectorRequest;

  async execute(request: ConnectorRequest): Promise<ExecutionResult> {
    this.lastRequest = request;
    return {
      businessTransactionId: request.transaction.businessTransactionId,
      action: request.transaction.action,
      target: request.transaction.target,
      parameters: request.transaction.parameters,
      success: true,
      executedAt: new Date(),
      metadata: {},
    };
  }
}

function keyProviderFor(map: Record<string, KeyObject>): KeyProvider {
  return {
    getPublicKey: async (keyId: string) => {
      const key = map[keyId];
      if (!key) throw new Error(`unknown key ${keyId}`);
      return key;
    },
  } as unknown as KeyProvider;
}

async function signHybrid(
  classical: KeyObject,
  pq: KeyObject,
  content: ExecutableContent = CONTENT,
): Promise<AnySignedExecutionAuthorization> {
  const crypto = CryptoBootstrap.create();
  const signer = new AuthorizationSigner(crypto);
  return signer.signVersion2(
    {
      decisionId: "decision-v2",
      decisionOutcome: "APPROVED",
      businessTransactionId: content.businessTransactionId,
      policyName: "policy-a",
      policyVersion: "1.0.0",
      signalsHash: await new TrustRecordHasher(crypto).hash({}),
      executableContent: content,
    },
    [
      {
        keyId: "k-ed",
        provider: new Ed25519SignatureProvider(),
        privateKey: classical,
      },
      {
        keyId: "k-pq",
        provider: new Dilithium3SignatureProvider(),
        privateKey: pq,
      },
    ],
    60,
  ) as unknown as Promise<AnySignedExecutionAuthorization>;
}

function buildRequest(
  content: ExecutableContent,
  authorization: AnySignedExecutionAuthorization,
): ExecutionRequest {
  return {
    businessTransactionId: content.businessTransactionId,
    action: content.action,
    target: content.target,
    parameters: content.parameters,
    authorization,
  } as unknown as ExecutionRequest;
}

describe("ExecutionGateway, version-2 authorizations (D29 step 2c)", () => {
  it("releases a hybrid version-2 authorization to the connector", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const authorization = await signHybrid(classical.privateKey, pq.privateKey);

    const connector = new RecordingConnector();
    const gateway = new ExecutionGateway({
      allowUnverifiedSignals: true,
      allowUnverifiedPolicy: true,
      publicKey: classical.publicKey,
      keyProvider: keyProviderFor({
        "k-ed": classical.publicKey,
        "k-pq": pq.publicKey,
      }),
      nonceStore: new MemoryNonceStore(),
      connector,
    });

    const result = await gateway.execute(buildRequest(CONTENT, authorization));

    expect(result.success).toBe(true);
    expect(connector.lastRequest?.verification.valid).toBe(true);
    expect(connector.lastRequest?.authorization.payload.version).toBe(2);
  });

  it("rejects a version-2 authorization whose payload was altered after signing", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const authorization = await signHybrid(classical.privateKey, pq.privateKey);

    const tampered = {
      ...authorization,
      payload: { ...authorization.payload, policyVersion: "9.9.9" },
    } as AnySignedExecutionAuthorization;

    const connector = new RecordingConnector();
    const gateway = new ExecutionGateway({
      allowUnverifiedSignals: true,
      allowUnverifiedPolicy: true,
      publicKey: classical.publicKey,
      keyProvider: keyProviderFor({
        "k-ed": classical.publicKey,
        "k-pq": pq.publicKey,
      }),
      nonceStore: new MemoryNonceStore(),
      connector,
    });

    await expect(
      gateway.execute(buildRequest(CONTENT, tampered)),
    ).rejects.toThrow("signatureVerified");
    expect(connector.lastRequest).toBeUndefined();
  });
});
