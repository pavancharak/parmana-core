/**
 * Fails when a current document, example or code sample names a policy file
 * that does not exist. A path such as policies/{name}/{version}/policy.json
 * or fixtures/policies/{name}/{version}/policy.json must resolve from the
 * repository root or from the folder of the file that names it. URLs are not checked, and dated records are not scanned.
 *
 *   npx tsx scripts/check-policy-paths.ts
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Current documents and examples. Records (changelog, coverage and findings
// pages, decision and analysis records, evidence, reviews) are not scanned:
// they state what was true on their date.
const ROOTS = [
  "README.md",
  "docs/developer-portal",
  "docs/guides",
  "docs/site",
  "examples",
  "python/examples",
  "typescript/examples",
  "openapi/code-samples",
];
const SKIP_FILES = new Set([
  "docs/developer-portal/CHANGELOG.md",
  "docs/developer-portal/COVERAGE.md",
  "docs/developer-portal/FINDINGS.md",
]);
const EXTENSIONS = new Set([
  ".md",
  ".mdx",
  ".py",
  ".ts",
  ".mjs",
  ".sh",
  ".json",
]);
const PATH = /(?:[\w.-]+\/)*policies\/[a-z0-9-]+\/\d+\.\d+\.\d+\/policy\.json/g;
const URL_PATTERN = /https?:\/\/\S+/g;

function files(entry: string): string[] {
  const full = path.join(root, entry);
  if (!existsSync(full)) return [];
  if (statSync(full).isFile()) return [entry];
  return readdirSync(full, { withFileTypes: true }).flatMap((item) => {
    const child = path.posix.join(entry, item.name);
    if (item.name === "node_modules" || item.name === "dist") return [];
    return item.isDirectory()
      ? files(child)
      : EXTENSIONS.has(path.extname(item.name))
        ? [child]
        : [];
  });
}

const problems: string[] = [];
let checked = 0;
for (const entry of ROOTS) {
  for (const file of files(entry)) {
    if (SKIP_FILES.has(file)) continue;
    const lines = readFileSync(path.join(root, file), "utf8").split("\n");
    lines.forEach((line, index) => {
      // A URL is not a local path, so it is removed before matching.
      for (const match of line.replace(URL_PATTERN, " ").matchAll(PATH)) {
        checked += 1;
        const fromRoot = path.join(root, match[0]);
        const fromFile = path.join(root, path.dirname(file), match[0]);
        if (!existsSync(fromRoot) && !existsSync(fromFile)) {
          problems.push(`${file}:${index + 1}: ${match[0]} does not exist`);
        }
      }
    });
  }
}

if (problems.length > 0) {
  console.error("Policy file paths that do not exist:");
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    "Point the path at a file that exists, or move the reference into a dated record.",
  );
  process.exit(1);
}
console.log(`check-policy-paths: ${checked} policy file path(s) resolve.`);
