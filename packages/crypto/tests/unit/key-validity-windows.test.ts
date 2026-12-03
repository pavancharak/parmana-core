import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ExecutionTrustRecord } from "@parmana/shared";

import { VerificationCrypto } from "../../src/VerificationCrypto.js";
import {
  pinValidityKey,
  writeValidityFile,
  type PinnedValidityKey,
} from "./key-validity-fixture.js";

/**
 * Decision D30, phase 1: each signature entry is checked against its own key's validity window,
 * and a compromised key is refused. The records here are dated 2026-01-01T00:00:00Z.
 */

const CREATED = "2026-01-01T00:00:00.000Z";
const KEY = "default";

function draftRecord(businessTransactionId: string) {
  const at = new Date(CREATED);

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

async function signRecord(
  crypto: VerificationCrypto,
  businessTransactionId: string,
): Promise<ExecutionTrustRecord> {
  const draft = draftRecord(businessTransactionId);
  const trustRecordHash = await crypto.hash(draft as ExecutionTrustRecord);
  const withHash = { ...draft, trustRecordHash } as ExecutionTrustRecord;
  const signatures = await crypto.signWholeRecord(withHash);

  return { ...withHash, schemaVersion: 3, signatures };
}

describe("key validity windows (D30, phase 1)", () => {
  let keyDir: string;
  let originalKeyDir: string | undefined;
  let pinned: PinnedValidityKey;

  beforeEach(() => {
    pinned = pinValidityKey();

    const source = process.env.PARMANA_KEY_DIR;

    if (!source) {
      throw new Error(
        "PARMANA_KEY_DIR was not set by vitest.setup.ts as expected.",
      );
    }

    originalKeyDir = source;
    keyDir = mkdtempSync(join(tmpdir(), "parmana-key-validity-"));
    copyFileSync(
      join(source, `${KEY}.private.pem`),
      join(keyDir, `${KEY}.private.pem`),
    );
    copyFileSync(
      join(source, `${KEY}.public.pem`),
      join(keyDir, `${KEY}.public.pem`),
    );

    process.env.PARMANA_KEY_DIR = keyDir;
    delete process.env.PARMANA_VERIFICATION_KEY_ID;
  });

  afterEach(() => {
    process.env.PARMANA_KEY_DIR = originalKeyDir;
    rmSync(keyDir, { recursive: true, force: true });
    pinned.restore();
  });

  function writeValidity(content: unknown): void {
    writeValidityFile(keyDir, JSON.stringify(content), pinned.privateKey);
  }

  function entry(overrides: Record<string, unknown> = {}) {
    return {
      algorithm: "ed25519",
      validFrom: "2025-01-01T00:00:00.000Z",
      validUntil: null,
      compromised: false,
      ...overrides,
    };
  }

  it("without a validity file, verification is unchanged (pre-D30 behaviour)", async () => {
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-no-file");

    expect(await crypto.verify(record)).toBe(true);
  });

  it("accepts a record created inside the key's window", async () => {
    writeValidity({ [KEY]: entry() });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-inside");

    expect(await crypto.verify(record)).toBe(true);
  });

  it("refuses a record created before the key's validFrom", async () => {
    writeValidity({ [KEY]: entry({ validFrom: "2026-06-01T00:00:00.000Z" }) });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-before");

    expect(await crypto.verify(record)).toBe(false);
  });

  it("treats validUntil as exclusive: a record created at validUntil is refused", async () => {
    writeValidity({ [KEY]: entry({ validUntil: CREATED }) });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-at-end");

    expect(await crypto.verify(record)).toBe(false);
  });

  it("accepts a record created just before validUntil", async () => {
    writeValidity({ [KEY]: entry({ validUntil: "2026-01-01T00:00:01.000Z" }) });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-before-end");

    expect(await crypto.verify(record)).toBe(true);
  });

  it("refuses every record from a compromised key, whatever its date", async () => {
    writeValidity({ [KEY]: entry({ compromised: true }) });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-compromised");

    expect(await crypto.verify(record)).toBe(false);
  });

  it("refuses a signature whose keyId is not listed when the file is present", async () => {
    writeValidity({ "some-other-key": entry() });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-unlisted");

    expect(await crypto.verify(record)).toBe(false);
  });

  it("refuses a signature whose algorithm differs from the one the key is listed for", async () => {
    writeValidity({ [KEY]: entry({ algorithm: "dilithium3" }) });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-wrong-alg");

    expect(await crypto.verify(record)).toBe(false);
  });

  it("does not treat an inherited property name as a listed key", async () => {
    writeValidity({ [KEY]: entry({ validFrom: "2030-01-01T00:00:00.000Z" }) });
    const crypto = new VerificationCrypto();
    const record = await signRecord(crypto, "txn-proto");
    const forged = {
      ...record,
      signatures: (record.signatures ?? []).map((s) => ({
        ...s,
        keyId: "constructor",
      })),
    } as ExecutionTrustRecord;

    expect(await crypto.verify(forged)).toBe(false);
  });

  it("refuses to start with a malformed validity file", () => {
    writeValidity({
      [KEY]: {
        algorithm: "ed25519",
        validFrom: "not a date",
        validUntil: null,
        compromised: false,
      },
    });

    expect(() => new VerificationCrypto()).toThrow(
      /validFrom must be an ISO timestamp/,
    );
  });
});
