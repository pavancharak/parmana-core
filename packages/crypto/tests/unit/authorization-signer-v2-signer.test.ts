import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import { AuthorizationEnvelopeVerifier } from "../../src/AuthorizationEnvelopeVerifier.js";
import { AuthorizationSigner } from "../../src/AuthorizationSigner.js";
import { CryptoBootstrap } from "../../src/CryptoBootstrap.js";
import { Ed25519SignatureProvider } from "../../src/providers/signature/Ed25519SignatureProvider.js";
import type { Signer } from "../../src/Signer.js";
import { ExecutableContentHasher } from "../../src/ExecutableContentHasher.js";

import type { ExecutableContent } from "@parmana/shared";

/**
 * D29 step 3: the version-2 signing path through a Signer (the production
 * path, where the private key stays in the backend). One signatures entry,
 * named by keyId, verifies under the key the Signer holds.
 */

const CONTENT: ExecutableContent = {
  businessTransactionId: "txn-signer-v2",
  action: "erp:create-invoice",
  target: "customer-42",
  parameters: { amount: 1 },
};

const ed = new Ed25519SignatureProvider();

function signerFor(
  keyId: string,
  privateKey: ReturnType<typeof generateKeyPairSync>["privateKey"],
  publicKey: ReturnType<typeof generateKeyPairSync>["publicKey"],
): Signer {
  return {
    sign: async (requestedKeyId, data) => {
      if (requestedKeyId !== keyId)
        throw new Error(`unknown key ${requestedKeyId}`);
      return ed.sign(data, privateKey);
    },
    getPublicKey: async (requestedKeyId) => {
      if (requestedKeyId !== keyId)
        throw new Error(`unknown key ${requestedKeyId}`);
      return publicKey;
    },
  } as unknown as Signer;
}

function input(content: ExecutableContent = CONTENT) {
  return {
    decisionId: "decision-signer-v2",
    decisionOutcome: "APPROVED" as const,
    businessTransactionId: content.businessTransactionId,
    policyName: "policy-a",
    policyVersion: "1.0.0",
    signalsHash: "signals-hash",
    executableContent: content,
  };
}

describe("AuthorizationSigner.signVersion2WithSigner", () => {
  it("signs one entry under the Signer's key, and it verifies", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const signer = signerFor("k-signer", privateKey, publicKey);
    const crypto = CryptoBootstrap.create();
    const authorizationSigner = new AuthorizationSigner(crypto);

    const signed = await authorizationSigner.signVersion2WithSigner(
      input(),
      "k-signer",
      signer,
      60,
    );

    expect(signed.payload.version).toBe(2);
    expect(signed.signatures).toHaveLength(1);
    expect(signed.signatures[0]).toMatchObject({
      keyId: "k-signer",
      algorithm: crypto.signature.algorithm,
    });

    const result = await new AuthorizationEnvelopeVerifier().verify(
      signed.payload,
      signed.signatures,
      (keyId) =>
        keyId === "k-signer" ? { signature: ed, publicKey } : undefined,
    );

    expect(result.valid).toBe(true);
    expect(result.checks.allSignaturesVerified).toBe(true);
  });

  it("refuses to verify once the payload is altered", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const signer = signerFor("k-signer", privateKey, publicKey);
    const authorizationSigner = new AuthorizationSigner(
      CryptoBootstrap.create(),
    );

    const signed = await authorizationSigner.signVersion2WithSigner(
      input(),
      "k-signer",
      signer,
      60,
    );

    const result = await new AuthorizationEnvelopeVerifier().verify(
      { ...signed.payload, policyVersion: "9.9.9" },
      signed.signatures,
      () => ({ signature: ed, publicKey }),
    );

    expect(result.valid).toBe(false);
    expect(result.checks.allSignaturesVerified).toBe(false);
  });

  it("binds the content hash, so a different transaction gets a different authorization", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const signer = signerFor("k-signer", privateKey, publicKey);
    const authorizationSigner = new AuthorizationSigner(
      CryptoBootstrap.create(),
    );
    const hasher = new ExecutableContentHasher(CryptoBootstrap.create());

    const a = await authorizationSigner.signVersion2WithSigner(
      input(),
      "k-signer",
      signer,
      60,
    );
    const b = await authorizationSigner.signVersion2WithSigner(
      input({ ...CONTENT, target: "customer-99" }),
      "k-signer",
      signer,
      60,
    );

    expect(a.payload.businessTransactionHash).not.toBe(
      b.payload.businessTransactionHash,
    );
    expect(await hasher.hash(CONTENT)).toBe(a.payload.businessTransactionHash);
  });
});
