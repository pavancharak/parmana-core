import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import { ApprovalArtifactSigner } from "../../src/ApprovalArtifactCrypto.js";
import { PolicyChangeStepUpAuthorizationSigner } from "../../src/PolicyChangeStepUpAuthorizationCrypto.js";

/**
 * D35: issuance clock and identifier source are injectable. With both fixed,
 * the same input must produce the same issuance fields. Changing only the
 * identifier source must change ids and nonces, and nothing else.
 */

const FIXED_TIME = new Date("2026-12-10T00:00:00.000Z");

function sequentialIds(prefix: string): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
}

describe("approval artifact signer ports (D35)", () => {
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

  it("with injected id source and fixed time, the payload is reproducible", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");

    const a = await new ApprovalArtifactSigner({
      newId: sequentialIds("a"),
    }).sign(input, privateKey, FIXED_TIME);
    const b = await new ApprovalArtifactSigner({
      newId: sequentialIds("a"),
    }).sign(input, privateKey, FIXED_TIME);

    expect(b.payload).toEqual(a.payload);
  });

  it("changing only the id source changes approvalId and nonce, not the approved content", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");

    const a = await new ApprovalArtifactSigner({
      newId: sequentialIds("a"),
    }).sign(input, privateKey, FIXED_TIME);
    const b = await new ApprovalArtifactSigner({
      newId: sequentialIds("b"),
    }).sign(input, privateKey, FIXED_TIME);

    expect(b.payload.approvalId).not.toBe(a.payload.approvalId);
    expect(b.payload.nonce).not.toBe(a.payload.nonce);
    expect(b.payload.requestDigest).toBe(a.payload.requestDigest);
    expect(b.payload.capability).toBe(a.payload.capability);
    expect(b.payload.scope).toEqual(a.payload.scope);
    expect(b.payload.issuedAt).toBe(a.payload.issuedAt);
  });
});

describe("policy change step-up authorization signer ports (D35)", () => {
  it("with injected clock and id source, the payload is reproducible", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const input = { pendingPolicyChangeId: "pc-1", action: "approve" as const };

    const a = await new PolicyChangeStepUpAuthorizationSigner({
      clock: () => FIXED_TIME,
      newId: sequentialIds("a"),
    }).sign(input, privateKey, "key-1", 300);
    const b = await new PolicyChangeStepUpAuthorizationSigner({
      clock: () => FIXED_TIME,
      newId: sequentialIds("a"),
    }).sign(input, privateKey, "key-1", 300);

    expect(b.payload).toEqual(a.payload);
    expect(a.payload.authorizedAt).toBe(FIXED_TIME.toISOString());
    expect(a.payload.expiresAt).toBe(
      new Date(FIXED_TIME.getTime() + 300_000).toISOString(),
    );
  });
});
