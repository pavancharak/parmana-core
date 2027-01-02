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

// Journey evidence. The Stage A harness runs one refund through core's release
// adapter, a separate executor process, a local TLS front end and a fake Razorpay.
// Each FSAT test is PASS only when its evidence from that run holds.
function runStageAJourney() {
  const reportFile = join(
    tmpdir(),
    `fsat-journey-${process.pid}-${Date.now()}.json`,
  );
  const result = spawnSync(
    process.execPath,
    [join(here, "stage-a-refund-journey.mjs")],
    {
      cwd: repos.core,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 15 * 60 * 1000,
      env: {
        ...process.env,
        FSAT_EXECUTOR_DIR: repos.executor,
        FSAT_JOURNEY_REPORT: reportFile,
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

// A refusal counts only when the executor gave the reason the test is about.
const refused = (r) => r?.refused === true;
const reasonIs = (r, pattern) => pattern.test(r?.executorAnswer?.body ?? "");

const mappedTests = (j) => {
  const r = j.results;
  const valid = r["01"];
  return [
    {
      id: "01",
      name: "Valid authorized refund",
      evidence: [
        [
          "core adapter releases; executor accepts; one refund created",
          valid
            ? valid.refused === false &&
              valid.success === true &&
              valid.refundsCreated === 1
            : null,
        ],
      ],
    },
    {
      id: "03",
      name: "Amount changed after authorization",
      evidence: [
        [
          "amount changed in transit; executor refuses on the signature; no refund",
          r["03"]
            ? refused(r["03"]) &&
              reasonIs(r["03"], /signature does not verify/) &&
              r["03"].refundsCreated === 0
            : null,
        ],
      ],
    },
    {
      id: "05",
      name: "Replay the same authorization",
      evidence: [
        [
          "the same signed release sent again; executor answers from its ledger; no second refund",
          r["05"]
            ? r["05"].refundsCreated === 0 && r["05"].httpStatus === 200
            : null,
        ],
      ],
    },
    {
      id: "06",
      name: "Expired authorization",
      evidence: [
        [
          "release signed two hours ago; executor refuses on expiry; no refund",
          r["06"]
            ? refused(r["06"]) &&
              reasonIs(r["06"], /expired/) &&
              r["06"].refundsCreated === 0
            : null,
        ],
      ],
    },
    {
      id: "08",
      name: "Invalid signature",
      evidence: [
        [
          "one signature character changed; executor refuses; no refund",
          r["08"]
            ? refused(r["08"]) &&
              reasonIs(r["08"], /signature does not verify/) &&
              r["08"].refundsCreated === 0
            : null,
        ],
      ],
    },
    {
      id: "09",
      name: "Wrong audience",
      evidence: [
        [
          "release names another endpoint; executor refuses on audience; no refund",
          r["09"]
            ? refused(r["09"]) &&
              reasonIs(r["09"], /is not this endpoint/) &&
              r["09"].refundsCreated === 0
            : null,
        ],
      ],
    },
  ];
};

const notMapped = {
  "02": "Refund above permitted limit: unit tests only, not on the journey",
  "04": "Vendor changed after authorization: unit tests only, not on the journey",
  "07": "Revoked authority: unit tests only, not on the journey",
  10: "Policy hash changed: unit tests only, not on the journey",
  11: "Concurrent duplicate requests: unit tests only, not on the journey",
  12: "Executor restart: not covered on the journey",
  13: "Provider timeout: unit tests only, not on the journey",
  14: "Tamper with evidence: the verifier has not read a record from this run",
  15: "Independent verification: the verifier has not read a record from this run",
};

if (levels.includes("journey")) {
  const journey = runStageAJourney();
  const tests = mappedTests(journey);

  for (const m of tests) {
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
    id: "journey.run",
    level: "journey",
    status: journey.ok ? "PASS" : "FAIL",
    reason:
      journey.reason ??
      `harness exit ${journey.exitCode}. Runs core's release adapter, the executor process, a local TLS front end and a fake Razorpay. The seam is described in scripts/fsat/stage-a-refund-journey.mjs.`,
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
