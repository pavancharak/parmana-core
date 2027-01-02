import { describe, expect, it, vi } from "vitest";

import { ExecutionStatus } from "@parmana/shared";

import { ExecutionEvidenceBuilder } from "../../src/ExecutionEvidenceBuilder.js";
import { ExecutionOutcomeSettler } from "../../src/ExecutionOutcomeSettler.js";

// D45 step 4, option A: an execution whose connector may have acted stays
// PROCESSING with evidence whose outcome is "unknown". Reconciliation replaces
// that evidence with the final outcome.

const UNKNOWN = {
  businessTransactionId: "btx-1",
  action: "release-goods",
  target: "invoices/INV-1",
  parameters: {},
  success: false,
  outcome: "unknown",
  executedAt: new Date("2027-01-02T10:59:00Z"),
} as never;

const RESULT = {
  businessTransactionId: "btx-1",
  action: "release-goods",
  target: "invoices/INV-1",
  parameters: {},
  success: true,
  executedAt: new Date("2027-01-02T11:01:00Z"),
} as never;

function setup(evidence: unknown) {
  const execution = {
    executionId: "exe-1",
    businessTransactionId: "btx-1",
    status: ExecutionStatus.PROCESSING,
    ...(evidence !== undefined ? { evidence } : {}),
  } as never;
  const trustRecords = {
    findByTransactionId: vi.fn(async () => ({ executions: [execution] })),
  } as never;
  const executions = {
    attachEvidence: vi.fn(async (e: object, ev: object) => ({
      ...e,
      evidence: ev,
    })),
    complete: vi.fn(async (e: object) => e),
    fail: vi.fn(async (e: object) => e),
  };
  const settler = new ExecutionOutcomeSettler(
    trustRecords,
    executions as never,
    new ExecutionEvidenceBuilder(),
  );
  return { settler, executions };
}

describe("ExecutionOutcomeSettler replaces unknown evidence (D45 step 4, option A)", () => {
  it("replaces unknown evidence with the evidence of a completed result, then completes", async () => {
    const { settler, executions } = setup(UNKNOWN);

    await settler.settle("btx-1", { status: "completed", result: RESULT });

    expect(executions.attachEvidence).toHaveBeenCalledTimes(1);
    const evidence = executions.attachEvidence.mock.calls[0]?.[1] as {
      outcome?: string;
    };
    expect(evidence.outcome).toBe("success");
    expect(executions.complete).toHaveBeenCalledTimes(1);
  });

  it("replaces unknown evidence with failed evidence when the outcome failed, then fails", async () => {
    const { settler, executions } = setup(UNKNOWN);

    await settler.settle("btx-1", {
      status: "failed",
      reason: "provider confirmed not sent",
    });

    expect(executions.attachEvidence).toHaveBeenCalledTimes(1);
    const evidence = executions.attachEvidence.mock.calls[0]?.[1] as {
      outcome?: string;
      action?: string;
    };
    expect(evidence.outcome).toBe("failed");
    expect(evidence.action).toBe("release-goods");
    expect(executions.fail).toHaveBeenCalledTimes(1);
  });

  it("never replaces evidence whose outcome is already final, so a retry is safe", async () => {
    const { settler, executions } = setup({
      ...UNKNOWN,
      outcome: "success",
      success: true,
    });

    await settler.settle("btx-1", { status: "completed", result: RESULT });

    expect(executions.attachEvidence).not.toHaveBeenCalled();
    expect(executions.complete).toHaveBeenCalledTimes(1);
  });
});
