import type { KeyObject } from "node:crypto";

import {
  Dilithium3SignatureProvider,
  Ed25519SignatureProvider,
} from "@parmana/crypto";
import { SignatureAlgorithms } from "@parmana/shared";

export interface InboundSigners {
  readonly sign: (bytes: Uint8Array) => Promise<string>;
  readonly signSecondary: (bytes: Uint8Array) => Promise<string>;
}

/**
 * The inbound decision signers: the Ed25519 primary and the ML-DSA-65 secondary,
 * each through its provider. Each key must be of the type its signature names.
 * A key of any other type is refused, so no decision is ever signed with an
 * algorithm the verifiers do not expect.
 */
export function inboundSignersFromKeys(
  primaryKey: KeyObject,
  secondaryKey: KeyObject,
): InboundSigners {
  if (primaryKey.asymmetricKeyType !== SignatureAlgorithms.ED25519) {
    throw new Error(
      `INBOUND_AUDIENCE is set, but the gateway key is ${primaryKey.asymmetricKeyType}, not Ed25519.`,
    );
  }
  if (secondaryKey.asymmetricKeyType !== SignatureAlgorithms.ML_DSA_65) {
    throw new Error(
      `INBOUND_AUDIENCE is set, but the secondary key is ${secondaryKey.asymmetricKeyType}, not ML-DSA-65.`,
    );
  }

  const ed25519 = new Ed25519SignatureProvider();
  const mlDsa65 = new Dilithium3SignatureProvider();

  return {
    sign: (bytes) => ed25519.sign(bytes, primaryKey),
    signSecondary: (bytes) => mlDsa65.sign(bytes, secondaryKey),
  };
}
