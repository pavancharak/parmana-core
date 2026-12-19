/**
 * Regenerates packages/approval/tests/vectors/signed-records.json.
 *
 * For every declared signature algorithm, a fresh key pair signs one record of
 * each kind that carries a signatures array:
 *   - a source answer (version 2, D29 step 11), and
 *   - an approval artifact (version 3, D29 step 4).
 * The file keeps public keys, signed records and the time they were signed
 * at. It never keeps a private key. The test in
 * packages/approval/tests/unit/signed-record-vectors.test.ts verifies them
 * with the same verifiers production uses, and fails if an algorithm has no
 * record of either kind.
 *
 * The records carry their own signing time, so they stay valid after the
 * validity window passes: verification is run at that recorded time.
 * ML-DSA signatures are randomised, so a regeneration changes the file.
 *
 *   npx tsx scripts/generate-signed-record-vectors.ts
 */
import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  ApprovalArtifactSigner,
  CanonicalSerializer,
  SIGNATURE_ALGORITHMS,
  signatureProviderFor,
} from "@parmana/crypto";
import { policyV2, type SourceAnswerMessage } from "@parmana/policy";

export const SIGNED_AT = "2026-12-19T09:00:00.000Z";

const issuedSource = {
  source: "ledger",
  signalKey: "funds",
  claim: "funds.available",
  subject: "ACC-1",
  action: "erp:pay-invoice",
  transactionId: "tx-vector-0001",
  nonce: "n-vector-1",
  expiresAt: "2026-12-19T09:05:00.000Z",
};

const approvalFacts = { action: "hubspot:deal-update" };

async function main(): Promise<void> {
  const sourceRecords = [];
  const approvalRecords = [];
  const approvalV2Records = [];

  for (const algorithm of SIGNATURE_ALGORITHMS) {
    const keyId = `vector-${algorithm}`;
    const pair = generateKeyPairSync(algorithm as "ed25519");
    const publicKeyPem = pair.publicKey
      .export({ type: "spki", format: "pem" })
      .toString();

    const answer: SourceAnswerMessage = {
      version: 2,
      source: issuedSource.source,
      nonce: issuedSource.nonce,
      signalKey: issuedSource.signalKey,
      claim: issuedSource.claim,
      subject: issuedSource.subject,
      status: "observed",
      value: true,
      observedAt: "2026-12-19T08:59:00.000Z",
    };
    const signed = policyV2.sourceAnswer.signSourceAnswer(
      answer,
      pair.privateKey,
      keyId,
    );
    sourceRecords.push({
      algorithm,
      keyId,
      publicKeyPem,
      signedAt: SIGNED_AT,
      issued: issuedSource,
      envelope: signed,
    });

    const approvalInput = {
      requestFacts: approvalFacts,
      approverId: "manager-vector",
      keyId,
      capability: "hubspot:deal-update",
      resourceId: "9005",
      scope: {
        field: "amountDeltaAbs",
        comparator: "lte" as const,
        value: 50_000,
      },
      ttlSeconds: 3600,
    };
    const artifact = await new ApprovalArtifactSigner({
      newId: () => `id-${algorithm}`,
    }).sign(approvalInput, pair.privateKey, new Date(SIGNED_AT));
    approvalRecords.push({
      algorithm,
      keyId,
      publicKeyPem,
      signedAt: SIGNED_AT,
      approverId: "manager-vector",
      request: {
        action: "hubspot:deal-update",
        requestFacts: approvalFacts,
        resourceId: "9005",
        requestedValue: 40_000,
      },
      artifact,
    });

    // Version 2 approval (single signature). Core no longer issues these, but
    // it still verifies them, so the verifiers need vectors. The signature is
    // over the canonical bytes of the version 2 payload, as core's verifier reads it.
    const payloadV2 = {
      version: 2 as const,
      approvalId: `id-v2-${algorithm}`,
      issuer: { approverId: "manager-vector", keyId },
      issuedAt: SIGNED_AT,
      expiresAt: "2026-12-19T10:00:00.000Z",
      capability: "hubspot:deal-update",
      resourceId: "9005",
      requestDigest: artifact.payload.requestDigest,
      scope: {
        field: "amountDeltaAbs",
        comparator: "lte" as const,
        value: 50_000,
      },
      nonce: `id-v2-${algorithm}`,
    };
    const provider = signatureProviderFor(algorithm);
    if (provider === undefined) {
      throw new Error(`no provider for ${algorithm}`);
    }
    const value = await provider.sign(
      new CanonicalSerializer().serialize(payloadV2),
      pair.privateKey,
    );
    approvalV2Records.push({
      algorithm,
      keyId,
      publicKeyPem,
      signedAt: SIGNED_AT,
      approverId: "manager-vector",
      request: approvalRecords[approvalRecords.length - 1]!.request,
      artifact: {
        payload: payloadV2,
        signature: { algorithm, keyId, value, signedAt: SIGNED_AT },
      },
    });
  }

  const out = resolve(
    import.meta.dirname,
    "../packages/approval/tests/vectors/signed-records.json",
  );
  writeFileSync(
    out,
    `${JSON.stringify(
      {
        version: 1,
        signedAt: SIGNED_AT,
        sourceAnswers: sourceRecords,
        approvals: approvalRecords,
        approvalsV2: approvalV2Records,
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `wrote ${sourceRecords.length} source answers and ${approvalRecords.length} approvals to ${out}`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
