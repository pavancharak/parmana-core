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

// A refusal counts only when the executor gave the reason the test is about.
const refused = (r) => r?.refused === true;
const executorSays = (r, pattern) =>
  pattern.test(r?.executorAnswer?.body ?? "");
const notRun = (r) => r === undefined || r === null;

// The verifier CLI's own answer, for a failed verifier test: its exit code and its error list.
const verifierDetail = (v) =>
  v === undefined
    ? "no verifier output"
    : `exit ${v.exitCode}; output: ${JSON.stringify(v.output?.errors ?? v.output ?? null).slice(0, 300)}; stderr: ${
        String(v.stderr ?? "")
          .trim()
          .slice(0, 300) || "(none)"
      }`;

const mappedTests = (j) => {
  const r = j.results;
  const valid = r["01"];
  return [
    {
      id: "01",
      name: "Valid authorized refund",
      evidence: [
        [
          "runtime decides and records; executor accepts; one refund created",
          notRun(valid)
            ? null
            : valid.refused === false &&
              valid.executorAnswer?.status === 200 &&
              valid.refundsCreated === 1,
        ],
      ],
    },
    {
      id: "02",
      name: "Refund above permitted limit",
      evidence: [
        [
          "runtime refuses above the policy maximum before any release",
          notRun(r["02"])
            ? null
            : refused(r["02"]) &&
              /above the maximum/.test(r["02"].reason ?? "") &&
              r["02"].releasesSent === 0 &&
              r["02"].refundsCreated === 0,
        ],
      ],
    },
    {
      id: "03",
      name: "Amount changed after authorization",
      evidence: [
        [
          "amount changed in transit; executor refuses on the signature; no refund",
          notRun(r["03"])
            ? null
            : refused(r["03"]) &&
              executorSays(r["03"], /signature does not verify/) &&
              r["03"].refundsCreated === 0,
        ],
      ],
    },
    {
      id: "04",
      name: "Vendor changed after authorization",
      evidence: [
        [
          "target changed in transit; executor refuses on the signature; no refund",
          notRun(r["04"])
            ? null
            : refused(r["04"]) &&
              executorSays(r["04"], /signature does not verify/) &&
              r["04"].refundsCreated === 0,
        ],
      ],
    },
    {
      id: "05",
      name: "Replay the same authorization",
      evidence: [
        [
          "the same signed release sent again; executor answers from its ledger; no second refund",
          notRun(r["05"])
            ? null
            : r["05"].httpStatus === 200 && r["05"].refundsCreated === 0,
        ],
      ],
    },
    {
      id: "06",
      name: "Expired authorization",
      evidence: [
        [
          "release signed two hours in the past; executor refuses on expiry; no refund",
          notRun(r["06"])
            ? null
            : refused(r["06"]) &&
              executorSays(r["06"], /expired/) &&
              r["06"].refundsCreated === 0,
        ],
      ],
    },
    {
      id: "08",
      name: "Invalid signature",
      evidence: [
        [
          "one signature character changed; executor refuses; no refund",
          notRun(r["08"])
            ? null
            : refused(r["08"]) &&
              executorSays(r["08"], /signature does not verify/) &&
              r["08"].refundsCreated === 0,
        ],
      ],
    },
    {
      id: "09",
      name: "Wrong audience",
      evidence: [
        [
          "release names another endpoint; executor refuses on audience; no refund",
          notRun(r["09"])
            ? null
            : refused(r["09"]) &&
              executorSays(r["09"], /is not this endpoint/) &&
              r["09"].refundsCreated === 0,
        ],
      ],
    },
    {
      id: "07",
      name: "Revoked authority",
      evidence: [
        [
          "a revoked grant: the runtime refuses as revoked before release; no release sent",
          notRun(r["07"])
            ? null
            : refused(r["07"].revoked) &&
              /was revoked/.test(r["07"].revoked.reason ?? "") &&
              r["07"].revoked.releasesSent === 0,
        ],
        [
          "control: an active grant for the same caller and amount is released once",
          notRun(r["07"])
            ? null
            : r["07"].control.refused === false &&
              r["07"].control.releasesSent === 1,
        ],
      ],
    },
    {
      id: "10",
      name: "Policy changed after authorization",
      evidence: [
        [
          "the gateway recomputes the policy hash at release and refuses the mismatch; no release",
          notRun(r["10"])
            ? null
            : r["10"].changed.valid === false &&
              r["10"].changed.policyContentMismatch === true &&
              r["10"].changed.connectorCalls === 0,
        ],
        [
          "control: the same authorization is released once under the unchanged policy",
          notRun(r["10"])
            ? null
            : r["10"].control.released === true &&
              r["10"].control.connectorCalls === 1,
        ],
      ],
    },
    {
      id: "11",
      name: "Concurrent duplicate requests",
      evidence: [
        [
          "five concurrent submissions of one transaction: one accepted, four refused as duplicates, one connector call",
          notRun(r["11"])
            ? null
            : r["11"].concurrent.attempts === 5 &&
              r["11"].concurrent.accepted === 1 &&
              r["11"].concurrent.refusedAsDuplicate === 4 &&
              r["11"].concurrent.otherRefusals.length === 0 &&
              r["11"].concurrent.connectorCalls === 1,
        ],
        [
          "control: a single submission is accepted and released once",
          notRun(r["11"])
            ? null
            : r["11"].control.accepted === 1 &&
              r["11"].control.connectorCalls === 1,
        ],
      ],
    },
    {
      id: "12",
      name: "Executor restart",
      // A run without a disposable database is BLOCKED, and a run on a database that already
      // held the release cannot show the first refund, so it is INCONCLUSIVE.
      override: (() => {
        const x = r["12"];
        if (x === undefined) return undefined;
        if (x.status === "BLOCKED")
          return { status: "BLOCKED", reason: x.reason };
        if (x.firstRefunds !== 1)
          return {
            status: "INCONCLUSIVE",
            reason: `the first run made ${x.firstRefunds} refund(s) with status ${x.firstStatus ?? "none"}: ${String(x.firstBody ?? "").slice(0, 300)}`,
          };
        return undefined;
      })(),
      evidence: [
        [
          "replayed after restart: stored answer (200), no second refund, first run made one refund",
          notRun(r["12"]) || r["12"].status === "BLOCKED"
            ? null
            : r["12"].firstStatus === 200 &&
              r["12"].firstRefunds === 1 &&
              r["12"].replayStatus === 200 &&
              r["12"].refundsAfterRestart === 0,
        ],
      ],
    },
    {
      id: "13",
      name: "Provider timeout",
      detail: () =>
        `first answer ${r["13"]?.firstStatus}; refunds at the provider after the timeout: ${r["13"]?.refundsAfterTimeout}; replay answer ${r["13"]?.replayStatus}; refunds after the replay: ${r["13"]?.refundsAfterReplay}`,
      // The executor must answer 502 EXECUTION_OUTCOME_UNKNOWN. A 200 with success false would
      // hide a refund that may exist at the provider, so it is a failure, not a known outcome.
      evidence: [
        [
          "the executor answered 502 EXECUTION_OUTCOME_UNKNOWN, not a known failure or success, after the provider was slower than its budget; one refund exists at the provider; a replay created no second refund",
          notRun(r["13"])
            ? null
            : r["13"].firstUnknown === true &&
              r["13"].refundsAfterTimeout === 1 &&
              r["13"].refundsAfterReplay === 1,
        ],
      ],
    },
    {
      id: "14",
      detail: () => verifierDetail(r["14"]?.verifier),
      name: "Tamper with evidence",
      evidence: [
        [
          "one amount changed in the trust record; the verifier rejects it",
          notRun(r["14"])
            ? null
            : r["14"].tamperedChanged === true &&
              r["14"].verifier?.exitCode !== 0 &&
              r["14"].verifier?.output?.valid === false,
        ],
      ],
    },
    {
      id: "15",
      detail: () => verifierDetail(r["15"]?.verifier),
      name: "Independent verification",
      evidence: [
        [
          "the verifier CLI accepts the run's record with core's public key; correspondence passed",
          notRun(r["15"])
            ? null
            : r["15"].verifier?.exitCode === 0 &&
              r["15"].verifier?.output?.valid === true &&
              r["15"].verifier?.output?.correspondence?.status === "passed",
        ],
      ],
    },
  ];
};

const notMapped = {};

if (levels.includes("journey")) {
  const journey = runStageAJourney();
  const tests = mappedTests(journey);

  for (const m of tests) {
    const failed = m.evidence.filter(([, ok]) => ok === false).map(([d]) => d);
    const missing = m.evidence.filter(([, ok]) => ok === null).map(([d]) => d);
    const status = m.override
      ? m.override.status
      : failed.length
        ? "FAIL"
        : missing.length
          ? "NOT TESTED"
          : "PASS";
    const detail = failed.length && m.detail ? ` Detail: ${m.detail()}` : "";
    const reason = m.override
      ? m.override.reason
      : failed.length
        ? `failed: ${failed.join("; ")}.${detail}`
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
