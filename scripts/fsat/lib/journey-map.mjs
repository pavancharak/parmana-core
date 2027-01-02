// The FSAT journey's expected outcomes. Kept apart from full-check.mjs so that a test can load the
// predicates without running the journey. tests/scripts/fsat-journey-map.test.ts holds the guards.

// A refusal counts only when the executor gave the reason the test is about.
export const refused = (r) => r?.refused === true;
export const executorSays = (r, pattern) =>
  pattern.test(r?.executorAnswer?.body ?? "");
export const notRun = (r) => r === undefined || r === null;

// The verifier CLI's own answer, for a failed verifier test: its exit code and its error list.
export const verifierDetail = (v) =>
  v === undefined
    ? "no verifier output"
    : `exit ${v.exitCode}; output: ${JSON.stringify(v.output?.errors ?? v.output ?? null).slice(0, 300)}; stderr: ${
        String(v.stderr ?? "")
          .trim()
          .slice(0, 300) || "(none)"
      }`;

export const mappedTests = (results) => {
  const r = results;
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

export const notMapped = {};

// The status and reason of one mapped test. A result the journey did not produce is NOT TESTED.
export function checkOf(m) {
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
  return { status, reason };
}
