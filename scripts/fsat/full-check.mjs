#!/usr/bin/env node
// Parmana Full-System Acceptance Test (FSAT): the orchestrator.
//
// It runs the checks that exist today in the three repositories and records a
// status for each from the real exit code and the real test results. It does not
// run one refund through all three repositories yet: see docs/product/FSAT-PLAN.md.
// A journey test is PASS only when every piece of evidence for it passed. Evidence
// that was not run leaves the test NOT TESTED, with the reason written out.
//
// Usage: node scripts/fsat/full-check.mjs
// Environment:
//   FSAT_CORE_DIR      default: this repository
//   FSAT_EXECUTOR_DIR  default: /home/user/parmana-executor
//   FSAT_VERIFIER_DIR  default: /home/user/parmana-verifier
//   FSAT_LEVELS        comma list of build,unit,journey. Default: all three
//   FSAT_REPORT        path to write the JSON report. Default: fsat-report.json

import { spawnSync } from "node:child_process";
import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkOf, mappedTests, notMapped } from "./lib/journey-map.mjs";
import { executorBuildFreshness } from "./lib/executor-build.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repos = {
  core: process.env.FSAT_CORE_DIR ?? resolve(here, "..", ".."),
  executor: process.env.FSAT_EXECUTOR_DIR ?? "/home/user/parmana-executor",
  verifier: process.env.FSAT_VERIFIER_DIR ?? "/home/user/parmana-verifier",
};
const levels = (process.env.FSAT_LEVELS ?? "build,unit,journey")
  .split(",")
  .map((s) => s.trim());
const shell = process.platform === "win32";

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
    shell,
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

// Journey evidence. The Stage A runtime harness runs one refund through core's runtime
// (policy decision and trust record), core's release adapter, a separate executor process,
// a local TLS front end, a fake Razorpay, and the parmana-verifier CLI. Each FSAT test is
// PASS only when its evidence from that run holds.
function runStageAJourney() {
  const reportFile = join(
    tmpdir(),
    `fsat-runtime-${process.pid}-${Date.now()}.json`,
  );
  const result = spawnSync(
    "npx",
    ["tsx", join(here, "stage-a-runtime-journey.ts")],
    {
      cwd: repos.core,
      encoding: "utf8",
      shell,
      maxBuffer: 64 * 1024 * 1024,
      timeout: 15 * 60 * 1000,
      env: {
        ...process.env,
        FSAT_EXECUTOR_DIR: repos.executor,
        FSAT_VERIFIER_DIR: repos.verifier,
        FSAT_RUNTIME_REPORT: reportFile,
      },
    },
  );
  if (!existsSync(reportFile)) {
    return {
      ok: false,
      exitCode: result.status,
      results: {},
      reason: `no journey report (exit ${result.status}): ${`${result.stderr ?? ""}`.trim().split("\n").slice(-3).join(" | ")}`,
    };
  }
  const parsed = JSON.parse(readFileSync(reportFile, "utf8"));
  rmSync(reportFile, { force: true });
  return {
    ok: result.status === 0,
    exitCode: result.status,
    results: parsed.results,
  };
}

if (levels.includes("journey")) {
  // The journey runs the executor's compiled dist, so the executor is built here, every time. A stale
  // dist can then never be run. The build is a check of its own, so a failed build shows in the report.
  const build = run("journey.build", "journey", repos.executor, "npm", [
    "run",
    "build",
  ]);
  checks.push(build);
  const freshness =
    build.status === "PASS"
      ? executorBuildFreshness(repos.executor)
      : { fresh: false, reason: "the build did not pass" };
  const journey = freshness.fresh
    ? runStageAJourney()
    : {
        ok: false,
        exitCode: null,
        results: {},
        reason: `the executor build did not produce a current dist; ${
          build.status === "PASS"
            ? freshness.reason
            : `the build exited ${build.exitCode}: ${String(build.tail ?? "")
                .replace(/\n+/g, " | ")
                .slice(-300)}`
        }`,
      };
  for (const m of mappedTests(journey.results)) {
    const { status, reason } = checkOf(m);
    checks.push({
      id: `journey.${m.id}`,
      level: "journey",
      status,
      name: m.name,
      reason,
    });
  }
  for (const [id, reason] of Object.entries(notMapped)) {
    checks.push({
      id: `journey.${id}`,
      level: "journey",
      status: "NOT TESTED",
      reason,
    });
  }
  checks.push({
    id: "journey.run",
    level: "journey",
    status: journey.ok ? "PASS" : "FAIL",
    reason:
      journey.reason ??
      `harness exit ${journey.exitCode}. Runs core's runtime, the release adapter, the executor process, a local TLS front end, a fake Razorpay and the verifier CLI. The seams are described in scripts/fsat/stage-a-runtime-journey.ts.`,
  });
}

const counts = checks.reduce(
  (acc, c) => ((acc[c.status] = (acc[c.status] ?? 0) + 1), acc),
  {},
);
const reportPath = process.env.FSAT_REPORT ?? "fsat-report.json";
writeFileSync(
  reportPath,
  JSON.stringify(
    { generatedAt: new Date().toISOString(), repos, levels, counts, checks },
    null,
    2,
  ) + "\n",
);

for (const c of checks) {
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
const journeyOpen = checks.some(
  (c) =>
    c.level === "journey" &&
    c.id.startsWith("journey.") &&
    /^journey\.\d\d$/.test(c.id) &&
    c.status !== "PASS",
);
console.log(
  journeyOpen
    ? "The whole system is NOT validated: some journey tests are not PASS."
    : "Every journey test passed.",
);

const blocking = checks.some(
  (c) => c.status === "FAIL" || c.status === "BLOCKED",
);
process.exit(blocking ? 1 : 0);
