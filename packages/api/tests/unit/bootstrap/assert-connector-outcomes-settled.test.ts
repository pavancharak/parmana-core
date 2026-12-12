import { afterEach, describe, expect, it, vi } from "vitest";

import {
  assertConnectorOutcomesSettled,
  NO_EXTERNAL_EFFECT_CONNECTORS,
  type OutcomeSettledConnectorRegistration,
} from "../../../src/bootstrap/assertConnectorOutcomesSettled.js";

function registration(
  connectorId: string,
): OutcomeSettledConnectorRegistration {
  return { connectorIdentity: { connectorId } };
}

describe("assertConnectorOutcomesSettled", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes silently when there are no registrations", () => {
    expect(() => assertConnectorOutcomesSettled([], [])).not.toThrow();
  });

  it("passes for a connector that has an outcome resolver", () => {
    expect(() =>
      assertConnectorOutcomesSettled([registration("erp")], ["erp"], new Map()),
    ).not.toThrow();
  });

  it("passes, with a warning, for an exempt connector with no resolver", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(() =>
      assertConnectorOutcomesSettled(
        [registration("test-fixture")],
        [],
        NO_EXTERNAL_EFFECT_CONNECTORS,
      ),
    ).not.toThrow();

    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "connector_outcome_resolver_exempt",
        connectorId: "test-fixture",
      }),
    );
  });

  it("throws for a connector with neither a resolver nor an exemption", () => {
    expect(() =>
      assertConnectorOutcomesSettled([registration("erp")], [], new Map()),
    ).toThrow(/Connector "erp" is registered but has no outcome resolver/);
  });

  it("names the connector that is missing, not the one that is fine", () => {
    expect(() =>
      assertConnectorOutcomesSettled(
        [registration("erp"), registration("crm")],
        ["erp"],
        new Map(),
      ),
    ).toThrow(/Connector "crm"/);
  });
});
