import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CanonicalSerializer } from "../../src/CanonicalSerializer.js";
import {
  AuthorizationEnvelopeVerifier,
  type AuthorizationSignatureEntry,
  type VerificationKeyResolver,
} from "../../src/AuthorizationEnvelopeVerifier.js";
import { Dilithium3SignatureProvider } from "../../src/providers/signature/Dilithium3SignatureProvider.js";
import { Ed25519SignatureProvider } from "../../src/providers/signature/Ed25519SignatureProvider.js";

/**
 * Slice 1 of D29: version-2 envelopes (a `signatures` array) verify per entry.
 * Nothing signs version 2 yet, so these tests build the envelopes directly.
 */

const NOW = new Date("2026-12-10T00:00:00.000Z");
const FUTURE = "2026-12-10T01:00:00.000Z";
const PAST = "2026-12-09T23:00:00.000Z";

const serializer = new CanonicalSerializer();
const ed25519 = new Ed25519SignatureProvider();
const mlDsa = new Dilithium3SignatureProvider();

function payloadWith(expiresAt: string, version: unknown = 2) {
  return {
    version,
    authorizationId: "auth-1",
    nonce: "nonce-1",
    decisionId: "decision-1",
    decisionOutcome: "APPROVED",
    businessTransactionId: "txn-1",
    policyName: "policy-a",
    policyVersion: "1.0.0",
    authorizedAt: "2026-12-09T22:00:00.000Z",
    expiresAt,
  };
}

async function signEntry(
  provider: { sign(data: Uint8Array, key: unknown): Promise<string> },
  payload: object,
  privateKey: unknown,
  keyId: string,
): Promise<AuthorizationSignatureEntry> {
  const bytes = serializer.serialize(payload);
  const value = await provider.sign(bytes, privateKey);
  return {
    algorithm: (provider as { algorithm: string }).algorithm,
    keyId,
    signature: value,
  };
}

function resolverFor(
  keys: Record<
    string,
    { provider: typeof ed25519 | typeof mlDsa; publicKey: unknown }
  >,
): VerificationKeyResolver {
  return (keyId) => {
    const entry = keys[keyId];
    if (!entry) return undefined;
    return {
      signature: entry.provider,
      publicKey: entry.publicKey as never,
    };
  };
}

describe("AuthorizationEnvelopeVerifier (D29 slice 1)", () => {
  it("verifies a version-2 envelope with one Ed25519 entry", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const payload = payloadWith(FUTURE);
    const entry = await signEntry(ed25519, payload, privateKey, "k-ed");

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      [entry],
      resolverFor({ "k-ed": { provider: ed25519, publicKey } }),
      NOW,
    );

    expect(result).toEqual({
      valid: true,
      checks: {
        versionSupported: true,
        signaturesPresent: true,
        allSignaturesVerified: true,
        notExpired: true,
      },
    });
  });

  it("verifies a hybrid envelope where every entry passes (Ed25519 and ML-DSA-65)", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const payload = payloadWith(FUTURE);

    const signatures = [
      await signEntry(ed25519, payload, classical.privateKey, "k-ed"),
      await signEntry(mlDsa, payload, pq.privateKey, "k-pq"),
    ];

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      signatures,
      resolverFor({
        "k-ed": { provider: ed25519, publicKey: classical.publicKey },
        "k-pq": { provider: mlDsa, publicKey: pq.publicKey },
      }),
      NOW,
    );

    expect(result.valid).toBe(true);
    expect(result.checks.allSignaturesVerified).toBe(true);
  });

  it("fails when one entry of a hybrid envelope does not verify", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const payload = payloadWith(FUTURE);

    const signatures = [
      await signEntry(ed25519, payload, classical.privateKey, "k-ed"),
      await signEntry(
        mlDsa,
        { ...payload, policyVersion: "9.9.9" },
        pq.privateKey,
        "k-pq",
      ),
    ];

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      signatures,
      resolverFor({
        "k-ed": { provider: ed25519, publicKey: classical.publicKey },
        "k-pq": { provider: mlDsa, publicKey: pq.publicKey },
      }),
      NOW,
    );

    expect(result.valid).toBe(false);
    expect(result.checks.allSignaturesVerified).toBe(false);
  });

  it("refuses an entry whose algorithm differs from its key's algorithm (downgrade guard)", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const payload = payloadWith(FUTURE);
    const entry = await signEntry(ed25519, payload, privateKey, "k-ed");

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      [{ ...entry, algorithm: "ml-dsa-65" }],
      resolverFor({ "k-ed": { provider: ed25519, publicKey } }),
      NOW,
    );

    expect(result.valid).toBe(false);
    expect(result.checks.allSignaturesVerified).toBe(false);
  });

  it("refuses an entry whose key ID is unknown", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const payload = payloadWith(FUTURE);
    const entry = await signEntry(ed25519, payload, privateKey, "k-unknown");

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      [entry],
      resolverFor({ "k-ed": { provider: ed25519, publicKey } }),
      NOW,
    );

    expect(result.valid).toBe(false);
  });

  it("refuses an envelope with no signatures", async () => {
    const payload = payloadWith(FUTURE);

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      [],
      resolverFor({}),
      NOW,
    );

    expect(result.valid).toBe(false);
    expect(result.checks.signaturesPresent).toBe(false);
  });

  it("refuses version 1 without evaluating signatures", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const payload = payloadWith(FUTURE, 1);
    const entry = await signEntry(ed25519, payload, privateKey, "k-ed");

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      [entry],
      resolverFor({ "k-ed": { provider: ed25519, publicKey } }),
      NOW,
    );

    expect(result).toEqual({
      valid: false,
      checks: {
        versionSupported: false,
        signaturesPresent: false,
        allSignaturesVerified: false,
        notExpired: false,
      },
    });
  });

  it("refuses an expired envelope even when every signature verifies", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const payload = payloadWith(PAST);
    const entry = await signEntry(ed25519, payload, privateKey, "k-ed");

    const result = await new AuthorizationEnvelopeVerifier().verify(
      payload,
      [entry],
      resolverFor({ "k-ed": { provider: ed25519, publicKey } }),
      NOW,
    );

    expect(result.checks.allSignaturesVerified).toBe(true);
    expect(result.checks.notExpired).toBe(false);
    expect(result.valid).toBe(false);
  });
});
