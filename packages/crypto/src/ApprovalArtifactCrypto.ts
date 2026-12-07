import { randomUUID } from "node:crypto";
import type { KeyObject } from "node:crypto";

import type {
  ApprovalPayload,
  ApprovalScope,
  SignedApproval,
} from "@parmana/shared";

import { ArtifactSigner } from "./ArtifactSigner.js";
import { TrustRecordHasher } from "./TrustRecordHasher.js";
import { SHA256HashProvider } from "./providers/hash/SHA256HashProvider.js";
import { Ed25519SignatureProvider } from "./providers/signature/Ed25519SignatureProvider.js";
import type { CryptoProvider } from "./providers/CryptoProvider.js";

/**
 * Approval Artifact keys belong to people (a manager, a finance lead),
 * never to Parmana's runtime, so they are always Ed25519, whatever this
 * server's own PRIMARY_SIGNATURE_PROVIDER is. The same reasoning as
 * PolicyChangeStepUpAuthorizationCrypto.ts: the approver signs on their
 * own machine and must not depend on the server's configuration, and
 * the server must verify with the same algorithm the approver used.
 *
 * Pass this to ApprovalVerifier as its crypto provider.
 */
export const APPROVAL_ARTIFACT_CRYPTO_PROVIDER: CryptoProvider = {
  hash: new SHA256HashProvider(),
  signature: new Ed25519SignatureProvider(),
};

/**
 * The facts of a request that an approval covers. The business transaction ID is deliberately
 * excluded, so an agent that re-sends a refused request under a new ID can still use an approval for
 * the same action.
 */
export interface ApprovalRequestFacts {
  readonly action: string;
  readonly intentTarget?: string | undefined;
  readonly intentParameters?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * SHA-256 of the canonical JSON form of the request facts. The approver's signing tool and the verifier
 * both call this, so they always agree.
 */
export async function approvalRequestDigest(
  crypto: CryptoProvider,
  facts: ApprovalRequestFacts,
): Promise<string> {
  assertBindable(facts.intentParameters, "intentParameters");

  return new TrustRecordHasher(crypto).hash({
    action: facts.action,
    intentTarget: facts.intentTarget ?? null,
    intentParameters: facts.intentParameters ?? {},
  });
}

/**
 * JSON has no NaN or Infinity: both are written as null. A parameter changed from NaN to null would then keep the
 * same digest, so a value that cannot be told apart from another is refused instead of hashed.
 */
function assertBindable(value: unknown, path: string): void {
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new TypeError(
      `${path} is not a finite number, so it cannot be bound to an approval`,
    );
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertBindable(item, `${path}[${index}]`));
    return;
  }
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    for (const [key, item] of Object.entries(value)) {
      assertBindable(item, `${path}.${key}`);
    }
  }
}

export interface ApprovalArtifactSignInput {
  /** The full request the approver reviewed. Its digest is signed into the approval. */
  readonly requestFacts: ApprovalRequestFacts;
  readonly approverId: string;
  readonly keyId: string;
  readonly capability: string;
  readonly resourceId: string;
  readonly scope: ApprovalScope;
  readonly ttlSeconds: number;
}

/**
 * Signs an Approval Artifact (SignedApproval). Run by the approver on
 * their own machine against their own private key, for example through
 * scripts/sign-approval.ts; never runs server side. The caller supplies
 * what is approved; this method supplies the id, nonce and timestamps.
 */
export class ApprovalArtifactSigner {
  private readonly signer = new ArtifactSigner(
    APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  );

  async sign(
    input: ApprovalArtifactSignInput,
    privateKey: KeyObject,
    now: Date = new Date(),
  ): Promise<SignedApproval> {
    if (!Number.isFinite(input.ttlSeconds) || input.ttlSeconds <= 0) {
      throw new Error(`Invalid approval TTL: ${input.ttlSeconds}`);
    }

    const requestDigest = await approvalRequestDigest(
      APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
      input.requestFacts,
    );

    const payload: ApprovalPayload = {
      version: 2,
      approvalId: randomUUID(),
      issuer: { approverId: input.approverId, keyId: input.keyId },
      issuedAt: now.toISOString(),
      expiresAt: new Date(
        now.getTime() + input.ttlSeconds * 1000,
      ).toISOString(),
      capability: input.capability,
      resourceId: input.resourceId,
      requestDigest,
      scope: input.scope,
      nonce: randomUUID(),
    };

    const value = await this.signer.sign(payload, privateKey);

    return {
      payload,
      signature: {
        algorithm: APPROVAL_ARTIFACT_CRYPTO_PROVIDER.signature.algorithm,
        keyId: input.keyId,
        value,
        signedAt: now,
      },
    };
  }
}
