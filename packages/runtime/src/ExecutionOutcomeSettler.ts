import {
  type ExecutionTrustRecordRepository,
  type StuckOutcomeSettlement,
  ExecutionStatus,
} from "@parmana/shared";

import { ExecutionEvidenceBuilder } from "./ExecutionEvidenceBuilder.js";
import { ExecutionService } from "./services/execution-service.js";

/**
 * Applies an outcome the reconciler settled to the execution it belongs to
 * (D45 step 4). A stuck execution stays PROCESSING with no evidence until this
 * runs. A completed outcome attaches evidence built from the connector's
 * result, then completes the execution. A failed outcome fails the execution
 * without evidence: nothing was done, so there is nothing to record.
 *
 * Idempotent. If no PROCESSING execution remains for the transaction, the
 * outcome has already been applied and nothing changes. If evidence is already
 * attached, it is not attached again. So the reconciler can retry safely when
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

    if (settlement.status === "failed") {
      await this.executions.fail(open);
      return "settled";
    }

    const withEvidence =
      open.evidence === undefined
        ? await this.executions.attachEvidence(
            open,
            this.evidence.build(settlement.result),
          )
        : open;

    await this.executions.complete(withEvidence);

    return "settled";
  }
}
