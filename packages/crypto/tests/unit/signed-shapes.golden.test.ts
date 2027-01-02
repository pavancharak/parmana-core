import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CanonicalSerializer } from "../../src/CanonicalSerializer.js";

// Golden tests for signed shapes that are not pinned elsewhere. Each hash was
// recorded from the code as it stands. If one fails, a signed shape changed: that
// is either a mistake to revert, or a deliberate change that needs its own
// decision record, owner review where the frozen core is involved (D8), and a new
// golden value updated in the same pull request.

function sha256Hex(value: unknown): string {
  return createHash("sha256")
    .update(new CanonicalSerializer().serialize(value))
    .digest("hex");
}

const EVIDENCE_GOLDEN =
  "22b50bb88ba06828ccac69ce52b4692252ffb67f7ad07b96764d4c3cfa465d24";
const GRANT_REFERENCE_GOLDEN =
  "770fab9fbe008592e0a369e2f781583f4b5566b47142e80287e551145199ec3e";

const evidence = {
  businessTransactionId: "btx-golden-1",
  action: "release-goods",
  target: "invoices/INV-1",
  parameters: { amount: 50000, currency: "INR" },
  success: true,
  executedAt: new Date("2026-10-11T12:00:00.000Z"),
};

// D45 step 4, option A: evidence for an execution whose outcome is not known.
const UNKNOWN_EVIDENCE_GOLDEN =
  "d6a24232fe32bab89daca3e530d77edd27329ab00df005f1063219db4c22a0da";
const unknownEvidence = {
  businessTransactionId: "btx-golden-1",
  action: "release-goods",
  target: "invoices/INV-1",
  parameters: { amount: 50000, currency: "INR" },
  success: false,
  outcome: "unknown",
  executedAt: new Date("2026-10-11T12:00:00.000Z"),
};

const grantReference = {
  grantId: "grant-1",
  callerId: "agent-x",
  capability: "erp:release-goods",
  validFrom: new Date("2026-10-01T00:00:00.000Z"),
  validUntil: new Date("2026-12-31T00:00:00.000Z"),
  limits: { "parameters.amount": { max: 100000 } },
};

describe("signed shapes pinned by golden values", () => {
  it("execution evidence keeps its signed bytes (golden)", () => {
    expect(sha256Hex(evidence)).toBe(EVIDENCE_GOLDEN);
  });

  it("unknown evidence has its own signed bytes (golden)", () => {
    expect(sha256Hex(unknownEvidence)).toBe(UNKNOWN_EVIDENCE_GOLDEN);
  });

  it("the grant reference keeps its signed bytes (golden)", () => {
    expect(sha256Hex(grantReference)).toBe(GRANT_REFERENCE_GOLDEN);
  });
});
