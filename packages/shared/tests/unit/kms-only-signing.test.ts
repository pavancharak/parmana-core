import { describe, expect, it } from "vitest";

import {
  isKmsOnlySigningRequired,
  kmsOnlySigningViolations,
} from "../../src/config/KmsOnlySigning.js";

const GATEWAY_ONLY = JSON.stringify({
  gateway: { private: "placeholder", public: "placeholder" },
});

/** A configuration that satisfies every rule. */
function kmsEnv(
  overrides: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    PARMANA_REQUIRE_KMS_SIGNING: "true",
    KEY_PROVIDER: "aws-kms",
    PARMANA_SIGNING_KEY_ID: "alias/parmana-prod",
    PARMANA_KEY_MATERIAL_JSON: GATEWAY_ONLY,
    ...overrides,
  };
}

describe("isKmsOnlySigningRequired", () => {
  it("is off when the flag is unset", () => {
    expect(isKmsOnlySigningRequired({})).toBe(false);
  });

  it("is off for any value other than true", () => {
    expect(isKmsOnlySigningRequired({ PARMANA_REQUIRE_KMS_SIGNING: "1" })).toBe(
      false,
    );
    expect(
      isKmsOnlySigningRequired({ PARMANA_REQUIRE_KMS_SIGNING: "false" }),
    ).toBe(false);
  });

  it("accepts true with surrounding space and any case", () => {
    expect(
      isKmsOnlySigningRequired({ PARMANA_REQUIRE_KMS_SIGNING: " TRUE " }),
    ).toBe(true);
  });
});

describe("kmsOnlySigningViolations", () => {
  it("returns nothing when the flag is off, whatever the configuration", () => {
    expect(
      kmsOnlySigningViolations(
        { KEY_PROVIDER: "local", PARMANA_KEY_MATERIAL_JSON: "not json" },
        ["default.private.pem"],
      ),
    ).toEqual([]);
  });

  it("returns nothing for a KMS-only configuration", () => {
    expect(kmsOnlySigningViolations(kmsEnv(), [])).toEqual([]);
  });

  it("allows the gateway entry in key material", () => {
    expect(kmsOnlySigningViolations(kmsEnv(), ["gateway.private.pem"])).toEqual(
      [],
    );
  });

  it("refuses KEY_PROVIDER other than aws-kms", () => {
    const violations = kmsOnlySigningViolations(
      kmsEnv({ KEY_PROVIDER: "local" }),
      [],
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("KEY_PROVIDER must be aws-kms");
  });

  it("refuses a missing KEY_PROVIDER", () => {
    expect(
      kmsOnlySigningViolations(kmsEnv({ KEY_PROVIDER: undefined }), []),
    ).toHaveLength(1);
  });

  it("refuses a signing key id that is not a KMS alias", () => {
    const violations = kmsOnlySigningViolations(
      kmsEnv({
        PARMANA_SIGNING_KEY_ID: "7b0c7156-88b1-4979-be5d-7eca96972c39",
      }),
      [],
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("KMS alias");
  });

  it("refuses an alias prefix with no name after it", () => {
    expect(
      kmsOnlySigningViolations(
        kmsEnv({ PARMANA_SIGNING_KEY_ID: "alias/" }),
        [],
      ),
    ).toHaveLength(1);
  });

  it("refuses key material that is not valid JSON, without echoing it", () => {
    const violations = kmsOnlySigningViolations(
      kmsEnv({ PARMANA_KEY_MATERIAL_JSON: "secret-looking-text{" }),
      [],
    );
    expect(violations).toEqual([
      "PARMANA_KEY_MATERIAL_JSON is not valid JSON.",
    ]);
    expect(violations.join(" ")).not.toContain("secret-looking-text");
  });

  it("refuses a default entry in key material", () => {
    const material = JSON.stringify({
      default: { private: "placeholder" },
      gateway: { private: "placeholder" },
    });
    const violations = kmsOnlySigningViolations(
      kmsEnv({ PARMANA_KEY_MATERIAL_JSON: material }),
      [],
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('"default" entry');
    expect(violations[0]).toContain('"gateway"');
  });

  it("refuses a default private key file in the key directory", () => {
    const violations = kmsOnlySigningViolations(kmsEnv(), [
      "default.private.pem",
      "gateway.private.pem",
    ]);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain("default.private.pem");
  });

  it("does not refuse a default public key file", () => {
    expect(kmsOnlySigningViolations(kmsEnv(), ["default.public.pem"])).toEqual(
      [],
    );
  });

  it("reports every violation together", () => {
    const violations = kmsOnlySigningViolations(
      kmsEnv({
        KEY_PROVIDER: "local",
        PARMANA_SIGNING_KEY_ID: "default",
        PARMANA_KEY_MATERIAL_JSON: JSON.stringify({ default: {} }),
      }),
      ["default.private.pem"],
    );
    expect(violations).toHaveLength(4);
  });
});
