import { describe, expect, it } from "vitest";

import { summarise } from "../export-v1-policies.js";

describe("summarise", () => {
  it("counts versions per policy name and keeps the latest update", () => {
    const summary = summarise([
      {
        policy_name: "payment",
        policy_version: "1.0.0",
        content_json: {},
        updated_at: "2026-01-01T00:00:00Z",
      },
      {
        policy_name: "payment",
        policy_version: "1.1.0",
        content_json: {},
        updated_at: "2026-03-01T00:00:00Z",
      },
      {
        policy_name: "refund",
        policy_version: "2.0.0",
        content_json: {},
        updated_at: "2026-02-01T00:00:00Z",
      },
    ]);
    expect(summary).toEqual([
      {
        policyName: "payment",
        versions: 2,
        latestUpdate: "2026-03-01T00:00:00.000Z",
      },
      {
        policyName: "refund",
        versions: 1,
        latestUpdate: "2026-02-01T00:00:00.000Z",
      },
    ]);
  });

  it("returns nothing for an empty table", () => {
    expect(summarise([])).toEqual([]);
  });
});
