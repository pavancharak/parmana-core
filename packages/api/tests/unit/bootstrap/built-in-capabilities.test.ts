import { describe, expect, it } from "vitest";

import { CANONICAL_CAPABILITY_POLICY_BINDINGS } from "@parmana/capability-registry";
import { PAYMENTS_REFUND_CAPABILITY } from "@parmana/sdk";

import {
  BUILT_IN_PARAMETER_SCHEMAS,
  assertBuiltInCapabilitiesBound,
  knownBuiltInCapabilities,
} from "../../../src/bootstrap/builtInCapabilities.js";

describe("built-in capabilities (AC-16)", () => {
  it("every built-in parameter schema has a policy binding in the shipped table", () => {
    expect(() =>
      assertBuiltInCapabilitiesBound(Object.keys(BUILT_IN_PARAMETER_SCHEMAS)),
    ).not.toThrow();
    for (const capability of Object.keys(BUILT_IN_PARAMETER_SCHEMAS)) {
      expect(CANONICAL_CAPABILITY_POLICY_BINDINGS.has(capability)).toBe(true);
    }
  });

  it("the report's list is the parameter-schema capabilities plus every canonical binding", () => {
    const known = knownBuiltInCapabilities();

    expect(known).toContain(PAYMENTS_REFUND_CAPABILITY);
    for (const capability of CANONICAL_CAPABILITY_POLICY_BINDINGS.keys()) {
      expect(known).toContain(capability);
    }
    expect([...known]).toEqual([...new Set(known)].sort());
  });

  it("refuses a built-in capability with a schema and no binding, naming it", () => {
    expect(() =>
      assertBuiltInCapabilitiesBound(["database:apply-migration"]),
    ).toThrow(/Built-in capability "database:apply-migration".*no entry/s);
  });

  it("accepts a capability with no binding only when it is on the allowlist", () => {
    const allowlist = new Map([["test:fixture-execute", "reviewed reason"]]);

    expect(() =>
      assertBuiltInCapabilitiesBound(
        ["test:fixture-execute"],
        new Map(),
        allowlist,
      ),
    ).not.toThrow();
    expect(() =>
      assertBuiltInCapabilitiesBound(
        ["test:fixture-execute"],
        new Map(),
        new Map(),
      ),
    ).toThrow(/test:fixture-execute/);
  });
});
