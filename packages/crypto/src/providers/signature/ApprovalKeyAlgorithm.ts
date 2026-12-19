import type { KeyObject } from "node:crypto";

import { SignatureAlgorithms, type SignatureAlgorithm } from "@parmana/shared";

import { Dilithium3SignatureProvider } from "./Dilithium3SignatureProvider.js";
import { Ed25519SignatureProvider } from "./Ed25519SignatureProvider.js";
import type { SignatureProvider } from "../SignatureProvider.js";

/**
 * The single list of signature algorithms an approver key may use, and
 * the provider that signs and verifies with each one. Every path that
 * accepts, signs, verifies or registers an approver key reads this table,
 * so adding an algorithm is one entry here and nowhere else. The key's
 * own type decides the algorithm, so a key cannot be presented under a
 * weaker one (D29 step 4).
 */
const APPROVAL_SIGNATURE_PROVIDERS: Readonly<
  Record<SignatureAlgorithm, () => SignatureProvider>
> = {
  [SignatureAlgorithms.ED25519]: () => new Ed25519SignatureProvider(),
  [SignatureAlgorithms.ML_DSA_65]: () => new Dilithium3SignatureProvider(),
};

/** The algorithms an approver key may use. */
export const APPROVAL_KEY_ALGORITHMS: readonly SignatureAlgorithm[] =
  Object.values(SignatureAlgorithms);

/** True when the value names an algorithm approvals are signed and verified with. */
export function isApprovalAlgorithm(
  value: string,
): value is SignatureAlgorithm {
  return (APPROVAL_KEY_ALGORITHMS as readonly string[]).includes(value);
}

/**
 * The algorithm of an approver key, public or private, from the key's own
 * type. Undefined when approvals are not signed or verified with that type.
 */
export function approvalAlgorithmOf(
  key: KeyObject,
): SignatureAlgorithm | undefined {
  const type = key.asymmetricKeyType;

  return type !== undefined && isApprovalAlgorithm(type) ? type : undefined;
}

/** The provider that signs and verifies approvals with the algorithm, or undefined when unsupported. */
export function approvalSignatureProviderFor(
  algorithm: string,
): SignatureProvider | undefined {
  if (!isApprovalAlgorithm(algorithm)) {
    return undefined;
  }

  return APPROVAL_SIGNATURE_PROVIDERS[algorithm]();
}
