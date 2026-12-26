import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Operator runbooks describe how production keys are rotated and how deployments
 * are run. They are kept in the private parmana-docs repository, not in this public
 * one. This suite fails if a runbook file is added back under docs/internal/runbooks/.
 */
const root = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const RUNBOOK_DIR = path.join(root, "docs", "internal", "runbooks");

describe("operator runbooks are not published in this repository", () => {
  it("the runbooks folder holds no files", () => {
    const present = existsSync(RUNBOOK_DIR)
      ? readdirSync(RUNBOOK_DIR, { recursive: true }).map(String)
      : [];
    expect(
      present,
      "operator runbooks belong in the private parmana-docs repository",
    ).toEqual([]);
  });
});
