/**
 * Generates the schema version 3 vectors that parmana-verifier tests against
 * (test/vectors/parmana-core-generated/ in that repository), signed by the
 * server's own signing code (VerificationCrypto), not by hand.
 *
 * Usage:
 *   npx tsx scripts/generate-verifier-vectors.ts <hybrid|single> <out-dir>
 *
 * Writes <out-dir>/record.json (the signed record) and <out-dir>/trust.json
 * (public keys only). Ephemeral keys are written to <out-dir> as PEM files
 * named *.private.pem. Never commit <out-dir>: the script refuses any
 * directory inside this repository, so private keys cannot be written here.
 *
 * Modes:
 *   hybrid    two entries (Ed25519 and ML-DSA-65); trust file sets
 *             hybridRequiredFrom 2026-01-01T00:00:00.000Z.
 *   single    one Ed25519 entry; no cutover in the trust file.
 *   approval  hybrid, and the record embeds two signed approvals (one Ed25519,
 *             one ML-DSA-65) for its own intent (D39). The trust file lists the
 *             approvers in an `approvers` section.
 *
 * The record and key ids are fixed so that the verifier's cases.json can
 * name them. Changing either requires updating that file.
 *
 * Not a running server: this calls the same signing code the server calls,
 * with configuration set in this process.
 */
import { generateKeyPairSync, createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [mode, outArg] = process.argv.slice(2);

if (
  (mode !== "hybrid" && mode !== "single" && mode !== "approval") ||
  !outArg
) {
  console.error(
    "Usage: generate-verifier-vectors.ts <hybrid|single|approval> <out-dir>",
  );
  process.exit(2);
}

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const outDir = path.resolve(outArg);

if (outDir === repoRoot || outDir.startsWith(repoRoot + path.sep)) {
  console.error(
    `Refusing to write ${outDir}: it is inside the repository, and this script writes private keys. Use a directory outside the repository.`,
  );
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });

const hybrid = mode === "hybrid" || mode === "approval";
const edKeyId = hybrid ? "whole-record-ed" : "single-record-ed";
const mlKeyId = "whole-record-ml";

const ed = generateKeyPairSync("ed25519");
const ml = hybrid ? generateKeyPairSync("ml-dsa-65") : undefined;

writeFileSync(
  `${outDir}/${edKeyId}.private.pem`,
  ed.privateKey.export({ format: "pem", type: "pkcs8" }),
);
writeFileSync(
  `${outDir}/${edKeyId}.public.pem`,
  ed.publicKey.export({ format: "pem", type: "spki" }),
);
if (ml) {
  writeFileSync(
    `${outDir}/${mlKeyId}.private.pem`,
    ml.privateKey.export({ format: "pem", type: "pkcs8" }),
  );
  writeFileSync(
    `${outDir}/${mlKeyId}.public.pem`,
    ml.publicKey.export({ format: "pem", type: "spki" }),
  );
}

// Configuration the server reads from the environment, set before the signing modules load it.
process.env.PARMANA_KEY_DIR = outDir;
process.env.PARMANA_POLICY_DIR = outDir;
process.env.PARMANA_VERIFICATION_KEY_ID = edKeyId;
process.env.CRYPTO_MODE = hybrid ? "hybrid" : "single";
process.env.PRIMARY_SIGNATURE_PROVIDER = "ed25519";
if (hybrid) {
  process.env.PARMANA_VERIFICATION_SECONDARY_KEY_ID = mlKeyId;
  process.env.SECONDARY_SIGNATURE_PROVIDER = "ml-dsa-65";
  process.env.HYBRID_SCHEMA_VERSION = "3";
  process.env.HYBRID_SCHEMA_V3_ACKNOWLEDGED = "true";
} else {
  process.env.SECONDARY_SIGNATURE_PROVIDER = "";
  process.env.HYBRID_SCHEMA_VERSION = "";
}

const { VerificationCrypto } = await import("@parmana/crypto");

const crypto = new VerificationCrypto();

const at = hybrid ? "2026-03-01T00:00:00.000Z" : "2026-11-21T00:00:00.000Z";
const id =
  mode === "approval"
    ? "approval-record-v3-fixture"
    : hybrid
      ? "whole-record-v3-fixture"
      : "single-record-v3-fixture";

// The approval vectors carry an intent, so the approvals' request digests can
// be recomputed from the record (D39).
const intent = {
  action: "hubspot:deal-update",
  target: "deals/9005",
  parameters: { amount: 40000 },
};

// Approval artifacts for the record's own intent, one per approver algorithm, signed by the
// same code the runtime uses (ApprovalArtifactSigner).
const approvers = [];
const approvals = [];
if (mode === "approval") {
  const { ApprovalArtifactSigner } = await import("@parmana/crypto");
  for (const [algorithm, pair] of [
    ["ed25519", ed],
    ["ml-dsa-65", ml],
  ]) {
    const keyId = `manager-${algorithm}`;
    const approverId = "manager-vector";
    const artifact = await new ApprovalArtifactSigner({
      newId: () => `approval-${algorithm}`,
    }).sign(
      {
        requestFacts: {
          action: intent.action,
          intentTarget: intent.target,
          intentParameters: intent.parameters,
        },
        approverId,
        keyId,
        capability: intent.action,
        resourceId: "9005",
        scope: { field: "amountDeltaAbs", comparator: "lte", value: 50000 },
        ttlSeconds: 3600,
      },
      pair.privateKey,
      new Date(at),
    );
    approvals.push(artifact);
    approvers.push({
      approverId,
      keyId,
      algorithm,
      publicKeyPem: String(
        pair.publicKey.export({ format: "pem", type: "spki" }),
      ),
      capabilities: [intent.action],
      validFrom: "2000-01-01T00:00:00.000Z",
      validUntil: null,
      revoked: false,
    });
  }
}

const draft = {
  // Written before the hash is computed, so the whole-record signature covers it (decision D28).
  hashAlgorithm: crypto.hashAlgorithm,
  trustRecordId: id,
  businessTransactionId: id,
  transaction: {
    businessTransactionId: id,
    status: "RECEIVED",
    createdAt: new Date(at),
    signals: { amount: 100 },
    ...(mode === "approval" ? { intent } : {}),
  },
  executions: [],
  createdAt: new Date(at),
  updatedAt: new Date(at),
  schemaVersion: 3,
} as never;

const trustRecordHash = await crypto.hash(draft);
// Schema version 3 has no legacy signature: the signatures array covers the whole record (D24).
const signatures = await crypto.signWholeRecord({
  ...draft,
  trustRecordHash,
} as never);

// The approvals are part of the record, so the whole-record signature covers them.
const signedDraft = mode === "approval" ? { ...draft, approvals } : draft;
const signaturesFinal =
  mode === "approval"
    ? await crypto.signWholeRecord({ ...signedDraft, trustRecordHash } as never)
    : signatures;
const record = { ...signedDraft, trustRecordHash, signatures: signaturesFinal };
writeFileSync(`${outDir}/record.json`, JSON.stringify(record, null, 2));

const pubPem = (key: { publicKey: { export: (o: object) => unknown } }) =>
  String(key.publicKey.export({ format: "pem", type: "spki" }));
const fingerprint = (key: { publicKey: { export: (o: object) => Buffer } }) =>
  "sha256:" +
  createHash("sha256")
    .update(key.publicKey.export({ format: "der", type: "spki" }))
    .digest("hex");

const keys = [
  {
    keyId: edKeyId,
    algorithm: "ed25519",
    publicKeyPem: pubPem(ed),
    fingerprint: fingerprint(ed),
    validFrom: "2000-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
  },
  ...(ml
    ? [
        {
          keyId: mlKeyId,
          algorithm: "ml-dsa-65",
          publicKeyPem: pubPem(ml),
          fingerprint: fingerprint(ml),
          validFrom: "2000-01-01T00:00:00.000Z",
          validUntil: null,
          compromised: false,
        },
      ]
    : []),
];

const trust = {
  note: `Generated by scripts/generate-verifier-vectors.ts (${mode}) in parmana-core. Test keys, not production keys.`,
  ...(hybrid ? { hybridRequiredFrom: "2026-01-01T00:00:00.000Z" } : {}),
  keys,
  ...(mode === "approval" ? { approvers } : {}),
};

writeFileSync(`${outDir}/trust.json`, JSON.stringify(trust, null, 2));

// Negative case (D39): a record whose whole-record signatures are valid, but whose embedded approval was
// made for a different intent. Only the approval check can refuse it.
if (mode === "approval") {
  const { ApprovalArtifactSigner } = await import("@parmana/crypto");
  const otherFacts = {
    action: intent.action,
    intentTarget: "deals/OTHER",
    intentParameters: intent.parameters,
  };
  const wrong = await new ApprovalArtifactSigner({
    newId: () => "approval-wrong-intent",
  }).sign(
    {
      requestFacts: otherFacts,
      approverId: "manager-vector",
      keyId: "manager-ed25519",
      capability: intent.action,
      resourceId: "9005",
      scope: { field: "amountDeltaAbs", comparator: "lte", value: 50000 },
      ttlSeconds: 3600,
    },
    ed.privateKey,
    new Date(at),
  );
  const badDraft = { ...draft, approvals: [wrong] };
  const badSignatures = await crypto.signWholeRecord({
    ...badDraft,
    trustRecordHash,
  } as never);
  writeFileSync(
    `${outDir}/record-approval-wrong-intent.json`,
    JSON.stringify(
      { ...badDraft, trustRecordHash, signatures: badSignatures },
      null,
      2,
    ),
  );
}

console.log(
  `wrote ${outDir}/record.json and ${outDir}/trust.json (${mode}, schemaVersion 3, ${signaturesFinal.length} signature entr${signaturesFinal.length === 1 ? "y" : "ies"}${approvals.length ? `, ${approvals.length} approval${approvals.length === 1 ? "" : "s"}` : ""}); private keys are in ${outDir} and must not be committed`,
);
