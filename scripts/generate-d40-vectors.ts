/**
 * Generates the D40 vectors that parmana-verifier tests against: a business
 * source answer carried on an authorization's business condition, and a policy
 * change approval record carrying the checker's step-up authorization. Signed
 * with the same canonical serializer the server uses (CanonicalSerializer).
 *
 * Usage:
 *   npx tsx scripts/generate-d40-vectors.ts <out-dir>
 *
 * Writes <out-dir>/source-answer.json (the trust file's sources section and the
 * business condition with its signed answer), <out-dir>/policy-change.json
 * (the trust file's keys and approvers, and the approval record) and
 * <out-dir>/execution-record.json (a whole schema version 3 record whose
 * authorization carries the signed answer; the record is assembled here, not by
 * the runtime). Ephemeral private keys are written to <out-dir> as *.private.pem. Never commit <out-dir>:
 * the script refuses any directory inside this repository.
 *
 * The key ids and the fixed times are stable so that the verifier's cases can
 * name them. Changing either requires updating the verifier's tests.
 */
import {
  createHash,
  generateKeyPairSync,
  createPublicKey,
  sign,
} from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CanonicalSerializer } from "../packages/crypto/src/CanonicalSerializer.js";

const outArg = process.argv[2];

if (!outArg) {
  console.error("Usage: generate-d40-vectors.ts <out-dir>");
  process.exit(2);
}

const outDir = path.resolve(outArg);
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

if (outDir === repoRoot || outDir.startsWith(repoRoot + path.sep)) {
  console.error(
    "Refusing to write vectors inside the repository: private keys would be written there.",
  );
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });

const serializer = new CanonicalSerializer();
const bytesOf = (value: unknown): Buffer =>
  Buffer.from(serializer.serialize(value));

function fingerprint(publicKeyPem: string): string {
  const der = createPublicKey(publicKeyPem).export({
    type: "spki",
    format: "der",
  });
  return `sha256:${createHash("sha256").update(der).digest("hex")}`;
}

function savePrivate(name: string, privateKeyPem: string): void {
  const file = path.join(outDir, `${name}.private.pem`);
  if (existsSync(file)) {
    throw new Error(`${file} exists`);
  }
  writeFileSync(file, privateKeyPem);
}

// ---------------------------------------------------------------------------
// 1. A source answer on an authorization's business condition.
// ---------------------------------------------------------------------------

const source = generateKeyPairSync("ed25519");
const sourcePublicPem = source.publicKey.export({
  type: "spki",
  format: "pem",
}) as string;
const sourcePrivatePem = source.privateKey.export({
  type: "pkcs8",
  format: "pem",
}) as string;
savePrivate("erp-source", sourcePrivatePem);

const observedAt = "2026-12-19T09:00:00.000Z";
const answer = {
  version: 2,
  source: "erp",
  nonce: "nonce-d40-1",
  signalKey: "invoicePaid",
  claim: "invoice.paid",
  subject: "INV-1001",
  status: "observed",
  value: true,
  observedAt,
  validUntil: "2026-12-19T09:30:00.000Z",
};

const answerSignature = sign(null, bytesOf(answer), source.privateKey).toString(
  "base64",
);

const sourceAnswerVector = {
  sources: [
    {
      keyId: "erp-2026",
      source: "erp",
      algorithm: "ed25519",
      publicKeyPem: sourcePublicPem,
      fingerprint: fingerprint(sourcePublicPem),
      validFrom: "2026-01-01T00:00:00.000Z",
      validUntil: null,
      compromised: false,
    },
  ],
  condition: {
    signalId: "sig-1",
    signalKey: "invoicePaid",
    source: "erp",
    claim: "invoice.paid",
    subject: "INV-1001",
    value: true,
    validUntil: "2026-12-19T09:30:00.000Z",
    sourceAnswer: {
      answer,
      signatures: [
        { algorithm: "ed25519", keyId: "erp-2026", signature: answerSignature },
      ],
    },
  },
};

writeFileSync(
  path.join(outDir, "source-answer.json"),
  JSON.stringify(sourceAnswerVector, null, 2) + "\n",
);

// ---------------------------------------------------------------------------
// 2. A policy change approval record with the checker's step-up authorization.
// ---------------------------------------------------------------------------

const parmana = generateKeyPairSync("ed25519");
const parmanaPublicPem = parmana.publicKey.export({
  type: "spki",
  format: "pem",
}) as string;
savePrivate(
  "parmana-signing",
  parmana.privateKey.export({ type: "pkcs8", format: "pem" }) as string,
);

const checker = generateKeyPairSync("ed25519");
const checkerPublicPem = checker.publicKey.export({
  type: "spki",
  format: "pem",
}) as string;
savePrivate(
  "checker-step-up",
  checker.privateKey.export({ type: "pkcs8", format: "pem" }) as string,
);

const checkerSpkiHash = createHash("sha256")
  .update(checker.publicKey.export({ type: "spki", format: "der" }))
  .digest("hex");

const stepUpPayload = {
  version: 1,
  nonce: "nonce-d40-step-up-1",
  pendingPolicyChangeId: "ppc-d40-1",
  action: "approve",
  authorizedAt: "2026-12-19T10:00:00.000Z",
  expiresAt: "2026-12-19T10:05:00.000Z",
};

const stepUpSignature = sign(
  null,
  bytesOf(stepUpPayload),
  checker.privateKey,
).toString("base64");

// The canonical view core signs for the record (PolicyChangeCrypto.canonicalRecord). Undefined fields are
// left out of the bytes, as JSON does.
const recordFields = {
  policyChangeApprovalRecordId: "pcar-d40-1",
  pendingPolicyChangeId: "ppc-d40-1",
  policyName: "payment-limit",
  policyVersion: "2.0.0",
  proposedBy: "maker-1",
  approvedBy: "checker-1",
  approverKeyId: checkerSpkiHash,
  proposedAt: "2026-12-19T09:50:00.000Z",
  approvedAt: "2026-12-19T10:01:00.000Z",
  contentHashBefore: "sha256-before",
  contentHashAfter: "sha256-after",
  stepUpAuthorization: {
    payload: stepUpPayload,
    signature: stepUpSignature,
    keyId: "checker-step-up-1",
    algorithm: "ed25519",
  },
};

const recordSignedAt = "2026-12-19T10:01:00.000Z";
const recordSignature = sign(
  null,
  bytesOf(recordFields),
  parmana.privateKey,
).toString("base64");

const policyChangeVector = {
  keys: [
    {
      keyId: "parmana-default",
      algorithm: "ed25519",
      publicKeyPem: parmanaPublicPem,
      fingerprint: fingerprint(parmanaPublicPem),
      validFrom: "2026-01-01T00:00:00.000Z",
      validUntil: null,
      compromised: false,
    },
  ],
  approvers: [
    {
      approverId: "checker-1",
      keyId: "checker-step-up-1",
      algorithm: "ed25519",
      publicKeyPem: checkerPublicPem,
      capabilities: [],
      validFrom: "2026-01-01T00:00:00.000Z",
      validUntil: null,
      revoked: false,
    },
  ],
  record: {
    ...recordFields,
    policyChangeApprovalRecordId: recordFields.policyChangeApprovalRecordId,
    signature: {
      algorithm: "ed25519",
      keyId: "parmana-default",
      value: recordSignature,
      signedAt: recordSignedAt,
    },
  },
};

writeFileSync(
  path.join(outDir, "policy-change.json"),
  JSON.stringify(policyChangeVector, null, 2) + "\n",
);

// ---------------------------------------------------------------------------
// 3. A whole execution trust record (schema version 3) whose authorization
//    carries the source answer on its business condition, signed by Parmana.
// ---------------------------------------------------------------------------

const authorizationPayload = {
  version: 2,
  authorizedAt: "2026-12-19T09:10:00.000Z",
  businessConditions: [sourceAnswerVector.condition],
};

const authorizationSignature = sign(
  null,
  bytesOf(authorizationPayload),
  parmana.privateKey,
).toString("base64");

const authorization = {
  payload: authorizationPayload,
  signatures: [
    {
      algorithm: "ed25519",
      keyId: "parmana-default",
      signature: authorizationSignature,
    },
  ],
};

// trustRecordHash covers six fields (CanonicalSerializer, as TrustRecordHasher does).
const hashedFields = {
  trustRecordId: "etr-d40-1",
  businessTransactionId: "btx-d40-1",
  transaction: { transactionId: "tx-d40-1", amount: 100 },
  authorization,
  executions: [],
  createdAt: "2026-12-19T09:15:00.000Z",
};

const trustRecordHash = createHash("sha256")
  .update(bytesOf(hashedFields))
  .digest("hex");

const unsignedRecord = {
  ...hashedFields,
  hashAlgorithm: "sha256",
  trustRecordHash,
};

// The whole-record signature covers every top-level field except signature,
// signatures, schemaVersion, verifications and receipts, plus schemaVersion.
const wholeRecordSignature = sign(
  null,
  bytesOf({ ...unsignedRecord, schemaVersion: 3 }),
  parmana.privateKey,
).toString("base64");

const executionRecordVector = {
  keys: policyChangeVector.keys,
  sources: sourceAnswerVector.sources,
  record: {
    ...unsignedRecord,
    schemaVersion: 3,
    signatures: [
      {
        algorithm: "ed25519",
        keyId: "parmana-default",
        signature: wholeRecordSignature,
      },
    ],
  },
};

writeFileSync(
  path.join(outDir, "execution-record.json"),
  JSON.stringify(executionRecordVector, null, 2) + "\n",
);

console.log(
  `wrote ${path.join(outDir, "source-answer.json")}, ${path.join(outDir, "policy-change.json")} and ${path.join(outDir, "execution-record.json")}`,
);
