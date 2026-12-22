import { describe, expect, it } from "vitest";

import type { ExternalConnectorRepository } from "@parmana/shared";

import { createParameterSchemaLookup } from "../../src/bootstrap/createParameterSchemaLookup.js";

const builtInSchema = {
  amount: { type: "integer" as const, required: true, min: 1 },
};
const externalSchema = { amount: { type: "integer" as const, min: 5 } };

function repository(
  active: Record<string, unknown>,
): ExternalConnectorRepository {
  return {
    findActive: async (capability: string) =>
      (active[capability] ?? null) as never,
  } as unknown as ExternalConnectorRepository;
}

describe("createParameterSchemaLookup (ACC-D3)", () => {
  it("returns the built-in schema for a built-in capability", async () => {
    const lookup = createParameterSchemaLookup(
      { "payments:refund": builtInSchema },
      repository({}),
    );
    expect(await lookup("payments:refund")).toBe(builtInSchema);
  });

  it("returns the schema of an active external registration that declares one", async () => {
    const lookup = createParameterSchemaLookup(
      {},
      repository({ "erp:create-invoice": { parameterSchema: externalSchema } }),
    );
    expect(await lookup("erp:create-invoice")).toBe(externalSchema);
  });

  it("returns nothing when an active external registration declares no schema", async () => {
    const lookup = createParameterSchemaLookup(
      {},
      repository({ "erp:create-invoice": { parameterSchema: undefined } }),
    );
    expect(await lookup("erp:create-invoice")).toBeUndefined();
  });

  it("returns nothing when there is no active registration", async () => {
    const lookup = createParameterSchemaLookup({}, repository({}));
    expect(await lookup("erp:create-invoice")).toBeUndefined();
  });

  it("does not treat an inherited property name as a built-in capability", async () => {
    const lookup = createParameterSchemaLookup({}, repository({}));
    expect(await lookup("constructor")).toBeUndefined();
  });
});
