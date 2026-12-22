import { describe, expect, it } from "vitest";

import { validateParameters } from "@parmana/capability-registry";
import {
  PAYMENTS_REFUND_CAPABILITY,
  PAYMENTS_REFUND_PARAMETER_SCHEMA,
} from "@parmana/sdk";

/**
 * The built-in refund schema the bootstrap map passes in (ACC-D3). It must refuse what the Razorpay
 * connector refuses: a non-positive, fractional or missing amount, with the field named.
 */
describe("payments:refund built-in parameter schema", () => {
  it("is keyed by the refund capability", () => {
    expect(PAYMENTS_REFUND_CAPABILITY).toBe("payments:refund");
  });

  it.each([1, 100, 100000000])(
    "accepts a whole amount of %i paise",
    (amount) => {
      expect(
        validateParameters(PAYMENTS_REFUND_PARAMETER_SCHEMA, { amount }).ok,
      ).toBe(true);
    },
  );

  it.each([
    ["zero", { amount: 0 }],
    ["negative", { amount: -5 }],
    ["fractional", { amount: 1.5 }],
    ["above the sanity bound", { amount: 100000001 }],
    ["missing", {}],
    ["a string", { amount: "100" }],
  ])("refuses an amount that is %s", (_label, parameters) => {
    const result = validateParameters(
      PAYMENTS_REFUND_PARAMETER_SCHEMA,
      parameters,
    );
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.violations.map((v) => v.field)).toContain(
      "amount",
    );
  });
});
