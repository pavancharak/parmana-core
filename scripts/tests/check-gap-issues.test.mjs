import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { check, parentGapId } from "../check-gap-issues.mjs";

function gapsDir(files) {
  const dir = mkdtempSync(join(tmpdir(), "gaps-"));
  for (const [id, status] of Object.entries(files)) {
    writeFileSync(
      join(dir, `G-${id}.md`),
      `# G-${id}\n\n**Code check status: ${status}**\n`,
    );
  }
  return dir;
}

test("parentGapId reads parent titles and ignores sub-tasks", () => {
  assert.equal(parentGapId("[G-175] Decide DIDs"), "175");
  assert.equal(parentGapId("G-92: Business sources"), "92");
  assert.equal(parentGapId("[P2] G-125 Part 2: keys"), undefined);
  assert.equal(parentGapId("Backlog tracker"), undefined);
});

test("two open parents for one gap are a duplicate", () => {
  const dir = gapsDir({ 92: "CONSISTENT" });
  const r = check(
    [
      { number: 1, title: "G-92: a", state: "open" },
      { number: 2, title: "[P3] G-92: follow-up", state: "open" },
      { number: 3, title: "[G-92] again", state: "open" },
    ],
    dir,
  );
  assert.deepEqual(r.duplicates, [{ gap: "92", numbers: [1, 3] }]);
});

test("an open issue for a gap the audit says is fixed is a mismatch", () => {
  const dir = gapsDir({ 126: "FIXED" });
  const r = check(
    [{ number: 418, title: "[G-126] loopback", state: "open" }],
    dir,
  );
  assert.equal(r.mismatches.length, 1);
  assert.equal(r.mismatches[0].number, 418);
});

test("a consistent open gap and a gap with no audit file are not problems", () => {
  const dir = gapsDir({ 65: "CONFIRMED OPEN" });
  const r = check(
    [
      { number: 1, title: "G-65: refused request", state: "open" },
      { number: 2, title: "[G-175] new gap", state: "open" },
    ],
    dir,
  );
  assert.equal(r.mismatches.length, 0);
  assert.equal(r.duplicates.length, 0);
  assert.deepEqual(r.noAudit, [{ gap: "175", number: 2 }]);
});

test("closed issues and pull requests are ignored", () => {
  const dir = gapsDir({ 126: "FIXED" });
  const r = check(
    [
      { number: 418, title: "[G-126] loopback", state: "closed" },
      { number: 9, title: "[G-126] pr", state: "open", pull_request: {} },
    ],
    dir,
  );
  assert.equal(r.mismatches.length, 0);
});
