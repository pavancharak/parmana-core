/**
 * Parmana Signature.
 *
 * Cryptographic signature over a canonical Execution Trust Record,
 * proving it was produced by Parmana and has not been modified since
 * signing. See schemas/common/execution-trust-record.schema.json's
 * `signature` property.
 */

export type SignatureAlgorithm =
  "ed25519" | "ecdsa-p256" | "ml-dsa-65" | "ml-dsa-87" | "slh-dsa-sha2-128s";

export interface Signature {
  readonly algorithm: SignatureAlgorithm;

  readonly keyId: string;

  readonly value: string;

  readonly signedAt: Date;
}
