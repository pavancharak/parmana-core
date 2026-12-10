import { generateKeyPairSync } from "node:crypto";

import { afterEach, describe, expect, it } from "vitest";

import {
  parseApiKeys,
  parseAuthorizationPayloadVersion,
  parseCryptoMode,
  parseHashAlgorithm,
  parseKeyProvider,
  parseSecretsProvider,
  parseSignatureAlgorithm,
  parseStorageProvider,
} from "../../src/config/ConfigValidation.js";
import {
  HashAlgorithms,
  SignatureAlgorithms,
} from "../../src/config/CryptoAlgorithms.js";
import { isPostgresStorage } from "../../src/config/StorageProviders.js";

describe("parseSignatureAlgorithm", () => {
  it("defaults to ed25519 when unset", () => {
    expect(parseSignatureAlgorithm(undefined)).toBe("ed25519");
  });

  it("accepts the canonical 'ml-dsa-65' identifier unchanged", () => {
    expect(parseSignatureAlgorithm("ml-dsa-65")).toBe("ml-dsa-65");
  });

  it("accepts 'ml-dsa-65' as an alias resolving to the canonical 'ml-dsa-65' identifier", () => {
    expect(parseSignatureAlgorithm("ml-dsa-65")).toBe("ml-dsa-65");
  });

  it("throws naming the invalid value for an unrecognized algorithm", () => {
    expect(() => parseSignatureAlgorithm("rsa")).toThrow(
      "Invalid SIGNATURE_PROVIDER: rsa",
    );
  });

  it.each(["ecdsa-p256", "ml-dsa-87", "slh-dsa-sha2-128s"])(
    "refuses the removed or unimplemented %s at startup",
    (value) => {
      expect(() => parseSignatureAlgorithm(value)).toThrow(
        `Invalid SIGNATURE_PROVIDER: ${value}`,
      );
    },
  );

  it("refuses an unimplemented secondary signature algorithm too", () => {
    expect(() =>
      parseSignatureAlgorithm("ml-dsa-87", "SECONDARY_SIGNATURE_PROVIDER"),
    ).toThrow("Invalid SIGNATURE_PROVIDER: ml-dsa-87");
  });

  it("accepts every declared signature algorithm, so the enum cannot list a name the build refuses", () => {
    for (const value of Object.values(SignatureAlgorithms)) {
      expect(parseSignatureAlgorithm(value)).toBe(value);
    }
  });
});

describe("parseHashAlgorithm", () => {
  it("accepts sha256, the only implemented hash", () => {
    expect(parseHashAlgorithm("sha256")).toBe("sha256");
  });

  it.each(["sha3-512", "blake3"])(
    "refuses the removed or unimplemented %s at startup",
    (value) => {
      expect(() => parseHashAlgorithm(value)).toThrow(
        `Invalid HASH_PROVIDER: ${value}`,
      );
    },
  );

  it("accepts every declared hash algorithm, so the enum cannot list a name the build refuses", () => {
    for (const value of Object.values(HashAlgorithms)) {
      expect(parseHashAlgorithm(value)).toBe(value);
    }
  });
});

describe("parseKeyProvider", () => {
  it.each(["azure-key-vault", "gcp-kms", "hsm"])(
    "refuses the documented but unimplemented %s at startup (#222)",
    (value) => {
      expect(() => parseKeyProvider(value)).toThrow(
        `KEY_PROVIDER=${value} is not implemented in this build`,
      );
    },
  );

  it("accepts local and aws-kms", () => {
    expect(parseKeyProvider("local")).toBe("local");
    expect(parseKeyProvider("aws-kms")).toBe("aws-kms");
  });
});

describe("parseCryptoMode", () => {
  it("selects the mode named by CRYPTO_MODE", () => {
    expect(parseCryptoMode("single")).toBe("single");
    expect(parseCryptoMode("hybrid")).toBe("hybrid");
  });

  it("refuses the retired CRYPTO_MODE=pq value as unknown (POST-QUANTUM-MODE.md, decision 2)", () => {
    expect(() => parseCryptoMode("pq")).toThrow(/CRYPTO_MODE/);
    expect(() => parseCryptoMode("pq")).not.toThrow(/not implemented/);
  });

  it("defaults to single when CRYPTO_MODE is unset", () => {
    expect(parseCryptoMode(undefined)).toBe("single");
  });

  it("throws naming the invalid value for an unrecognized CRYPTO_MODE", () => {
    expect(() => parseCryptoMode("quantum")).toThrow(
      "Invalid CRYPTO_MODE: quantum",
    );
  });
});

describe("parseStorageProvider", () => {
  afterEach(() => {
    delete process.env.DATABASE_PROVIDER;
  });

  it("selects the provider named by PARMANA_STORAGE", () => {
    expect(parseStorageProvider("memory")).toBe("memory");
    expect(parseStorageProvider("supabase")).toBe("supabase");
    expect(parseStorageProvider("postgres")).toBe("postgres");
  });

  it("defaults to memory when PARMANA_STORAGE is unset", () => {
    expect(parseStorageProvider(undefined)).toBe("memory");
  });

  it("throws naming the invalid value for an unrecognized PARMANA_STORAGE", () => {
    expect(() => parseStorageProvider("sqlite")).toThrow(
      "Invalid PARMANA_STORAGE: sqlite",
    );
  });

  it("does not echo an invalid PARMANA_SECRETS_PROVIDER value, which may be a real secret", () => {
    const pasted = "fake_key_not_a_provider_name";

    expect(() => parseSecretsProvider(pasted)).toThrow(
      /^Invalid PARMANA_SECRETS_PROVIDER: expected one of /,
    );
    expect(() => parseSecretsProvider(pasted)).not.toThrow(pasted);
  });

  it("fails at startup naming the replacement when the retired DATABASE_PROVIDER is present", () => {
    process.env.DATABASE_PROVIDER = "supabase";

    expect(() => parseStorageProvider("memory")).toThrow(
      "DATABASE_PROVIDER is no longer read; set PARMANA_STORAGE instead.",
    );
  });
});

describe("isPostgresStorage (G-57)", () => {
  it("is true for postgres and supabase, which select the same Postgres storage", () => {
    expect(isPostgresStorage("postgres")).toBe(true);
    expect(isPostgresStorage("supabase")).toBe(true);
  });

  it("is false for memory, unset and unknown names", () => {
    expect(isPostgresStorage("memory")).toBe(false);
    expect(isPostgresStorage(undefined)).toBe(false);
    expect(isPostgresStorage("sqlite")).toBe(false);
  });
});

describe("parseApiKeys", () => {
  const validHash = "a".repeat(64);
  const otherHash = "b".repeat(64);

  it("returns an empty array when PARMANA_API_KEYS is unset", () => {
    expect(parseApiKeys(undefined)).toEqual([]);
  });

  it("returns an empty array when PARMANA_API_KEYS is blank", () => {
    expect(parseApiKeys("  ")).toEqual([]);
  });

  it("parses a single well-formed entry", () => {
    expect(
      parseApiKeys(
        JSON.stringify([{ callerId: "caller-1", keyHash: validHash }]),
      ),
    ).toEqual([{ callerId: "caller-1", keyHash: validHash }]);
  });

  it("parses multiple entries, including repeated callerIds for rotation", () => {
    expect(
      parseApiKeys(
        JSON.stringify([
          { callerId: "caller-1", keyHash: validHash },
          { callerId: "caller-1", keyHash: otherHash },
        ]),
      ),
    ).toEqual([
      { callerId: "caller-1", keyHash: validHash },
      { callerId: "caller-1", keyHash: otherHash },
    ]);
  });

  it("throws on invalid JSON", () => {
    expect(() => parseApiKeys("not json")).toThrow(
      "PARMANA_API_KEYS is not valid JSON",
    );
  });

  it("throws when the value is not a JSON array", () => {
    expect(() =>
      parseApiKeys(
        JSON.stringify({ callerId: "caller-1", keyHash: validHash }),
      ),
    ).toThrow("PARMANA_API_KEYS must be a JSON array");
  });

  it("throws naming the index of an entry missing callerId", () => {
    expect(() =>
      parseApiKeys(JSON.stringify([{ keyHash: validHash }])),
    ).toThrow("PARMANA_API_KEYS[0] is invalid");
  });

  it("throws naming the index of an entry with a malformed keyHash", () => {
    expect(() =>
      parseApiKeys(
        JSON.stringify([{ callerId: "caller-1", keyHash: "too-short" }]),
      ),
    ).toThrow("PARMANA_API_KEYS[0] is invalid");
  });

  it("throws on an empty callerId", () => {
    expect(() =>
      parseApiKeys(JSON.stringify([{ callerId: "", keyHash: validHash }])),
    ).toThrow("PARMANA_API_KEYS[0] is invalid");
  });

  it("parses allowedCapabilities when present", () => {
    expect(
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            allowedCapabilities: ["payments:refund", "payments:refund-fetch"],
          },
        ]),
      ),
    ).toEqual([
      {
        callerId: "caller-1",
        keyHash: validHash,
        allowedCapabilities: ["payments:refund", "payments:refund-fetch"],
      },
    ]);
  });

  it('accepts the "*" wildcard as an ordinary allowedCapabilities entry', () => {
    expect(
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            allowedCapabilities: ["*"],
          },
        ]),
      ),
    ).toEqual([
      { callerId: "caller-1", keyHash: validHash, allowedCapabilities: ["*"] },
    ]);
  });

  it("omits allowedCapabilities from the parsed entry when absent", () => {
    const [parsed] = parseApiKeys(
      JSON.stringify([{ callerId: "caller-1", keyHash: validHash }]),
    );

    expect(parsed.allowedCapabilities).toBeUndefined();
  });

  it("throws naming the index of an entry with a non-array allowedCapabilities", () => {
    expect(() =>
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            allowedCapabilities: "payments:refund",
          },
        ]),
      ),
    ).toThrow("PARMANA_API_KEYS[0].allowedCapabilities must be an array");
  });

  it("parses allowedTenantIds when present", () => {
    const [entry] = parseApiKeys(
      JSON.stringify([
        {
          callerId: "caller-1",
          keyHash: validHash,
          allowedTenantIds: ["acme"],
        },
      ]),
    );

    expect(entry?.allowedTenantIds).toEqual(["acme"]);
  });

  it("throws naming the index of an entry with an invalid allowedTenantIds", () => {
    expect(() =>
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            allowedTenantIds: ["acme", ""],
          },
        ]),
      ),
    ).toThrow("PARMANA_API_KEYS[0].allowedTenantIds must be an array");
  });

  it("throws naming the index of an entry with an empty-string allowedCapabilities entry", () => {
    expect(() =>
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            allowedCapabilities: ["payments:refund", ""],
          },
        ]),
      ),
    ).toThrow("PARMANA_API_KEYS[0].allowedCapabilities must be an array");
  });

  it("parses credentialHolderType when present", () => {
    expect(
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            credentialHolderType: "USER",
          },
        ]),
      ),
    ).toEqual([
      {
        callerId: "caller-1",
        keyHash: validHash,
        credentialHolderType: "USER",
      },
    ]);
  });

  it("omits credentialHolderType from the parsed entry when absent", () => {
    const [parsed] = parseApiKeys(
      JSON.stringify([{ callerId: "caller-1", keyHash: validHash }]),
    );

    expect(parsed.credentialHolderType).toBeUndefined();
  });

  it("throws naming the index of an entry with an invalid credentialHolderType", () => {
    expect(() =>
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            credentialHolderType: "HUMAN",
          },
        ]),
      ),
    ).toThrow("PARMANA_API_KEYS[0].credentialHolderType must be one of");
  });

  it("parses a valid PEM-encoded Ed25519 stepUpPublicKey", () => {
    const { publicKey } = generateKeyPairSync("ed25519");
    const stepUpPublicKey = publicKey
      .export({ format: "pem", type: "spki" })
      .toString();

    const [parsed] = parseApiKeys(
      JSON.stringify([
        { callerId: "caller-1", keyHash: validHash, stepUpPublicKey },
      ]),
    );

    expect(parsed.stepUpPublicKey).toBe(stepUpPublicKey);
  });

  it("omits stepUpPublicKey from the parsed entry when absent", () => {
    const [parsed] = parseApiKeys(
      JSON.stringify([{ callerId: "caller-1", keyHash: validHash }]),
    );

    expect(parsed.stepUpPublicKey).toBeUndefined();
  });

  it("throws naming the index of an entry whose stepUpPublicKey is not valid PEM", () => {
    expect(() =>
      parseApiKeys(
        JSON.stringify([
          {
            callerId: "caller-1",
            keyHash: validHash,
            stepUpPublicKey: "not-a-pem-key",
          },
        ]),
      ),
    ).toThrow(
      "PARMANA_API_KEYS[0].stepUpPublicKey must be a PEM-encoded Ed25519 public key",
    );
  });

  it("throws naming the index of an entry whose stepUpPublicKey is a non-Ed25519 key", () => {
    const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const rsaPem = publicKey.export({ format: "pem", type: "spki" }).toString();

    expect(() =>
      parseApiKeys(
        JSON.stringify([
          { callerId: "caller-1", keyHash: validHash, stepUpPublicKey: rsaPem },
        ]),
      ),
    ).toThrow(
      "PARMANA_API_KEYS[0].stepUpPublicKey must be a PEM-encoded Ed25519 public key",
    );
  });
});

describe("parseAuthorizationPayloadVersion", () => {
  it("defaults to 1 when unset or empty", () => {
    expect(parseAuthorizationPayloadVersion(undefined)).toBe(1);
    expect(parseAuthorizationPayloadVersion("")).toBe(1);
  });

  it("accepts 1 and 2", () => {
    expect(parseAuthorizationPayloadVersion("1")).toBe(1);
    expect(parseAuthorizationPayloadVersion("2")).toBe(2);
  });

  it("refuses any other value without echoing it", () => {
    expect(() => parseAuthorizationPayloadVersion("3")).toThrow(
      "EXECUTION_AUTHORIZATION_PAYLOAD_VERSION: expected 1 or 2",
    );
    expect(() => parseAuthorizationPayloadVersion("tok_secret_value")).toThrow(
      /^(?!.*tok_secret_value).*$/,
    );
  });
});
