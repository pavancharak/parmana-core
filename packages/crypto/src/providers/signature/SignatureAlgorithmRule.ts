import type { KeyObject } from "node:crypto";

import { SignatureAlgorithms, type SignatureAlgorithm } from "@parmana/shared";

import { Dilithium3SignatureProvider } from "./Dilithium3SignatureProvider.js";
import { Ed25519SignatureProvider } from "./Ed25519SignatureProvider.js";
import type { SignatureProvider } from "../SignatureProvider.js";

/**
 * The one rule for signature algorithms. Every path that signs, verifies,
 * generates, registers or checks a key reads this module: the algorithm of a
 * key is its own type, and the provider for an algorithm is in one table.
 * Adding an algorithm is one entry in SignatureAlgorithms and one entry in
 * SIGNATURE_PROVIDERS below. The compiler refuses a missing entry.
 *
 * Code outside this module should use SignatureAlgorithms constants, not
 * string literals. scripts/ and packages/crypto/tests guard against drift
 * (algorithm-literal-ratchet.test.ts).
 */
const SIGNATURE_PROVIDERS: Readonly<
  Record<SignatureAlgorithm, () => SignatureProvider>
> = {
  [SignatureAlgorithms.ED25519]: () => new Ed25519SignatureProvider(),
  [SignatureAlgorithms.ML_DSA_65]: () => new Dilithium3SignatureProvider(),
};

/** Every signature algorithm this server signs and verifies with. */
export const SIGNATURE_ALGORITHMS: readonly SignatureAlgorithm[] =
  Object.values(SignatureAlgorithms);

/** True when the value names a signature algorithm this server signs and verifies with. */
export function isSignatureAlgorithm(
  value: string | undefined,
): value is SignatureAlgorithm {
  return (
    value !== undefined &&
    (SIGNATURE_ALGORITHMS as readonly string[]).includes(value)
  );
}

/**
 * The algorithm of a key, public or private, from the key's own type.
 * Undefined when this server does not sign or verify with that type.
 */
export function algorithmOfKey(key: KeyObject): SignatureAlgorithm | undefined {
  const type = key.asymmetricKeyType;
  return isSignatureAlgorithm(type) ? type : undefined;
}

/** The provider that signs and verifies with the algorithm, or undefined when unsupported. */
export function signatureProviderFor(
  algorithm: string,
): SignatureProvider | undefined {
  if (!isSignatureAlgorithm(algorithm)) {
    return undefined;
  }
  return SIGNATURE_PROVIDERS[algorithm]();
}
