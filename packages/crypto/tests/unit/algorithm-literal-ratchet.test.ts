import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Drift guard for signature algorithms. The rule lives in one place
 * (SignatureAlgorithmRule.ts in @parmana/crypto). Code outside it should
 * name an algorithm through SignatureAlgorithms, not with a string literal,
 * so a new algorithm reaches every path.
 *
 * This is a ratchet. The only allowed literal file is the definition in
 * CryptoAlgorithms.ts. The test fails when:
 *   - a file not listed here names an algorithm as a literal (new drift), or
 *   - a listed file no longer does (remove it from the list).
 * So the list can only shrink as the duplicates are consolidated.
 */

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));

const LITERAL = /["'](ed25519|ml-dsa-65)["']/;

/**
 * The only file that may name an algorithm as a literal: the definition
 * itself. Every other file uses SignatureAlgorithms or the rule in
 * SignatureAlgorithmRule.ts.
 */
const EXISTING_LITERAL_FILES = new Set([
  "packages/shared/src/config/CryptoAlgorithms.ts",
]);
function sourceFiles(): string[] {
  const out: string[] = [];
  const packagesDir = path.join(ROOT, "packages");
  for (const pkg of readdirSync(packagesDir)) {
    const src = path.join(packagesDir, pkg, "src");
    if (!statSync(src, { throwIfNoEntry: false })?.isDirectory()) continue;
    for (const file of readdirSync(src, { recursive: true }) as string[]) {
      if (file.endsWith(".ts") && !file.endsWith(".d.ts")) {
        out.push(path.join(src, file));
      }
    }
  }
  return out;
}

describe("signature algorithm literals (drift ratchet)", () => {
  const literalFiles = new Set(
    sourceFiles()
      .filter((file) => LITERAL.test(readFileSync(file, "utf8")))
      .map((file) => path.relative(ROOT, file).split(path.sep).join("/")),
  );

  it("no new file names an algorithm as a string literal", () => {
    const added = [...literalFiles].filter(
      (file) => !EXISTING_LITERAL_FILES.has(file),
    );
    expect(
      added,
      "Use SignatureAlgorithms or approvalAlgorithmOf instead of a string literal",
    ).toEqual([]);
  });

  it("every listed file still needs the list (remove fixed files)", () => {
    const fixed = [...EXISTING_LITERAL_FILES].filter(
      (file) => !literalFiles.has(file),
    );
    expect(
      fixed,
      "These files no longer name an algorithm as a literal. Remove them from EXISTING_LITERAL_FILES",
    ).toEqual([]);
  });
});
