import { describe, expect, it } from "vitest";

import { ExecutionStatus } from "@parmana/shared";

import { ExecutionEvidenceBuilder } from "../../src/ExecutionEvidenceBuilder.js";
import { ExecutionOutcomeSettler } from "../../src/ExecutionOutcomeSettler.js";

// D45 step 4: the settler applies a reconciled outcome to the execution it
// belongs to. These tests use fakes for the trust record and execution service,
// so they check the control flow: which calls are made, in which order, and
// that a retry does not repeat them.

const RESULT = {
  businessTransactionId: "btx-1",
  action: "release-goods",
  target: "invoices/INV-1",
  parameters: {},
  success: true,
  executedAt: new Date("2027-01-02T10:59:00Z"),
} as never;

function execution(status: ExecutionStatus, withEvidence = false) {
  return {
    executionId: "exe-1",
    businessTransactionId: "btx-1",
    status,
    ...(withEvidence ? { evidence: { outcome: "success" } } : {}),
  } as never;
}

function fakes(record: { executions: unknown[] } | null) {
  const calls: string[] = [];
  const trustRecords = {
    async findByTransactionId() {
      return record;
    },
  } as never;

  let current = record?.executions[0];
  const executions = {
    async attachEvidence(e: { evidence?: unknown }) {
      calls.push("attachEvidence");
      return { ...e, evidence: { outcome: "success" } };
    },
    async complete(e: unknown) {
      calls.push("complete");
      current = e;
      return e;
    },
    async fail(e: unknown) {
      calls.push("fail");
      return e;
    },
  } as never;

  return {
    calls,
    trustRecords,
    executions,
    evidence: new ExecutionEvidenceBuilder(),
  };
}

describe("ExecutionOutcomeSettler (D45 step 4)", () => {
  it("attaches evidence built from a completed result, then completes the execution", async () => {
    const f = fakes({ executions: [execution(ExecutionStatus.PROCESSING)] });
    const settler = new ExecutionOutcomeSettler(
      f.trustRecords,
      f.executions,
      f.evidence,
    );

    const outcome = await settler.settle("btx-1", {
      status: "completed",
      result: RESULT,
    });

    expect(outcome).toBe("settled");
    expect(f.calls).toEqual(["attachEvidence", "complete"]);
  });

  it("fails the execution without attaching evidence when the outcome failed", async () => {
    const f = fakes({ executions: [execution(ExecutionStatus.PROCESSING)] });
    const settler = new ExecutionOutcomeSettler(
      f.trustRecords,
      f.executions,
      f.evidence,
    );

    await settler.settle("btx-1", {
      status: "failed",
      reason: "provider confirmed not sent",
    });

    expect(f.calls).toEqual(["fail"]);
  });

  it("does not attach evidence again when it is already present, so a retry is safe", async () => {
    const f = fakes({
      executions: [execution(ExecutionStatus.PROCESSING, true)],
    });
    const settler = new ExecutionOutcomeSettler(
      f.trustRecords,
      f.executions,
      f.evidence,
    );

    await settler.settle("btx-1", { status: "completed", result: RESULT });

    expect(f.calls).toEqual(["complete"]);
  });

  it("does nothing when no execution is still processing", async () => {
    const f = fakes({
      executions: [execution(ExecutionStatus.COMPLETED, true)],
    });
    const settler = new ExecutionOutcomeSettler(
      f.trustRecords,
      f.executions,
      f.evidence,
    );

    const outcome = await settler.settle("btx-1", {
      status: "completed",
      result: RESULT,
    });

    expect(outcome).toBe("already_settled");
    expect(f.calls).toEqual([]);
  });

  it("throws when the transaction has no trust record", async () => {
    const f = fakes(null);
    const settler = new ExecutionOutcomeSettler(
      f.trustRecords,
      f.executions,
      f.evidence,
    );

    await expect(
      settler.settle("btx-missing", { status: "failed", reason: "x" }),
    ).rejects.toThrow("No execution trust record");
  });
});
