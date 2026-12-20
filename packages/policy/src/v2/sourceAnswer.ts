/**
 * The source answer contract (RFC-0023 wire protocol, version 2, D29 step 11).
 *
 * This is the one answer format. A business source signs its answer with its
 * registered key; the source client (packages/api) and the policy decision both
 * verify it with verifySourceAnswer, so the two cannot drift. The verifier
 * accepts an answer only when every check passes, and it says which check
 * failed.
 */

import { createPublicKey, sign, verify, type KeyObject } from "node:crypto";

import {
  SIGNATURE_ALGORITHMS,
  algorithmOfKey as signatureAlgorithmOf,
  isSignatureAlgorithm,
} from "@parmana/crypto";
import type { SignatureAlgorithm } from "@parmana/shared";

/** The signature algorithms a source key may be for. */
export type SourceSignatureAlgorithm = SignatureAlgorithm;

/** One signature over the canonical answer, naming its algorithm and key. */
export interface SourceSignatureEntry {
  readonly algorithm: SourceSignatureAlgorithm;
  readonly keyId: string;
  /** Base64 signature over the canonical form of the answer. */
  readonly signature: string;
}

/**
 * The answer a source gives (RFC-0023 wire protocol, version 2). It echoes the
 * query's nonce, signal, claim and subject; the nonce binds it to one query.
 */
export interface SourceAnswerMessage {
  readonly version: 2;
  readonly source: string;
  readonly nonce: string;
  readonly signalKey: string;
  readonly claim: string;
  readonly subject: string;
  readonly status: "observed" | "not_found" | "conflicting";
  /** With "observed": the fact's value. */
  readonly value?: string | number | boolean;
  /** With "observed": the unit of a number, such as "USD". Signed with the rest of the answer. */
  readonly unit?: string;
  /** With "observed": when the source established it, ISO 8601. */
  readonly observedAt?: string;
  /** Optional: until when the source says it holds, ISO 8601. */
  readonly validUntil?: string;
  /** With "not_found" or "conflicting": why. */
  readonly reason?: string;
}

/** What the source returns: the answer and one signature entry per signing key. */
export interface SignedSourceAnswer {
  readonly answer: SourceAnswerMessage;
  readonly signatures: readonly SourceSignatureEntry[];
}

/**
 * What a decision records for one sourced value: the query as it was issued, and
 * the envelope the source answered with. Replaying the decision needs both.
 */
export interface RecordedSourceAnswer {
  readonly issued: IssuedSourceQuery;
  readonly envelope: SignedSourceAnswer;
}

/** A query as Parmana issued it. The answer must echo it, and its nonce is single-use. */
export interface IssuedSourceQuery {
  readonly source: string;
  readonly signalKey: string;
  readonly claim: string;
  readonly subject: string;
  /** The capability the decision is for. Not echoed by the source; the caller checks it. */
  readonly action: string;
  /** The transaction the decision is for. Not echoed by the source; the caller checks it. */
  readonly transactionId: string;
  readonly nonce: string;
  /** When the query stops being valid, ISO 8601. An answer's nonce is held until then. */
  readonly expiresAt: string;
}

/**
 * Per-key validity windows (D29 step 10), when the deployment has them. The
 * caller supplies this; with none, no windows are enforced.
 */
export interface SourceKeyWindows {
  refusalForKey(keyId: string, algorithm: string, at: number): string | null;
}

export type KeyLookup = (
  source: string,
  keyId: string,
) => KeyObject | "revoked" | undefined;

/** The canonical form both sides sign: keys sorted at every level, no whitespace. */
export function canonicalize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.keys(value)
      .sort()
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map(
        (key) =>
          `${JSON.stringify(key)}:${canonicalize((value as Record<string, unknown>)[key])}`,
      );
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Clocks may disagree by up to this much (matches the design's observation skew). */
export const MAX_CLOCK_SKEW_MS = 60_000;

/** The algorithm a key is for. Throws for any key this contract does not verify. */
export function algorithmOfKey(key: KeyObject): SourceSignatureAlgorithm {
  // The one rule for approver and source keys (@parmana/crypto), so the two cannot drift.
  const algorithm = signatureAlgorithmOf(key);
  if (algorithm === undefined) {
    throw new Error(
      `A source's key must be one of: ${SIGNATURE_ALGORITHMS.join(", ")}.`,
    );
  }
  return algorithm;
}

/**
 * Signs an answer with a source's private key, as the source does. Used by
 * sources, their intermediaries and tests; Parmana never signs an answer.
 */
export function signSourceAnswer(
  answer: SourceAnswerMessage,
  privateKey: KeyObject,
  keyId: string,
): SignedSourceAnswer {
  const signature = sign(
    null,
    Buffer.from(canonicalize(answer)),
    privateKey,
  ).toString("base64");
  return {
    answer,
    signatures: [{ algorithm: algorithmOfKey(privateKey), keyId, signature }],
  };
}

/** Reads a registered source public key, Ed25519 or ML-DSA-65. Throws for any other key. */
export function readSourcePublicKey(pem: string): KeyObject {
  const key = createPublicKey(pem);
  algorithmOfKey(key);
  return key;
}

/** Reads a registered source public key, which must be a key a source may sign with (algorithmOfKey). Throws if it is not. */
export function readSourceKey(pem: string): KeyObject {
  const key = createPublicKey(pem);
  algorithmOfKey(key);
  return key;
}

export type RefusalCode =
  | "UNSIGNED"
  | "MALFORMED"
  | "QUERY_MISMATCH"
  | "UNKNOWN_KEY"
  | "KEY_REVOKED"
  | "KEY_OUT_OF_WINDOW"
  | "BAD_SIGNATURE"
  | "WRONG_ALGORITHM"
  | "NOT_YET_VALID"
  | "EXPIRED"
  | "REPLAYED";

export type VerifyResult =
  | {
      readonly ok: true;
      readonly status: SourceAnswerMessage["status"];
      readonly value?: string | number | boolean;
      readonly observedAt?: string;
      readonly validUntil?: string;
      readonly reason?: string;
    }
  | { readonly ok: false; readonly code: RefusalCode; readonly reason: string };

function isEntry(value: unknown): value is SourceSignatureEntry {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e["algorithm"] === "string" &&
    isSignatureAlgorithm(e["algorithm"]) &&
    typeof e["keyId"] === "string" &&
    typeof e["signature"] === "string" &&
    (e["signature"] as string).length > 0
  );
}

function isAnswer(value: unknown): value is SourceAnswerMessage {
  if (typeof value !== "object" || value === null) return false;
  const a = value as Record<string, unknown>;
  return (
    a["version"] === 2 &&
    ["source", "nonce", "signalKey", "claim", "subject"].every(
      (key) => typeof a[key] === "string" && (a[key] as string).length > 0,
    ) &&
    (a["status"] === "observed" ||
      a["status"] === "not_found" ||
      a["status"] === "conflicting")
  );
}

/**
 * Verifies a source's answer against the query Parmana issued. Checks run in
 * this order, and the first failure is the refusal. The nonce is consumed last,
 * so an answer refused for another reason can still be sent again.
 *
 * Every entry must name a key registered for the source, and the algorithm the
 * key is for: an entry for another algorithm is a downgrade and is refused even
 * if it would verify. Key windows, when given, apply to each entry's key.
 */
export async function verifySourceAnswer(
  envelope: unknown,
  issued: IssuedSourceQuery,
  deps: {
    readonly keyFor: KeyLookup;
    readonly nonces: NonceStore;
    readonly now: Date;
    readonly keyWindows?: SourceKeyWindows;
  },
): Promise<VerifyResult> {
  const refuse = (code: RefusalCode, reason: string): VerifyResult => ({
    ok: false,
    code,
    reason,
  });

  if (typeof envelope !== "object" || envelope === null)
    return refuse("MALFORMED", "The answer is not an object.");
  const { answer, signatures } = envelope as {
    answer?: unknown;
    signatures?: unknown;
  };
  if (!Array.isArray(signatures) || signatures.length === 0)
    return refuse(
      "UNSIGNED",
      "The answer carries no signature. An unsigned answer is untrusted.",
    );
  if (!isAnswer(answer))
    return refuse(
      "MALFORMED",
      "The answer is not a version 2 source answer with a known status.",
    );

  if (
    answer.source !== issued.source ||
    answer.signalKey !== issued.signalKey ||
    answer.claim !== issued.claim ||
    answer.subject !== issued.subject ||
    answer.nonce !== issued.nonce
  ) {
    return refuse(
      "QUERY_MISMATCH",
      "The answer is for a different source, signal, claim, subject or query.",
    );
  }

  const bytes = Buffer.from(canonicalize(answer));
  for (const entry of signatures as unknown[]) {
    if (!isEntry(entry))
      return refuse("MALFORMED", "A signature entry is incomplete.");

    const key = deps.keyFor(issued.source, entry.keyId);
    if (key === undefined)
      return refuse(
        "UNKNOWN_KEY",
        `Key "${entry.keyId}" is not registered for "${issued.source}".`,
      );
    if (key === "revoked")
      return refuse(
        "KEY_REVOKED",
        `The source "${issued.source}" has been revoked.`,
      );

    let keyAlgorithm: SourceSignatureAlgorithm;
    try {
      keyAlgorithm = algorithmOfKey(key);
    } catch {
      return refuse(
        "WRONG_ALGORITHM",
        `The registered key "${entry.keyId}" is not Ed25519 or ML-DSA-65.`,
      );
    }
    if (entry.algorithm !== keyAlgorithm)
      return refuse(
        "WRONG_ALGORITHM",
        `The signature is ${entry.algorithm}, but the registered key is ${keyAlgorithm}.`,
      );

    const window = deps.keyWindows?.refusalForKey(
      entry.keyId,
      entry.algorithm,
      deps.now.getTime(),
    );
    if (window !== undefined && window !== null)
      return refuse("KEY_OUT_OF_WINDOW", window);

    let valid: boolean;
    try {
      valid = verify(null, bytes, key, Buffer.from(entry.signature, "base64"));
    } catch {
      valid = false;
    }
    if (!valid)
      return refuse(
        "BAD_SIGNATURE",
        "The signature does not verify with the registered key. The answer was altered, or signed with another key.",
      );
  }

  if (answer.status === "observed") {
    if (
      typeof answer.value !== "string" &&
      typeof answer.value !== "number" &&
      typeof answer.value !== "boolean"
    )
      return refuse("MALFORMED", "An observed answer has no value.");
    if (answer.observedAt === undefined)
      return refuse("MALFORMED", "An observed answer has no observedAt.");
  }

  const observed =
    answer.observedAt === undefined ? undefined : Date.parse(answer.observedAt);
  const validUntil =
    answer.validUntil === undefined ? undefined : Date.parse(answer.validUntil);
  if (
    (observed !== undefined && Number.isNaN(observed)) ||
    (validUntil !== undefined && Number.isNaN(validUntil))
  )
    return refuse("MALFORMED", "The times are not valid.");
  if (
    observed !== undefined &&
    observed > deps.now.getTime() + MAX_CLOCK_SKEW_MS
  )
    return refuse("NOT_YET_VALID", "The answer was observed in the future.");
  if (validUntil !== undefined && deps.now.getTime() >= validUntil)
    return refuse("EXPIRED", "The answer has expired.");
  if (deps.now.getTime() >= Date.parse(issued.expiresAt))
    return refuse("EXPIRED", "The query for this answer has expired.");

  // The nonce is held until the answer stops being usable, and never longer
  // than the query lives.
  const holdUntil = validUntil ?? Date.parse(issued.expiresAt);
  const holdUntilIso = new Date(
    Math.min(holdUntil, Date.parse(issued.expiresAt)),
  ).toISOString();
  if (!(await deps.nonces.consume(answer.nonce, holdUntilIso)))
    return refuse("REPLAYED", "This answer has already been used.");

  return {
    ok: true,
    status: answer.status,
    ...(answer.value !== undefined && { value: answer.value }),
    ...(answer.observedAt !== undefined && { observedAt: answer.observedAt }),
    ...(answer.validUntil !== undefined && { validUntil: answer.validUntil }),
    ...(answer.reason !== undefined && { reason: answer.reason }),
  };
}

/** Remembers nonces, so an answer cannot be used twice. */
export interface NonceStore {
  /**
   * Records the nonce if it is new. Returns false if it was already used. Asynchronous, so a
   * store shared by several processes can answer atomically.
   */
  consume(nonce: string, expiresAt: string): Promise<boolean>;
}

/** Reads whether a nonce has been recorded. It never records one. */
export interface NonceLedger {
  isConsumed(nonce: string): Promise<boolean>;
}

/** One nonce a decision used, to be recorded when that decision commits. */
export interface UsedNonce {
  readonly nonce: string;
  readonly expiresAt: string;
}

/**
 * The nonces one decision checks, recorded only when the decision commits. A nonce is refused if
 * the ledger already holds it, or this decision has already used it. Nothing is written here, so
 * a decision that is never committed leaves every nonce it checked unspent. The commit records
 * the nonces inside its own transaction, and refuses them if another decision got there first.
 */
export class DeferredNonceStore implements NonceStore {
  private readonly claimed = new Map<string, string>();

  constructor(private readonly ledger: NonceLedger) {}

  async consume(nonce: string, expiresAt: string): Promise<boolean> {
    if (this.claimed.has(nonce)) return false;
    if (await this.ledger.isConsumed(nonce)) return false;
    this.claimed.set(nonce, expiresAt);
    return true;
  }

  /** The nonces this decision used. */
  used(): UsedNonce[] {
    return [...this.claimed].map(([nonce, expiresAt]) => ({
      nonce,
      expiresAt,
    }));
  }
}

export class MemoryNonceStore implements NonceStore, NonceLedger {
  private readonly used = new Map<string, number>();

  constructor(private readonly now: () => Date = () => new Date()) {}

  async consume(nonce: string, expiresAt: string): Promise<boolean> {
    this.prune();
    if (this.used.has(nonce)) return false;
    this.used.set(nonce, Date.parse(expiresAt));
    return true;
  }

  async isConsumed(nonce: string): Promise<boolean> {
    this.prune();
    return this.used.has(nonce);
  }

  /** Records nonces that a commit has accepted. Refuses all of them if any is already held. */
  async recordAll(nonces: readonly UsedNonce[]): Promise<boolean> {
    this.prune();
    if (nonces.some((n) => this.used.has(n.nonce))) return false;
    for (const n of nonces) this.used.set(n.nonce, Date.parse(n.expiresAt));
    return true;
  }

  private prune(): void {
    const nowMs = this.now().getTime();
    for (const [key, until] of this.used) {
      if (until <= nowMs) this.used.delete(key);
    }
  }
}
