import { existsSync, readFileSync } from "node:fs";
import { createPublicKey, verify } from "node:crypto";
import { join } from "node:path";

import type { ExecutionTrustRecord } from "@parmana/shared";
import { SignatureAlgorithms } from "@parmana/shared";

/**
 * Validity windows for the keys this process verifies against (decision D30, phase 1).
 *
 * The file is `key-validity.json` in the key directory. Each key is listed by keyId:
 *
 *   {
 *     "verification-2026": {
 *       "algorithm": "<algorithm>",
 *       "validFrom": "2026-01-01T00:00:00.000Z",
 *       "validUntil": "2027-01-01T00:00:00.000Z",
 *       "compromised": false
 *     }
 *   }
 *
 * `validUntil` is exclusive, and `null` means no end. A key marked `compromised` is refused for
 * every record, whatever its date. To keep a key valid for records signed before it was retired,
 * set `validUntil` to the retirement time instead.
 *
 * When the file is absent, no windows are enforced. That is the behaviour before D30, and it
 * keeps existing deployments unchanged. When the file is present, every signature entry must
 * name a key listed in it, or the record is refused. A malformed file is an error at startup,
 * not a silent skip.
 */
export const KEY_VALIDITY_FILE = "key-validity.json";

/**
 * Windows for business signal source keys (D29 step 10). A separate, signed file with its own pinned
 * trust anchor, because a source is its own trust domain: its keys are not Parmana's keys, and one
 * source's key must not have to be signed alongside another's.
 */
export const SOURCE_KEY_VALIDITY_FILE = "source-key-validity.json";
export const SOURCE_KEY_VALIDITY_TRUST_ANCHOR_ENV =
  "PARMANA_SOURCE_KEY_VALIDITY_PUBLIC_KEY_FILE";

/**
 * A signed file. The windows file is trusted only when `key-validity.json.sig` holds a detached
 * Ed25519 signature over the exact bytes of the file, made by the key whose public half is named in
 * `PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE`. That public key is pinned outside the key directory, so
 * changing the directory alone is not enough to change which keys are valid. With the file present
 * and no pinned key, or a missing or invalid signature, the process refuses to start.
 */
export const KEY_VALIDITY_SIGNATURE_SUFFIX = ".sig";
export const KEY_VALIDITY_TRUST_ANCHOR_ENV =
  "PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE";

export interface KeyValidityEntry {
  readonly algorithm: string;
  readonly validFrom: string;
  readonly validUntil: string | null;
  readonly compromised: boolean;
}

type KeyValidityMap = Readonly<Record<string, KeyValidityEntry>>;

export class KeyValidityStore {
  private constructor(private readonly entries: KeyValidityMap | undefined) {}

  static load(
    keyDirectory: string,
    trustAnchorFile: string | undefined = process.env[
      KEY_VALIDITY_TRUST_ANCHOR_ENV
    ],
    fileName: string = KEY_VALIDITY_FILE,
  ): KeyValidityStore {
    const file = join(keyDirectory, fileName);

    if (!existsSync(file)) {
      return new KeyValidityStore(undefined);
    }

    // Verify the signature over the exact bytes before trusting any of their content.
    const bytes = readFileSync(file);

    verifyWindowsSignature(file, bytes, trustAnchorFile, fileName);

    const parsed: unknown = JSON.parse(bytes.toString("utf8"));

    if (!isPlainObject(parsed)) {
      throw new Error(`${fileName} must hold a JSON object keyed by keyId.`);
    }

    for (const [keyId, value] of Object.entries(parsed)) {
      validateEntry(keyId, value, fileName);
    }

    return new KeyValidityStore(parsed as KeyValidityMap);
  }

  /** True when a file was loaded, so windows are enforced. */
  get enforced(): boolean {
    return this.entries !== undefined;
  }

  /**
   * Returns the reason a record is refused by the windows, or null when every signature entry is
   * within its key's window. A record with no signatures array is left to the signature check.
   */
  refusalFor(trustRecord: ExecutionTrustRecord): string | null {
    if (this.entries === undefined) {
      return null;
    }

    const createdAt = new Date(trustRecord.createdAt).getTime();

    if (Number.isNaN(createdAt)) {
      return "createdAt is not a timestamp.";
    }

    const entries = trustRecord.signatures ?? [];

    return this.refusalForSignatures(entries, createdAt);
  }

  /**
   * The window and downgrade rules of refusalFor, for any signature entries signed at `signedAt`
   * (milliseconds since the epoch). Used for version-2 authorization envelopes (D29). Returns null when
   * no file was loaded, so the caller's own checks still apply.
   */
  refusalForSignatures(
    entries: readonly { readonly keyId: string; readonly algorithm: string }[],
    signedAt: number,
  ): string | null {
    if (this.entries === undefined) {
      return null;
    }

    if (Number.isNaN(signedAt)) {
      return "signedAt is not a timestamp.";
    }

    if (entries.length === 0) {
      return "no signatures.";
    }

    const signedBy = new Set<string>();

    for (const entry of entries) {
      const reason = this.refusalForEntry(
        entry.keyId,
        entry.algorithm,
        signedAt,
      );

      if (reason !== null) {
        return reason;
      }

      signedBy.add(entry.keyId);
    }

    // Downgrade guard. The signatures array is not covered by the signatures, so an entry could be
    // removed without breaking the others. Every key valid at signing time must therefore have signed it.
    for (const keyId of this.requiredKeyIds(signedAt)) {
      if (!signedBy.has(keyId)) {
        return `record is missing the signature of keyId "${keyId}", which was valid when the record was created.`;
      }
    }

    return null;
  }

  /**
   * The window check for one key, on its own: used where one key signs alone (a business
   * signal source), so no other key is required to sign. Null when no file was loaded.
   */
  refusalForKey(keyId: string, algorithm: string, at: number): string | null {
    if (this.entries === undefined) {
      return null;
    }

    if (Number.isNaN(at)) {
      return "at is not a timestamp.";
    }

    return this.refusalForEntry(keyId, algorithm, at);
  }

  /**
   * The keyIds a record created at `createdAt` must be signed by: listed, not compromised, and inside
   * their window. Empty when no file was loaded.
   */
  requiredKeyIds(createdAt: number): string[] {
    if (this.entries === undefined) {
      return [];
    }

    return Object.entries(this.entries)
      .filter(([, entry]) => !entry.compromised && inWindow(entry, createdAt))
      .map(([keyId]) => keyId);
  }

  private refusalForEntry(
    keyId: string,
    algorithm: string,
    createdAt: number,
  ): string | null {
    const entries = this.entries;

    if (
      entries === undefined ||
      !Object.prototype.hasOwnProperty.call(entries, keyId)
    ) {
      return `keyId "${keyId}" is not listed in ${KEY_VALIDITY_FILE}.`;
    }

    const entry = entries[keyId] as KeyValidityEntry;

    if (entry.compromised) {
      return `keyId "${keyId}" is marked compromised.`;
    }

    if (entry.algorithm !== algorithm) {
      return `keyId "${keyId}" is listed for ${entry.algorithm}, not ${algorithm}.`;
    }

    if (createdAt < Date.parse(entry.validFrom)) {
      return `createdAt is before the validity window of keyId "${keyId}".`;
    }

    if (
      entry.validUntil !== null &&
      createdAt >= Date.parse(entry.validUntil)
    ) {
      return `createdAt is at or after the end of the validity window of keyId "${keyId}".`;
    }

    return null;
  }
}

function validateEntry(keyId: string, value: unknown, fileName: string): void {
  if (!isPlainObject(value)) {
    throw new Error(`${fileName}: entry "${keyId}" must be an object.`);
  }

  if (typeof value.algorithm !== "string" || value.algorithm.length === 0) {
    throw new Error(
      `${fileName}: "${keyId}".algorithm must be a non-empty string.`,
    );
  }

  if (
    typeof value.validFrom !== "string" ||
    Number.isNaN(Date.parse(value.validFrom))
  ) {
    throw new Error(
      `${fileName}: "${keyId}".validFrom must be an ISO timestamp.`,
    );
  }

  if (
    value.validUntil !== null &&
    (typeof value.validUntil !== "string" ||
      Number.isNaN(Date.parse(value.validUntil)))
  ) {
    throw new Error(
      `${fileName}: "${keyId}".validUntil must be an ISO timestamp or null.`,
    );
  }

  if (typeof value.compromised !== "boolean") {
    throw new Error(
      `${fileName}: "${keyId}".compromised must be true or false.`,
    );
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function verifyWindowsSignature(
  file: string,
  bytes: Buffer,
  trustAnchorFile: string | undefined,
  fileName: string,
): void {
  const anchorEnv =
    fileName === SOURCE_KEY_VALIDITY_FILE
      ? SOURCE_KEY_VALIDITY_TRUST_ANCHOR_ENV
      : KEY_VALIDITY_TRUST_ANCHOR_ENV;

  if (trustAnchorFile === undefined || trustAnchorFile === "") {
    throw new Error(
      `${fileName} is present, but ${anchorEnv} is not set. The windows file must be signed by a key pinned outside the key directory (decision D30).`,
    );
  }

  const signaturePath = `${file}${KEY_VALIDITY_SIGNATURE_SUFFIX}`;

  if (!existsSync(signaturePath)) {
    throw new Error(
      `${fileName} is present without ${fileName}${KEY_VALIDITY_SIGNATURE_SUFFIX}; refusing to trust it (decision D30).`,
    );
  }

  const publicKey = createPublicKey(readFileSync(trustAnchorFile, "utf8"));

  if (publicKey.asymmetricKeyType !== SignatureAlgorithms.ED25519) {
    throw new Error(`${anchorEnv} must name an Ed25519 public key.`);
  }

  const valid = verify(null, bytes, publicKey, readFileSync(signaturePath));

  if (!valid) {
    throw new Error(
      `${fileName} does not verify against ${anchorEnv} (decision D30).`,
    );
  }
}

function inWindow(entry: KeyValidityEntry, createdAt: number): boolean {
  if (createdAt < Date.parse(entry.validFrom)) {
    return false;
  }

  return entry.validUntil === null || createdAt < Date.parse(entry.validUntil);
}
