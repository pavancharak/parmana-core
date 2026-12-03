import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { ExecutionTrustRecord } from "@parmana/shared";

/**
 * Validity windows for the keys this process verifies against (decision D30, phase 1).
 *
 * The file is `key-validity.json` in the key directory. Each key is listed by keyId:
 *
 *   {
 *     "verification-2026": {
 *       "algorithm": "ed25519",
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

export interface KeyValidityEntry {
  readonly algorithm: string;
  readonly validFrom: string;
  readonly validUntil: string | null;
  readonly compromised: boolean;
}

type KeyValidityMap = Readonly<Record<string, KeyValidityEntry>>;

export class KeyValidityStore {
  private constructor(private readonly entries: KeyValidityMap | undefined) {}

  static load(keyDirectory: string): KeyValidityStore {
    const file = join(keyDirectory, KEY_VALIDITY_FILE);

    if (!existsSync(file)) {
      return new KeyValidityStore(undefined);
    }

    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));

    if (!isPlainObject(parsed)) {
      throw new Error(
        `${KEY_VALIDITY_FILE} must hold a JSON object keyed by keyId.`,
      );
    }

    for (const [keyId, value] of Object.entries(parsed)) {
      validateEntry(keyId, value);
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

    for (const entry of trustRecord.signatures ?? []) {
      const reason = this.refusalForEntry(
        entry.keyId,
        entry.algorithm,
        createdAt,
      );

      if (reason !== null) {
        return reason;
      }
    }

    return null;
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

function validateEntry(keyId: string, value: unknown): void {
  if (!isPlainObject(value)) {
    throw new Error(
      `${KEY_VALIDITY_FILE}: entry "${keyId}" must be an object.`,
    );
  }

  if (typeof value.algorithm !== "string" || value.algorithm.length === 0) {
    throw new Error(
      `${KEY_VALIDITY_FILE}: "${keyId}".algorithm must be a non-empty string.`,
    );
  }

  if (
    typeof value.validFrom !== "string" ||
    Number.isNaN(Date.parse(value.validFrom))
  ) {
    throw new Error(
      `${KEY_VALIDITY_FILE}: "${keyId}".validFrom must be an ISO timestamp.`,
    );
  }

  if (
    value.validUntil !== null &&
    (typeof value.validUntil !== "string" ||
      Number.isNaN(Date.parse(value.validUntil)))
  ) {
    throw new Error(
      `${KEY_VALIDITY_FILE}: "${keyId}".validUntil must be an ISO timestamp or null.`,
    );
  }

  if (typeof value.compromised !== "boolean") {
    throw new Error(
      `${KEY_VALIDITY_FILE}: "${keyId}".compromised must be true or false.`,
    );
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
