import { ExecutionMode, type Execution } from "@parmana/shared";

import { releaseRefusalOf } from "@parmana/shared";

import type { ExecutionSystem } from "@parmana/execution-system";

import { RuntimeContext } from "../context/RuntimeContext.js";
import type { RuntimeComponent } from "../RuntimeComponent.js";

import { ExecutionService } from "../services/execution-service.js";

import { ExecutionRequestBuilder } from "../ExecutionRequestBuilder.js";
import { ExecutionEvidenceBuilder } from "../ExecutionEvidenceBuilder.js";

/**
 * Execution Component.
 *
 * Runtime stage responsible for executing an
 * approved BusinessTransaction.
 *
 * Responsibilities:
 * - Create the Execution artifact.
 * - Build the ExecutionRequest.
 * - Invoke the Execution System.
 * - Build immutable ExecutionEvidence.
 * - Attach ExecutionEvidence.
 * - Complete the Execution, or mark it failed when it is known
 *   that the connector did not run.
 *
 * An error from the Execution System is not treated as failure unless it is
 * a refusal recorded before the connector ran (see releaseRefusalOf). Any
 * other error may come after the connector acted, so the Execution stays
 * EXECUTING for reconciliation. It is never retried here.
 */
export class ExecutionComponent implements RuntimeComponent {
  constructor(
    private readonly executionService: ExecutionService,
    private readonly requestBuilder: ExecutionRequestBuilder,
    private readonly executionSystem: ExecutionSystem,
    private readonly evidenceBuilder: ExecutionEvidenceBuilder,
  ) {
    Object.freeze(this);
  }

  /**
   * Executes an approved BusinessTransaction.
   */
  public async execute(context: RuntimeContext): Promise<RuntimeContext> {
    if (!context.decision) {
      throw new Error("Decision must exist before Execution.");
    }

    if (!context.authorization) {
      throw new Error(
        "Signed Execution Authorization must exist before Execution.",
      );
    }

    //
    // Create the initial Execution artifact.
    //
    let execution = await this.executionService.create(
      context.transaction.businessTransactionId,
      context.decision,
      ExecutionMode.SYNC,
      {
        authorizationId: context.authorization.payload.authorizationId,
      },
    );

    //
    // Build the approved execution request. Nothing has been sent yet, so a
    // failure here is a failure of this execution.
    //
    let request;

    try {
      request = this.requestBuilder.build(
        context.transaction,
        context.authorization,
      );
    } catch (error) {
      await this.recordFailure(context, execution);

      throw error;
    }

    //
    // Forward the approved request to the configured Execution System.
    // Only a refusal recorded before the connector ran may mark the
    // execution failed. Any other error leaves it EXECUTING, because the
    // connector may already have acted.
    //
    let response;

    try {
      response = await this.executionSystem.execute(request);
    } catch (error) {
      if (releaseRefusalOf(error) !== undefined) {
        await this.recordFailure(context, execution);
      } else {
        await this.recordUnknownOutcome(context, execution, request);
      }

      throw error;
    }

    //
    // The connector ran. From here on, an error leaves the execution
    // EXECUTING, so that reconciliation can read the outcome. It is never
    // recorded as failed.
    //
    const evidence = this.evidenceBuilder.build(response);

    execution = await this.executionService.attachEvidence(execution, evidence);

    execution = await this.executionService.complete(execution);

    return {
      ...context,
      execution,
    };
  }

  /**
   * D45 step 4: records that the outcome is unknown. The connector may have
   * acted, so the execution stays PROCESSING. The evidence says the outcome is
   * unknown, and reconciliation replaces it with the final evidence later.
   *
   * Best effort. If recording fails, the caller still gets the original error,
   * and the execution stays PROCESSING with no evidence, as before this change.
   */
  private async recordUnknownOutcome(
    context: RuntimeContext,
    execution: Execution,
    request: {
      readonly action: string;
      readonly target: string;
      readonly parameters: Record<string, unknown>;
    },
  ): Promise<void> {
    try {
      await this.executionService.attachEvidence(execution, {
        businessTransactionId: context.transaction.businessTransactionId,
        action: request.action,
        target: request.target,
        parameters: request.parameters,
        success: false,
        outcome: "unknown",
        executedAt: new Date(),
      });
    } catch (recordError) {
      console.error({
        event: "execution_unknown_outcome_not_recorded",
        businessTransactionId: context.transaction.businessTransactionId,
        executionId: execution.executionId,
        error:
          recordError instanceof Error
            ? recordError.message
            : String(recordError),
      });
    }
  }

  /**
   * Marks the execution failed. If recording the failure throws, the caller
   * still gets the original error, the one that refused the release. The
   * recording failure is logged, not thrown in its place.
   */
  private async recordFailure(
    context: RuntimeContext,
    execution: Execution,
  ): Promise<void> {
    try {
      await this.executionService.fail(execution);
    } catch (recordError) {
      console.error({
        event: "execution_failure_not_recorded",
        businessTransactionId: context.transaction.businessTransactionId,
        executionId: execution.executionId,
        error:
          recordError instanceof Error
            ? recordError.message
            : String(recordError),
      });
    }
  }
}
