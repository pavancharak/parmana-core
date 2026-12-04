import { generateKeyPairSync, type KeyObject } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import type { ExecutionTrustRecord } from "@parmana/shared";

import { verifyExecutionTrustRecordOffline } from "../../src/OfflineVerifier.js";
import {
  canonicalExecutionTrustRecord,
  hybridSignedCanonicalView,
} from "../../src/ExecutionTrustRecordCanonicalView.js";
import { TrustRecordHasher } from "../../src/TrustRecordHasher.js";
import { SHA256HashProvider } from "../../src/providers/hash/SHA256HashProvider.js";
import { Ed25519SignatureProvider } from "../../src/providers/signature/Ed25519SignatureProvider.js";
import { ArtifactSigner } from "../../src/ArtifactSigner.js";

/**
 * Negative tests for the schema-version downgrade and signature-stripping
 * attacks described in ADR-0016 ("Known gap") and decision D24.
 *
 * These use only Ed25519, so they run on any supported Node version. They
 * check rejection rules, not the post-quantum signature: a record that a
 * downgrade would produce must fail here, whatever the second algorithm is.
 * The ML-DSA-65 positive and negative cases are in
 * whole-record-offline-verifier.test.ts, which is skipped without ML-DSA.
 */

const PRIMARY_KEY_ID = "downgrade-primary";

const CREATED_AT = new Date("2026-01-01T00:00:00Z");

let privateKey: KeyObject;
let publicKeys: Record<string, string>;

function draftRecord(
  businessTransactionId: string,
): Omit<ExecutionTrustRecord, "trustRecordHash" | "signature"> {
  return {
    hashAlgorithm: "sha256",
    trustRecordId: businessTransactionId,
    businessTransactionId,
    transaction: {
      businessTransactionId,
      status: "RECEIVED",
      createdAt: CREATED_AT,
    } as ExecutionTrustRecord["transaction"],
    executions: [],
    verifications: [],
    receipts: [],
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

/**
 * Builds a schema version 3 record with a single Ed25519 entry in `signatures`,
 * the way the builder does for the primary algorithm alone. Callers mutate the
 * result to produce each attack.
 */
async function buildEd25519Record(
  businessTransactionId: string,
  createdAt: Date = CREATED_AT,
): Promise<ExecutionTrustRecord> {
  const draft = {
    ...draftRecord(businessTransactionId),
    createdAt,
    updatedAt: createdAt,
  };

  const hasher = new TrustRecordHasher({
    hash: new SHA256HashProvider(),
    signature: new Ed25519SignatureProvider(),
  });

  const trustRecordHash = await hasher.hash(
    canonicalExecutionTrustRecord(draft as ExecutionTrustRecord),
  );

  const withHash = {
    ...draft,
    trustRecordHash,
    signature: {
      algorithm: "ed25519" as const,
      keyId: PRIMARY_KEY_ID,
      value: "",
      signedAt: createdAt,
    },
  } as ExecutionTrustRecord;

  const signer = new ArtifactSigner({
    hash: new SHA256HashProvider(),
    signature: new Ed25519SignatureProvider(),
  });

  const legacyValue = await signer.sign(
    canonicalExecutionTrustRecord(withHash),
    privateKey,
  );

  const envelopeValue = await signer.sign(
    hybridSignedCanonicalView(withHash, 3),
    privateKey,
  );

  return {
    ...withHash,
    signature: { ...withHash.signature, value: legacyValue },
    schemaVersion: 3,
    signatures: [
      { algorithm: "ed25519", keyId: PRIMARY_KEY_ID, signature: envelopeValue },
    ],
  } as ExecutionTrustRecord;
}

/** A JSON round trip, as an auditor reads the record from a file. */
function fromFile(record: ExecutionTrustRecord): ExecutionTrustRecord {
  return JSON.parse(JSON.stringify(record)) as ExecutionTrustRecord;
}

describe("schema-version downgrade and signature stripping (Ed25519 only)", () => {
  beforeAll(() => {
    const pair = generateKeyPairSync("ed25519");
    privateKey = pair.privateKey;
    publicKeys = {
      [PRIMARY_KEY_ID]: pair.publicKey
        .export({ format: "pem", type: "spki" })
        .toString(),
    };
  });

  it("baseline: a valid single-entry schema version 3 record verifies with no cutover", async () => {
    const record = fromFile(await buildEd25519Record("txn-baseline"));

    const result = await verifyExecutionTrustRecordOffline(record, publicKeys);

    expect(result.hashValid).toBe(true);
    expect(result.hybridSignaturesValid).toBe(true);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects a schema version 3 record relabelled as schema version 2", async () => {
    const record = await buildEd25519Record("txn-relabel-v2");

    const relabelled = { ...record, schemaVersion: 2 } as ExecutionTrustRecord;

    const result = await verifyExecutionTrustRecordOffline(
      fromFile(relabelled),
      publicKeys,
    );

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toMatch(
      /unsupported schemaVersion 2: only schemaVersion 3 is accepted/,
    );
  });

  it("rejects a version 2 record that carries only the legacy signature, the classical-only downgrade", async () => {
    const record = await buildEd25519Record("txn-strip-to-v2");

    const downgraded = {
      ...record,
      schemaVersion: 2,
      signatures: undefined,
    } as unknown as ExecutionTrustRecord;

    const result = await verifyExecutionTrustRecordOffline(
      fromFile(downgraded),
      publicKeys,
    );

    expect(result.valid).toBe(false);
    expect(result.hybridSignaturesValid).toBe(false);
  });

  it("rejects a schema version 3 record whose signatures array has been stripped", async () => {
    const record = await buildEd25519Record("txn-strip-signatures");

    const stripped = {
      ...record,
      signatures: undefined,
    } as unknown as ExecutionTrustRecord;

    const result = await verifyExecutionTrustRecordOffline(
      fromFile(stripped),
      publicKeys,
    );

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toMatch(
      /schemaVersion 3 record has no signatures array/,
    );
  });

  it("rejects an empty signatures array", async () => {
    const record = await buildEd25519Record("txn-empty-signatures");

    const emptied = { ...record, signatures: [] } as ExecutionTrustRecord;

    const result = await verifyExecutionTrustRecordOffline(
      fromFile(emptied),
      publicKeys,
    );

    expect(result.valid).toBe(false);
    expect(result.hybridSignaturesValid).toBe(false);
  });

  it("rejects an entry naming an algorithm the verifier does not support", async () => {
    const record = await buildEd25519Record("txn-unknown-algorithm");

    const [entry] = record.signatures as unknown as Array<
      Record<string, unknown>
    >;

    const renamed = {
      ...record,
      signatures: [{ ...entry, algorithm: "rsa-2048" }],
    } as unknown as ExecutionTrustRecord;

    const result = await verifyExecutionTrustRecordOffline(
      fromFile(renamed),
      publicKeys,
    );

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toMatch(/unsupported algorithm: rsa-2048/);
  });

  it("rejects two entries that name the same algorithm", async () => {
    const record = await buildEd25519Record("txn-duplicate-algorithm");

    const [entry] = record.signatures as unknown as Array<
      Record<string, unknown>
    >;

    const duplicated = {
      ...record,
      signatures: [entry, { ...entry, keyId: PRIMARY_KEY_ID }],
    } as unknown as ExecutionTrustRecord;

    const result = await verifyExecutionTrustRecordOffline(
      fromFile(duplicated),
      publicKeys,
    );

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toMatch(
      /duplicate algorithm in signatures array: ed25519/,
    );
  });

  it("rejects a record whose signed content was changed after signing", async () => {
    const record = await buildEd25519Record("txn-tamper");

    const tampered = {
      ...record,
      updatedAt: new Date("2026-02-01T00:00:00Z"),
    } as ExecutionTrustRecord;

    const result = await verifyExecutionTrustRecordOffline(
      fromFile(tampered),
      publicKeys,
    );

    expect(result.hybridSignaturesValid).toBe(false);
    expect(result.valid).toBe(false);
  });

  it("rejects a single-entry record created after the hybrid cutover", async () => {
    const created = new Date("2026-03-01T00:00:00Z");
    const record = fromFile(
      await buildEd25519Record("txn-after-cutover", created),
    );

    const result = await verifyExecutionTrustRecordOffline(record, publicKeys, {
      hybridRequiredFrom: "2026-01-01T00:00:00Z",
    });

    expect(result.valid).toBe(false);
    expect(result.errors.join(" ")).toMatch(
      /must carry both hybrid signatures/,
    );
  });

  it("accepts the same single-entry record when it was created before the cutover", async () => {
    const created = new Date("2025-06-01T00:00:00Z");
    const record = fromFile(
      await buildEd25519Record("txn-before-cutover", created),
    );

    const result = await verifyExecutionTrustRecordOffline(record, publicKeys, {
      hybridRequiredFrom: "2026-01-01T00:00:00Z",
    });

    expect(result.valid).toBe(true);
  });

  it("does not stop a backdated record: the verifier trusts createdAt, which the attacker signs", async () => {
    // Documents a limit, not a defence. A forger who holds the classical key
    // can sign a single-entry record with a pre-cutover createdAt, and this
    // verifier accepts it when the cutover is judged from that field. Closing
    // it needs an externally anchored time (a trusted timestamp), which is
    // part of the policy work in CRYPTO-D1.
    const backdated = new Date("2025-06-01T00:00:00Z");
    const record = fromFile(
      await buildEd25519Record("txn-backdated", backdated),
    );

    const result = await verifyExecutionTrustRecordOffline(record, publicKeys, {
      hybridRequiredFrom: "2026-01-01T00:00:00Z",
    });

    expect(result.valid).toBe(true);
  });
});
