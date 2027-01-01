import { describe, expect, it } from "vitest";

import {
  ExecutionStatus,
  type Execution,
  type ExecutionTrustRecord,
} from "@parmana/shared";

import { MemoryExecutionTrustRecordRepository } from "../../src/memory/MemoryExecutionTrustRecordRepository.js";

// D45 step 2: the spend sum counts an execution only when its outcome is success.
// A record made before D45 has only the boolean success, which still counts when
// true. An explicit outcome wins over the boolean.

const AT = new Date("2026-10-11T12:00:00.000Z");
const SINCE = new Date("2026-10-01T00:00:00.000Z");
const UNTIL = new Date("2026-11-01T00:00:00.000Z");

function execution(id: string, evidence: Record<string, unknown>): Execution {
  return {
    executionId: id,
    status: ExecutionStatus.COMPLETED,
    evidence: {
      businessTransactionId: "btx-1",
      action: "release-goods",
      target: `invoices/${id}`,
      parameters: { amount: 100 },
      executedAt: AT,
      ...evidence,
    },
  } as unknown as Execution;
}

async function sumFor(executions: Execution[]): Promise<number> {
  const repository = new MemoryExecutionTrustRecordRepository();
  await repository.create({
    businessTransactionId: "btx-1",
    executions,
  } as unknown as ExecutionTrustRecord);

  return repository.sumSuccessfulExecutionAmounts(
    "release-goods",
    "amount",
    SINCE,
    UNTIL,
  );
}

describe("spend sum reads the evidence outcome (D45 step 2)", () => {
  it("counts a pre-D45 record with success: true", async () => {
    expect(await sumFor([execution("e1", { success: true })])).toBe(100);
  });

  it("does not count a pre-D45 record with success: false", async () => {
    expect(await sumFor([execution("e1", { success: false })])).toBe(0);
  });

  it("counts an explicit success outcome", async () => {
    expect(
      await sumFor([execution("e1", { success: true, outcome: "success" })]),
    ).toBe(100);
  });

  it("does not count an unknown outcome, even when success is false", async () => {
    expect(
      await sumFor([execution("e1", { success: false, outcome: "unknown" })]),
    ).toBe(0);
  });

  it("an explicit outcome wins over a disagreeing boolean", async () => {
    expect(
      await sumFor([execution("e1", { success: true, outcome: "failed" })]),
    ).toBe(0);
  });
});
