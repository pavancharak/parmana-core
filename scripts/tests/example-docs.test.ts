import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * The example READMEs tell readers how to run an example. Each command must be the real script
 * (`npm run examples`, which the package.json defines), and each named example must exist. A stale
 * command here sends a reader to a script that does not exist, or to one that runs every example.
 */
const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));

function readmes(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) found.push(...readmes(path));
    else if (entry === "README.md") found.push(path);
  }
  return found;
}

function exampleNames(): Set<string> {
  const names = new Set<string>();
  for (const group of ["tutorials", "scenarios"]) {
    const dir = join(repoRoot, "examples", group);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) names.add(entry);
  }
  return names;
}

describe("example READMEs run the real script on a real example", () => {
  const files = readmes(join(repoRoot, "examples"));
  const names = exampleNames();

  it("finds the example READMEs it checks", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  for (const file of files) {
    it(`${file.slice(repoRoot.length + 1)} uses npm run examples, with an existing example`, () => {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/npm run example(?!s)\b/);
      for (const match of text.matchAll(/npm run examples -- ([\w.-]+)/g)) {
        expect(names.has(match[1]!), `unknown example "${match[1]}"`).toBe(
          true,
        );
      }
    });
  }
});
