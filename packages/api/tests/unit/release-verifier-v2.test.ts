import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  CanonicalSerializer,
  CryptoBootstrap,
  Dilithium3SignatureProvider,
  Ed25519SignatureProvider,
  ExecutableContentHasher,
  KEY_VALIDITY_FILE,
  KEY_VALIDITY_SIGNATURE_SUFFIX,
  KeyValidityStore,
  type KeyProvider,
} from "@parmana/crypto";
import type { NonceStore } from "@parmana/envelope-verifier";
import type { ExecutionRelease } from "@parmana/execution-control";
import type {
  ExecutableContent,
  SignedExecutionAuthorizationV2,
} from "@parmana/shared";

import { createReleaseVerifier } from "../../src/bootstrap/createReleaseVerifier.js";

/**
 * D29 step 1b: the release verifier accepts a version-2 envelope when every
 * entry verifies under its key, and each entry's key window and the downgrade
 * guard in the D30 trust file pass.
 */

const CONTENT: ExecutableContent = {
  businessTransactionId: "txn-v2-release-1",
  action: "TransferFunds",
  target: "account/12345",
  parameters: { amount: 100 },
};

const ISSUED = "2026-12-10T00:00:00.000Z";
// Far in the future: the verifier checks expiry against the real clock.
const EXPIRES = "2099-01-01T00:00:00.000Z";

const serializer = new CanonicalSerializer();
const ed25519 = new Ed25519SignatureProvider();
const mlDsa = new Dilithium3SignatureProvider();

const windows = (algorithm: string) => ({
  algorithm,
  validFrom: "2026-01-01T00:00:00.000Z",
  validUntil: null,
  compromised: false,
});

describe("release verifier, version 2 envelopes (D29 step 1b)", () => {
  let dir: string;
  let anchorDir: string;
  let anchorPrivate: KeyObject;
  let anchorFile: string;
  let keys: Record<string, KeyObject>;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "parmana-release-v2-keys-"));
    anchorDir = mkdtempSync(join(tmpdir(), "parmana-release-v2-anchor-"));
    const anchor = generateKeyPairSync("ed25519");
    anchorPrivate = anchor.privateKey;
    anchorFile = join(anchorDir, "anchor.pem");
    writeFileSync(
      anchorFile,
      anchor.publicKey.export({ format: "pem", type: "spki" }),
    );
    keys = {};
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

  async function payloadFor(businessTransactionHash: string) {
    return {
      version: 2 as const,
      authorizationId: "auth-v2-1",
      nonce: "nonce-v2-1",
      decisionId: "decision-v2-1",
      decisionOutcome: "APPROVED" as const,
      businessTransactionId: CONTENT.businessTransactionId,
      policyName: "policy-a",
      policyVersion: "1.0.0",
      businessTransactionHash,
      authorizedAt: ISSUED,
      expiresAt: EXPIRES,
    };
  }

  async function signEntry(
    provider: typeof ed25519 | typeof mlDsa,
    payload: object,
    privateKey: KeyObject,
    keyId: string,
  ) {
    const value = await provider.sign(
      serializer.serialize(payload),
      privateKey,
    );
    return { algorithm: provider.algorithm, keyId, signature: value };
  }

  function keyProviderFor(map: Record<string, KeyObject>): KeyProvider {
    return {
      getPublicKey: async (keyId: string) => {
        const key = map[keyId];
        if (!key) throw new Error(`unknown key ${keyId}`);
        return key;
      },
    } as unknown as KeyProvider;
  }

  const nonceStore: NonceStore = {
    checkAndRecord: async () => true,
  } as unknown as NonceStore;

  function releaseWith(
    authorization: SignedExecutionAuthorizationV2,
  ): ExecutionRelease {
    return {
      authorization,
      executableContent: CONTENT,
      verifiedTransaction: {} as never,
      executionTimestamp: ISSUED,
    } as unknown as ExecutionRelease;
  }

  it("releases a version-2 envelope whose every entry verifies and is inside its window", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    keys = { "k-ed": classical.publicKey, "k-pq": pq.publicKey };

    const hash = await new ExecutableContentHasher(
      CryptoBootstrap.create(),
    ).hash(CONTENT);
    const payload = await payloadFor(hash);

    const authorization: SignedExecutionAuthorizationV2 = {
      payload,
      signatures: [
        await signEntry(ed25519, payload, classical.privateKey, "k-ed"),
        await signEntry(mlDsa, payload, pq.privateKey, "k-pq"),
      ],
    };

    const keyValidity = writeWindows({
      "k-ed": windows("ed25519"),
      "k-pq": windows("ml-dsa-65"),
    });

    const verify = createReleaseVerifier(
      nonceStore,
      keyProviderFor(keys),
      keyValidity,
    );

    await expect(verify(releaseWith(authorization))).resolves.toBeUndefined();
  });

  it("refuses a version-2 envelope whose signed payload was changed after signing", async () => {
    const classical = generateKeyPairSync("ed25519");
    keys = { "k-ed": classical.publicKey };

    const hash = await new ExecutableContentHasher(
      CryptoBootstrap.create(),
    ).hash(CONTENT);
    const payload = await payloadFor(hash);
    const entry = await signEntry(
      ed25519,
      payload,
      classical.privateKey,
      "k-ed",
    );

    const tampered: SignedExecutionAuthorizationV2 = {
      payload: { ...payload, policyVersion: "9.9.9" },
      signatures: [entry],
    };

    const keyValidity = writeWindows({ "k-ed": windows("ed25519") });
    const verify = createReleaseVerifier(
      nonceStore,
      keyProviderFor(keys),
      keyValidity,
    );

    await expect(verify(releaseWith(tampered))).rejects.toThrow(
      "did not verify",
    );
  });

  it("refuses a version-2 envelope that omits a key the trust file requires (downgrade)", async () => {
    const classical = generateKeyPairSync("ed25519");
    const pq = generateKeyPairSync("ml-dsa-65");
    keys = { "k-ed": classical.publicKey, "k-pq": pq.publicKey };

    const hash = await new ExecutableContentHasher(
      CryptoBootstrap.create(),
    ).hash(CONTENT);
    const payload = await payloadFor(hash);

    // Only the classical entry is present, though k-pq was valid at issue time.
    const authorization: SignedExecutionAuthorizationV2 = {
      payload,
      signatures: [
        await signEntry(ed25519, payload, classical.privateKey, "k-ed"),
      ],
    };

    const keyValidity = writeWindows({
      "k-ed": windows("ed25519"),
      "k-pq": windows("ml-dsa-65"),
    });
    const verify = createReleaseVerifier(
      nonceStore,
      keyProviderFor(keys),
      keyValidity,
    );

    await expect(verify(releaseWith(authorization))).rejects.toThrow(
      "did not verify",
    );
  });

  it("refuses a version-2 envelope signed by a key the provider does not know", async () => {
    const classical = generateKeyPairSync("ed25519");
    keys = {};

    const hash = await new ExecutableContentHasher(
      CryptoBootstrap.create(),
    ).hash(CONTENT);
    const payload = await payloadFor(hash);

    const authorization: SignedExecutionAuthorizationV2 = {
      payload,
      signatures: [
        await signEntry(ed25519, payload, classical.privateKey, "k-ed"),
      ],
    };

    const keyValidity = writeWindows({ "k-ed": windows("ed25519") });
    const verify = createReleaseVerifier(
      nonceStore,
      keyProviderFor(keys),
      keyValidity,
    );

    await expect(verify(releaseWith(authorization))).rejects.toThrow(
      "did not verify",
    );
  });
});
