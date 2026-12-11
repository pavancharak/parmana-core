import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import { AuthorizationSigner } from "../../src/AuthorizationSigner.js";
import { CryptoBootstrap } from "../../src/CryptoBootstrap.js";

/**
 * D35: decision content must not depend on the clock or the random source.
 * With both injected, the same decision must produce the same payload bytes
 * (I1), and changing only the identifier source must change only the issuance
 * fields, not the decision content (I2).
 */

const FIXED_TIME = new Date("2026-12-10T00:00:00.000Z");

const input = {
  decisionId: "decision-1",
  decisionOutcome: "APPROVED" as const,
  businessTransactionId: "txn-1",
  policyName: "policy-a",
  policyVersion: "1.0.0",
  executableContent: {
    businessTransactionId: "txn-1",
    action: "erp:create-invoice",
    target: "customer-42",
    parameters: { amount: 1 },
  },
};

function sequentialIds(prefix: string): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
}

describe("authorization signer ports (D35)", () => {
  it("I1: the same decision with injected clock and ids yields identical payload and signature", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const crypto = CryptoBootstrap.create();

    const first = await new AuthorizationSigner(crypto, {
      clock: () => FIXED_TIME,
      newId: sequentialIds("a"),
    }).sign(input, privateKey, "key-1", 60);

    const second = await new AuthorizationSigner(crypto, {
      clock: () => FIXED_TIME,
      newId: sequentialIds("a"),
    }).sign(input, privateKey, "key-1", 60);

    expect(second.payload).toEqual(first.payload);
    expect(second.signature).toEqual(first.signature);
  });

  it("I2: changing only the id source changes issuance fields, not decision content", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const crypto = CryptoBootstrap.create();

    const a = await new AuthorizationSigner(crypto, {
      clock: () => FIXED_TIME,
      newId: sequentialIds("a"),
    }).sign(input, privateKey, "key-1", 60);

    const b = await new AuthorizationSigner(crypto, {
      clock: () => FIXED_TIME,
      newId: sequentialIds("b"),
    }).sign(input, privateKey, "key-1", 60);

    expect(b.payload.nonce).not.toBe(a.payload.nonce);
    expect(b.payload.authorizationId).not.toBe(a.payload.authorizationId);

    expect(b.payload.decisionId).toBe(a.payload.decisionId);
    expect(b.payload.policyName).toBe(a.payload.policyName);
    expect(b.payload.policyVersion).toBe(a.payload.policyVersion);
    expect(b.payload.businessTransactionId).toBe(
      a.payload.businessTransactionId,
    );
    expect(b.payload.decisionOutcome).toBe(a.payload.decisionOutcome);
    expect(b.payload.businessTransactionHash).toBe(
      a.payload.businessTransactionHash,
    );
  });

  it("takes issuance time from the injected clock", async () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const signer = new AuthorizationSigner(CryptoBootstrap.create(), {
      clock: () => FIXED_TIME,
    });

    const authorization = await signer.sign(input, privateKey, "key-1", 60);

    expect(authorization.payload.authorizedAt).toBe(FIXED_TIME.toISOString());
    expect(authorization.payload.expiresAt).toBe(
      new Date(FIXED_TIME.getTime() + 60_000).toISOString(),
    );
  });
});
