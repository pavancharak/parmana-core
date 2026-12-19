import type { KeyObject } from "node:crypto";
import {
  algorithmOfKey,
  signatureProviderFor,
  KeyValidityStore,
  SignatureVerifier,
} from "@parmana/crypto";
import type { CryptoProvider } from "@parmana/crypto";
import { approvalRequestDigest } from "@parmana/crypto";
import type { ApprovalRequestFacts } from "@parmana/crypto";
import {
  isVersion3Approval,
  type AnySignedApproval,
  type ApprovalNonceLedger,
  type SignatureEntry,
  type SignedApproval,
  type SignedApprovalV3,
} from "@parmana/shared";

import type { ApprovalIssuerRegistry } from "./ApprovalIssuerRegistry.js";
import { evaluateApprovalScope } from "./ApprovalScopeEvaluator.js";

/** The payload versions this verifier accepts. Version 2 is the single-signature envelope; version 3 the signatures array (D29 step 4). */
const SUPPORTED_PAYLOAD_VERSION = 2;

/**
 * The request an Approval Artifact is being checked against --
 * exactly what RuntimeEngine/PolicyEngine already have in hand at
 * signal-verification time, nothing artifact-specific.
 */
export interface ApprovalVerificationRequest {
  readonly action: string;

  /**
   * The full request the approval must cover: action, target and every parameter.
   * The verifier computes its digest and requires it to equal the signed requestDigest.
   */
  readonly requestFacts: ApprovalRequestFacts;
  readonly resourceId: string;
  readonly requestedValue: unknown;

  /**
   * The fact the artifact's scope must name. When given, the
   * artifact's scope.field must equal it exactly, so an approval
   * signed for one fact (say, a resource id) is never accepted as
   * covering another (say, an amount) that happens to compare true.
   * ApprovalSignalVerifier always sets it; a capability specific
   * caller should too.
   */
  readonly scopeField?: string;

  /**
   * Whether to consume the artifact's nonce. Defaults to true. Set to
   * false only when the same artifact was already consumed for the same
   * transaction, as when the Execution Gateway checks signals again at
   * release (SignalStateVerificationRequest.stage "release"). With
   * false, every other check still runs, and checks.nonceUnseen reports
   * the result of those other checks, since the nonce is not looked at.
   */
  readonly consumeNonce?: boolean;

  /**
   * The longest validity, in seconds, the artifact may have (its expiresAt
   * minus its issuedAt). When given, an artifact that lasts longer is refused.
   * ApprovalSignalVerifier passes the policy's maxValiditySeconds.
   */
  readonly maxValiditySeconds?: number;

  /**
   * Whether to read, without recording, whether the nonce is already consumed (decision D24). An approval whose
   * nonce is already recorded fails this check. The status write that consumes it records the nonce later, in the same
   * transaction as APPROVED, and refuses the write if another transaction recorded it first. Ignored when consumeNonce
   * is true, which checks and records in one step.
   */
  readonly checkNonce?: boolean;
}

/**
 * Result of verifying a SignedApproval. Every check is reported, not
 * only whether verification succeeded overall -- mirrors
 * AuthorizationVerificationResult's own shape and the same reasoning:
 * a caller/operator diagnosing a rejection should see exactly which
 * check failed, not just that one did.
 */
export interface ApprovalVerificationResult {
  readonly valid: boolean;

  readonly checks: {
    readonly versionSupported: boolean;
    readonly issuerKnown: boolean;
    readonly signatureVerified: boolean;
    readonly notExpired: boolean;
    readonly validityWithinLimit?: boolean;
    readonly notRevoked: boolean;
    readonly capabilityMatches: boolean;
    readonly capabilityGranted: boolean;
    readonly resourceMatches: boolean;
    readonly requestMatches: boolean;
    readonly scopeSatisfied: boolean;
    readonly nonceUnseen: boolean;

    /**
     * Version 3 only: every signing key was inside its D30 validity window
     * when the approval was issued, and every key that was required then
     * signed. Absent for version 2, which predates the key validity file.
     */
    readonly keyWindowsValid?: boolean;
  };
}

const FAILED_BEFORE_SIGNATURE: ApprovalVerificationResult = {
  valid: false,
  checks: {
    versionSupported: false,
    issuerKnown: false,
    signatureVerified: false,
    notExpired: false,
    notRevoked: false,
    capabilityMatches: false,
    capabilityGranted: false,
    resourceMatches: false,
    requestMatches: false,
    scopeSatisfied: false,
    nonceUnseen: false,
  },
};

/**
 * Verifies a SignedApproval per the frozen algorithm in
 * §10 of the Phase 3A approval artifact design (in git history):
 * deterministic, fixed order, no early return
 * between independent checks (mirroring AuthorizationVerifier.verify()'s
 * own no-timing-oracle discipline), nonce consumption attempted last
 * and only when every other check has already independently passed
 * (mirroring ExecutionGateway's isSoleFailureNonceReplay ordering) so
 * a request rejected on any other ground never burns the artifact's
 * single use.
 *
 * Reuses, verbatim, unmodified: SignatureVerifier + CanonicalSerializer
 * (via SignatureVerifier's own construction) for signature
 * verification, and the NonceStore interface for single-use
 * enforcement -- no new cryptographic primitive, no new serialization
 * format, exactly as Phase 3A specified.
 */
export class ApprovalVerifier {
  constructor(
    private readonly options: {
      readonly crypto: CryptoProvider;
      readonly issuerRegistry: ApprovalIssuerRegistry;
      readonly nonceStore: ApprovalNonceLedger;

      /**
       * The D30 key validity file. When given, a version-3 approval must
       * satisfy its windows and downgrade guard. Version 2 is unaffected.
       */
      readonly keyValidity?: KeyValidityStore;
    },
  ) {}

  /**
   * Version 2 signature check. Uses the provider for the algorithm the
   * signature names, not the server's configured provider, so an approver
   * key verifies the same way under every configuration. The same
   * downgrade guard as version 3 applies: the signature must name the
   * algorithm its key is registered for.
   */
  private async verifyVersion2Signature(
    artifact: SignedApproval,
    issuer: { readonly publicKey: KeyObject; readonly algorithm?: string },
  ): Promise<boolean> {
    const algorithm = artifact.signature.algorithm;
    const provider = signatureProviderFor(algorithm);

    if (
      provider === undefined ||
      (issuer.algorithm ?? algorithmOfKey(issuer.publicKey)) !== algorithm
    ) {
      return false;
    }

    return new SignatureVerifier({
      hash: this.options.crypto.hash,
      signature: provider,
    }).verify(artifact.payload, artifact.signature.value, issuer.publicKey);
  }

  async verify(
    artifact: AnySignedApproval,
    request: ApprovalVerificationRequest,
    now: Date = new Date(),
  ): Promise<ApprovalVerificationResult> {
    if (isVersion3Approval(artifact)) {
      return this.verifyVersion3(artifact, request, now);
    }

    return this.verifyVersion2(artifact as SignedApproval, request, now);
  }

  private async verifyVersion2(
    artifact: SignedApproval,
    request: ApprovalVerificationRequest,
    now: Date,
  ): Promise<ApprovalVerificationResult> {
    //
    // 1. Version gate -- fails closed first, exactly like
    // AuthorizationVerifier. Not signature/secret-dependent, so
    // short-circuiting here introduces no timing oracle.
    //
    if (artifact.payload.version !== SUPPORTED_PAYLOAD_VERSION) {
      return FAILED_BEFORE_SIGNATURE;
    }

    //
    // 2. Every remaining check runs unconditionally, in this fixed
    // order, with no early return between them.
    //
    const resolvedIssuer = await this.options.issuerRegistry.resolve(
      artifact.payload.issuer.approverId,
      artifact.payload.issuer.keyId,
    );

    const issuerKnown = resolvedIssuer !== undefined;

    // An unresolvable issuer is a verification failure, not a
    // distinct error path -- signatureVerified is simply false.
    const signatureVerified =
      resolvedIssuer !== undefined
        ? await this.verifyVersion2Signature(artifact, resolvedIssuer)
        : false;

    const notExpired = now.getTime() < Date.parse(artifact.payload.expiresAt);

    const notRevoked = resolvedIssuer !== undefined && !resolvedIssuer.revoked;

    const capabilityMatches = artifact.payload.capability === request.action;

    // G-50: the approver must be granted this capability, not only
    // name it. Without a grant, any approver could approve any action.
    const capabilityGranted =
      resolvedIssuer !== undefined &&
      resolvedIssuer.capabilities.includes(request.action);

    const resourceMatches = artifact.payload.resourceId === request.resourceId;

    // The approver signed a digest of the full request they reviewed. Recompute it from the request being checked.
    const requestMatches =
      artifact.payload.requestDigest ===
      (await approvalRequestDigest(this.options.crypto, request.requestFacts));

    const scopeSatisfied =
      (request.scopeField === undefined ||
        artifact.payload.scope.field === request.scopeField) &&
      evaluateApprovalScope(request.requestedValue, artifact.payload.scope);

    //
    // 3. Nonce consumption is attempted LAST, and only recorded as
    // the deciding factor once every other check has already
    // independently passed. An artifact that fails on any other
    // ground never burns its nonce, preserving a legitimate retry
    // with a corrected request.
    //
    // A v1 artifact records no issuedAt, so its length cannot be measured.
    // With a policy cap it is refused (fail closed).
    const validityWithinLimit = request.maxValiditySeconds === undefined;

    const priorChecksPassed =
      issuerKnown &&
      signatureVerified &&
      notExpired &&
      validityWithinLimit &&
      notRevoked &&
      capabilityMatches &&
      capabilityGranted &&
      resourceMatches &&
      requestMatches &&
      scopeSatisfied;

    const consumeNonce = request.consumeNonce !== false;

    const nonceUnseen = !priorChecksPassed
      ? false
      : consumeNonce
        ? await this.options.nonceStore.checkAndRecord(
            artifact.payload.nonce,
            artifact.payload.expiresAt,
          )
        : request.checkNonce === true
          ? !(await this.options.nonceStore.isConsumed(artifact.payload.nonce))
          : true;

    return {
      valid: priorChecksPassed && nonceUnseen,
      checks: {
        versionSupported: true,
        issuerKnown,
        signatureVerified,
        notExpired,
        ...(request.maxValiditySeconds !== undefined
          ? { validityWithinLimit }
          : {}),
        notRevoked,
        capabilityMatches,
        capabilityGranted,
        resourceMatches,
        requestMatches,
        scopeSatisfied,
        nonceUnseen,
      },
    };
  }

  /**
   * Version 3 (D29 step 4): one signature per approver key. Every entry must
   * resolve for this approver, verify under its own algorithm, and match the
   * algorithm the key is registered for. Every key must grant the capability,
   * and none may be revoked. The D30 windows apply when a key validity store
   * is supplied. Checks run unconditionally, as in version 2.
   */
  private async verifyVersion3(
    artifact: SignedApprovalV3,
    request: ApprovalVerificationRequest,
    now: Date,
  ): Promise<ApprovalVerificationResult> {
    const { payload } = artifact;
    const entries: readonly SignatureEntry[] = Array.isArray(
      artifact.signatures,
    )
      ? artifact.signatures
      : [];

    const resolved = await Promise.all(
      entries.map((entry) =>
        this.options.issuerRegistry.resolve(
          payload.issuer.approverId,
          entry.keyId,
        ),
      ),
    );

    const entryVerified = await Promise.all(
      entries.map(async (entry, index) => {
        const issuer = resolved[index];
        const provider = signatureProviderFor(entry.algorithm);

        // Downgrade guard: the entry must name the algorithm the key is registered for.
        if (
          issuer === undefined ||
          provider === undefined ||
          (issuer.algorithm ?? algorithmOfKey(issuer.publicKey)) !==
            entry.algorithm
        ) {
          return false;
        }

        return new SignatureVerifier({
          hash: this.options.crypto.hash,
          signature: provider,
        }).verify(payload, entry.signature, issuer.publicKey);
      }),
    );

    const issuerKnown =
      entries.length > 0 && resolved.every((issuer) => issuer !== undefined);

    const signatureVerified =
      entries.length > 0 && entryVerified.every((verified) => verified);

    const notExpired = now.getTime() < Date.parse(payload.expiresAt);

    const validityWithinLimit =
      request.maxValiditySeconds === undefined ||
      Date.parse(payload.expiresAt) - Date.parse(payload.issuedAt) <=
        request.maxValiditySeconds * 1000;

    const notRevoked =
      issuerKnown && resolved.every((issuer) => issuer?.revoked === false);

    const capabilityMatches = payload.capability === request.action;

    const capabilityGranted =
      issuerKnown &&
      resolved.every((issuer) => issuer?.capabilities.includes(request.action));

    const resourceMatches = payload.resourceId === request.resourceId;

    const requestMatches =
      payload.requestDigest ===
      (await approvalRequestDigest(this.options.crypto, request.requestFacts));

    const scopeSatisfied =
      (request.scopeField === undefined ||
        payload.scope.field === request.scopeField) &&
      evaluateApprovalScope(request.requestedValue, payload.scope);

    const keyWindowsValid =
      this.options.keyValidity === undefined
        ? true
        : this.options.keyValidity.refusalForSignatures(
            entries,
            Date.parse(payload.issuedAt),
          ) === null;

    const priorChecksPassed =
      issuerKnown &&
      signatureVerified &&
      notExpired &&
      validityWithinLimit &&
      notRevoked &&
      capabilityMatches &&
      capabilityGranted &&
      resourceMatches &&
      requestMatches &&
      scopeSatisfied &&
      keyWindowsValid;

    // Nonce last, as in version 2: an approval rejected on any other ground never burns its single use.
    const consumeNonce = request.consumeNonce !== false;

    const nonceUnseen = !priorChecksPassed
      ? false
      : consumeNonce
        ? await this.options.nonceStore.checkAndRecord(
            payload.nonce,
            payload.expiresAt,
          )
        : request.checkNonce === true
          ? !(await this.options.nonceStore.isConsumed(payload.nonce))
          : true;

    return {
      valid: priorChecksPassed && nonceUnseen,
      checks: {
        versionSupported: true,
        issuerKnown,
        signatureVerified,
        notExpired,
        ...(request.maxValiditySeconds !== undefined
          ? { validityWithinLimit }
          : {}),
        notRevoked,
        capabilityMatches,
        capabilityGranted,
        resourceMatches,
        requestMatches,
        scopeSatisfied,
        nonceUnseen,
        keyWindowsValid,
      },
    };
  }
}
