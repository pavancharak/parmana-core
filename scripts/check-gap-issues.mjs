#!/usr/bin/env node
// Checks that open gap issues agree with the audit's gap files.
//
// Usage: node scripts/check-gap-issues.mjs <issues.json> [gaps-dir] [--strict]
//
// issues.json: a JSON array of { number, title, state, pull_request? } as returned by the
// GitHub issues API. Pull requests are ignored.
//
// Parent gap issues are titled "[G-NNN] ..." or "G-NNN: ...". Two checks:
//   1. Duplicates: at most one open parent issue per gap ID.
//   2. Consistency: an open parent issue must not name a gap the audit records as
//      FIXED or CLAIMED CLOSED. Gaps with no audit file are reported as information only.
// Sub-tasks such as "[P2] G-125 Part 2: ..." are not parents and are not checked for duplicates.
//
// Exits 1 with --strict when a duplicate or a mismatch is found. Without --strict it only reports.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const PARENT = /^(?:\[G-(\d+)\]|G-(\d+):)/;
const CLOSED_STATUS = /^(FIXED|CLAIMED CLOSED)/i;

export function parentGapId(title) {
  const m = PARENT.exec(title.trim());
  return m ? (m[1] ?? m[2]) : undefined;
}

export function auditStatus(gapsDir, gapId) {
  const file = join(gapsDir, `G-${gapId}.md`);
  if (!existsSync(file)) return undefined;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /Code check status:\s*\**\s*([^*\n]+)/.exec(line);
    if (m) return m[1].trim();
  }
  return "";
}

export function check(issues, gapsDir) {
  const open = issues.filter((i) => !i.pull_request && i.state !== "closed");
  const byGap = new Map();
  const duplicates = [];
  const mismatches = [];
  const noAudit = [];
  for (const issue of open) {
    const gap = parentGapId(issue.title);
    if (!gap) continue;
    if (!byGap.has(gap)) byGap.set(gap, []);
    byGap.get(gap).push(issue.number);
    const status = auditStatus(gapsDir, gap);
    if (status === undefined) noAudit.push({ gap, number: issue.number });
    else if (CLOSED_STATUS.test(status))
      mismatches.push({ gap, number: issue.number, status });
  }
  for (const [gap, numbers] of byGap) {
    if (numbers.length > 1) duplicates.push({ gap, numbers });
  }
  return { duplicates, mismatches, noAudit };
}

function main() {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const [issuesPath, gapsDir = "docs/audit/2026-11-11/gaps"] = args.filter(
    (a) => a !== "--strict",
  );
  if (!issuesPath) {
    console.error(
      "usage: check-gap-issues.mjs <issues.json> [gaps-dir] [--strict]",
    );
    process.exit(2);
  }
  const result = check(JSON.parse(readFileSync(issuesPath, "utf8")), gapsDir);
  for (const d of result.duplicates) {
    console.log(
      `DUPLICATE G-${d.gap}: open issues ${d.numbers.map((n) => `#${n}`).join(", ")}`,
    );
  }
  for (const m of result.mismatches) {
    console.log(
      `MISMATCH #${m.number} names G-${m.gap}, but the audit says "${m.status}"`,
    );
  }
  for (const n of result.noAudit) {
    console.log(
      `info: #${n.number} names G-${n.gap}, which has no audit file yet`,
    );
  }
  const failed = result.duplicates.length + result.mismatches.length;
  console.log(
    `checked; ${failed} problem(s), ${result.noAudit.length} without an audit file`,
  );
  if (strict && failed > 0) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
