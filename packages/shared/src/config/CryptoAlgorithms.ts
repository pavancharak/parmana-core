/**
 * Canonical hash algorithms supported by Parmana.
 *
 * New algorithms are additive.
 */
export const HashAlgorithms = {
  SHA256: "sha256",
} as const;

export type HashAlgorithm =
  (typeof HashAlgorithms)[keyof typeof HashAlgorithms];

/**
 * Canonical signature algorithms.
 */
export const SignatureAlgorithms = {
  ED25519: "ed25519",

  //
  // Post-Quantum Ready
  //
  ML_DSA_65: "ml-dsa-65",
} as const;

export type SignatureAlgorithm =
  (typeof SignatureAlgorithms)[keyof typeof SignatureAlgorithms];

/**
 * Crypto signing modes.
 *
 * single: exactly one SignatureProvider (PRIMARY_SIGNATURE_PROVIDER)
 * signs and verifies everything -- today's behavior, unchanged.
 *
 * hybrid: PRIMARY_SIGNATURE_PROVIDER and SECONDARY_SIGNATURE_PROVIDER
 * both sign Execution Trust Records and Receipts; verification
 * requires both to pass. See HybridSignatureProvider (@parmana/crypto).
 */
export const CryptoModes = {
  SINGLE: "single",
  HYBRID: "hybrid",
} as const;

export type CryptoMode = (typeof CryptoModes)[keyof typeof CryptoModes];
