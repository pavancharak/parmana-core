import { describe, expect, it } from "vitest";

import {
  HashAlgorithms,
  IMPLEMENTED_HASH_ALGORITHMS,
  IMPLEMENTED_SIGNATURE_ALGORITHMS,
  SignatureAlgorithms,
} from "@parmana/shared";

import { CryptoBootstrap } from "../../src/CryptoBootstrap.js";

/**
 * Rule 6 of D32: a declared algorithm must be implemented, and the config
 * must accept exactly the algorithms that run. This fails when an enum value
 * has no provider, or when the config's accepted list drifts from the enum.
 */
const sorted = (values: readonly string[]): string[] => [...values].sort();

describe("declared algorithms match what the build runs", () => {
  it.each(Object.values(SignatureAlgorithms))(
    "signature algorithm %s has a registered provider",
    (algorithm) => {
      expect(CryptoBootstrap.signatureProviderFor(algorithm).algorithm).toBe(
        algorithm,
      );
    },
  );

  it.each(Object.values(HashAlgorithms))(
    "hash algorithm %s has a registered provider",
    (algorithm) => {
      expect(CryptoBootstrap.hashProviderFor(algorithm).algorithm).toBe(
        algorithm,
      );
    },
  );

  it("the config accepts exactly the signature algorithms in the enum", () => {
    expect(sorted(IMPLEMENTED_SIGNATURE_ALGORITHMS)).toEqual(
      sorted(Object.values(SignatureAlgorithms)),
    );
  });

  it("the config accepts exactly the hash algorithms in the enum", () => {
    expect(sorted(IMPLEMENTED_HASH_ALGORITHMS)).toEqual(
      sorted(Object.values(HashAlgorithms)),
    );
  });
});
