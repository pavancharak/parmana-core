import type { SignatureEntry } from "./signature-entry.js";
import type { JsonValue } from "../types/Json.js";

/**
 * Execution Authorization
 *
 * Proof that Parmana authorized a specific
 * execution request.
 *
 * Enterprise systems should execute only
 * requests carrying a valid, verified
 * SignedExecutionAuthorization.
 *
 * All timestamps are ISO-8601 UTC strings so the
 * artifact serializes identically before signing
 * (Parmana side) and after JSON transport
 * (receiving side). Never use Date objects here.
 */

/**
 * The signed payload.
 *
 * Every field participates in the signature.
 */
export interface ExecutionAuthorizationPayload {
  /**
   * Payload format version.
   *
   * Verifiers MUST reject any value other than 1
   * (including a missing field) before attempting
   * signature verification. There are no external
   * consumers of the prior unversioned format, so
   * this is a breaking change made once, not a
   * migrated one — see docs/internal/CLAIMS.md.
   */
  readonly version: 1;

  /**
   * Unique authorization identifier.
   */
  readonly authorizationId: string;

  /**
   * Single-use nonce.
   *
   * Receiving systems MUST reject an
   * authorization whose nonce has been
   * seen before.
   */
  readonly nonce: string;

  /**
   * Approved Decision.
   */
  readonly decisionId: string;

  /**
   * Outcome of the decision this authorization was issued for. Signed
   * with the rest of the payload. ExecutionGateway releases only
   * "APPROVED"; it refuses an authorization with any other value or
   * with none, so a signature alone never releases an action.
   */
  readonly decisionOutcome?: "APPROVED";

  /**
   * Business Transaction.
   */
  readonly businessTransactionId: string;

  /**
   * Policy that produced the decision.
   */
  readonly policyName: string;

  /**
   * Policy version that produced the decision.
   */
  readonly policyVersion: string;

  /**
   * ISO-8601 UTC time the authorization
   * was issued.
   */
  readonly authorizedAt: string;

  /**
   * ISO-8601 UTC expiry. REQUIRED.
   *
   * Receiving systems MUST reject an
   * authorization past this time.
   */
  readonly expiresAt: string;

  /**
   * Canonical content hash of the ExecutableContent
   * (businessTransactionId, action, target,
   * parameters) approved for execution.
   *
   * Computed identically by the signing side (from
   * the runtime's in-memory transaction) and the
   * verifying side (from the JSON-parsed request) via
   * the same ExecutableContentHasher, so a receiving
   * gateway can recompute this hash from the exact
   * content it is about to forward and reject any
   * mismatch — closing the gap where a valid envelope
   * could accompany a modified payload carrying the
   * same businessTransactionId.
   */
  readonly businessTransactionHash: string;

  /**
   * Canonical content hash (G-24) of the exact Policy document that
   * produced this authorization's Decision -- proves which policy
   * *content*, not merely which version string, was in force. Policy
   * governance (see PendingPolicyChange) permits in-place content
   * edits to an existing version string, so a version-string
   * comparison alone cannot detect every real policy change; a
   * receiving gateway with access to the current policy content can
   * recompute this hash and reject execution if the policy has
   * changed since authorization.
   *
   * Optional so every pre-existing construction site and already-
   * issued authorization (signed before this field existed) keeps
   * compiling and verifying unchanged -- an absent value means "not
   * covered by the policy-freshness check," not "policy is stale."
   */
  readonly policyContentHash?: string;

  /**
   * Canonical content hash of the runtime PolicySignals evaluated to
   * produce this authorization's Decision -- proves what real-world
   * conditions (vendor status, risk exposure, market state, etc.)
   * justified the decision, distinct from businessTransactionHash
   * (which covers only action/target/parameters) and policyContentHash
   * (which covers only the policy rules). A receiving gateway with
   * access to the exact signals this authorization was signed under,
   * and a capability-scoped SignalStateVerifier, can recompute this
   * hash and independently re-derive current signal state, rejecting
   * execution if either has drifted since authorization.
   *
   * Optional so every pre-existing construction site and already-
   * issued authorization (signed before this field existed) keeps
   * compiling and verifying unchanged -- an absent value means "not
   * covered by the signal-freshness check," not "signals are stale."
   */
  readonly signalsHash?: string;

  /**
   * The authenticated caller (the same identity already threaded into
   * BusinessTransaction.metadata.submittedBy) that this authorization
   * was issued for, when caller-auth was enabled for the request.
   *
   * Optional for the same reason policyContentHash/signalsHash are:
   * every pre-existing construction site and already-issued
   * authorization keeps compiling and verifying unchanged. Absent
   * means "issued with caller-auth disabled or no caller identified,"
   * not "no caller exists."
   */
  readonly submittedBy?: string;

  /**
   * The capability (Business Transaction intent.action) that
   * isCapabilityAllowed() confirmed this caller was permitted to
   * invoke, at the moment it confirmed it -- i.e. what the API-edge
   * caller-to-capability check actually cleared, carried forward as a
   * signed fact rather than discarded once the request passes.
   *
   * A receiving system with access to this authorization can confirm
   * this equals the executed content's own action, catching any
   * divergence between what a caller was cleared to invoke and what
   * is actually presented for execution, without needing its own
   * access to the live caller/capability configuration.
   *
   * Optional for the same reason submittedBy is: absent means "no
   * caller-capability check ran for this authorization" (caller-auth
   * disabled), not "any capability is granted."
   */
  readonly grantedCapability?: string;

  /**
   * The business facts this authorization rests on (RFC-0023 phase 4):
   * each Trusted Signal the decision established, with the value its
   * source gave and until when it holds. Present only when the policy
   * sourced facts. Signed, so a gateway can refuse to release once any
   * is past its validUntil, and an endpoint can execute only if each
   * still holds in its own records.
   */
  readonly businessConditions?: readonly AuthorizationBusinessCondition[];

  /**
   * The authority grant this authorization rests on (RFC-0023 phase 3),
   * when the policy required one. Signed, so a gateway can refuse to
   * release once the grant has expired or been revoked.
   */
  readonly authorityGrant?: AuthorizationGrantBound;

  /**
   * The caller's commitment to the context its proposal rests on (the Intent's
   * contextDigest), signed as given. Parmana does not check the context, only
   * that the digest was committed before the decision. Present only when the
   * Intent carried one.
   */
  readonly contextDigest?: string;
}

/**
 * One Trusted Signal, as the authorization carries it.
 */
export interface AuthorizationBusinessCondition {
  readonly signalId: string;
  readonly signalKey: string;
  readonly source: string;
  readonly claim: string;
  readonly subject: string;
  readonly value: JsonValue;
  /** ISO-8601 UTC. After this, the fact may no longer hold. */
  readonly validUntil: string;
  /**
   * The source's own signed answer for this fact (D40), as received and
   * verified: the answer message and its signature entries, each under the
   * source's registered key. Present only for a source registered with a key.
   * Signed as part of the authorization, so it is covered by Parmana's
   * signature too.
   */
  readonly sourceAnswer?: SignedSourceAnswerRecord;
}

/**
 * A business source's signed answer, as carried on an authorization (D40).
 * The answer is the canonical object the source signed; each signature entry
 * names its own algorithm and registered key id.
 */
export interface SignedSourceAnswerRecord {
  readonly answer: Readonly<Record<string, JsonValue>>;
  readonly signatures: readonly SignatureEntry[];
}

/**
 * The grant an authorization rests on, as the authorization carries it.
 */
export interface AuthorizationGrantBound {
  readonly grantId: string;
  /** ISO-8601 UTC. After this, the grant no longer holds. */
  readonly validUntil: string;
  /**
   * The grant version the decision rested on (D46). Signed when present.
   * Absent on authorizations made before versions existed: canonical
   * serialization drops absent keys, so their signed bytes do not change.
   */
  readonly grantVersion?: number;
}

/**
 * The complete envelope crossing the
 * execution boundary.
 */
export interface SignedExecutionAuthorization {
  /**
   * The signed payload.
   */
  readonly payload: ExecutionAuthorizationPayload;

  /**
   * Signature over the canonical
   * serialization of the payload.
   */
  readonly signature: string;

  /**
   * Identifier of the signing key, so the
   * verifier can select the correct
   * public key.
   */
  readonly keyId: string;

  /**
   * Signature algorithm identifier.
   */
  readonly algorithm: string;
}

/**
 * Payload of a version-2 authorization (D29). Identical to version 1 except that
 * the signatures live in the envelope's `signatures` array rather than in
 * `signature`, `keyId` and `algorithm`.
 */
export interface ExecutionAuthorizationPayloadV2 extends Omit<
  ExecutionAuthorizationPayload,
  "version"
> {
  /**
   * Payload format version 2. Verifiers MUST reject any other value before
   * attempting signature verification.
   */
  readonly version: 2;
}

/**
 * A version-2 signed authorization (D29). Every entry in `signatures` must
 * verify, each under the algorithm its key was registered for in the D30
 * trust file.
 *
 * Added beside SignedExecutionAuthorization, which is unchanged. Nothing signs
 * this type yet.
 */
export interface SignedExecutionAuthorizationV2 {
  readonly payload: ExecutionAuthorizationPayloadV2;

  readonly signatures: readonly SignatureEntry[];
}

/**
 * Either envelope version. Consumers narrow on `payload.version` before reading
 * the fields that differ between them.
 */
export type AnySignedExecutionAuthorization =
  SignedExecutionAuthorization | SignedExecutionAuthorizationV2;

/** True for a version-1 authorization. Narrows AnySignedExecutionAuthorization. */
export function isVersion1Authorization(
  authorization: AnySignedExecutionAuthorization,
): authorization is SignedExecutionAuthorization {
  return authorization.payload.version === 1;
}

/** True for a version-2 authorization. Narrows AnySignedExecutionAuthorization. */
export function isVersion2Authorization(
  authorization: AnySignedExecutionAuthorization,
): authorization is SignedExecutionAuthorizationV2 {
  return authorization.payload.version === 2;
}
