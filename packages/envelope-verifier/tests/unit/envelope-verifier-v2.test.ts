import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  AuthorizationSigner,
  CryptoBootstrap,
  Dilithium3SignatureProvider,
  Ed25519SignatureProvider,
  KEY_VALIDITY_FILE,
  KEY_VALIDITY_SIGNATURE_SUFFIX,
  KeyValidityStore,
  type KeyProvider,
} from "@parmana/crypto";
import type { ExecutableContent } from "@parmana/shared";

import { EnvelopeVerifier } from "../../src/EnvelopeVerifier.js";
import { MemoryNonceStore } from "../../src/MemoryNonceStore.js";

/**
 * D29 step 2b: EnvelopeVerifier checks a version-2 envelope per signature
 * entry, against the key its keyId resolves to, with the D30 windows and
 * downgrade guard when a keyValidity store is supplied.
 */

const CONTENT: ExecutableContent = {
  businessTransactionId: "txn-envelope-v2",
  action: "erp:create-invoice",
  target: "customer-42",
  parameters: { amount: 1 },
};

const input = {
  decisionId: "decision-envelope-v2",
  decisionOutcome: "APPROVED" as const,
  businessTransactionId: CONTENT.businessTransactionId,
  policyName: "policy-a",
  policyVersion: "1.0.0",
  executableContent: CONTENT,
};

const ed = new Ed25519SignatureProvider();
const mlDsa = new Dilithium3SignatureProvider();

function keyProviderFor(map: Record<string, KeyObject>): KeyProvider {
  return {
    getPublicKey: async (keyId: string) => {
      const key = map[keyId];
      if (!key) throw new Error(`unknown key ${keyId}`);
      return key;
    },
  } as unknown as KeyProvider;
}

describe("EnvelopeVerifier, version-2 envelopes (D29 step 2b)", () => {
  let dir: string;
  let anchorDir: string;
  let anchorPrivate: KeyObject;
  let anchorFile: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "parmana-envelope-v2-keys-"));
    anchorDir = mkdtempSync(join(tmpdir(), "parmana-envelope-v2-anchor-"));
    const anchor = generateKeyPairSync("ed25519");
    anchorPrivate = anchor.privateKey;
    anchorFile = join(anchorDir, "anchor.pem");
    writeFileSync(
      anchorFile,
      anchor.publicKey.export({ format: "pem", type: "spki" }),
    );
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(anchorDir, { recursive: true, force: true });
  });

  function writeWindows(entries: Record<string, unknown>): KeyValidityStore {
    const file = join(dir, KEY_VALIDITY_FILE);
    const body = JSON.stringify(entries);
    writeFileSync(file, body);
    writeFileSync(
      `${file}${KEY_VALIDITY_SIGNATURE_SUFFIX}`,
      sign(null, Buffer.from(body), anchorPrivate),
    );
    return KeyValidityStore.load(dir, anchorFile);
  }

  const windows = (algorithm: string) => ({
    algorithm,
    validFrom: "2026-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
  });

  async function hybridEnvelope(keys: { classical: KeyObject; pq: KeyObject }) {
    const signer = new AuthorizationSigner(CryptoBootstrap.create());
    return signer.signVersion2(
      input,
      [
        { keyId: "k-ed", provider: ed, privateKey: keys.classical },
        { keyId: "k-pq", provider: mlDsa, privateKey: keys.pq },
      ],
      60,
    );
  }

  it("passes a hybrid version-2 envelope and consumes its nonce once", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const envelope = await hybridEnvelope({
      classical: classical.privateKey,
      pq: pq.privateKey,
    });

    const verifier = new EnvelopeVerifier({
      publicKey: classical.publicKey,
      keyProvider: keyProviderFor({
        "k-ed": classical.publicKey,
        "k-pq": pq.publicKey,
      }),
      nonceStore: new MemoryNonceStore(),
      keyValidity: writeWindows({
        "k-ed": windows("ed25519"),
        "k-pq": windows("ml-dsa-65"),
      }),
    });

    const checks = await verifier.verifyChecks(envelope);
    expect(checks.passed).toBe(true);
    expect(checks.checks).toMatchObject({
      keyValid: true,
      keyWindowsValid: true,
      versionSupported: true,
      signatureVerified: true,
      notExpired: true,
      ttlWithinPolicy: true,
    });

    expect((await verifier.verify(envelope)).valid).toBe(true);
    // The same nonce cannot be spent twice.
    expect((await verifier.verify(envelope)).valid).toBe(false);
  });

  it("fails a version-2 envelope when no keyProvider is supplied, since no entry can resolve", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const envelope = await hybridEnvelope({
      classical: classical.privateKey,
      pq: pq.privateKey,
    });

    const verifier = new EnvelopeVerifier({
      publicKey: classical.publicKey,
      nonceStore: new MemoryNonceStore(),
    });

    const checks = await verifier.verifyChecks(envelope);
    expect(checks.passed).toBe(false);
    expect(checks.checks.keyValid).toBe(false);
  });

  it("fails when an entry's key is unknown to the key provider", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const envelope = await hybridEnvelope({
      classical: classical.privateKey,
      pq: pq.privateKey,
    });

    const verifier = new EnvelopeVerifier({
      publicKey: classical.publicKey,
      keyProvider: keyProviderFor({ "k-ed": classical.publicKey }),
      nonceStore: new MemoryNonceStore(),
    });

    const checks = await verifier.verifyChecks(envelope);
    expect(checks.passed).toBe(false);
    expect(checks.checks.keyValid).toBe(false);
  });

  it("fails a version-2 envelope whose signed payload was altered", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const envelope = await hybridEnvelope({
      classical: classical.privateKey,
      pq: pq.privateKey,
    });

    const tampered = {
      ...envelope,
      payload: { ...envelope.payload, policyVersion: "9.9.9" },
    };

    const verifier = new EnvelopeVerifier({
      publicKey: classical.publicKey,
      keyProvider: keyProviderFor({
        "k-ed": classical.publicKey,
        "k-pq": pq.publicKey,
      }),
      nonceStore: new MemoryNonceStore(),
    });

    const checks = await verifier.verifyChecks(tampered);
    expect(checks.passed).toBe(false);
    expect(checks.checks.signatureVerified).toBe(false);
  });

  it("refuses a version-2 envelope that omits a key the D30 windows require (downgrade)", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    const signer = new AuthorizationSigner(CryptoBootstrap.create());
    // Only the classical entry is present, though k-pq was valid at issue time.
    const envelope = await signer.signVersion2(
      input,
      [{ keyId: "k-ed", provider: ed, privateKey: classical.privateKey }],
      60,
    );

    const verifier = new EnvelopeVerifier({
      publicKey: classical.publicKey,
      keyProvider: keyProviderFor({
        "k-ed": classical.publicKey,
        "k-pq": pq.publicKey,
      }),
      nonceStore: new MemoryNonceStore(),
      keyValidity: writeWindows({
        "k-ed": windows("ed25519"),
        "k-pq": windows("ml-dsa-65"),
      }),
    });

    const checks = await verifier.verifyChecks(envelope);
    expect(checks.passed).toBe(false);
    expect(checks.checks.keyWindowsValid).toBe(false);
  });

  it("refuses a version-2 envelope whose lifetime exceeds the policy maximum", async () => {
    const classical = generateKeyPairSync("ed25519");
    const signer = new AuthorizationSigner(CryptoBootstrap.create());
    const envelope = await signer.signVersion2(
      input,
      [{ keyId: "k-ed", provider: ed, privateKey: classical.privateKey }],
      3600,
    );

    const verifier = new EnvelopeVerifier({
      publicKey: classical.publicKey,
      keyProvider: keyProviderFor({ "k-ed": classical.publicKey }),
      nonceStore: new MemoryNonceStore(),
    });

    const checks = await verifier.verifyChecks(envelope);
    expect(checks.passed).toBe(false);
    expect(checks.checks.ttlWithinPolicy).toBe(false);
  });
});
