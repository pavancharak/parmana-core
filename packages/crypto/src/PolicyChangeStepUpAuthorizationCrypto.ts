import { randomUUID } from "node:crypto";
import type { KeyObject } from "node:crypto";

import type {
  AnyPolicyChangeStepUpAuthorization,
  PolicyChangeStepUpAuthorization,
  PolicyChangeStepUpAuthorizationPayloadV2,
  PolicyChangeStepUpAuthorizationV2,
  SignatureEntry,
} from "@parmana/shared";

import { CanonicalSerializer } from "./CanonicalSerializer.js";
import { SignatureVerifier } from "./SignatureVerifier.js";
import { SHA256HashProvider } from "./providers/hash/SHA256HashProvider.js";
import { Ed25519SignatureProvider } from "./providers/signature/Ed25519SignatureProvider.js";
import { Dilithium3SignatureProvider } from "./providers/signature/Dilithium3SignatureProvider.js";
import type { CryptoProvider } from "./providers/CryptoProvider.js";
import type { SignatureProvider } from "./providers/SignatureProvider.js";

/** Allowed clock drift when checking authorizedAt against now. */
const STEP_UP_CLOCK_SKEW_MS = 60_000;

const SUPPORTED_PAYLOAD_VERSION = 1;
const SUPPORTED_PAYLOAD_VERSION_2 = 2;

/** The algorithm a checker's public key is for, from the key itself. Undefined for anything this server does not verify. */
function algorithmOf(publicKey: KeyObject): string | undefined {
  if (publicKey.asymmetricKeyType === "ed25519") return "ed25519";
  if (publicKey.asymmetricKeyType === "ml-dsa-65") return "ml-dsa-65";
  return undefined;
}

function providerFor(algorithm: string): SignatureProvider | undefined {
  if (algorithm === "ed25519") return new Ed25519SignatureProvider();
  if (algorithm === "ml-dsa-65") return new Dilithium3SignatureProvider();
  return undefined;
}

/**
 * Step-up keys are always Ed25519, independent of whatever this
 * server's own SIGNATURE_PROVIDER is configured to (that setting
 * governs Parmana's own runtime signing key -- gateway attestation,
 * execution authorization -- never an operator-held key like this
 * one). Hardcoded here rather than threaded through CryptoBootstrap so
 * that PolicyChangeStepUpAuthorizationSigner, run by a checker on
 * their own machine via scripts/sign-policy-change-step-up.ts, never
 * depends on the server's environment/config at all.
 */
const ED25519_ONLY_CRYPTO_PROVIDER: CryptoProvider = {
  hash: new SHA256HashProvider(),
  signature: new Ed25519SignatureProvider(),
};

/** A checker key that signs a version-2 step-up envelope. */
export interface StepUpSigningKey {
  readonly keyId: string;
  readonly provider: SignatureProvider;
  readonly privateKey: KeyObject;
}

/**
 * Signs a PolicyChangeStepUpAuthorization. Used by
 * scripts/sign-policy-change-step-up.ts, run by a human checker on
 * their own machine against their own private key -- never runs
 * server-side. Mirrors AuthorizationSigner's shape (caller supplies
 * identity/action fields, this method supplies nonce/timestamps, then
 * signs), scoped to the narrower step-up payload.
 */
export class PolicyChangeStepUpAuthorizationSigner {
  private readonly clock: () => Date;
  private readonly newId: () => string;

  /** Issuance clock and identifier source (D35). Defaults: system clock, random UUIDs. */
  constructor(
    ports: { readonly clock?: () => Date; readonly newId?: () => string } = {},
  ) {
    this.clock = ports.clock ?? (() => new Date());
    this.newId = ports.newId ?? randomUUID;
  }

  /**
   * Signs a version-2 envelope with one checker key (D29 step 5). Same
   * payload as version 1, with a signatures array.
   */
  async sign(
    input: {
      readonly pendingPolicyChangeId: string;
      readonly action: "approve" | "reject";
    },
    privateKey: KeyObject,
    keyId: string,
    ttlSeconds: number,
  ): Promise<PolicyChangeStepUpAuthorizationV2> {
    return this.signVersion2(
      input,
      [
        {
          keyId,
          provider: new Ed25519SignatureProvider(),
          privateKey,
        },
      ],
      ttlSeconds,
    );
  }

  async signVersion2(
    input: {
      readonly pendingPolicyChangeId: string;
      readonly action: "approve" | "reject";
    },
    keys: readonly StepUpSigningKey[],
    ttlSeconds: number,
  ): Promise<PolicyChangeStepUpAuthorizationV2> {
    if (keys.length === 0) {
      throw new Error(
        "A step-up authorization needs at least one signing key.",
      );
    }

    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
      throw new Error(`Invalid step-up authorization TTL: ${ttlSeconds}`);
    }

    const authorizedAt = this.clock();
    const expiresAt = new Date(authorizedAt.getTime() + ttlSeconds * 1000);

    const payload: PolicyChangeStepUpAuthorizationPayloadV2 = {
      version: SUPPORTED_PAYLOAD_VERSION_2,
      nonce: this.newId(),
      pendingPolicyChangeId: input.pendingPolicyChangeId,
      action: input.action,
      authorizedAt: authorizedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    const bytes = new CanonicalSerializer().serialize(payload);

    const signatures: SignatureEntry[] = await Promise.all(
      keys.map(async (key) => ({
        algorithm: key.provider.algorithm as SignatureEntry["algorithm"],
        keyId: key.keyId,
        signature: await key.provider.sign(bytes, key.privateKey),
      })),
    );

    return { payload, signatures };
  }
}

/**
 * Result of verifying a PolicyChangeStepUpAuthorization's
 * side-effect-free properties: payload version, signature, expiry,
 * and binding to the specific (pendingPolicyChangeId, action) the
 * request is for. Never touches a nonce store -- see
 * packages/api/src/auth/PolicyChangeStepUpVerifier.ts for the
 * envelope-level wrapper that adds TTL policy and nonce consumption,
 * mirroring EnvelopeVerifier's own verifyChecks()/consumeNonce()/
 * verify() split for the same reason: nonce consumption is the only
 * side-effecting check, and must run last, only once every other
 * check has independently passed.
 */
export interface PolicyChangeStepUpPayloadVerificationResult {
  readonly valid: boolean;

  readonly checks: {
    readonly versionSupported: boolean;
    readonly signatureVerified: boolean;
    readonly notExpired: boolean;
    readonly pendingPolicyChangeIdMatches: boolean;
    readonly actionMatches: boolean;
  };
}

/**
 * Verifies a PolicyChangeStepUpAuthorization's signature, expiry, and
 * binding to the specific action it is being presented for. Runs
 * server-side, in pending-policy-changes.ts's approve/reject handlers
 * via PolicyChangeStepUpVerifier. Mirrors AuthorizationVerifier's own
 * no-early-return-between-independent-checks discipline (no timing
 * oracle on any one field).
 */
export class PolicyChangeStepUpAuthorizationVerifier {
  private readonly verifier = new SignatureVerifier(
    ED25519_ONLY_CRYPTO_PROVIDER,
  );

  async verify(
    authorization: AnyPolicyChangeStepUpAuthorization,
    publicKey: KeyObject,
    expected: {
      readonly pendingPolicyChangeId: string;
      readonly action: "approve" | "reject";
    },
    now: Date = new Date(),
  ): Promise<PolicyChangeStepUpPayloadVerificationResult> {
    const version = authorization.payload.version;
    const versionSupported =
      version === SUPPORTED_PAYLOAD_VERSION ||
      version === SUPPORTED_PAYLOAD_VERSION_2;

    if (!versionSupported) {
      return {
        valid: false,
        checks: {
          versionSupported: false,
          signatureVerified: false,
          notExpired: false,
          pendingPolicyChangeIdMatches: false,
          actionMatches: false,
        },
      };
    }

    // Version 1: one signature string. Version 2: a signatures array, each
    // entry verified under the algorithm the checker's key is for (D29 step 5).
    const signatureVerified =
      version === SUPPORTED_PAYLOAD_VERSION
        ? await this.verifier.verify(
            authorization.payload,
            (authorization as PolicyChangeStepUpAuthorization).signature,
            publicKey,
          )
        : await this.verifyEntries(
            authorization as PolicyChangeStepUpAuthorizationV2,
            publicKey,
          );

    const expiry = Date.parse(authorization.payload.expiresAt);
    const notExpired = Number.isFinite(expiry) && now.getTime() < expiry;

    // An envelope signed for a future window must not be usable now. The
    // skew allowance covers clock drift between the issuer and this check.
    const issued = Date.parse(authorization.payload.authorizedAt);
    const notFromTheFuture =
      Number.isFinite(issued) &&
      issued <= now.getTime() + STEP_UP_CLOCK_SKEW_MS;

    const pendingPolicyChangeIdMatches =
      authorization.payload.pendingPolicyChangeId ===
      expected.pendingPolicyChangeId;

    const actionMatches = authorization.payload.action === expected.action;

    return {
      valid:
        signatureVerified &&
        notExpired &&
        notFromTheFuture &&
        pendingPolicyChangeIdMatches &&
        actionMatches,

      checks: {
        versionSupported,
        signatureVerified,
        notExpired,
        pendingPolicyChangeIdMatches,
        actionMatches,
      },
    };
  }

  /**
   * Version 2: at least one entry, and every entry names the algorithm this
   * key is for and verifies under it. Downgrade guard: an entry cannot name a
   * weaker algorithm than the key.
   */
  private async verifyEntries(
    authorization: PolicyChangeStepUpAuthorizationV2,
    publicKey: KeyObject,
  ): Promise<boolean> {
    const algorithm = algorithmOf(publicKey);

    if (algorithm === undefined || !Array.isArray(authorization.signatures)) {
      return false;
    }

    const entries = authorization.signatures;

    if (entries.length === 0) {
      return false;
    }

    const provider = providerFor(algorithm);

    if (provider === undefined) {
      return false;
    }

    const verifier = new SignatureVerifier({
      hash: ED25519_ONLY_CRYPTO_PROVIDER.hash,
      signature: provider,
    });

    const results = await Promise.all(
      entries.map(async (entry) =>
        entry.algorithm === algorithm
          ? verifier.verify(authorization.payload, entry.signature, publicKey)
          : false,
      ),
    );

    return results.every((verified) => verified);
  }
}
