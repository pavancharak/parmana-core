import { generateKeyPairSync, sign, createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CanonicalSerializer } from "@parmana/crypto";

import {
  checkExternalRelease,
  type ExternalRelease,
  type SignedExternalRelease,
} from "../../src/ExternalRelease.js";

const AUDIENCE = "https://erp.example.com/parmana/release";
const NOW = new Date("2026-10-01T10:00:00.000Z");
const keys = generateKeyPairSync("ed25519");
const COMMITMENT_PREFIX = Buffer.from(
  "PARMANA-ED25519-LARGE-MESSAGE-V1\0",
  "utf8",
);

function release(overrides: Partial<ExternalRelease> = {}): ExternalRelease {
  return {
    version: 1,
    connectorId: "erp",
    audience: AUDIENCE,
    businessTransactionId: "bt-1",
    authorizationId: "auth-1",
    capability: "erp:create-invoice",
    target: "customer-42",
    parameters: { amount: 1200, currency: "INR" },
    policy: { name: "erp-invoice", version: "1.0.0", contentHash: "c0ffee" },
    approvedBy: [{ approverId: "manager-x" }],
    issuedAt: "2026-10-01T09:59:30.000Z",
    expiresAt: "2026-10-01T10:00:30.000Z",
    ...overrides,
  };
}

/** Signs as parmana-core does: raw below 4096 bytes, as a SHA-512 commitment above it. */
function signed(
  r: ExternalRelease,
  keyId = "alias/parmana-prod",
): SignedExternalRelease {
  const bytes = new CanonicalSerializer().serialize(r as never);
  const message =
    bytes.length <= 4096
      ? bytes
      : Buffer.concat([
          COMMITMENT_PREFIX,
          createHash("sha512").update(bytes).digest(),
        ]);
  return {
    release: r,
    signature: {
      algorithm: "ed25519",
      keyId,
      value: sign(null, message, keys.privateKey).toString("base64"),
    },
  };
}

const options = {
  publicKey: keys.publicKey,
  audience: AUDIENCE,
  capabilities: ["erp:create-invoice"],
  now: NOW,
};

describe("ExternalRelease checker", () => {
  it("accepts a release signed raw under alias/parmana-prod", async () => {
    const result = await checkExternalRelease(signed(release()), options);
    expect(result.valid).toBe(true);
  });

  it("accepts a large release signed as a commitment", async () => {
    const big = release({ parameters: { note: "x".repeat(5000) } });
    const result = await checkExternalRelease(signed(big), options);
    expect(result.valid).toBe(true);
  });

  it("refuses a small release presented as a commitment", async () => {
    const r = release();
    const bytes = new CanonicalSerializer().serialize(r as never);
    const commitment = Buffer.concat([
      COMMITMENT_PREFIX,
      createHash("sha512").update(bytes).digest(),
    ]);
    const body = {
      release: r,
      signature: {
        algorithm: "ed25519",
        keyId: "alias/parmana-prod",
        value: sign(null, commitment, keys.privateKey).toString("base64"),
      },
    };
    const result = await checkExternalRelease(body, options);
    expect(result).toMatchObject({ valid: false });
  });

  it("refuses a key id outside the shared list", async () => {
    const result = await checkExternalRelease(
      signed(release(), "alias/other"),
      options,
    );
    expect(result).toMatchObject({ valid: false });
    if (!result.valid)
      expect(result.errors.join(" ")).toContain(
        "signature.keyId must be one of",
      );
  });

  it("refuses a tampered release", async () => {
    const body = signed(release());
    body.release.target = "customer-99";
    const result = await checkExternalRelease(body, options);
    if (result.valid) throw new Error("tampered release accepted");
    expect(result.errors).toContain("the signature does not verify");
  });

  it("refuses a release for another audience", async () => {
    const result = await checkExternalRelease(
      signed(release({ audience: "https://other.example.com/release" })),
      options,
    );
    expect(result).toMatchObject({ valid: false });
  });

  it("refuses a capability this endpoint does not serve", async () => {
    const result = await checkExternalRelease(
      signed(release({ capability: "erp:delete-invoice" })),
      options,
    );
    expect(result).toMatchObject({ valid: false });
  });

  it("refuses an expired release", async () => {
    const result = await checkExternalRelease(signed(release()), {
      ...options,
      now: new Date("2026-10-01T11:00:00.000Z"),
    });
    expect(result).toMatchObject({ valid: false });
  });

  it("refuses a release whose lifetime exceeds 60 seconds", async () => {
    const result = await checkExternalRelease(
      signed(release({ expiresAt: "2026-10-01T10:05:00.000Z" })),
      options,
    );
    if (result.valid) throw new Error("long-lived release accepted");
    expect(result.errors.join(" ")).toContain("the release lifetime is");
  });

  describe("release conditions", () => {
    const condition = {
      signalKey: "refund.original-payment-status",
      source: "payments-ledger",
      claim: "captured",
      subject: "pay_1",
      value: { amount: 1200 },
      validUntil: "2026-10-01T10:05:00.000Z",
    };

    it("accepts conditions of the right shape, and signs them", async () => {
      const result = await checkExternalRelease(
        signed(release({ conditions: [condition] })),
        options,
      );
      expect(result.valid).toBe(true);
    });

    it("refuses conditions that are not an array", async () => {
      const body = signed(release());
      (body.release as { conditions?: unknown }).conditions = "captured";
      const result = await checkExternalRelease(body, options);
      if (result.valid) throw new Error("accepted");
      expect(result.errors).toContain("release.conditions must be an array");
    });

    it("refuses a condition with no signalKey", async () => {
      const { signalKey: _omitted, ...rest } = condition;
      const result = await checkExternalRelease(
        signed(release({ conditions: [rest as never] })),
        options,
      );
      if (result.valid) throw new Error("accepted");
      expect(result.errors.join(" ")).toContain(
        "release.conditions[0].signalKey must be a non-empty string",
      );
    });

    it("refuses a condition whose validUntil is not a date", async () => {
      const result = await checkExternalRelease(
        signed(release({ conditions: [{ ...condition, validUntil: "soon" }] })),
        options,
      );
      if (result.valid) throw new Error("accepted");
      expect(result.errors.join(" ")).toContain("validUntil must be a date");
    });
  });
});
