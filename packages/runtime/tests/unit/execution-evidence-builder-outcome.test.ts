import { describe, expect, it } from "vitest";

import { ExecutionEvidenceBuilder } from "../../src/ExecutionEvidenceBuilder.js";

// D45 step 3: every new evidence record states its outcome explicitly. A completed
// response is success or failed. The boolean success is unchanged.

function result(success: boolean) {
  return {
    businessTransactionId: "btx-1",
    action: "release-goods",
    target: "invoices/INV-1",
    parameters: { amount: 100 },
    success,
    executedAt: new Date("2026-10-11T12:00:00.000Z"),
  } as never;
}

describe("ExecutionEvidenceBuilder states the outcome (D45 step 3)", () => {
  it("a successful response is recorded as success, with success true", () => {
    const evidence = new ExecutionEvidenceBuilder().build(result(true));

    expect(evidence.outcome).toBe("success");
    expect(evidence.success).toBe(true);
  });

  it("a failed response is recorded as failed, with success false", () => {
    const evidence = new ExecutionEvidenceBuilder().build(result(false));

    expect(evidence.outcome).toBe("failed");
    expect(evidence.success).toBe(false);
  });
});
