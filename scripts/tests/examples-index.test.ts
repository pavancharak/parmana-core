import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Three lists describe the tutorials, and each has been hand-edited: the
 * folders in examples/tutorials, the list in scripts/run-examples.ts that
 * `npm run examples` runs, and the table in examples/README.md. They drift
 * apart silently (tutorials 112 to 131 were missing from the table, and three
 * table rows named tutorials that never existed). This test fails whenever
 * they disagree, so a reader and the runner always see the same set.
 */
const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const tutorialsDir = join(repoRoot, "examples", "tutorials");

// Tutorials that are deliberately not run by `npm run examples`. Each needs a
// running server, so the runner cannot start it. See run-examples.ts.
const NOT_RUN_BY_RUNNER = new Set(["09-rest-api"]);

function tutorialFolders(): string[] {
  return readdirSync(tutorialsDir)
    .filter((entry) => existsSync(join(tutorialsDir, entry, "run.ts")))
    .sort();
}

function runnerList(): string[] {
  const source = readFileSync(
    join(repoRoot, "scripts", "run-examples.ts"),
    "utf8",
  );
  return [...source.matchAll(/"examples\/tutorials\/([^/]+)\/run\.ts"/g)].map(
    (match) => match[1],
  );
}

function tableNumbers(): string[] {
  const readme = readFileSync(join(repoRoot, "examples", "README.md"), "utf8");
  return [...readme.matchAll(/^\| (\d+)\s+\|/gm)].map((match) => match[1]);
}

const numberOf = (folder: string): string => folder.split("-")[0];

function gapNumbersNamedInReadme(): number[] {
  const readme = readFileSync(join(repoRoot, "examples", "README.md"), "utf8");
  const match = readme.match(
    /no tutorial folder in this repository: ([^.]+)\./,
  );
  if (match === null) return [];
  const numbers: number[] = [];
  for (const part of match[1].split(/,\s*| and /)) {
    const range = part.trim().match(/^(\d+)–(\d+)$/);
    if (range !== null) {
      for (let n = Number(range[1]); n <= Number(range[2]); n++)
        numbers.push(n);
    } else if (/^\d+$/.test(part.trim())) {
      numbers.push(Number(part.trim()));
    }
  }
  return numbers;
}

describe("tutorial index: folders, runner and examples table agree", () => {
  const folders = tutorialFolders();
  const listed = runnerList();
  const rows = tableNumbers();

  it("finds the tutorials it checks", () => {
    expect(folders.length).toBeGreaterThan(50);
    expect(listed.length).toBeGreaterThan(50);
  });

  it("runs every tutorial folder, except the ones marked not run", () => {
    const expected = folders.filter((f) => !NOT_RUN_BY_RUNNER.has(f));
    const missing = expected.filter((f) => !listed.includes(f));
    expect(missing).toEqual([]);
  });

  it("names only tutorial folders that exist in the runner", () => {
    const unknown = listed.filter((f) => !folders.includes(f));
    expect(unknown).toEqual([]);
  });

  it("does not run a folder that is marked not run", () => {
    const wrongly = listed.filter((f) => NOT_RUN_BY_RUNNER.has(f));
    expect(wrongly).toEqual([]);
  });

  it("lists every tutorial folder in the examples table", () => {
    const missing = folders.filter((f) => !rows.includes(numberOf(f)));
    expect(missing).toEqual([]);
  });

  it("names in the examples README every number with no tutorial folder", () => {
    const present = new Set(folders.map(numberOf).map(Number));
    const highest = Math.max(...present);
    const missing: number[] = [];
    for (let n = 1; n <= highest; n++) if (!present.has(n)) missing.push(n);
    expect(gapNumbersNamedInReadme().sort((a, b) => a - b)).toEqual(missing);
  });

  it("lists only tutorial numbers that have a folder in the examples table", () => {
    const unknown = rows.filter((n) => !folders.some((f) => numberOf(f) === n));
    expect(unknown).toEqual([]);
  });
});
