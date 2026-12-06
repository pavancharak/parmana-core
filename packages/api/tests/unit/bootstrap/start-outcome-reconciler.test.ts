import { describe, expect, it } from "vitest";

import { outcomeReconcileSecondsFrom } from "../../../src/bootstrap/startOutcomeReconciler.js";

describe("outcomeReconcileSecondsFrom (G-125 Part 3 schedule)", () => {
  it("defaults to 300 seconds when unset or blank", () => {
    expect(outcomeReconcileSecondsFrom({})).toBe(300);
    expect(
      outcomeReconcileSecondsFrom({ PARMANA_OUTCOME_RECONCILE_SECONDS: " " }),
    ).toBe(300);
  });

  it("accepts 0 to turn the reconciler off, and whole numbers from 30 to 86400", () => {
    expect(
      outcomeReconcileSecondsFrom({ PARMANA_OUTCOME_RECONCILE_SECONDS: "0" }),
    ).toBe(0);
    expect(
      outcomeReconcileSecondsFrom({ PARMANA_OUTCOME_RECONCILE_SECONDS: "30" }),
    ).toBe(30);
    expect(
      outcomeReconcileSecondsFrom({
        PARMANA_OUTCOME_RECONCILE_SECONDS: "86400",
      }),
    ).toBe(86400);
  });

  it("refuses values that would run too often, too rarely, or are not whole numbers", () => {
    for (const raw of ["1", "29", "86401", "1.5", "soon"]) {
      expect(() =>
        outcomeReconcileSecondsFrom({ PARMANA_OUTCOME_RECONCILE_SECONDS: raw }),
      ).toThrow(/PARMANA_OUTCOME_RECONCILE_SECONDS/);
    }
  });
});
