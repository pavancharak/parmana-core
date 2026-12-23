import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Documents must not point at a tutorial number that has no folder. A
 * reference to a missing tutorial is a broken link for the reader.
 *
 * Twelve such references already exist. They are listed in KNOWN_STALE with
 * the reason where the repository records one. The list is a ratchet: a new
 * reference fails the test, and fixing an old one fails the test until its
 * entry is removed. The audit records under docs/audit are dated and are not
 * rewritten, so they are not scanned.
 */
const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const tutorialsDir = join(repoRoot, "examples", "tutorials");

const KNOWN_STALE: Record<string, string> = {
  "docs/internal/CLAIMS.md:121":
    "claim 2.47 cites tutorial 121, which is not in this repository (docs/audit/2026-11-11/STALE-DOCUMENTS.md)",
  "docs/internal/VERIFICATION-GAPS.md:96":
    "points to tutorial 96; index.mdx says it exists in CI, this repository does not have it",
  "docs/internal/VERIFICATION-GAPS.md:111":
    "points to tutorial 111; G-75 says it moved to 1.2.0",
  "docs/internal/VERIFICATION-GAPS.md:118":
    "points to tutorial 118, marked MISSING in docs/audit/2026-11-11/gaps/G-72.md",
  "docs/internal/connectors/CONNECTING_AN_AGENT.md:111":
    "points to tutorial 111; G-75 says it moved to 1.2.0",
  "docs/site/handbook/05-signal-binding-and-state-verification.mdx:82":
    "points to tutorial 82; not in this repository",
  "docs/site/handbook/06-capability-policy-binding.mdx:83":
    "points to tutorial 83; not in this repository",
  "docs/site/tutorials/index.mdx:61": "points to tutorial 61; a numbering gap",
  "docs/site/tutorials/index.mdx:96":
    "says tutorials 96 to 104 exist and pass in CI; this repository does not have 96",
  "examples/tutorials/73-refusal-records/README.md:68":
    "points to tutorial 68; a numbering gap",
  "examples/tutorials/73-refusal-records/run.ts:68":
    "points to tutorial 68; a numbering gap",
  "examples/tutorials/81-connector-execution-gateway/README.md:82":
    "points to tutorial 82; not in this repository",
  "examples/tutorials/81-connector-execution-gateway/run.ts:83":
    "points to tutorial 83; not in this repository",
  "examples/tutorials/95-approval-verifier-generic/README.md:72":
    "tutorial 72 was removed with its connector (this README)",
  "examples/tutorials/95-approval-verifier-generic/run.ts:72":
    "tutorial 72 was removed with its connector (this file)",
};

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

  it("finds references to check", () => {
    expect(found.length).toBeGreaterThan(0);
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
