import {
  BusinessTransaction,
  Decision,
  Execution,
  ExecutionEvidence,
  ExecutionTrustRecord,
  Receipt,
  AnySignedApproval,
  AnySignedExecutionAuthorization,
  Verification,
} from "@parmana/shared";

/**
 * Canonical Runtime Context.
 *
 * RuntimeContext is the immutable state passed
 * between Runtime Components.
 *
 * Runtime components append immutable execution
 * artifacts without modifying the original
 * BusinessTransaction.
 */
export interface RuntimeContext {
  /**
   * Canonical immutable Business Transaction.
   */
  readonly transaction: BusinessTransaction;

  /**
   * Decision produced by deterministic
   * Policy evaluation.
   */
  readonly decision: Decision;

  /**
   * Signed Execution Authorization proving Parmana
   * authorized this execution. Present only after
   * ExecutionGate has approved the Decision.
   */
  readonly authorization?: AnySignedExecutionAuthorization;

  /**
   * The signed approvals the action relied on (D39). Carried into the trust record.
   */
  readonly approvals?: readonly AnySignedApproval[];

  /**
   * Execution artifact.
   */
  readonly execution?: Execution;

  /**
   * Evidence captured during execution.
   */
  readonly evidence?: readonly ExecutionEvidence[];

  /**
   * Verification artifact.
   */
  readonly verification?: Verification;

  /**
   * Cryptographic receipt.
   */
  readonly receipt?: Receipt;

  /**
   * Final aggregate produced by the pipeline.
   */
  readonly trustRecord?: ExecutionTrustRecord;
}
