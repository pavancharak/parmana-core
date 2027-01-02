import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { executorBuildFreshness } from "../../scripts/fsat/lib/executor-build.mjs";

let root: string;

// Sets a file's modification time, in seconds since the epoch.
function at(path: string, seconds: number): void {
  utimesSync(path, seconds, seconds);
}

function executor(): { src: string; entry: string } {
  const src = join(root, "src");
  mkdirSync(join(src, "vendors"), { recursive: true });
  mkdirSync(join(root, "dist"), { recursive: true });
  const srcFile = join(src, "vendors", "razorpay.ts");
  writeFileSync(srcFile, "export {};\n");
  const entry = join(root, "dist", "main.js");
  writeFileSync(entry, "// compiled\n");
  at(srcFile, 1_000);
  at(entry, 2_000);
  return { src: srcFile, entry };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "fsat-build-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("executor build freshness (FSAT journey guard)", () => {
  it("is fresh when the compiled entry point is newer than every source file", () => {
    executor();
    expect(executorBuildFreshness(root)).toEqual({ fresh: true });
  });

  it("is stale when a source file is newer than dist/main.js, and names the file", () => {
    const { src } = executor();
    at(src, 3_000);
    const result = executorBuildFreshness(root);
    expect(result.fresh).toBe(false);
    expect(result.reason).toContain("razorpay.ts is newer than dist/main.js");
    expect(result.reason).toContain("npm run build");
  });

  it("is stale when dist/main.js is missing", () => {
    executor();
    rmSync(join(root, "dist", "main.js"));
    const result = executorBuildFreshness(root);
    expect(result.fresh).toBe(false);
    expect(result.reason).toContain("is missing");
  });

  it("is fresh again after a rebuild makes dist/main.js newer than the source", () => {
    const { src, entry } = executor();
    at(src, 3_000);
    expect(executorBuildFreshness(root).fresh).toBe(false);
    at(entry, 4_000);
    expect(executorBuildFreshness(root)).toEqual({ fresh: true });
  });
});
