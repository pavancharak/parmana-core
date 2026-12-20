import { generateKeyPairSync } from "node:crypto";

import { describe, it, expect } from "vitest";

import {
  CanonicalSerializer,
  Ed25519SignatureProvider,
  PolicyChangeStepUpAuthorizationSigner,
  PolicyChangeStepUpAuthorizationVerifier,
} from "../../src/index.js";

import type {
  AnyPolicyChangeStepUpAuthorization,
  PolicyChangeStepUpAuthorization,
} from "@parmana/shared";

function generateKeyPair() {
  return generateKeyPairSync("ed25519");
}

describe("PolicyChangeStepUpAuthorization sign/verify", () => {
  it("signs and verifies a round-tripped envelope", async () => {
    const { privateKey, publicKey } = generateKeyPair();

    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );

    const transported = JSON.parse(
      JSON.stringify(signed),
    ) as PolicyChangeStepUpAuthorization;

    const result = await verifier.verify(transported, publicKey, {
      pendingPolicyChangeId: "ppc-1",
      action: "approve",
    });

    expect(result.valid).toBe(true);
    expect(result.checks.signatureVerified).toBe(true);
    expect(result.checks.notExpired).toBe(true);
    expect(result.checks.pendingPolicyChangeIdMatches).toBe(true);
    expect(result.checks.actionMatches).toBe(true);
  });

  it("always signs with algorithm 'ed25519', independent of any server config", async () => {
    const { privateKey } = generateKeyPair();
    const signer = new PolicyChangeStepUpAuthorizationSigner();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );

    expect(signed.signatures).toHaveLength(1);
    expect(signed.signatures[0]?.algorithm).toBe("ed25519");
    expect(signed.signatures[0]?.keyId).toBe("checker-key-1");
  });

  it("rejects a signature from a different keypair", async () => {
    const { privateKey } = generateKeyPair();
    const impostor = generateKeyPair();

    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );

    const result = await verifier.verify(signed, impostor.publicKey, {
      pendingPolicyChangeId: "ppc-1",
      action: "approve",
    });

    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("rejects a tampered payload field even with a genuinely valid signature elsewhere on the envelope", async () => {
    const { privateKey, publicKey } = generateKeyPair();

    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );

    const tampered: PolicyChangeStepUpAuthorization = {
      ...signed,
      payload: {
        ...signed.payload,
        pendingPolicyChangeId: "ppc-attacker-controlled",
      },
    };

    const result = await verifier.verify(tampered, publicKey, {
      pendingPolicyChangeId: "ppc-attacker-controlled",
      action: "approve",
    });

    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("rejects an expired envelope", async () => {
    const { privateKey, publicKey } = generateKeyPair();

    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );

    const future = new Date(Date.parse(signed.payload.expiresAt) + 1_000);

    const result = await verifier.verify(
      signed,
      publicKey,
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      future,
    );

    expect(result.valid).toBe(false);
    expect(result.checks.notExpired).toBe(false);
  });

  it("rejects an envelope presented for a different pendingPolicyChangeId", async () => {
    const { privateKey, publicKey } = generateKeyPair();

    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );

    const result = await verifier.verify(signed, publicKey, {
      pendingPolicyChangeId: "ppc-2",
      action: "approve",
    });

    expect(result.valid).toBe(false);
    expect(result.checks.pendingPolicyChangeIdMatches).toBe(false);
  });

  it("rejects an envelope presented for a different action", async () => {
    const { privateKey, publicKey } = generateKeyPair();

    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "reject" },
      privateKey,
      "checker-key-1",
      60,
    );

    const result = await verifier.verify(signed, publicKey, {
      pendingPolicyChangeId: "ppc-1",
      action: "approve",
    });

    expect(result.valid).toBe(false);
    expect(result.checks.actionMatches).toBe(false);
  });

  it("rejects an unsupported payload version before attempting signature verification", async () => {
    const { privateKey, publicKey } = generateKeyPair();

    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();

    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );

    const wrongVersion = {
      ...signed,
      payload: { ...signed.payload, version: 3 as unknown as 1 },
    };

    const result = await verifier.verify(wrongVersion, publicKey, {
      pendingPolicyChangeId: "ppc-1",
      action: "approve",
    });

    expect(result.valid).toBe(false);
    expect(result.checks.versionSupported).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("rejects an invalid TTL at sign time", async () => {
    const { privateKey } = generateKeyPair();
    const signer = new PolicyChangeStepUpAuthorizationSigner();

    await expect(
      signer.sign(
        { pendingPolicyChangeId: "ppc-1", action: "approve" },
        privateKey,
        "checker-key-1",
        0,
      ),
    ).rejects.toThrow("Invalid step-up authorization TTL");
  });
});

describe("PolicyChangeStepUpAuthorization version 2 (D29 step 5)", () => {
  const expected = {
    pendingPolicyChangeId: "ppc-1",
    action: "approve",
  } as const;

  async function signedV2() {
    const { privateKey, publicKey } = generateKeyPair();
    const signer = new PolicyChangeStepUpAuthorizationSigner();
    const signed = await signer.sign(
      { pendingPolicyChangeId: "ppc-1", action: "approve" },
      privateKey,
      "checker-key-1",
      60,
    );
    return { signed, publicKey };
  }

  it("verifies a single Ed25519 entry", async () => {
    const { signed, publicKey } = await signedV2();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();
    const result = await verifier.verify(signed, publicKey, expected);
    expect(result.valid).toBe(true);
    expect(result.checks.signatureVerified).toBe(true);
  });

  it("refuses an altered payload field", async () => {
    const { signed, publicKey } = await signedV2();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();
    const tampered = {
      ...signed,
      payload: { ...signed.payload, nonce: "forged-nonce" },
    };
    const result = await verifier.verify(tampered, publicKey, expected);
    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("refuses an entry whose algorithm does not match the checker key", async () => {
    const { signed, publicKey } = await signedV2();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();
    const downgraded = {
      ...signed,
      signatures: signed.signatures.map((entry) => ({
        ...entry,
        algorithm: "ml-dsa-65" as unknown as "ed25519",
      })),
    };
    const result = await verifier.verify(downgraded, publicKey, expected);
    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("refuses an empty signatures array", async () => {
    const { signed, publicKey } = await signedV2();
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();
    const empty = { ...signed, signatures: [] };
    const result = await verifier.verify(empty, publicKey, expected);
    expect(result.valid).toBe(false);
    expect(result.checks.signatureVerified).toBe(false);
  });

  it("still verifies a version 1 envelope", async () => {
    const { privateKey, publicKey } = generateKeyPair();
    const payload = {
      version: 1 as const,
      nonce: "v1-nonce",
      pendingPolicyChangeId: "ppc-1",
      action: "approve" as const,
      authorizedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    const bytes = new CanonicalSerializer().serialize(payload);
    const signature = await new Ed25519SignatureProvider().sign(
      bytes,
      privateKey,
    );
    const v1: PolicyChangeStepUpAuthorization = {
      payload,
      signature,
      keyId: "checker-key-1",
      algorithm: "ed25519",
    } as PolicyChangeStepUpAuthorization;
    const verifier = new PolicyChangeStepUpAuthorizationVerifier();
    const result = await verifier.verify(
      v1 as AnyPolicyChangeStepUpAuthorization,
      publicKey,
      expected,
    );
    expect(result.valid).toBe(true);
  });
});
