import { randomUUID } from "node:crypto";
import type { KeyObject } from "node:crypto";

import type {
  ApprovalPayloadV3,
  ApprovalScope,
  SignatureEntry,
  SignedApprovalV3,
} from "@parmana/shared";

import { CanonicalSerializer } from "./CanonicalSerializer.js";
import { TrustRecordHasher } from "./TrustRecordHasher.js";
import { SHA256HashProvider } from "./providers/hash/SHA256HashProvider.js";
import { Dilithium3SignatureProvider } from "./providers/signature/Dilithium3SignatureProvider.js";
import { Ed25519SignatureProvider } from "./providers/signature/Ed25519SignatureProvider.js";
import type { CryptoProvider } from "./providers/CryptoProvider.js";
import type { SignatureProvider } from "./providers/SignatureProvider.js";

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
export function approvalRequestDigest(
  crypto: CryptoProvider,
  facts: ApprovalRequestFacts,
): Promise<string> {
  return new TrustRecordHasher(crypto).hash({
    action: facts.action,
    intentTarget: facts.intentTarget ?? null,
    intentParameters: facts.intentParameters ?? {},
  });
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

/** A key that signs a version-3 approval: its keyId, algorithm provider and private key. */
export interface ApprovalSigningKey {
  readonly keyId: string;
  readonly provider: SignatureProvider;
  readonly privateKey: KeyObject;
}

/** The signature provider for an approver's private key. Ed25519 or ML-DSA-65 only. */
function providerForPrivateKey(privateKey: KeyObject): SignatureProvider {
  if (privateKey.asymmetricKeyType === "ed25519") {
    return new Ed25519SignatureProvider();
  }
  if (privateKey.asymmetricKeyType === "ml-dsa-65") {
    return new Dilithium3SignatureProvider();
  }
  throw new Error(
    "An approver key must be Ed25519 or ML-DSA-65 to sign an approval.",
  );
}

/**
 * Signs an Approval Artifact (version 3, D29 step 4). Run by the approver on
 * their own machine against their own private key, for example through
 * scripts/sign-approval.ts; never runs server side. The caller supplies
 * what is approved; this method supplies the id, nonce and timestamps.
 *
 * `sign` signs with one approver key, as the approval tool does today. The
 * algorithm follows the private key: Ed25519 or ML-DSA-65.
 * `signVersion3` takes any number of keys, one signature entry each, so a
 * hybrid approver key needs no change to the envelope.
 */
export class ApprovalArtifactSigner {
  private readonly serializer = new CanonicalSerializer();

  private readonly newId: () => string;

  /** Identifier source (D35). Defaults to random UUIDs. */
  constructor(ports: { readonly newId?: () => string } = {}) {
    this.newId = ports.newId ?? randomUUID;
  }

  async sign(
    input: ApprovalArtifactSignInput,
    privateKey: KeyObject,
    now: Date = new Date(),
  ): Promise<SignedApprovalV3> {
    return this.signVersion3(
      input,
      [
        {
          keyId: input.keyId,
          provider: providerForPrivateKey(privateKey),
          privateKey,
        },
      ],
      now,
    );
  }

  async signVersion3(
    input: ApprovalArtifactSignInput,
    keys: readonly ApprovalSigningKey[],
    now: Date = new Date(),
  ): Promise<SignedApprovalV3> {
    if (keys.length === 0) {
      throw new Error("An approval needs at least one signing key.");
    }

    if (!Number.isFinite(input.ttlSeconds) || input.ttlSeconds <= 0) {
      throw new Error(`Invalid approval TTL: ${input.ttlSeconds}`);
    }

    const requestDigest = await approvalRequestDigest(
      APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
      input.requestFacts,
    );

    const payload: ApprovalPayloadV3 = {
      version: 3,
      approvalId: this.newId(),
      issuer: { approverId: input.approverId, keyId: input.keyId },
      issuedAt: now.toISOString(),
      expiresAt: new Date(
        now.getTime() + input.ttlSeconds * 1000,
      ).toISOString(),
      capability: input.capability,
      resourceId: input.resourceId,
      requestDigest,
      scope: input.scope,
      nonce: this.newId(),
    };

    const bytes = this.serializer.serialize(payload);

    const signatures: SignatureEntry[] = await Promise.all(
      keys.map(async (key) => ({
        algorithm: key.provider.algorithm as SignatureEntry["algorithm"],
        keyId: key.keyId,
        signature: await key.provider.sign(bytes, key.privateKey),
      })),
    );

    return { payload, signatures };
  }
}
