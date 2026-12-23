import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Documents must not point at a tutorial number that has no folder. A
 * reference to a missing tutorial is a broken link for the reader.
 *
 * The known references were corrected to say the tutorial is not in this
 * repository, so KNOWN_STALE is empty. It stays as the ratchet for any future
 * entry: a new reference fails the test unless it is listed there with a reason. The audit records under docs/audit are dated and are not
 * rewritten, so they are not scanned.
 */
const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const tutorialsDir = join(repoRoot, "examples", "tutorials");

const KNOWN_STALE: Record<string, string> = {};

const SCANNED_EXTENSIONS = [".md", ".mdx", ".ts", ".json", ".html"];
const SKIPPED_DIRECTORIES = new Set(["node_modules", ".git", "dist", "audit"]);
const SKIPPED_FILES = new Set(["scripts/tests/tutorial-references.test.ts"]);

function documents(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry)) found.push(...documents(path));
    } else if (SCANNED_EXTENSIONS.some((ext) => entry.endsWith(ext))) {
      found.push(path);
    }
  }
  return found;
}

function tutorialNumbers(): Set<number> {
  const numbers = new Set<number>();
  for (const entry of readdirSync(tutorialsDir)) {
    if (existsSync(join(tutorialsDir, entry, "run.ts"))) {
      numbers.add(Number(entry.split("-")[0]));
    }
  }
  return numbers;
}

function referencesToMissingTutorials(): string[] {
  const present = tutorialNumbers();
  const found = new Set<string>();
  const pattern =
    /examples\/tutorials\/(\d+)-[a-z0-9-]+|[Tt]utorials? (\d+)\b/g;

  for (const file of documents(repoRoot)) {
    const rel = relative(repoRoot, file).split("\\").join("/");
    if (SKIPPED_FILES.has(rel)) continue;
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(pattern)) {
      const number = Number(match[1] ?? match[2]);
      if (number <= 131 && !present.has(number)) {
        found.add(`${rel}:${number}`);
      }
    }
  }

  return [...found].sort();
}

describe("documents point only at tutorials that exist", () => {
  const found = referencesToMissingTutorials();

  it("scans enough documents to mean something", () => {
    expect(documents(repoRoot).length).toBeGreaterThan(100);
  });

  it("has no new reference to a missing tutorial", () => {
    const fresh = found.filter((ref) => !(ref in KNOWN_STALE));
    expect(fresh).toEqual([]);
  });

  it("removes a known-stale entry once its reference is fixed", () => {
    const fixed = Object.keys(KNOWN_STALE).filter(
      (ref) => !found.includes(ref),
    );
    expect(fixed).toEqual([]);
  });
});
