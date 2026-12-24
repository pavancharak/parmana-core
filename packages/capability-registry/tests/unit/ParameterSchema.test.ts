import { describe, expect, it } from "vitest";

import {
  validateParameters,
  type ParameterSchema,
} from "../../src/ParameterSchema.js";

const refund: ParameterSchema = {
  amount: { type: "integer", required: true, min: 1, max: 5000000 },
  vendor: { type: "string", required: true, minLength: 1, maxLength: 64 },
  note: { type: "string", maxLength: 140 },
  dryRun: { type: "boolean" },
};

const valid = { amount: 1000, vendor: "acme" };

describe("validateParameters", () => {
  it("accepts a valid set of parameters", () => {
    expect(validateParameters(refund, valid)).toEqual({ ok: true });
  });

  it("accepts optional fields when they are present and valid", () => {
    expect(
      validateParameters(refund, { ...valid, note: "x", dryRun: false }),
    ).toEqual({ ok: true });
  });

  it.each([
    ["a negative amount", { amount: -5 }, "amount", "must be at least 1"],
    ["a zero amount", { amount: 0 }, "amount", "must be at least 1"],
    ["a string amount", { amount: "abc" }, "amount", "must be of type integer"],
    [
      "a fractional amount",
      { amount: 10.5 },
      "amount",
      "must be of type integer",
    ],
    [
      "an oversized amount",
      { amount: 1e15 },
      "amount",
      "must be at most 5000000",
    ],
    ["NaN", { amount: Number.NaN }, "amount", "must be of type integer"],
    [
      "an empty vendor",
      { vendor: "" },
      "vendor",
      "must be at least 1 characters",
    ],
    [
      "a vendor that is too long",
      { vendor: "x".repeat(65) },
      "vendor",
      "must be at most 64 characters",
    ],
    [
      "a vendor that is a number",
      { vendor: 12345 },
      "vendor",
      "must be of type string",
    ],
    [
      "a boolean given as a string",
      { dryRun: "yes" },
      "dryRun",
      "must be of type boolean",
    ],
  ])("refuses %s, naming the field", (_label, overrides, field, message) => {
    const result = validateParameters(refund, { ...valid, ...overrides });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.violations).toContainEqual({ field, message });
    }
  });

  it("refuses a missing required field", () => {
    const result = validateParameters(refund, { vendor: "acme" });
    expect(result).toEqual({
      ok: false,
      violations: [{ field: "amount", message: "is required" }],
    });
  });

  it("refuses a field that is not declared", () => {
    const result = validateParameters(refund, { ...valid, account: "x" });
    expect(result).toEqual({
      ok: false,
      violations: [
        { field: "account", message: "is not a declared parameter" },
      ],
    });
  });

  it("reports every violation, not only the first", () => {
    const result = validateParameters(refund, {
      amount: -1,
      vendor: 7,
      extra: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.violations.map((v) => v.field).sort()).toEqual([
        "amount",
        "extra",
        "vendor",
      ]);
    }
  });

  it("does not treat an inherited property name as a declared parameter", () => {
    const result = validateParameters(refund, { ...valid, constructor: "x" });
    expect(result.ok).toBe(false);
  });
});
