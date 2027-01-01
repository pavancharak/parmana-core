import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CanonicalSerializer } from "../../src/CanonicalSerializer.js";

// D46 step 3: the authorization's signed grant binding may carry grantVersion.
// Absent keys are dropped by canonical serialization, so an authorization without
// grantVersion must keep exactly the bytes, and therefore the hash, it had before
// this change. The golden hash below was recorded on main before the change.

const GOLDEN_WITHOUT_VERSION =
  "6b40e83893e7244f46d4a6c0c5eff05a49ef9c7347f8afdcce9697d7db2f43c4";

function sha256Hex(value: unknown): string {
  const bytes = new CanonicalSerializer().serialize(value);
  return createHash("sha256").update(bytes).digest("hex");
}

const base = {
  version: 1,
  authorizationId: "auth-golden-1",
  authorityGrant: {
    grantId: "grant-1",
    validUntil: "2026-12-31T00:00:00.000Z",
  },
  executableContent: { kind: "none" },
};

describe("authorization grant binding: grantVersion (D46 step 3)", () => {
  it("an authorization without grantVersion keeps its signed bytes (golden)", () => {
    expect(sha256Hex(base)).toBe(GOLDEN_WITHOUT_VERSION);
  });

  it("an authorization with grantVersion signs it, so the bytes change", () => {
    const withVersion = {
      ...base,
      authorityGrant: { ...base.authorityGrant, grantVersion: 3 },
    };

    expect(sha256Hex(withVersion)).not.toBe(GOLDEN_WITHOUT_VERSION);
    expect(
      new TextDecoder().decode(
        new CanonicalSerializer().serialize(withVersion),
      ),
    ).toContain('"grantVersion":3');
  });
});
