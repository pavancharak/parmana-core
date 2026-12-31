import type { KeyObject } from "node:crypto";

import { SignatureAlgorithms, ReleaseSigningKeyIds } from "@parmana/shared";
import { CanonicalSerializer, CryptoBootstrap } from "@parmana/crypto";

/**
 * parmana-core's external connector protocol (docs/adr/ADR-0013-Generic-External-Connector.md).
 *
 * parmana-core POSTs { release, signature } to the registered endpoint. The
 * signature is the authentication: there is no bearer token on this path. The
 * release is refused unless it verifies against Parmana's public key, names
 * this endpoint as its audience, has not expired, and has not run before.
 *
 * The check order and error meaning are pinned by the producer test in
 * packages/execution-gateway (external-release-key-id.test.ts), which runs this
 * check against the release parmana-core actually sends.
 */

/** How far the clock may be behind before an expired release is refused, in milliseconds. */
const CLOCK_SKEW_MS = 30_000;

/**
 * Longest lifetime a release may have, from issuedAt to expiresAt. parmana-core
 * issues releases with a 60 s TTL (EXTERNAL_RELEASE_TTL_MS in
 * execution-gateway) and only shortens them, so a longer one was not issued by it.
 */
const MAX_RELEASE_LIFETIME_MS = 60_000;

export interface ExternalRelease {
  readonly version: 1;
  readonly connectorId: string;
  readonly audience: string;
  readonly businessTransactionId: string;
  readonly authorizationId: string;
  readonly capability: string;
  readonly target: string;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly policy: Readonly<Record<string, unknown>>;
  readonly approvedBy: readonly unknown[];
  readonly issuedAt: string;
  readonly expiresAt: string;
  /**
   * Business conditions the release rests on. The receiving endpoint checks that each still holds
   * before it acts; this verifier checks only their shape.
   */
  readonly conditions?: readonly ReleaseCondition[];
}

/** A fact a release rests on, with the value its source gave and the time until which it holds. */
export interface ReleaseCondition {
  readonly signalKey: string;
  readonly source: string;
  readonly claim: string;
  readonly subject: string;
  readonly value: unknown;
  readonly validUntil: string;
}

export interface SignedExternalRelease {
  readonly release: ExternalRelease;
  readonly signature: {
    readonly algorithm: string;
    readonly keyId: string;
    readonly value: string;
  };
}

export type ExternalReleaseCheck =
  | { readonly valid: true; readonly release: ExternalRelease }
  | { readonly valid: false; readonly errors: readonly string[] };

export interface ExternalReleaseOptions {
  readonly publicKey: KeyObject;
  /** This endpoint's URL, exactly as it is registered in parmana-core. */
  readonly audience: string;
  /** The capabilities this endpoint serves. A release for any other is refused. */
  readonly capabilities: readonly string[];
  readonly now: Date;
}

/** True when the body has the shape of a signed release. Says nothing about its validity. */
export function isSignedExternalRelease(
  body: unknown,
): body is SignedExternalRelease {
  return isObject(body) && isObject(body.release) && isObject(body.signature);
}

/**
 * Checks a signed release: shape, signature, capability, audience and expiry.
 * It does not record the release as used. Replay is decided by the ReleaseLedger
 * by the receiving endpoint's release ledger, which gives a repeat the first answer. Call this before
 * reading any stored answer, so that only a genuine release can receive one.
 */
export async function checkExternalRelease(
  body: SignedExternalRelease,
  options: ExternalReleaseOptions,
): Promise<ExternalReleaseCheck> {
  const { release, signature } = body;
  const errors = shapeErrors(release);

  if (signature.algorithm !== SignatureAlgorithms.ED25519) {
    errors.push("signature.algorithm must be ed25519");
  }
  if (!(ReleaseSigningKeyIds as readonly string[]).includes(signature.keyId)) {
    errors.push(
      `signature.keyId must be one of ${ReleaseSigningKeyIds.join(", ")}`,
    );
  }
  if (typeof signature.value !== "string") {
    errors.push("signature.value must be a string");
  } else if (
    !(await signatureVerifies(options.publicKey, signature.value, release))
  ) {
    errors.push("the signature does not verify");
  }

  if (!options.capabilities.includes(release.capability)) {
    errors.push(
      `release.capability ${JSON.stringify(release.capability ?? null)} is not served by this endpoint`,
    );
  }

  if (release.audience !== options.audience) {
    errors.push(
      `release.audience ${JSON.stringify(release.audience ?? null)} is not this endpoint (${options.audience})`,
    );
  }

  const issuedAt =
    typeof release.issuedAt === "string"
      ? Date.parse(release.issuedAt)
      : Number.NaN;
  const expiresAt =
    typeof release.expiresAt === "string"
      ? Date.parse(release.expiresAt)
      : Number.NaN;
  if (Number.isNaN(issuedAt)) {
    errors.push("release.issuedAt is not a date");
  } else if (issuedAt > options.now.getTime() + CLOCK_SKEW_MS) {
    errors.push(`the release was issued in the future, at ${release.issuedAt}`);
  }
  if (Number.isNaN(expiresAt)) {
    errors.push("release.expiresAt is not a date");
  } else if (options.now.getTime() > expiresAt + CLOCK_SKEW_MS) {
    errors.push(`the release expired at ${release.expiresAt}`);
  }
  if (!Number.isNaN(issuedAt) && !Number.isNaN(expiresAt)) {
    const lifetime = expiresAt - issuedAt;
    if (lifetime <= 0) {
      errors.push("release.expiresAt must be after release.issuedAt");
    } else if (lifetime > MAX_RELEASE_LIFETIME_MS) {
      errors.push(
        `the release lifetime is ${lifetime / 1000} s; the limit is ${MAX_RELEASE_LIFETIME_MS / 1000} s`,
      );
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, release };
}

/**
 * Verifies through the crypto provider, which owns the raw and commitment rules:
 * a commitment is accepted only for a message over the KMS raw limit.
 */
async function signatureVerifies(
  publicKey: KeyObject,
  value: string,
  release: ExternalRelease,
): Promise<boolean> {
  try {
    const bytes = new CanonicalSerializer().serialize(release as never);
    return await CryptoBootstrap.create().signature.verify(
      bytes,
      value,
      publicKey,
    );
  } catch {
    return false;
  }
}

function shapeErrors(release: ExternalRelease): string[] {
  const errors: string[] = [];

  if (release.version !== 1) errors.push("release.version must be 1");
  for (const field of [
    "businessTransactionId",
    "capability",
    "target",
    "audience",
    "expiresAt",
  ] as const) {
    if (typeof release[field] !== "string" || release[field].length === 0) {
      errors.push(`release.${field} must be a non-empty string`);
    }
  }
  if (!isObject(release.parameters)) {
    errors.push("release.parameters must be an object");
  }
  errors.push(...conditionErrors(release.conditions));

  return errors;
}

/** Checks the shape of each condition. Its value is for the endpoint to interpret, so it is not checked here. */
function conditionErrors(conditions: unknown): string[] {
  if (conditions === undefined) return [];
  if (!Array.isArray(conditions))
    return ["release.conditions must be an array"];

  const errors: string[] = [];
  conditions.forEach((condition: unknown, index) => {
    const at = `release.conditions[${index}]`;
    if (!isObject(condition)) {
      errors.push(`${at} must be an object`);
      return;
    }
    for (const field of ["signalKey", "source", "claim", "subject"] as const) {
      if (
        typeof condition[field] !== "string" ||
        condition[field].length === 0
      ) {
        errors.push(`${at}.${field} must be a non-empty string`);
      }
    }
    if (!("value" in condition)) {
      errors.push(`${at}.value is required`);
    }
    if (
      typeof condition.validUntil !== "string" ||
      Number.isNaN(Date.parse(condition.validUntil))
    ) {
      errors.push(`${at}.validUntil must be a date`);
    }
  });
  return errors;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
