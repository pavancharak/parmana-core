import type { KeyObject } from "node:crypto";

import { CanonicalSerializer } from "./CanonicalSerializer.js";

import type { SignatureProvider } from "./providers/SignatureProvider.js";

/**
 * Payload version of the envelope that carries a `signatures` array (D29
 * option 2). Version 1 keeps its single `signature` field and is verified by
 * AuthorizationVerifier, unchanged.
 */
export const ENVELOPE_PAYLOAD_VERSION = 2;

/**
 * One entry of the `signatures` array. Each entry names its algorithm and
 * key ID, so verification uses the recorded values, never the current
 * configuration (CRYPTO_AGILITY_PLAN principle 1).
 */
export interface AuthorizationSignatureEntry {
  readonly algorithm: string;
  readonly keyId: string;
  readonly signature: string;
}

/**
 * The key material a verifier needs for one entry. The resolver maps a
 * recorded keyId to the provider for its algorithm and the public key.
 * Returning undefined means the key is unknown, and the entry fails.
 */
export interface ResolvedVerificationKey {
  readonly signature: SignatureProvider;
  readonly publicKey: KeyObject;
}

export type VerificationKeyResolver = (
  keyId: string,
) => ResolvedVerificationKey | undefined;

export interface AuthorizationEnvelopeVerificationResult {
  readonly valid: boolean;

  readonly checks: {
    readonly versionSupported: boolean;
    readonly signaturesPresent: boolean;
    readonly allSignaturesVerified: boolean;
    readonly notExpired: boolean;
  };
}

/**
 * Verifies a version-2 authorization envelope.
 *
 * Every entry must verify, so a single failing algorithm fails the envelope
 * (the same rule hybrid trust records use). Each entry is checked against
 * the algorithm its key was registered for: an entry that names a different
 * algorithm from its key is refused (downgrade guard).
 *
 * Fails closed on the version first. Once the version is confirmed, every
 * entry and the expiry are evaluated; there is no early return between
 * them, matching AuthorizationVerifier.
 */
export class AuthorizationEnvelopeVerifier {
  constructor(private readonly serializer = new CanonicalSerializer()) {}

  async verify(
    payload: { readonly version: unknown; readonly expiresAt: string },
    signatures: readonly AuthorizationSignatureEntry[] | undefined,
    resolveKey: VerificationKeyResolver,
    now: Date = new Date(),
  ): Promise<AuthorizationEnvelopeVerificationResult> {
    const versionSupported = payload.version === ENVELOPE_PAYLOAD_VERSION;

    if (!versionSupported) {
      return {
        valid: false,
        checks: {
          versionSupported: false,
          signaturesPresent: false,
          allSignaturesVerified: false,
          notExpired: false,
        },
      };
    }

    const entries = Array.isArray(signatures) ? signatures : [];
    const signaturesPresent = entries.length > 0;

    const bytes = this.serializer.serialize(payload);

    const outcomes = await Promise.all(
      entries.map(async (entry) => {
        const resolved = resolveKey(entry.keyId);

        if (!resolved) {
          return false;
        }

        if (resolved.signature.algorithm !== entry.algorithm) {
          return false;
        }

        return resolved.signature.verify(
          bytes,
          entry.signature,
          resolved.publicKey,
        );
      }),
    );

    const allSignaturesVerified =
      signaturesPresent && outcomes.every((ok) => ok === true);

    const expiry = Date.parse(payload.expiresAt);
    const notExpired = Number.isFinite(expiry) && now.getTime() < expiry;

    return {
      valid: allSignaturesVerified && notExpired,
      checks: {
        versionSupported,
        signaturesPresent,
        allSignaturesVerified,
        notExpired,
      },
    };
  }
}
