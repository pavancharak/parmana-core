import crypto from "node:crypto";

import {
  CryptoBootstrap,
  currentSigningKeyId,
  RefusalCrypto,
} from "@parmana/crypto";

import {
  Decision,
  RefusalRecord,
  type RefusalBindingViolation,
  type RefusalIntentSnapshot,
} from "@parmana/shared";

/**
 * Internal draft used during construction.
 */
type RefusalRecordDraft = Omit<
  RefusalRecord,
  "refusalRecordHash" | "signature"
>;

/**
 * Builds and signs the canonical Refusal Record (RFC-0021).
 *
 * Parallel to BusinessTrustRecordBuilder: builds a draft, hashes it,
 * signs it, returns the completed immutable record. Does not persist
 * anything — the caller (RuntimeEngine) owns the fail-open write
 * semantics RFC-0021 §6 requires.
 */
export class RefusalRecordBuilder {
  private readonly crypto = new RefusalCrypto();

  private readonly clock: () => Date;
  private readonly newId: () => string;

  /**
   * Issuance clock and identifier source (D35). Defaults are the system
   * clock and random UUIDs; the refusal's decision content never reads them.
   */
  constructor(
    ports: { readonly clock?: () => Date; readonly newId?: () => string } = {},
  ) {
    this.clock = ports.clock ?? (() => new Date());
    this.newId = ports.newId ?? (() => crypto.randomUUID());
  }

  async build(
    businessTransactionId: string,
    decision: Decision,
    evaluatedIntent: RefusalIntentSnapshot,
    bindingViolations: readonly RefusalBindingViolation[] | undefined,
    submittedBy: string | undefined,
    policyContentHash?: string,
  ): Promise<RefusalRecord> {
    const now = this.clock();

    const draft: RefusalRecordDraft = {
      refusalRecordId: this.newId(),

      businessTransactionId,

      decision,

      evaluatedIntent,

      // exactOptionalPropertyTypes: omit the key entirely rather than
      // assign it `undefined` -- an absent bindingViolations means
      // "not a binding-violation REJECT," never a present-but-empty
      // marker.
      ...(bindingViolations && bindingViolations.length > 0
        ? { bindingViolations }
        : {}),

      ...(submittedBy !== undefined ? { submittedBy } : {}),
      ...(policyContentHash !== undefined ? { policyContentHash } : {}),

      createdAt: now,
    };

    //
    // Temporary Refusal Record for hashing.
    //
    const refusalRecord = {
      ...draft,

      refusalRecordHash: "",

      signature: {
        algorithm: CryptoBootstrap.create().signature.algorithm,

        keyId: currentSigningKeyId(),

        value: "",

        signedAt: now,
      },
    };

    const refusalRecordHash = await this.crypto.hash(refusalRecord);

    const recordWithHash = {
      ...refusalRecord,

      refusalRecordHash,
    };

    const signature = await this.crypto.sign(recordWithHash);

    return {
      ...recordWithHash,

      signature,
    };
  }
}
