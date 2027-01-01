import { describe, expect, it } from "vitest";

import { evidenceOutcome } from "../../src/domain/execution-evidence.js";

// D45 step 1: a record made before D45 has only the boolean success. It reads as
// success or failed, never unknown. A record with an explicit outcome reads as that
// outcome, even if its boolean disagrees.

describe("evidenceOutcome (D45 step 1)", () => {
  it("reads a pre-D45 record with success: true as success", () => {
    expect(evidenceOutcome({ success: true })).toBe("success");
  });

  it("reads a pre-D45 record with success: false as failed, never unknown", () => {
    expect(evidenceOutcome({ success: false })).toBe("failed");
  });

  it("reads an explicit outcome", () => {
    expect(evidenceOutcome({ success: false, outcome: "success" })).toBe(
      "success",
    );
    expect(evidenceOutcome({ success: false, outcome: "failed" })).toBe(
      "failed",
    );
    expect(evidenceOutcome({ success: false, outcome: "unknown" })).toBe(
      "unknown",
    );
  });
});
