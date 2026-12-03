import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { ExecutionTrustRecord } from "@parmana/shared";

import { verifyExecutionTrustRecordOffline } from "../../src/OfflineVerifier.js";
import type { KeyValidityWindow } from "../../src/OfflineVerifier.js";
import { VerificationCrypto } from "../../src/VerificationCrypto.js";

/**
 * Decision D30, phase 2: the frozen offline verifier applies the same key validity rules as the
 * server when it is given `keyValidity`. Without it, behaviour is unchanged.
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

async function signedRecord(
  businessTransactionId: string,
): Promise<ExecutionTrustRecord> {
  const crypto = new VerificationCrypto();
  const draft = draftRecord(businessTransactionId);
  const trustRecordHash = await crypto.hash(draft as ExecutionTrustRecord);
  const withHash = { ...draft, trustRecordHash } as ExecutionTrustRecord;
  const signatures = await crypto.signWholeRecord(withHash);

  return { ...withHash, schemaVersion: 3, signatures };
}

function publicKeys(): Record<string, string> {
  const source = process.env.PARMANA_KEY_DIR;

  if (!source) {
    throw new Error(
      "PARMANA_KEY_DIR was not set by vitest.setup.ts as expected.",
    );
  }

  return {
    [KEY]: readFileSync(join(source, `${KEY}.public.pem`), "utf8"),
  };
}

function window(overrides: Partial<KeyValidityWindow> = {}): KeyValidityWindow {
  return {
    algorithm: "ed25519",
    validFrom: "2025-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
    ...overrides,
  };
}

describe("offline verifier key validity (D30, phase 2)", () => {
  it("is unchanged when no keyValidity is supplied", async () => {
    const record = await signedRecord("offline-none");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
    );

    expect(result.valid).toBe(true);
  });

  it("accepts a record inside the key's window", async () => {
    const record = await signedRecord("offline-inside");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: { [KEY]: window() },
      },
    );

    expect(result.valid).toBe(true);
  });

  it("refuses a record created before the key's validFrom", async () => {
    const record = await signedRecord("offline-before");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: {
          [KEY]: window({ validFrom: "2026-06-01T00:00:00.000Z" }),
        },
      },
    );

    expect(result.valid).toBe(false);
  });

  it("treats validUntil as exclusive", async () => {
    const record = await signedRecord("offline-at-end");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: { [KEY]: window({ validUntil: CREATED }) },
      },
    );

    expect(result.valid).toBe(false);
  });

  it("refuses a record signed by a compromised key", async () => {
    const record = await signedRecord("offline-compromised");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: { [KEY]: window({ compromised: true }) },
      },
    );

    expect(result.valid).toBe(false);
  });

  it("refuses a signature whose key is not listed", async () => {
    const record = await signedRecord("offline-unlisted");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: { "other-key": window() },
      },
    );

    expect(result.valid).toBe(false);
  });

  it("refuses a signature whose algorithm differs from the window's", async () => {
    const record = await signedRecord("offline-wrong-alg");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: { [KEY]: window({ algorithm: "dilithium3" }) },
      },
    );

    expect(result.valid).toBe(false);
  });

  it("refuses a record from which a signature valid at creation was removed (downgrade guard)", async () => {
    const record = await signedRecord("offline-downgrade");
    // A second key was valid at creation but did not sign the record.
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: {
          [KEY]: window(),
          "second-key": window({ validFrom: "2025-06-01T00:00:00.000Z" }),
        },
      },
    );

    expect(result.valid).toBe(false);
  });

  it("does not require a key whose window had not started at creation", async () => {
    const record = await signedRecord("offline-future-key");
    const result = await verifyExecutionTrustRecordOffline(
      record,
      publicKeys(),
      {
        keyValidity: {
          [KEY]: window(),
          "later-key": window({ validFrom: "2027-01-01T00:00:00.000Z" }),
        },
      },
    );

    expect(result.valid).toBe(true);
  });
});
