import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createPrivateKey,
  generateKeyPairSync,
  type KeyObject,
} from "node:crypto";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ExecutionTrustRecord, SignatureEntry } from "@parmana/shared";

import { CanonicalSerializer } from "../../src/CanonicalSerializer.js";
import { CryptoBootstrap } from "../../src/CryptoBootstrap.js";
import { hybridSignedCanonicalView } from "../../src/ExecutionTrustRecordCanonicalView.js";
import {
  pinValidityKey,
  writeValidityFile,
  type PinnedValidityKey,
} from "./key-validity-fixture.js";
import { VerificationCrypto } from "../../src/VerificationCrypto.js";
import { isMlDsa65Supported } from "../../src/support/MlDsaSupport.js";

/**
 * Decision D30, phase 1b. A record may carry an entry for an algorithm the server no longer signs
 * with, and is verified under that algorithm while its key's window covers the record's creation.
 * Every key valid at creation must have signed the record (the downgrade guard), and a record may
 * carry at most one entry per algorithm.
 *
 * The server is configured for ed25519 (the default). The ML-DSA-65 cases need Node with
 * OpenSSL 3.5 or later; without it they return early and do not run.
 */

const DEFAULT_KEY = "default";
const SECOND_KEY = "second-ed";
const RETIRED_KEY = "retired-ml";

const EARLY = "2025-01-01T00:00:00.000Z";
const ROTATION = "2025-12-01T00:00:00.000Z";
const RETIRED_AT = "2026-06-01T00:00:00.000Z";
const RECORD_BEFORE_ROTATION = "2025-06-01T00:00:00.000Z";
const RECORD_IN_2026 = "2026-01-01T00:00:00.000Z";
const RECORD_AFTER_RETIREMENT = "2026-07-01T00:00:00.000Z";

function draftRecord(businessTransactionId: string, createdAt: string) {
  const at = new Date(createdAt);

  return {
    hashAlgorithm: "sha256" as const,
    trustRecordId: businessTransactionId,
    businessTransactionId,
    transaction: {
      businessTransactionId,
      status: "RECEIVED",
      createdAt: at,
    } as ExecutionTrustRecord["transaction"],
    executions: [],
    verifications: [],
    receipts: [],
    createdAt: at,
    updatedAt: at,
  };
}

async function hashed(businessTransactionId: string, createdAt: string) {
  const draft = draftRecord(businessTransactionId, createdAt);
  const crypto = new VerificationCrypto();
  const trustRecordHash = await crypto.hash(draft as ExecutionTrustRecord);

  return { ...draft, trustRecordHash };
}

type Signer = {
  algorithm: "ed25519" | "dilithium3";
  keyId: string;
  privateKey: KeyObject;
};

/** Signs the record's canonical view with each signer, the way the signature entries are made. */
async function signWith(
  record: Awaited<ReturnType<typeof hashed>>,
  signers: readonly Signer[],
): Promise<ExecutionTrustRecord> {
  const bytes = new CanonicalSerializer().serialize(
    hybridSignedCanonicalView(record as ExecutionTrustRecord, 3),
  );
  const signatures: SignatureEntry[] = [];

  for (const signer of signers) {
    const provider = CryptoBootstrap.signatureProviderFor(signer.algorithm);

    signatures.push({
      algorithm: signer.algorithm,
      keyId: signer.keyId,
      signature: await provider.sign(bytes, signer.privateKey),
    });
  }

  return { ...record, schemaVersion: 3, signatures } as ExecutionTrustRecord;
}

function window(
  algorithm: "ed25519" | "dilithium3",
  validFrom: string,
  validUntil: string | null,
) {
  return { algorithm, validFrom, validUntil, compromised: false };
}

describe("key validity: algorithm migration and the downgrade guard (D30, phase 1b)", () => {
  let keyDir: string;
  let pinned: PinnedValidityKey;
  let originalKeyDir: string | undefined;
  let defaultPrivate: KeyObject;
  let secondPrivate: KeyObject;
  let retiredPrivate: KeyObject | undefined;

  beforeEach(() => {
    pinned = pinValidityKey();

    const source = process.env.PARMANA_KEY_DIR;

    if (!source) {
      throw new Error(
        "PARMANA_KEY_DIR was not set by vitest.setup.ts as expected.",
      );
    }

    originalKeyDir = source;
    keyDir = mkdtempSync(join(tmpdir(), "parmana-migration-"));
    copyFileSync(
      join(source, `${DEFAULT_KEY}.private.pem`),
      join(keyDir, `${DEFAULT_KEY}.private.pem`),
    );
    copyFileSync(
      join(source, `${DEFAULT_KEY}.public.pem`),
      join(keyDir, `${DEFAULT_KEY}.public.pem`),
    );
    defaultPrivate = createPrivateKey(
      readFileSync(join(keyDir, `${DEFAULT_KEY}.private.pem`)),
    );

    const second = generateKeyPairSync("ed25519");
    writePair(SECOND_KEY, second.privateKey, second.publicKey);
    secondPrivate = second.privateKey;

    if (isMlDsa65Supported()) {
      const retired = generateKeyPairSync("ml-dsa-65");
      writePair(RETIRED_KEY, retired.privateKey, retired.publicKey);
      retiredPrivate = retired.privateKey;
    }

    process.env.PARMANA_KEY_DIR = keyDir;
    delete process.env.PARMANA_VERIFICATION_KEY_ID;
  });

  afterEach(() => {
    process.env.PARMANA_KEY_DIR = originalKeyDir;
    rmSync(keyDir, { recursive: true, force: true });
    pinned.restore();
  });

  function writePair(
    keyId: string,
    privateKey: KeyObject,
    publicKey: KeyObject,
  ): void {
    writeFileSync(
      join(keyDir, `${keyId}.private.pem`),
      privateKey.export({ format: "pem", type: "pkcs8" }),
    );
    writeFileSync(
      join(keyDir, `${keyId}.public.pem`),
      publicKey.export({ format: "pem", type: "spki" }),
    );
  }

  function writeValidity(content: unknown): void {
    writeValidityFile(keyDir, JSON.stringify(content), pinned.privateKey);
  }

  it("verifies a record signed only by a retired ML-DSA-65 key while that key's window covers it", async () => {
    if (retiredPrivate === undefined) {
      return;
    }

    // The default key covers records before the rotation; the ML-DSA key covers the rotation to its retirement.
    writeValidity({
      [DEFAULT_KEY]: window("ed25519", EARLY, ROTATION),
      [RETIRED_KEY]: window("dilithium3", ROTATION, RETIRED_AT),
    });

    const record = await signWith(await hashed("txn-retired", RECORD_IN_2026), [
      {
        algorithm: "dilithium3",
        keyId: RETIRED_KEY,
        privateKey: retiredPrivate,
      },
    ]);

    expect(await new VerificationCrypto().verify(record)).toBe(true);
  });

  it("refuses the same retired-key record once it was created after that key's validUntil", async () => {
    if (retiredPrivate === undefined) {
      return;
    }

    writeValidity({
      [DEFAULT_KEY]: window("ed25519", EARLY, ROTATION),
      [RETIRED_KEY]: window("dilithium3", ROTATION, RETIRED_AT),
    });

    const record = await signWith(
      await hashed("txn-late", RECORD_AFTER_RETIREMENT),
      [
        {
          algorithm: "dilithium3",
          keyId: RETIRED_KEY,
          privateKey: retiredPrivate,
        },
      ],
    );

    expect(await new VerificationCrypto().verify(record)).toBe(false);
  });

  it("accepts a record signed by both keys that were valid at creation", async () => {
    if (retiredPrivate === undefined) {
      return;
    }

    writeValidity({
      [DEFAULT_KEY]: window("ed25519", EARLY, null),
      [RETIRED_KEY]: window("dilithium3", EARLY, null),
    });

    const record = await signWith(await hashed("txn-both", RECORD_IN_2026), [
      { algorithm: "ed25519", keyId: DEFAULT_KEY, privateKey: defaultPrivate },
      {
        algorithm: "dilithium3",
        keyId: RETIRED_KEY,
        privateKey: retiredPrivate,
      },
    ]);

    expect(await new VerificationCrypto().verify(record)).toBe(true);
  });

  it("refuses a record from which a signature valid at creation was removed (downgrade guard)", async () => {
    if (retiredPrivate === undefined) {
      return;
    }

    writeValidity({
      [DEFAULT_KEY]: window("ed25519", EARLY, null),
      [RETIRED_KEY]: window("dilithium3", EARLY, null),
    });

    const both = await signWith(await hashed("txn-strip", RECORD_IN_2026), [
      { algorithm: "ed25519", keyId: DEFAULT_KEY, privateKey: defaultPrivate },
      {
        algorithm: "dilithium3",
        keyId: RETIRED_KEY,
        privateKey: retiredPrivate,
      },
    ]);

    // Drop the ML-DSA entry. The ed25519 entry still verifies, which is exactly the attack the guard stops.
    const stripped = {
      ...both,
      signatures: (both.signatures ?? []).filter(
        (signature) => signature.keyId === DEFAULT_KEY,
      ),
    } as ExecutionTrustRecord;

    expect(await new VerificationCrypto().verify(stripped)).toBe(false);
  });

  it("accepts a record created before the rotation boundary, signed by the old key only", async () => {
    writeValidity({
      [SECOND_KEY]: window("ed25519", EARLY, ROTATION),
      [DEFAULT_KEY]: window("ed25519", ROTATION, null),
    });

    const record = await signWith(
      await hashed("txn-old", RECORD_BEFORE_ROTATION),
      [{ algorithm: "ed25519", keyId: SECOND_KEY, privateKey: secondPrivate }],
    );

    expect(await new VerificationCrypto().verify(record)).toBe(true);
  });

  it("refuses a record created after the rotation boundary that is signed only by the retired key", async () => {
    writeValidity({
      [SECOND_KEY]: window("ed25519", EARLY, ROTATION),
      [DEFAULT_KEY]: window("ed25519", ROTATION, null),
    });

    const record = await signWith(
      await hashed("txn-after", RECORD_AFTER_RETIREMENT),
      [{ algorithm: "ed25519", keyId: SECOND_KEY, privateKey: secondPrivate }],
    );

    expect(await new VerificationCrypto().verify(record)).toBe(false);
  });

  it("refuses a record with no signature entries", async () => {
    writeValidity({ [DEFAULT_KEY]: window("ed25519", EARLY, null) });

    const record = {
      ...(await hashed("txn-none", RECORD_IN_2026)),
      schemaVersion: 3,
      signatures: [],
    } as ExecutionTrustRecord;

    expect(await new VerificationCrypto().verify(record)).toBe(false);
  });

  it("refuses two entries for the same algorithm", async () => {
    writeValidity({
      [DEFAULT_KEY]: window("ed25519", EARLY, null),
      [SECOND_KEY]: window("ed25519", EARLY, null),
    });

    const record = await signWith(await hashed("txn-dup", RECORD_IN_2026), [
      { algorithm: "ed25519", keyId: DEFAULT_KEY, privateKey: defaultPrivate },
      { algorithm: "ed25519", keyId: SECOND_KEY, privateKey: secondPrivate },
    ]);

    expect(await new VerificationCrypto().verify(record)).toBe(false);
  });
});
