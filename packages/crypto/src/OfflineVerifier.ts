import { createPublicKey } from "node:crypto";

import type {
  ExecutionIntent,
  ExecutionTrustRecord,
  SignatureEntry,
} from "@parmana/shared";

import { canonicalExecutionIntent } from "./ExecutionIntentCanonicalView.js";
import {
  canonicalExecutionTrustRecord,
  hybridSignedCanonicalView,
  isAtOrAfterCutover,
  WHOLE_RECORD_SCHEMA_VERSION,
} from "./ExecutionTrustRecordCanonicalView.js";
import { SHA256HashProvider } from "./providers/hash/SHA256HashProvider.js";
import { Ed25519SignatureProvider } from "./providers/signature/Ed25519SignatureProvider.js";
import { Dilithium3SignatureProvider } from "./providers/signature/Dilithium3SignatureProvider.js";
import type { SignatureProvider } from "./providers/SignatureProvider.js";
import { SignatureVerifier } from "./SignatureVerifier.js";
import { TrustRecordHasher } from "./TrustRecordHasher.js";

/**
 * Standalone, offline verification of an Execution Trust Record
 * (PQC audit RED-1, docs/internal/VERIFICATION-GAPS.md).
 *
 * Zero network calls, zero disk reads, zero environment variables.
 * Callers supply the exact public key material for every keyId a
 * record references; everything else this module needs
 * (CanonicalSerializer, the canonical Execution Trust Record field
 * mapping, the Ed25519/ML-DSA-65 SignatureProvider implementations)
 * is the same code the real, online VerificationCrypto uses --
 * ExecutionTrustRecordCanonicalView.ts is shared between them so there
 * is exactly one definition of "which fields participate in the
 * signature," not two implementations that could silently drift apart.
 *
 * This is the reference this repository's own VerificationCrypto is
 * built on. A separately published verifier ports this
 * module as of v0.2.0: the same canonical field mappings, the hybrid
 * `signatures`/`schemaVersion` envelope, and the Ed25519 large-message
 * commitment, checked against fixtures signed by this repository's
 * code. Any change to what is signed here must be mirrored there, or
 * third-party verification of new records will fail.
 */

/**
 * Registry of the signature algorithms this module can actually
 * verify. Deliberately the same two this repository's
 * SignatureRegistry (CryptoBootstrap.ts) registers -- "ecdsa-p256",
 * "ml-dsa-87", and "slh-dsa-sha2-128s" are declared as valid
 * PRIMARY_SIGNATURE_PROVIDER config values elsewhere in this codebase
 * but have no real implementation anywhere (see docs/internal/REMAINING-WORK.md, section D);
 * an offline verifier claiming to support them would be worse than
 * refusing outright.
 */
function signatureProviderFor(
  algorithm: string,
): SignatureProvider | undefined {
  switch (algorithm) {
    case "ed25519":
      return new Ed25519SignatureProvider();
    case "ml-dsa-65":
      return new Dilithium3SignatureProvider();
    default:
      return undefined;
  }
}

export interface OfflineVerificationResult {
  /**
   * Overall result: hash matches, the legacy signature verifies, and
   * -- only when the record carries a `signatures` array at all --
   * every entry in it also verifies. `false` on any error (missing
   * key, unsupported algorithm, malformed input) as well as any
   * cryptographic failure; see `errors` for which.
   */
  readonly valid: boolean;

  /**
   * Whether the record's own `trustRecordHash` matches a fresh hash
   * of its canonical content. Recomputed using SHA-256 -- the only
   * hash algorithm this codebase actually implements today (sha3-512/
   * blake3 are declared config values with no real provider); a
   * record hashed under a different algorithm cannot be distinguished
   * from a tampered one by this check alone, since the algorithm used
   * is not itself recorded on the artifact.
   */
  readonly hashValid: boolean;

  /**
   * Whether the hybrid `signatures` array verifies -- present only
   * when the record actually carries one. `undefined` means "this
   * record has no `signatures` array to check," not "it failed."
   * Mirrors VerificationCrypto.verifySignature()'s own "absent means
   * not covered" semantics, deliberately: this function reports facts
   * about what is present, it does not enforce a policy about what
   * *should* be present (the equivalent of the online verifier's
   * HYBRID_SIGNATURE_REQUIRED flag is a decision for the caller to
   * make from this result, not something an offline, stateless
   * function can decide on the record's own say-so).
   */
  readonly hybridSignaturesValid?: boolean;

  /**
   * Every algorithm identifier this call actually attempted to
   * verify, legacy and hybrid combined, in the order checked.
   */
  readonly algorithmsChecked: readonly string[];

  /**
   * Human-readable reasons for any check that failed or could not be
   * attempted (missing key material for a keyId, an unsupported
   * algorithm, a malformed `signatures` array). Empty when `valid` is
   * true.
   */
  readonly errors: readonly string[];
}

/**
 * `publicKeys` maps keyId -> PEM-encoded public key (SPKI). Supply an
 * entry for every keyId the record's `signature.keyId` and (if
 * present) each `signatures[].keyId` reference -- typically fetched
 * once from a key-discovery endpoint (see the `/keys` and
 * `/.well-known/jwks.json` routes) and cached by the caller, not
 * re-fetched per verification.
 */
export async function verifyExecutionTrustRecordOffline(
  trustRecord: ExecutionTrustRecord,
  publicKeys: Readonly<Record<string, string>>,
  options: {
    readonly hybridRequiredFrom?: string;
    /**
     * Decision D30 (phase 2). When supplied, each signature must name a listed, non-compromised key
     * whose algorithm matches and whose window covers the record's createdAt. Every listed key valid
     * at createdAt must have signed the record (the downgrade guard). Without it, key validity is not
     * checked, as before.
     */
    readonly keyValidity?: Readonly<Record<string, KeyValidityWindow>>;
  } = {},
): Promise<OfflineVerificationResult> {
  const malformed = malformedArtifact(trustRecord, "trustRecordHash", false);

  if (malformed !== undefined) {
    return malformed;
  }

  const errors: string[] = [];
  const algorithmsChecked: string[] = [];

  const hasher = new TrustRecordHasher({
    hash: new SHA256HashProvider(),
    signature: new Ed25519SignatureProvider(),
  });

  const expectedHash = await hasher.hash(
    canonicalExecutionTrustRecord(trustRecord),
  );

  //
  // The record must name the hash it was made with (decision D28). This verifier implements only
  // sha256, so any other name, or none, is a rejection. The name is covered by the signatures.
  //
  const hashAlgorithmValid = trustRecord.hashAlgorithm === "sha256";

  if (!hashAlgorithmValid) {
    errors.push(
      `unsupported or missing hashAlgorithm ${String(trustRecord.hashAlgorithm)}: this verifier implements sha256 (decision D28).`,
    );
  }

  const hashValid =
    hashAlgorithmValid && expectedHash === trustRecord.trustRecordHash;

  if (hashAlgorithmValid && !hashValid) {
    errors.push(
      `trustRecordHash mismatch: expected ${expectedHash}, got ${trustRecord.trustRecordHash}.`,
    );
  }

  //
  // Schema version 3 only (decision D24). The record has no legacy signature: its signatures
  // array covers the whole record, including the schema version and the trust record hash.
  //
  const signaturesMalformed =
    trustRecord.signatures !== undefined &&
    trustRecord.signatures !== null &&
    (!Array.isArray(trustRecord.signatures) ||
      !trustRecord.signatures.every(isSignatureEntry));

  let envelopeValid = false;

  if (trustRecord.schemaVersion !== WHOLE_RECORD_SCHEMA_VERSION) {
    errors.push(
      `unsupported schemaVersion ${String(trustRecord.schemaVersion)}: only schemaVersion 3 is accepted (decision D24).`,
    );
  } else if (signaturesMalformed) {
    errors.push(
      "malformed signatures: expected an array of entries with string algorithm, keyId and signature.",
    );
  } else if (
    trustRecord.signatures === undefined ||
    trustRecord.signatures === null ||
    trustRecord.signatures.length === 0
  ) {
    errors.push(
      "schemaVersion 3 record has no signatures array: a whole-record signature is required.",
    );
  } else {
    envelopeValid = await verifyEnvelope(
      trustRecord.signatures,
      hybridSignedCanonicalView(trustRecord, WHOLE_RECORD_SCHEMA_VERSION),
      publicKeys,
      algorithmsChecked,
      errors,
    );
  }

  //
  // The cutover decides whether one signature is enough. From hybridRequiredFrom on, a record must
  // carry both hybrid signatures (ADR-0016). Before it, one valid signature is accepted.
  //
  const hybridRequired =
    options.hybridRequiredFrom !== undefined &&
    isAtOrAfterCutover(trustRecord.createdAt, options.hybridRequiredFrom);

  if (hybridRequired && envelopeValid && trustRecord.signatures?.length !== 2) {
    errors.push(
      `record created at or after hybridRequiredFrom (${options.hybridRequiredFrom}) must carry both hybrid signatures.`,
    );
    envelopeValid = false;
  }

  if (
    options.keyValidity !== undefined &&
    envelopeValid &&
    Array.isArray(trustRecord.signatures)
  ) {
    envelopeValid = checkKeyValidity(
      trustRecord.signatures,
      trustRecord.createdAt,
      options.keyValidity,
      errors,
    );
  }

  const valid = hashValid && envelopeValid;

  return {
    valid,
    hashValid,
    hybridSignaturesValid: envelopeValid,
    algorithmsChecked,
    errors,
  };
}

/**
 * Verifies an Execution Intent (ADR-0012) with no network call, no database and
 * no key directory: only the intent and the public key(s) are needed. Checks
 * that the recorded hash matches the canonical intent and that the signature
 * verifies against the public key for the intent's keyId.
 *
 * A valid result proves the intent was signed by the holder of that key and has
 * not been altered. It does not prove the action was released, or what the
 * result was: an intent is written BEFORE release. Whether a signed Execution
 * Trust Record exists for the same businessTransactionId is a separate check.
 */
export async function verifyExecutionIntentOffline(
  intent: ExecutionIntent,
  publicKeys: Readonly<Record<string, string>>,
): Promise<OfflineVerificationResult> {
  const malformed = malformedArtifact(intent, "intentHash", true);

  if (malformed !== undefined) {
    return malformed;
  }

  const errors: string[] = [];
  const algorithmsChecked: string[] = [];

  const hasher = new TrustRecordHasher({
    hash: new SHA256HashProvider(),
    signature: new Ed25519SignatureProvider(),
  });

  const canonical = canonicalExecutionIntent(intent);

  const expectedHash = await hasher.hash(canonical);

  const hashValid = expectedHash === intent.intentHash;

  if (!hashValid) {
    errors.push(
      `intentHash mismatch: expected ${expectedHash}, got ${intent.intentHash}.`,
    );
  }

  const signatureValid = await verifyOneEntry(
    {
      algorithm: intent.signature.algorithm,
      keyId: intent.signature.keyId,
      signature: intent.signature.value,
    },
    canonical,
    publicKeys,
    algorithmsChecked,
    errors,
  );

  return {
    valid: hashValid && signatureValid,
    hashValid,
    algorithmsChecked,
    errors,
  };
}

/**
 * The result for input that is not a record of the expected shape: no
 * hash field or no signature object. Returned instead of throwing, so a
 * caller verifying untrusted files always gets `valid: false` and a
 * reason, as OfflineVerificationResult documents.
 */
function isSignatureEntry(value: unknown): value is SignatureEntry {
  const entry = value as Record<string, unknown> | null;
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof entry.algorithm === "string" &&
    typeof entry.keyId === "string" &&
    typeof entry.signature === "string"
  );
}

function malformedArtifact(
  artifact: unknown,
  hashField: "trustRecordHash" | "intentHash",
  requireSignature: boolean,
): OfflineVerificationResult | undefined {
  const record = artifact as Record<string, unknown> | null;
  const signature =
    typeof record === "object" && record !== null
      ? (record.signature as Record<string, unknown> | null | undefined)
      : undefined;

  // A trust record carries no legacy signature (decision D24): only its hash is required here.
  // An execution intent still carries its own signature, which must be well formed.
  const wellFormed =
    typeof record === "object" &&
    record !== null &&
    typeof record[hashField] === "string" &&
    (!requireSignature ||
      (typeof signature === "object" &&
        signature !== null &&
        typeof signature.algorithm === "string" &&
        typeof signature.keyId === "string" &&
        typeof signature.value === "string"));

  if (wellFormed) {
    return undefined;
  }

  return {
    valid: false,
    hashValid: false,
    algorithmsChecked: [],
    errors: [
      requireSignature
        ? `malformed input: expected an object with a string ${hashField} and a signature with algorithm, keyId and value.`
        : `malformed input: expected an object with a string ${hashField}.`,
    ],
  };
}

/**
 * One key's validity (decision D30). validFrom is inclusive, validUntil exclusive (null is open-ended).
 */
export interface KeyValidityWindow {
  readonly algorithm: string;
  readonly validFrom: string;
  readonly validUntil: string | null;
  readonly compromised: boolean;
}

function isInKeyWindow(window: KeyValidityWindow, createdMs: number): boolean {
  const from = Date.parse(window.validFrom);

  if (Number.isNaN(from) || createdMs < from) {
    return false;
  }

  if (window.validUntil === null) {
    return true;
  }

  const until = Date.parse(window.validUntil);

  return !Number.isNaN(until) && createdMs < until;
}

/**
 * Checks each entry against its key's window, then the downgrade guard: every listed, non-compromised
 * key valid at createdAt must have signed the record (decision D30).
 */
function checkKeyValidity(
  entries: readonly SignatureEntry[],
  createdAt: Date | string,
  windows: Readonly<Record<string, KeyValidityWindow>>,
  errors: string[],
): boolean {
  const createdMs = new Date(createdAt).getTime();

  if (Number.isNaN(createdMs)) {
    errors.push(
      "createdAt does not parse; key validity cannot be checked (decision D30).",
    );
    return false;
  }

  let allValid = true;
  const signedBy = new Set<string>();

  for (const entry of entries) {
    const window = Object.prototype.hasOwnProperty.call(windows, entry.keyId)
      ? windows[entry.keyId]
      : undefined;

    if (window === undefined) {
      errors.push(`keyId "${entry.keyId}" has no key validity window.`);
      allValid = false;
    } else if (window.compromised) {
      errors.push(`keyId "${entry.keyId}" is marked compromised.`);
      allValid = false;
    } else if (window.algorithm !== entry.algorithm) {
      errors.push(
        `keyId "${entry.keyId}" is windowed for ${window.algorithm}, not ${entry.algorithm}.`,
      );
      allValid = false;
    } else if (!isInKeyWindow(window, createdMs)) {
      errors.push(
        `keyId "${entry.keyId}" was not valid when the record was created.`,
      );
      allValid = false;
    } else {
      signedBy.add(entry.keyId);
    }
  }

  for (const [keyId, window] of Object.entries(windows)) {
    if (
      !window.compromised &&
      isInKeyWindow(window, createdMs) &&
      !signedBy.has(keyId)
    ) {
      errors.push(
        `keyId "${keyId}" was valid when the record was created but did not sign it.`,
      );
      allValid = false;
    }
  }

  return allValid;
}

/**
 * Verifies a signatures array over one artifact (decision D24): one or two entries, no algorithm
 * repeated, and every entry must verify against its own key. Anything else is a failure.
 */
async function verifyEnvelope(
  entries: readonly SignatureEntry[],
  artifact: unknown,
  publicKeys: Readonly<Record<string, string>>,
  algorithmsChecked: string[],
  errors: string[],
): Promise<boolean> {
  if (entries.length > 2) {
    errors.push(
      `signatures array has ${entries.length} entries; at most 2 are allowed.`,
    );
    return false;
  }

  const seenAlgorithms = new Set<string>();
  let allValid = true;

  for (const entry of entries) {
    if (seenAlgorithms.has(entry.algorithm)) {
      errors.push(
        `duplicate algorithm in signatures array: ${entry.algorithm}.`,
      );
      allValid = false;
      continue;
    }

    seenAlgorithms.add(entry.algorithm);

    const entryValid = await verifyOneEntry(
      entry,
      artifact,
      publicKeys,
      algorithmsChecked,
      errors,
    );

    allValid = allValid && entryValid;
  }

  return allValid;
}

async function verifyOneEntry(
  entry: Pick<SignatureEntry, "algorithm" | "keyId" | "signature">,
  artifact: unknown,
  publicKeys: Readonly<Record<string, string>>,
  algorithmsChecked: string[],
  errors: string[],
): Promise<boolean> {
  const signatureProvider = signatureProviderFor(entry.algorithm);

  if (!signatureProvider) {
    errors.push(`unsupported algorithm: ${entry.algorithm}.`);
    return false;
  }

  const publicKeyPem = publicKeys[entry.keyId];

  if (!publicKeyPem) {
    errors.push(`no public key supplied for keyId "${entry.keyId}".`);
    return false;
  }

  algorithmsChecked.push(entry.algorithm);

  try {
    const publicKey = createPublicKey(publicKeyPem);

    const verifier = new SignatureVerifier({
      hash: new SHA256HashProvider(),
      signature: signatureProvider,
    });

    const verified = await verifier.verify(
      artifact,
      entry.signature,
      publicKey,
    );

    if (!verified) {
      errors.push(
        `signature verification failed for keyId "${entry.keyId}" (${entry.algorithm}).`,
      );
    }

    return verified;
  } catch (error) {
    errors.push(
      `error verifying keyId "${entry.keyId}" (${entry.algorithm}): ${
        error instanceof Error ? error.message : String(error)
      }`,
    );

    return false;
  }
}
