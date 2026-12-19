import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";

import { SignatureAlgorithms } from "@parmana/shared";

import {
  APPROVAL_KEY_ALGORITHMS,
  approvalAlgorithmOf,
  approvalSignatureProviderFor,
} from "../../src/providers/signature/ApprovalKeyAlgorithm.js";
import { isMlDsa65Supported } from "../../src/support/MlDsaSupport.js";

/**
 * Every declared signature algorithm must have a working approval provider,
 * a key type the rule recognises, and a sign and verify round trip. A new
 * algorithm that is only half wired fails here, not in production.
 */
describe("approval key algorithms", () => {
  it("lists exactly the declared signature algorithms", () => {
    expect([...APPROVAL_KEY_ALGORITHMS].sort()).toEqual(
      Object.values(SignatureAlgorithms).sort(),
    );
  });

  for (const algorithm of Object.values(SignatureAlgorithms)) {
    const isMlDsa = algorithm === SignatureAlgorithms.ML_DSA_65;

    describe.skipIf(isMlDsa && !isMlDsa65Supported())(algorithm, () => {
      it("has a provider whose algorithm matches", () => {
        const provider = approvalSignatureProviderFor(algorithm);
        expect(provider?.algorithm).toBe(algorithm);
      });

      it("recognises a key of this type, public and private", () => {
        const pair = generateKeyPairSync(algorithm as "ed25519");
        expect(approvalAlgorithmOf(pair.publicKey)).toBe(algorithm);
        expect(approvalAlgorithmOf(pair.privateKey)).toBe(algorithm);
      });

      it("signs and verifies, and refuses a tampered message", async () => {
        const provider = approvalSignatureProviderFor(algorithm);
        const pair = generateKeyPairSync(algorithm as "ed25519");
        const data = new TextEncoder().encode("approval payload");

        const signature = await provider!.sign(data, pair.privateKey);
        expect(await provider!.verify(data, signature, pair.publicKey)).toBe(
          true,
        );

        const tampered = new TextEncoder().encode("approval payloaD");
        expect(
          await provider!.verify(tampered, signature, pair.publicKey),
        ).toBe(false);
      });
    });
  }

  it("refuses a key type that is not an approval algorithm", () => {
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
    expect(approvalAlgorithmOf(rsa.publicKey)).toBeUndefined();
    expect(approvalSignatureProviderFor("rsa")).toBeUndefined();
  });
});
