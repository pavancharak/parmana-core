import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import type { ExecutionTrustRecord } from "@parmana/shared";

import { verifyExecutionTrustRecordOffline } from "../../src/OfflineVerifier.js";
import {
  verifyIntentWithVerdict,
  verifyTrustRecordWithVerdict,
} from "../../src/OfflineVerdict.js";
import type { KeyValidityWindow } from "../../src/OfflineVerifier.js";
import { VerificationCrypto } from "../../src/VerificationCrypto.js";

/**
 * Gap P4: the verdict reports what was established (VALID, VALID_PARTIAL, INVALID).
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

describe("offline verdict (gap P4)", () => {
  it("is VALID_PARTIAL when key validity was not checked", async () => {
    const record = await signedRecord("verdict-partial");
    const result = await verifyTrustRecordWithVerdict(record, publicKeys());

    expect(result.valid).toBe(true);
    expect(result.verdict).toBe("VALID_PARTIAL");
    expect(
      result.partial.some((p) => p.startsWith("KEY_VALIDITY_NOT_CHECKED")),
    ).toBe(true);
  });

  it("is VALID when key validity was checked and passed", async () => {
    const record = await signedRecord("verdict-valid");
    const result = await verifyTrustRecordWithVerdict(record, publicKeys(), {
      keyValidity: { [KEY]: window() },
    });

    expect(result.verdict).toBe("VALID");
    expect(result.partial).toEqual([]);
  });

  it("is INVALID when the key window refuses the record", async () => {
    const record = await signedRecord("verdict-invalid");
    const result = await verifyTrustRecordWithVerdict(record, publicKeys(), {
      keyValidity: { [KEY]: window({ compromised: true }) },
    });

    expect(result.valid).toBe(false);
    expect(result.verdict).toBe("INVALID");
    expect(result.partial).toEqual([]);
  });

  it("keeps the existing valid field unchanged", async () => {
    const record = await signedRecord("verdict-compat");
    const plain = await verifyExecutionTrustRecordOffline(record, publicKeys());
    const verdict = await verifyTrustRecordWithVerdict(record, publicKeys());

    expect(verdict.valid).toBe(plain.valid);
    expect(verdict.errors).toEqual(plain.errors);
  });

  it("is INVALID for a tampered record, whatever the windows say", async () => {
    const record = await signedRecord("verdict-tampered");
    const tampered = {
      ...record,
      businessTransactionId: "tampered",
    } as typeof record;
    const result = await verifyTrustRecordWithVerdict(tampered, publicKeys(), {
      keyValidity: { [KEY]: window() },
    });

    expect(result.verdict).toBe("INVALID");
  });

  it("does not report a malformed intent as VALID (intents are never fully VALID)", async () => {
    const result = await verifyIntentWithVerdict(
      {} as Parameters<typeof verifyIntentWithVerdict>[0],
      publicKeys(),
    );

    expect(result.verdict).not.toBe("VALID");
  });
});
