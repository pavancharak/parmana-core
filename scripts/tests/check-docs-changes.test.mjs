import { test } from "node:test";
import assert from "node:assert/strict";
import { addedLines, findProblems } from "../check-docs-changes.mjs";

const diff = [
  "diff --git a/docs/a.md b/docs/a.md",
  "--- a/docs/a.md",
  "+++ b/docs/a.md",
  "@@ -3,0 +4,3 @@",
  "+See [the guide](guide.md) and [the spec](missing.md).",
  "+Still TODO: write this.",
  "+Tracked: TODO see #123.",
  "@@ -10 +12 @@",
  "+Done with [a](https://example.com) link.",
  "diff --git a/src/x.ts b/src/x.ts",
  "+++ b/src/x.ts",
  "@@ -0,0 +1 @@",
  "+TODO in code is not checked here",
].join("\n");

test("addedLines keeps only added Markdown lines with their line numbers", () => {
  const lines = addedLines(diff);
  assert.deepEqual(
    lines.map((l) => [l.file, l.line]),
    [
      ["docs/a.md", 4],
      ["docs/a.md", 5],
      ["docs/a.md", 6],
      ["docs/a.md", 12],
    ],
  );
});

test("findProblems reports broken links and unlinked markers only", () => {
  const exists = (p) => p === "docs/guide.md";
  const problems = findProblems(addedLines(diff), exists);
  assert.deepEqual(problems, [
    "docs/a.md:4: broken link to missing.md",
    "docs/a.md:5: unfinished marker (link it to an issue, or finish the text)",
  ]);
});
