import {
  type ExecutionTrustRecordRepository,
  type StuckOutcomeSettlement,
  ExecutionStatus,
} from "@parmana/shared";

import { ExecutionEvidenceBuilder } from "./ExecutionEvidenceBuilder.js";
import { ExecutionService } from "./services/execution-service.js";

/**
 * Applies an outcome the reconciler settled to the execution it belongs to
 * (D45 step 4). A stuck execution stays PROCESSING, with evidence whose outcome
 * is "unknown" (or no evidence, for executions written before that change).
 *
 * - A completed outcome replaces the unknown evidence with evidence built from
 *   the connector's result, then completes the execution.
 * - A failed outcome replaces the unknown evidence with evidence whose outcome
 *   is "failed", then fails the execution. With no unknown evidence to replace,
 *   it fails the execution only.
 *
 * Idempotent. If no PROCESSING execution remains for the transaction, the
 * outcome has already been applied and nothing changes. Evidence whose outcome
 * is already final is never replaced, so the reconciler can retry safely when
 * the outcome store write fails after this has run.
 */
export class ExecutionOutcomeSettler {
  constructor(
    private readonly trustRecords: ExecutionTrustRecordRepository,
    private readonly executions: ExecutionService,
    private readonly evidence: ExecutionEvidenceBuilder,
  ) {
    Object.freeze(this);
  }

  async settle(
    businessTransactionId: string,
    settlement: StuckOutcomeSettlement,
  ): Promise<"settled" | "already_settled"> {
    const record = await this.trustRecords.findByTransactionId(
      businessTransactionId,
    );

    if (record === null) {
      throw new Error(
        `No execution trust record exists for transaction ${businessTransactionId}.`,
      );
    }

    const open = [...record.executions]
      .reverse()
      .find((execution) => execution.status === ExecutionStatus.PROCESSING);

    if (open === undefined) {
      return "already_settled";
    }

    const unknown =
      open.evidence === undefined || open.evidence.outcome === "unknown";

    if (settlement.status === "failed") {
      const withEvidence =
        unknown && open.evidence !== undefined
          ? await this.executions.attachEvidence(open, {
              ...open.evidence,
              outcome: "failed",
            })
          : open;

      await this.executions.fail(withEvidence);
      return "settled";
    }

    const withEvidence = unknown
      ? await this.executions.attachEvidence(
          open,
          this.evidence.build(settlement.result),
        )
      : open;

    await this.executions.complete(withEvidence);

    return "settled";
  }
}
