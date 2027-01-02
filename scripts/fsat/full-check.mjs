#!/usr/bin/env node
// Parmana Full-System Acceptance Test (FSAT): the orchestrator.
//
// It runs the checks that exist today, in the three repositories, and records
// a status for each from the real exit code. It does not run the full journey
// yet (Stage A of docs/product/FSAT-PLAN.md). Every journey test is reported as
// NOT TESTED, so the report never claims the whole system is validated.
//
// Usage: node scripts/fsat/full-check.mjs
// Environment:
//   FSAT_CORE_DIR      default: this repository
//   FSAT_EXECUTOR_DIR  default: /home/user/parmana-executor
//   FSAT_VERIFIER_DIR  default: /home/user/parmana-verifier
//   FSAT_LEVELS        comma list of build,unit. Default: build,unit
//   FSAT_REPORT        path to write the JSON report. Default: fsat-report.json

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repos = {
  core: process.env.FSAT_CORE_DIR ?? resolve(here, "..", ".."),
  executor: process.env.FSAT_EXECUTOR_DIR ?? "/home/user/parmana-executor",
  verifier: process.env.FSAT_VERIFIER_DIR ?? "/home/user/parmana-verifier",
};
const levels = (process.env.FSAT_LEVELS ?? "build,unit")
  .split(",")
  .map((s) => s.trim());

// Status values: PASS, FAIL, BLOCKED (cannot run here), NOT TESTED.
function run(id, level, dir, command, args) {
  if (!existsSync(dir)) {
    return {
      id,
      level,
      status: "BLOCKED",
      reason: `repository not found at ${dir}`,
    };
  }
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd: dir,
    encoding: "utf8",
    shell: process.platform === "win32",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60 * 60 * 1000,
  });
  const seconds = Math.round((Date.now() - started) / 1000);
  const status = result.status === 0 ? "PASS" : "FAIL";
  const tail = `${result.stdout ?? ""}${result.stderr ?? ""}`
    .trim()
    .split("\n")
    .slice(-6)
    .join("\n");
  return {
    id,
    level,
    status,
    command: [command, ...args].join(" "),
    seconds,
    exitCode: result.status,
    tail: status === "FAIL" ? tail : undefined,
  };
}

const checks = [];

if (levels.includes("build")) {
  checks.push(
    run("core.build", "build", repos.core, "npm", ["run", "build:packages"]),
  );
  checks.push(
    run("executor.build", "build", repos.executor, "npm", ["run", "build"]),
  );
  // The verifier has no build step. Its source files are syntax-checked instead.
  const verifierSrc = join(repos.verifier, "src");
  if (existsSync(verifierSrc)) {
    const files = readdirSync(verifierSrc).filter((f) => f.endsWith(".mjs"));
    const failed = files.filter(
      (f) =>
        spawnSync(process.execPath, ["--check", join(verifierSrc, f)])
          .status !== 0,
    );
    checks.push({
      id: "verifier.build",
      level: "build",
      status: failed.length === 0 ? "PASS" : "FAIL",
      reason: failed.length
        ? `syntax errors in ${failed.join(", ")}`
        : `${files.length} source files parse`,
    });
  } else {
    checks.push({
      id: "verifier.build",
      level: "build",
      status: "BLOCKED",
      reason: `repository not found at ${repos.verifier}`,
    });
  }
}

if (levels.includes("unit")) {
  checks.push(
    run("core.unit", "unit", repos.core, "npx", [
      "vitest",
      "run",
      "packages/runtime",
      "packages/crypto/tests/unit",
      "packages/storage/tests/unit",
      "packages/execution-gateway/tests/unit",
    ]),
  );
  checks.push(
    run("executor.unit", "unit", repos.executor, "npx", ["vitest", "run"]),
  );
  checks.push(run("verifier.unit", "unit", repos.verifier, "npm", ["test"]));
}

// The journey, Stage A. Not implemented yet, so every test is NOT TESTED.
const journey = [
  "01 Valid authorized refund",
  "02 Refund above permitted limit",
  "03 Amount changed after authorization",
  "04 Vendor changed after authorization",
  "05 Replay the same authorization",
  "06 Expired authorization",
  "07 Revoked authority",
  "08 Invalid signature",
  "09 Wrong audience",
  "10 Policy hash changed",
  "11 Concurrent duplicate requests",
  "12 Executor restart",
  "13 Provider timeout",
  "14 Tamper with evidence",
  "15 Independent verification",
].map((name) => ({
  id: `journey.${name.split(" ")[0]}`,
  level: "journey",
  status: "NOT TESTED",
  reason: "Stage A harness not built (docs/product/FSAT-PLAN.md)",
  name,
}));

const all = [...checks, ...journey];
const counts = all.reduce(
  (acc, c) => ((acc[c.status] = (acc[c.status] ?? 0) + 1), acc),
  {},
);
const report = {
  generatedAt: new Date().toISOString(),
  repos,
  levels,
  counts,
  checks: all,
};

const reportPath = process.env.FSAT_REPORT ?? "fsat-report.json";
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");

for (const c of all) {
  const detail =
    c.reason ?? (c.status === "FAIL" ? `exit ${c.exitCode}` : `${c.seconds}s`);
  console.log(`${c.status.padEnd(11)} ${c.id.padEnd(22)} ${detail}`);
}
console.log(
  `\nCounts: ${Object.entries(counts)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ")}`,
);
console.log(`Report: ${reportPath}`);
console.log(
  "The whole system is NOT validated while any journey test is NOT TESTED.",
);

const blocking = all.some((c) => c.status === "FAIL" || c.status === "BLOCKED");
process.exit(blocking ? 1 : 0);
