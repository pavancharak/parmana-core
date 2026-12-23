import { describe, expect, it } from "vitest";

import { CANONICAL_CAPABILITY_POLICY_BINDINGS } from "../../src/CapabilityPolicyBinding.js";
import { findUnboundCapabilities } from "../../src/UnboundCapabilities.js";

describe("payments:refund policy binding (AC-16, AC-09)", () => {
  it("binds payments:refund to refund-authorization 2.0.0 (human approval only)", () => {
    expect(CANONICAL_CAPABILITY_POLICY_BINDINGS.get("payments:refund")).toEqual(
      {
        name: "refund-authorization",
        version: "2.0.0",
        schemaVersion: "1.0.0",
      },
    );
  });

  it("does not report payments:refund as unbound", async () => {
    const unbound = await findUnboundCapabilities(
      ["payments:refund"],
      CANONICAL_CAPABILITY_POLICY_BINDINGS,
      async () => undefined,
    );
    expect(unbound).toEqual([]);
  });
});
