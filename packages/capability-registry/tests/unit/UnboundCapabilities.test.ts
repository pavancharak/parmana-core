import { describe, expect, it } from "vitest";

import { findUnboundCapabilities } from "../../src/UnboundCapabilities.js";

const noExternal = async () => undefined;

describe("findUnboundCapabilities (AC-16, phase 1)", () => {
  it("reports a capability that has no canonical or external binding", async () => {
    const unbound = await findUnboundCapabilities(
      ["payments:refund"],
      new Map(),
      noExternal,
    );
    expect(unbound).toEqual(["payments:refund"]);
  });

  it("does not report a capability bound in the canonical table", async () => {
    const unbound = await findUnboundCapabilities(
      ["payments:refund"],
      new Map([["payments:refund", { name: "refund-authorization" }]]),
      noExternal,
    );
    expect(unbound).toEqual([]);
  });

  it("does not report a capability with an active external binding", async () => {
    const unbound = await findUnboundCapabilities(
      ["vendor:pay"],
      new Map(),
      async (c) => (c === "vendor:pay" ? "refund-authorization" : undefined),
    );
    expect(unbound).toEqual([]);
  });

  it("returns each unbound capability once, sorted", async () => {
    const unbound = await findUnboundCapabilities(
      ["b:two", "a:one", "b:two"],
      new Map(),
      noExternal,
    );
    expect(unbound).toEqual(["a:one", "b:two"]);
  });
});
