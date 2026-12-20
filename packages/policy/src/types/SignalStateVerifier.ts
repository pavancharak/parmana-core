import type { Policy } from "./Policy.js";
import type { PolicySignals } from "./PolicySignals.js";
import type { AnySignedApproval } from "@parmana/shared";

/**
 * The subset of a Business Transaction's Intent a SignalStateVerifier
 * needs to decide whether, and how, to independently verify the
 * declared signals for this specific action.
 */
export interface SignalStateVerificationRequest {
  readonly action: string;
  readonly businessTransactionId: string;
  readonly intentParameters?: Readonly<Record<string, unknown>>;

  /**
   * The Intent's target, such as "acme/api#42" for a pull request.
   */
  readonly intentTarget?: string;

  /**
   * Where the check runs. "authorize" (the default when absent) is
   * RuntimeEngine, before an authorization is signed. "release" is the
   * Execution Gateway checking the same signals again just before it
   * releases the request (G-31).
   *
   * A verifier that consumes something single use, such as an Approval
   * Artifact's nonce, must consume it only at "authorize". At "release"
   * the same artifact was already consumed for this transaction, and the
   * signed execution authorization, itself single use and bound to these
   * signals by signalsHash, prevents it being used for another one.
   */
  readonly stage?: "authorize" | "release";

  /**
   * The policy these signals are evaluated under. RuntimeEngine passes
   * the policy it evaluated. The Execution Gateway passes the policy it
   * loaded and confirmed has the content hash signed into the
   * authorization, so both checks read the same declarations (for
   * example approvalSignals). Absent only where the gateway runs
   * without a policy repository, which production does not allow.
   */
  readonly policy?: Policy;
  /**
   * Receives each approval a verifier accepts at this check, so the caller can record who approved. Additive and
   * optional: a verifier that does not use it is unaffected. Only approvals that verified and were consumed are added.
   */
  readonly usedApprovals?: UsedApprovalCollector;
  /**
   * When true, approvals are verified but their nonces are not consumed here. The caller consumes them
   * itself, in the same transaction that writes the decision (G-143, O1). Used by inbound checks only.
   * The database uniqueness of the nonce is then the guard against a second use.
   */
  readonly deferApprovalConsumption?: boolean;
  /**
   * When true, an approval whose nonce is already consumed fails this decision. The nonce is not recorded here; the
   * caller records it with its APPROVED status write (decision D24). Used by the execute path.
   */
  readonly checkApprovalNonce?: boolean;
}

/** An approval a verifier accepted: who approved, with which key, and when. */
export interface UsedApproval {
  readonly signalKey: string;
  /** The signed artifact that verified, kept so the trust record can carry it (D39). */
  readonly artifact: AnySignedApproval;
  readonly approvalId: string;
  readonly approverId: string;
  readonly keyId: string;
  readonly issuedAt: string;
  /** The approval's single-use nonce, and when it expires. The caller consumes them when it records the decision. */
  readonly nonce: string;
  readonly expiresAt: string;
}

/** Collects the approvals a verifier accepted during one check. */
export interface UsedApprovalCollector {
  add(approval: UsedApproval): void;
}

/**
 * One signal whose caller-declared value did not match the value
 * independently verified against real, external state.
 */
export interface SignalStateViolation {
  readonly signalKey: string;
  readonly declaredValue: unknown;
  readonly actualValue: unknown;
  /**
   * Why the verified state differs, when the verifier knows it. Shown to the caller in place of the declared and
   * actual values, which say nothing about a refused approval (for example, "the approval has already been used").
   */
  readonly reason?: string;
}

/**
 * Signal/State Verifier port (RFC-0022, G-24 residual closure).
 *
 * SignalIntentBinder proves a policy's signals describe the same
 * action as Intent; it never proves those signals are *true*. This
 * port is the deliberately separate, additive check for that: given
 * an action and the signals a policy is about to evaluate, an
 * implementation may independently re-derive the relevant facts from
 * a real external source (e.g. a live payment provider) and report
 * any mismatch as a violation.
 *
 * Optional and capability-scoped by design: an implementation that
 * does not know how to verify a given action returns an empty array,
 * the same "nothing to check" shape SignalIntentBinder uses when a
 * policy declares no boundSignals. RuntimeEngine treats any violation
 * as an ordinary policy REJECT -- no authorization is ever generated
 * for a request whose declared signals do not match verified reality.
 */
export interface SignalStateVerifier {
  findViolations(
    request: SignalStateVerificationRequest,
    signals: PolicySignals,
  ): Promise<readonly SignalStateViolation[]>;
}
