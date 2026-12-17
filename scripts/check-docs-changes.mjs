#!/usr/bin/env node
// Checks only the lines a change adds to Markdown files, so existing problems do not
// block new work. Two checks:
//   1. Broken relative links: a link to a local path that does not exist.
//   2. Unfinished markers: TODO, TBD, FIXME, XXX or "coming soon" on a new line,
//      unless the same line links to an issue (for example "#123" or ".../issues/123").
//
// Usage: node scripts/check-docs-changes.mjs <base-ref>
// Exits 1 if the change adds a problem.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, normalize, join } from "node:path";
import { fileURLToPath } from "node:url";

const MARKER = /\b(TODO|TBD|FIXME|XXX|coming soon)\b/;
const ISSUE_REF = /(#\d+|\/issues\/\d+)/;
const LINK = /\]\(([^)\s]+)\)/g;

// Parses a unified diff with zero context and returns the added lines of Markdown files.
export function addedLines(diffText) {
  const out = [];
  let file = null;
  let line = 0;
  for (const raw of diffText.split("\n")) {
    if (raw.startsWith("+++ ")) {
      const name = raw.slice(4).trim();
      file = name === "/dev/null" ? null : name.replace(/^b\//, "");
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) {
      line = Number(hunk[1]);
      continue;
    }
    if (!file || !file.endsWith(".md")) continue;
    if (raw.startsWith("+") && !raw.startsWith("+++")) {
      out.push({ file, line, text: raw.slice(1) });
      line += 1;
    }
  }
  return out;
}

// Returns the problems in the added lines. exists(path) answers whether a file exists.
export function findProblems(added, exists) {
  const problems = [];
  for (const { file, line, text } of added) {
    for (const m of text.matchAll(LINK)) {
      const target = m[1];
      if (/^(https?:|mailto:|#|<)/.test(target)) continue;
      const path = target.split("#")[0];
      if (!path) continue;
      const resolved = normalize(join(dirname(file), path));
      if (!exists(resolved)) {
        problems.push(`${file}:${line}: broken link to ${target}`);
      }
    }
    if (MARKER.test(text) && !ISSUE_REF.test(text)) {
      problems.push(
        `${file}:${line}: unfinished marker (link it to an issue, or finish the text)`,
      );
    }
  }
  return problems;
}

function main() {
  const base = process.argv[2];
  if (!base) {
    console.error("usage: check-docs-changes.mjs <base-ref>");
    process.exit(2);
  }
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const diff = execFileSync(
    "git",
    ["diff", "-U0", `${base}...HEAD`, "--", "*.md"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  const problems = findProblems(addedLines(diff), (p) =>
    existsSync(join(root, p)),
  );
  for (const p of problems) console.log(p);
  console.log(`checked added Markdown lines; ${problems.length} problem(s)`);
  if (problems.length > 0) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
