import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Every policy.json under examples/ and fixtures/ must be valid JSON. An empty or broken file in
 * these folders is a silent defect: nothing loads it, so nothing fails. This test makes it fail.
 */
const repoRoot = resolve(
  fileURLToPath(new URL("../../../..", import.meta.url)),
);

function policyFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      found.push(...policyFiles(path));
    } else if (entry === "policy.json") {
      found.push(path);
    }
  }
  return found;
}

describe("policy.json files in examples and fixtures", () => {
  const files = [
    ...policyFiles(join(repoRoot, "examples")),
    ...policyFiles(join(repoRoot, "fixtures")),
  ];

  it("finds the policy files it checks", () => {
    expect(files.length).toBeGreaterThan(30);
  });

  for (const file of files) {
    it(`${relative(repoRoot, file)} is a non-empty JSON object`, () => {
      const text = readFileSync(file, "utf8");
      expect(text.trim().length, "file is empty").toBeGreaterThan(0);
      const parsed: unknown = JSON.parse(text);
      expect(parsed).toBeTypeOf("object");
      expect(parsed).not.toBeNull();
    });
  }
});
