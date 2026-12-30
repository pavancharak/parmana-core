import { createPublicKey } from "node:crypto";

import type { PolicyChangeApprovalRecord, Signature } from "@parmana/shared";

import { resolvePolicyApprovalKeys } from "./policyApprovalKeysForRuntime.js";

import { CryptoBootstrap } from "./CryptoBootstrap.js";
import { TrustRecordHasher } from "./TrustRecordHasher.js";
import { ArtifactSigner } from "./ArtifactSigner.js";
import { SignatureVerifier } from "./SignatureVerifier.js";
import { SignerBootstrap } from "./SignerBootstrap.js";
import { currentSigningKeyId } from "./KeyProvider.js";
import { canonicalPolicyChangeApprovalRecord } from "./PolicyChangeCanonicalRecord.js";

/**
 * Policy Change cryptographic operations (Policy Governance,
 * maker-checker).
 *
 * Parallel to RefusalCrypto, over PolicyChangeApprovalRecord instead
 * of RefusalRecord. Deliberately reuses the exact same signing stack
 * and DEFAULT_KEY_ID as VerificationCrypto/RefusalCrypto -- see
 * PolicyChangeApprovalRecord's own doc comment: this is the same
 * trust root approvals and refusals already share, not a third key
 * to manage.
 */
export class PolicyChangeCrypto {
  /**
   * @param pinnedKeys The public keys records are verified against, by keyId. Defaults to the
   *   reviewed registry. Tests pass the public key of their own local signer.
   */
  constructor(
    private readonly pinnedKeys: Readonly<
      Record<string, string>
    > = resolvePolicyApprovalKeys(),
  ) {}

  private readonly crypto = CryptoBootstrap.create();

  private readonly signerPromise = SignerBootstrap.create();

  private readonly hasher = new TrustRecordHasher(this.crypto);

  private readonly signer = new ArtifactSigner(this.crypto);

  private readonly verifier = new SignatureVerifier(this.crypto);

  /**
   * Creates the canonical immutable view of a Policy Change Approval
   * Record used for signing/verification. Excludes the signature
   * itself.
   */
  private canonicalRecord(record: PolicyChangeApprovalRecord) {
    // Shared with the public governance log verifier so the two cannot drift.
    return canonicalPolicyChangeApprovalRecord(record);
  }

  /**
   * Hashes arbitrary canonicalized policy content -- the same
   * canonicalization and hash algorithm as every other artifact hash
   * in this codebase, used for PolicyChangeApprovalRecord's
   * contentHashBefore/contentHashAfter (the canonicalized policy.json
   * content immediately before/after an approval, not the approval
   * record itself).
   */
  async hashPolicyContent(content: unknown): Promise<string> {
    return this.hasher.hash(content);
  }

  /**
   * Creates a digital signature over the canonical Policy Change
   * Approval Record.
   */
  async sign(record: PolicyChangeApprovalRecord): Promise<Signature> {
    const keyId = currentSigningKeyId();

    const signer = await this.signerPromise;

    const value = await this.signer.signWithSigner(
      this.canonicalRecord(record),
      keyId,
      signer,
    );

    return {
      algorithm: this.crypto.signature.algorithm,

      keyId,

      value,

      signedAt: new Date(),
    };
  }

  /**
   * Verifies the signature of a Policy Change Approval Record against the reviewed,
   * pinned public key for the keyId the record carries. A keyId with no pinned key verifies
   * nothing: the public key is never fetched from KMS. A deleted or re-pointed alias
   * therefore cannot make an old record unverifiable, and a new signing key cannot verify
   * until a reviewed commit pins it.
   */
  async verify(record: PolicyChangeApprovalRecord): Promise<boolean> {
    // Own properties only: a keyId such as "constructor" must not reach an inherited value.
    if (!Object.hasOwn(this.pinnedKeys, record.signature.keyId)) {
      return false;
    }
    const pinned = this.pinnedKeys[record.signature.keyId];
    if (pinned === undefined) {
      return false;
    }

    return this.verifier.verify(
      this.canonicalRecord(record),
      record.signature.value,
      createPublicKey(pinned),
    );
  }
}
