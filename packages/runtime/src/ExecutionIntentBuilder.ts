import crypto from "node:crypto";

import {
  CryptoBootstrap,
  currentSigningKeyId,
  ExecutionIntentCrypto,
} from "@parmana/crypto";

import type { ExecutionIntent } from "@parmana/shared";

import type { RuntimeContext } from "./context/RuntimeContext.js";

type ExecutionIntentDraft = Omit<ExecutionIntent, "intentHash" | "signature">;

/**
 * Builds the signed Execution Intent (ADR-0012) from the runtime context as it
 * stands immediately before release: after the decision and the signed
 * authorization exist, and before the connector is called.
 *
 * Everything in the intent already exists at that point. The hashes are copied
 * from the signed authorization payload rather than recomputed, so the intent
 * cannot disagree with the authorization it refers to. The execution result
 * and the raw intent parameters are deliberately not included.
 */
export class ExecutionIntentBuilder {
  private readonly crypto = new ExecutionIntentCrypto();

  private readonly clock: () => Date;
  private readonly newId: () => string;

  /**
   * Issuance clock and identifier source (D35). Defaults are the system
   * clock and random UUIDs; the intent's decision content never reads them.
   */
  constructor(
    ports: { readonly clock?: () => Date; readonly newId?: () => string } = {},
  ) {
    this.clock = ports.clock ?? (() => new Date());
    this.newId = ports.newId ?? (() => crypto.randomUUID());
  }

  async build(context: RuntimeContext): Promise<ExecutionIntent> {
    const authorization = context.authorization;

    if (!authorization) {
      throw new Error(
        "A signed execution authorization is required to build an Execution Intent.",
      );
    }

    const payload = authorization.payload;

    const now = this.clock();

    const draft: ExecutionIntentDraft = {
      intentId: this.newId(),

      businessTransactionId: context.transaction.businessTransactionId,

      decisionId: context.decision.decisionId,

      authorizationId: payload.authorizationId,

      policyName: payload.policyName,

      policyVersion: payload.policyVersion,

      ...(payload.policyContentHash !== undefined && {
        policyContentHash: payload.policyContentHash,
      }),

      ...(payload.signalsHash !== undefined && {
        signalsHash: payload.signalsHash,
      }),

      businessTransactionHash: payload.businessTransactionHash,

      action: context.transaction.intent.action,

      target: context.transaction.intent.target,

      ...(payload.submittedBy !== undefined && {
        submittedBy: payload.submittedBy,
      }),

      ...(payload.grantedCapability !== undefined && {
        grantedCapability: payload.grantedCapability,
      }),

      createdAt: now,
    };

    const unsigned = {
      ...draft,

      intentHash: "",

      signature: {
        algorithm: CryptoBootstrap.create().signature.algorithm,

        keyId: currentSigningKeyId(),

        value: "",

        signedAt: now,
      },
    };

    const intentHash = await this.crypto.hash(unsigned);

    const withHash = {
      ...unsigned,

      intentHash,
    };

    const signature = await this.crypto.sign(withHash);

    return {
      ...withHash,

      signature,
    };
  }
}
