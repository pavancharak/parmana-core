import {
  createHash,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  canonicalSerialize,
  verifyExecutionIntentOffline,
} from "../src/index.js";

/**
 * An Execution Intent verifies under the algorithm its signature names, for
 * Ed25519 and ML-DSA-65. Each verifier checks the key's own type, so a
 * signature cannot be presented under a weaker label.
 */
const INTENT_FIELDS = [
  "intentId",
  "businessTransactionId",
  "decisionId",
  "authorizationId",
  "policyName",
  "policyVersion",
  "policyContentHash",
  "signalsHash",
  "businessTransactionHash",
  "action",
  "target",
  "submittedBy",
  "grantedCapability",
  "createdAt",
] as const;

function intentSignedWith(
  algorithm: "ed25519" | "ml-dsa-65",
  privateKey: KeyObject,
) {
  const body: Record<string, string> = {};
  for (const field of INTENT_FIELDS) body[field] = `${field}-value`;
  const canonical = canonicalSerialize(body);
  const intentHash = createHash("sha256").update(canonical).digest("hex");
  const value = sign(null, canonical, privateKey).toString("base64");
  return {
    ...body,
    intentHash,
    signature: { algorithm, keyId: "default", value },
  };
}

function pem(publicKey: KeyObject): string {
  return String(publicKey.export({ type: "spki", format: "pem" }));
}

describe("offline intent verification by algorithm", () => {
  it("verifies an ML-DSA-65 intent with only the public key", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ml-dsa-65");
    const intent = intentSignedWith("ml-dsa-65", privateKey);

    const result = verifyExecutionIntentOffline(intent, {
      default: pem(publicKey),
    });

    expect(result).toEqual({
      valid: true,
      hashValid: true,
      algorithmsChecked: ["ml-dsa-65"],
      errors: [],
    });
  });

  it("still verifies an Ed25519 intent", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const intent = intentSignedWith("ed25519", privateKey);

    const result = verifyExecutionIntentOffline(intent, {
      default: pem(publicKey),
    });

    expect(result.valid).toBe(true);
  });

  it("refuses an ML-DSA-65 intent with one field changed", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ml-dsa-65");
    const intent = intentSignedWith("ml-dsa-65", privateKey);

    const result = verifyExecutionIntentOffline(
      { ...intent, target: "somewhere-else" },
      { default: pem(publicKey) },
    );

    expect(result.valid).toBe(false);
    expect(result.hashValid).toBe(false);
  });

  it("refuses an ML-DSA-65 signature presented under an Ed25519 label", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ml-dsa-65");
    const intent = intentSignedWith("ml-dsa-65", privateKey);

    const result = verifyExecutionIntentOffline(
      { ...intent, signature: { ...intent.signature, algorithm: "ed25519" } },
      { default: pem(publicKey) },
    );

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toMatch(/not an Ed25519 key/);
  });
});
