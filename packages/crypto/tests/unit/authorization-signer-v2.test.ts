import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  AuthorizationEnvelopeVerifier,
  type ResolvedVerificationKey,
} from "../../src/AuthorizationEnvelopeVerifier.js";
import { AuthorizationSigner } from "../../src/AuthorizationSigner.js";
import { CryptoBootstrap } from "../../src/CryptoBootstrap.js";
import { Dilithium3SignatureProvider } from "../../src/providers/signature/Dilithium3SignatureProvider.js";
import { Ed25519SignatureProvider } from "../../src/providers/signature/Ed25519SignatureProvider.js";

/**
 * D29 step 2a: signVersion2 writes a version-2 envelope with one signature per
 * key, and each entry verifies under the algorithm its key was registered for.
 * Nothing calls signVersion2 yet.
 */

const input = {
  decisionId: "decision-v2-sign",
  decisionOutcome: "APPROVED" as const,
  businessTransactionId: "txn-v2-sign",
  policyName: "policy-a",
  policyVersion: "1.0.0",
  executableContent: {
    businessTransactionId: "txn-v2-sign",
    action: "erp:create-invoice",
    target: "customer-42",
    parameters: { amount: 1 },
  },
};

const NOW = new Date();

describe("AuthorizationSigner.signVersion2 (D29 step 2a)", () => {
  it("signs a hybrid envelope that the envelope verifier accepts", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const ed = new Ed25519SignatureProvider();
    const mldsa = new Dilithium3SignatureProvider();

    const signer = new AuthorizationSigner(CryptoBootstrap.create());
    const envelope = await signer.signVersion2(
      input,
      [
        { keyId: "k-ed", provider: ed, privateKey: classical.privateKey },
        { keyId: "k-pq", provider: mldsa, privateKey: pq.privateKey },
      ],
      60,
    );

    expect(envelope.payload.version).toBe(2);
    expect(envelope.signatures.map((e) => [e.keyId, e.algorithm])).toEqual([
      ["k-ed", "ed25519"],
      ["k-pq", "ml-dsa-65"],
    ]);

    const resolve = (keyId: string): ResolvedVerificationKey | undefined => {
      if (keyId === "k-ed")
        return { signature: ed, publicKey: classical.publicKey };
      if (keyId === "k-pq")
        return { signature: mldsa, publicKey: pq.publicKey };
      return undefined;
    };

    const result = await new AuthorizationEnvelopeVerifier().verify(
      envelope.payload,
      envelope.signatures,
      resolve,
      NOW,
    );

    expect(result.valid).toBe(true);
    expect(result.checks.allSignaturesVerified).toBe(true);
  });

  it("produces an envelope that fails once the signed payload is altered", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const ed = new Ed25519SignatureProvider();

    const signer = new AuthorizationSigner(CryptoBootstrap.create());
    const envelope = await signer.signVersion2(
      input,
      [{ keyId: "k-ed", provider: ed, privateKey }],
      60,
    );

    const result = await new AuthorizationEnvelopeVerifier().verify(
      { ...envelope.payload, policyVersion: "9.9.9" },
      envelope.signatures,
      (keyId) => (keyId === "k-ed" ? { signature: ed, publicKey } : undefined),
      NOW,
    );

    expect(result.valid).toBe(false);
    expect(result.checks.allSignaturesVerified).toBe(false);
  });

  it("refuses to sign without a key", async () => {
    const signer = new AuthorizationSigner(CryptoBootstrap.create());

    await expect(signer.signVersion2(input, [], 60)).rejects.toThrow(
      "at least one signing key",
    );
  });

  it("leaves the version-1 signer unchanged", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const signer = new AuthorizationSigner(CryptoBootstrap.create());

    const v1 = await signer.sign(input, privateKey, "k-ed", 60);

    expect(v1.payload.version).toBe(1);
    expect(v1.keyId).toBe("k-ed");
    expect(typeof v1.signature).toBe("string");
    expect(publicKey).toBeDefined();
  });
});
