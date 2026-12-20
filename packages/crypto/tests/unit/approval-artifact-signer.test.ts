import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  ApprovalArtifactSigner,
} from "../../src/ApprovalArtifactCrypto.js";
import { CanonicalSerializer } from "../../src/CanonicalSerializer.js";
import { Dilithium3SignatureProvider } from "../../src/providers/signature/Dilithium3SignatureProvider.js";
import { SignatureVerifier } from "../../src/SignatureVerifier.js";

describe("ApprovalArtifactSigner", () => {
  const input = {
    approverId: "manager-priya",
    keyId: "manager-priya-key-1",
    capability: "billing:adjust",
    requestFacts: {
      action: "billing:adjust",
      intentParameters: { orderId: "order-1", amount: 75_000 },
    },
    resourceId: "order-1",
    scope: { field: "amount", comparator: "lte" as const, value: 75_000 },
    ttlSeconds: 900,
  };

  it("produces a version 3 approval for exactly what was approved, with a fresh id and nonce and the requested expiry", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const now = new Date("2026-09-27T10:00:00.000Z");

    const approval = await new ApprovalArtifactSigner().sign(
      input,
      privateKey,
      now,
    );
    const second = await new ApprovalArtifactSigner().sign(
      input,
      privateKey,
      now,
    );

    expect(approval.payload).toMatchObject({
      version: 3,
      requestDigest: expect.any(String),
      issuer: { approverId: "manager-priya", keyId: "manager-priya-key-1" },
      capability: "billing:adjust",
      resourceId: "order-1",
      scope: input.scope,
      issuedAt: "2026-09-27T10:00:00.000Z",
      expiresAt: "2026-09-27T10:15:00.000Z",
    });
    expect(approval.signatures).toHaveLength(1);
    expect(approval.signatures[0]?.algorithm).toBe("ed25519");
    expect(approval.signatures[0]?.keyId).toBe("manager-priya-key-1");
    expect(second.payload.nonce).not.toBe(approval.payload.nonce);
    expect(second.payload.approvalId).not.toBe(approval.payload.approvalId);
  });

  it("signs the payload so that only the approver's public key verifies it, and a changed payload fails", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const other = generateKeyPairSync("ed25519");
    const verifier = new SignatureVerifier(APPROVAL_ARTIFACT_CRYPTO_PROVIDER);

    const approval = await new ApprovalArtifactSigner().sign(input, privateKey);

    expect(
      await verifier.verify(
        approval.payload,
        approval.signatures[0]!.signature,
        publicKey,
      ),
    ).toBe(true);
    expect(
      await verifier.verify(
        approval.payload,
        approval.signatures[0]!.signature,
        other.publicKey,
      ),
    ).toBe(false);
    expect(
      await verifier.verify(
        {
          ...approval.payload,
          scope: { ...input.scope, value: 750_000 },
        },
        approval.signatures[0]!.signature,
        publicKey,
      ),
    ).toBe(false);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "refuses a TTL of %s",
    async (ttlSeconds) => {
      const { privateKey } = generateKeyPairSync("ed25519");

      await expect(
        new ApprovalArtifactSigner().sign({ ...input, ttlSeconds }, privateKey),
      ).rejects.toThrow("Invalid approval TTL");
    },
  );
});

describe("ApprovalArtifactSigner with an ML-DSA-65 approver key (D29 step 7)", () => {
  const input = {
    approverId: "manager-priya",
    keyId: "manager-priya-pq-1",
    capability: "billing:adjust",
    requestFacts: {
      action: "billing:adjust",
      intentParameters: { orderId: "order-1", amount: 75_000 },
    },
    resourceId: "order-1",
    scope: { field: "amount", comparator: "lte" as const, value: 75_000 },
    ttlSeconds: 900,
  };

  it("signs with ML-DSA-65 when the private key is ML-DSA-65, and the entry verifies under that key", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ml-dsa-65");
    const approval = await new ApprovalArtifactSigner().sign(
      input,
      privateKey,
      new Date("2026-09-27T10:00:00.000Z"),
    );

    expect(approval.signatures).toHaveLength(1);
    expect(approval.signatures[0]?.algorithm).toBe("ml-dsa-65");

    const provider = new Dilithium3SignatureProvider();
    const bytes = new CanonicalSerializer().serialize(approval.payload);
    expect(
      await provider.verify(
        bytes,
        approval.signatures[0]?.signature ?? "",
        publicKey,
      ),
    ).toBe(true);
  });

  it("refuses an approver key that is neither Ed25519 nor ML-DSA-65", async () => {
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    await expect(
      new ApprovalArtifactSigner().sign(input, privateKey),
    ).rejects.toThrow(/one of ed25519, ml-dsa-65/);
  });
});
