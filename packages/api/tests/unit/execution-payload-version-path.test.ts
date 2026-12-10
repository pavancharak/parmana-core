import { describe, expect, it } from "vitest";

import {
  CryptoBootstrap,
  SignerBootstrap,
  TrustRecordHasher,
} from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import {
  ExecutionGateway,
  type Connector,
  type ConnectorRequest,
} from "@parmana/execution-gateway";
import { RuntimeAuthorizationSigner } from "@parmana/runtime";
import type { ExecutableContent, ExecutionResult } from "@parmana/shared";

/**
 * D29 step 7 (end-to-end, flag on): the runtime signs the execution
 * authorization as the configured payload version, and the gateway releases
 * it to the connector. Version 2 is what EXECUTION_AUTHORIZATION_PAYLOAD_VERSION=2
 * produces. Version 1 stays released as before.
 */

const CONTENT: ExecutableContent = {
  businessTransactionId: "txn-flag-path",
  action: "erp:create-invoice",
  target: "customer-42",
  parameters: { amount: 1 },
};

// The signals the decision rests on: none, hashed the way the gateway checks them.
const SIGNALS_HASH = await new TrustRecordHasher(CryptoBootstrap.create()).hash(
  {},
);

const input = {
  decisionId: "decision-flag-path",
  decisionOutcome: "APPROVED" as const,
  businessTransactionId: CONTENT.businessTransactionId,
  policyName: "policy-a",
  policyVersion: "1.0.0",
  signalsHash: SIGNALS_HASH,
  executableContent: CONTENT,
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

async function gatewayFor(connector: Connector) {
  const signer = await SignerBootstrap.create();
  const publicKey = await signer.getPublicKey("default");
  return new ExecutionGateway({
    allowUnverifiedSignals: true,
    allowUnverifiedPolicy: true,
    publicKey,
    keyProvider: {
      getPublicKey: async () => publicKey,
    } as never,
    nonceStore: new MemoryNonceStore(),
    connector,
  });
}

const resolver = { resolveKeyId: async () => "default" };

describe("runtime signer to gateway, by payload version (D29 step 7)", () => {
  it("releases a version 2 authorization signed by the runtime", async () => {
    const authorization = await new RuntimeAuthorizationSigner(
      resolver,
      2,
    ).sign(input, 60);
    const connector = new RecordingConnector();
    const gateway = await gatewayFor(connector);

    const result = await gateway.execute({
      businessTransactionId: CONTENT.businessTransactionId,
      action: CONTENT.action,
      target: CONTENT.target,
      parameters: CONTENT.parameters,
      authorization,
    } as never);

    expect(authorization.payload.version).toBe(2);
    expect(result.success).toBe(true);
    expect(connector.lastRequest?.authorization.payload.version).toBe(2);
  });

  it("still releases a version 1 authorization signed by the runtime", async () => {
    const authorization = await new RuntimeAuthorizationSigner(
      resolver,
      1,
    ).sign(input, 60);
    const connector = new RecordingConnector();
    const gateway = await gatewayFor(connector);

    const result = await gateway.execute({
      businessTransactionId: CONTENT.businessTransactionId,
      action: CONTENT.action,
      target: CONTENT.target,
      parameters: CONTENT.parameters,
      authorization,
    } as never);

    expect(result.success).toBe(true);
    expect(connector.lastRequest?.authorization.payload.version).toBe(1);
  });
});
