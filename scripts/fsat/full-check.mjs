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
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

// Journey evidence. Each result comes from a real run of an existing suite.
function runCoreExample() {
  if (!existsSync(repos.core))
    return { ok: false, exitCode: null, scenarios: {} };
  const result = spawnSync(
    "npx",
    ["tsx", "scripts/run-examples.ts", "04-verified-execution"],
    {
      cwd: repos.core,
      encoding: "utf8",
      shell,
      maxBuffer: 64 * 1024 * 1024,
      timeout: 30 * 60 * 1000,
    },
  );
  const lines = `${result.stdout ?? ""}${result.stderr ?? ""}`
    .split("\n")
    .map((l) => l.trim());
  const find = (n) =>
    lines.find((l) => new RegExp(`^${n}\\. `).test(l)) ?? null;
  return {
    ok: result.status === 0,
    exitCode: result.status,
    scenarios: { 1: find(1), 2: find(2), 3: find(3), 5: find(5) },
  };
}

function runExecutorE2e() {
  if (!existsSync(repos.executor))
    return { ok: false, exitCode: null, titles: {} };
  const json = join(repos.executor, "fsat-e2e.json");
  // The config aliases @parmana/* to core's built packages, so the suite tests the code on core's checkout.
  const result = spawnSync(
    "npx",
    [
      "vitest",
      "run",
      "--config",
      "vitest.core.config.mjs",
      "--reporter=json",
      `--outputFile=${json}`,
    ],
    {
      cwd: repos.executor,
      encoding: "utf8",
      shell,
      env: { ...process.env, PARMANA_CORE_DIR: repos.core },
      timeout: 10 * 60 * 1000,
    },
  );
  if (!existsSync(json))
    return { ok: false, exitCode: result.status, titles: {} };
  const parsed = JSON.parse(readFileSync(json, "utf8"));
  rmSync(json, { force: true });
  const titles = {};
  for (const file of parsed.testResults)
    for (const a of file.assertionResults) titles[a.title] = a.status;
  return { ok: result.status === 0, exitCode: result.status, titles };
}

const E2E = {
  approved:
    "runs an approved action and returns parmana-core's expected result",
  changed: "refuses an action whose parameters were changed after approval",
  replay: "refuses the same approved action a second time",
};

if (levels.includes("journey")) {
  const core = runCoreExample();
  const executor = runExecutorE2e();
  const scenario = (n) => core.scenarios[n] ?? null;
  const title = (t) => executor.titles[t] ?? null;
  // true = passed, false = failed, null = not run or not found.
  const asCheck = (t) =>
    title(t) === "passed" ? true : title(t) === "failed" ? false : null;

  // Each journey test lists its evidence as [description, result].
  const mapped = [
    {
      id: "01",
      name: "Valid authorized refund",
      evidence: [
        [
          "core scenario 1: valid envelope accepted",
          scenario(1) ? scenario(1).includes("HTTP 200") : null,
        ],
        ["executor: approved action runs", asCheck(E2E.approved)],
      ],
    },
    {
      id: "03",
      name: "Amount changed after authorization",
      evidence: [
        [
          "core scenario 5: authorized then modified, rejected at the Gateway",
          scenario(5) ? scenario(5).includes("rejected at the Gateway") : null,
        ],
        ["executor: changed parameters refused", asCheck(E2E.changed)],
      ],
    },
    {
      id: "05",
      name: "Replay the same authorization",
      evidence: [
        [
          "core scenario 2: replayed envelope rejected",
          scenario(2) ? scenario(2).includes("HTTP 403") : null,
        ],
        ["executor: second use refused", asCheck(E2E.replay)],
      ],
    },
    {
      id: "08",
      name: "Invalid signature",
      evidence: [
        [
          "core scenario 3: tampered payload rejected",
          scenario(3) ? scenario(3).includes("HTTP 403") : null,
        ],
      ],
    },
  ];

  const notMapped = {
    "02": "Refund above permitted limit: unit tests only, not on the journey",
    "04": "Vendor changed after authorization: unit tests only, not on the journey",
    "06": "Expired authorization: unit tests only, not on the journey",
    "07": "Revoked authority: unit tests only, not on the journey",
    "09": "Wrong audience: unit tests only, not on the journey",
    10: "Policy hash changed: unit tests only, not on the journey",
    11: "Concurrent duplicate requests: unit tests only, not on the journey",
    12: "Executor restart: not covered on the journey",
    13: "Provider timeout: unit tests only, not on the journey",
    14: "Tamper with evidence: verifier tests use records built in tests, not a record from a run",
    15: "Independent verification: no record from a run has been verified independently",
  };

  for (const m of mapped) {
    const failed = m.evidence.filter(([, ok]) => ok === false).map(([d]) => d);
    const missing = m.evidence.filter(([, ok]) => ok === null).map(([d]) => d);
    const status = failed.length
      ? "FAIL"
      : missing.length
        ? "NOT TESTED"
        : "PASS";
    const reason = failed.length
      ? `failed: ${failed.join("; ")}`
      : missing.length
        ? `not run: ${missing.join("; ")}`
        : m.evidence.map(([d]) => d).join("; ");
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
    id: "journey.evidence",
    level: "journey",
    status: core.ok && executor.ok ? "PASS" : "FAIL",
    reason: `core example exit ${core.exitCode ?? "n/a"}; executor e2e exit ${executor.exitCode ?? "n/a"}. The executor e2e runs against core's built packages (vitest.core.config.mjs).`,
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
