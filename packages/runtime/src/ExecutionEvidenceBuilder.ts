import { ExecutionEvidence, ExecutionResult } from "@parmana/shared";

/**
 * Builds canonical ExecutionEvidence from an
 * Enterprise ExecutionResult.
 */
export class ExecutionEvidenceBuilder {
  public build(result: ExecutionResult): ExecutionEvidence {
    return {
      businessTransactionId: result.businessTransactionId,

      action: result.action,

      target: result.target,

      parameters: result.parameters,

      success: result.success,

      // D45 step 3: every new record states its outcome explicitly. A completed response
      // is success or failed; unknown is recorded by reconciliation, not here (see the
      // note on ExecutionComponent: an execution that may have acted is left EXECUTING).
      outcome: result.success ? "success" : "failed",

      executedAt: result.executedAt,

      ...(result.metadata && {
        attributes: result.metadata,
      }),

      ...(result.correspondence && {
        correspondence: result.correspondence,
      }),
    };
  }
}
