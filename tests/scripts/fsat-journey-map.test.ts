import { describe, expect, it } from "vitest";

// The FSAT journey's expected outcomes. These guards fail when an expected answer changes by accident:
// a test dropped from the journey, a predicate loosened, or a status that no longer follows from the
// evidence. The fixtures are the results a passing run produces. A change to a predicate must also
// change the fixture, on purpose.
import {
  checkOf,
  mappedTests,
  notMapped,
} from "../../scripts/fsat/lib/journey-map.mjs";

const ALL_IDS = [
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
];

const REFUSED_SIGNATURE = {
  refused: true,
  executorAnswer: {
    status: 403,
    body: '{"error":"release refused","errors":["the signature does not verify"]}',
  },
  refundsCreated: 0,
};

// The results a passing run produces, one entry per test id.
function passingResults(): Record<string, unknown> {
  return {
    "01": {
      refused: false,
      executorAnswer: { status: 200 },
      refundsCreated: 1,
    },
    "02": {
      refused: true,
      reason: "the amount 12000 is above the maximum 10000",
      releasesSent: 0,
      refundsCreated: 0,
    },
    "03": REFUSED_SIGNATURE,
    "04": REFUSED_SIGNATURE,
    "05": { httpStatus: 200, refundsCreated: 0 },
    "06": {
      refused: true,
      executorAnswer: {
        status: 403,
        body: '{"errors":["the release expired at 2027-01-01T00:00:00.000Z"]}',
      },
      refundsCreated: 0,
    },
    "07": {
      revoked: {
        refused: true,
        reason: 'the grant of "agent" was revoked',
        releasesSent: 0,
      },
      control: { refused: false, releasesSent: 1 },
    },
    "08": REFUSED_SIGNATURE,
    "09": {
      refused: true,
      executorAnswer: {
        status: 403,
        body: '{"errors":["release.audience \\"https://other.example/execute\\" is not this endpoint"]}',
      },
      refundsCreated: 0,
    },
    "10": {
      changed: { valid: false, policyContentMismatch: true, connectorCalls: 0 },
      control: { released: true, connectorCalls: 1 },
    },
    "11": {
      concurrent: {
        attempts: 5,
        accepted: 1,
        refusedAsDuplicate: 4,
        otherRefusals: [],
        connectorCalls: 1,
      },
      control: { accepted: 1, connectorCalls: 1 },
    },
    "12": {
      status: "RUN",
      firstStatus: 200,
      firstRefunds: 1,
      replayStatus: 200,
      refundsAfterRestart: 0,
    },
    "13": {
      status: "RUN",
      firstStatus: 502,
      firstUnknown: true,
      refundsAfterTimeout: 1,
      replayStatus: 200,
      refundsAfterReplay: 1,
    },
    "14": {
      tamperedChanged: true,
      verifier: { exitCode: 1, output: { valid: false } },
    },
    "15": {
      verifier: {
        exitCode: 0,
        output: { valid: true, correspondence: { status: "passed" } },
      },
    },
  };
}

// Builds the mapped checks from a results object, and returns the status of each by test id.
function statusesFor(results: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of mappedTests(results)) out[m.id] = checkOf(m).status;
  return out;
}

describe("FSAT journey coverage guard", () => {
  it("maps every planned test, 01 to 15, exactly once", () => {
    const ids = mappedTests(passingResults())
      .map((m: { id: string }) => m.id)
      .sort();
    expect(ids).toEqual(ALL_IDS);
  });

  it("does not leave any planned test to 'not mapped'", () => {
    expect(Object.keys(notMapped)).toEqual([]);
  });
});

describe("FSAT journey expected-outcome guard", () => {
  it("a passing run makes every test PASS", () => {
    const statuses = statusesFor(passingResults());
    expect(statuses).toEqual(
      Object.fromEntries(ALL_IDS.map((id) => [id, "PASS"])),
    );
  });

  it("a test whose result is missing is NOT TESTED, not PASS", () => {
    const results = passingResults();
    delete results["05"];
    expect(statusesFor(results)["05"]).toBe("NOT TESTED");
  });

  it("a replay that creates a second refund fails test 05", () => {
    const results = passingResults();
    results["05"] = { httpStatus: 200, refundsCreated: 1 };
    expect(statusesFor(results)["05"]).toBe("FAIL");
  });

  it("a signature refusal that gives another reason fails test 03", () => {
    const results = passingResults();
    results["03"] = {
      ...REFUSED_SIGNATURE,
      executorAnswer: { status: 403, body: '{"errors":["amount mismatch"]}' },
    };
    expect(statusesFor(results)["03"]).toBe("FAIL");
  });

  it("a control that is not released fails test 07", () => {
    const results = passingResults();
    results["07"] = {
      ...(results["07"] as object),
      control: { refused: false, releasesSent: 0 },
    };
    expect(statusesFor(results)["07"]).toBe("FAIL");
  });

  it("test 11 fails if one duplicate reaches the connector", () => {
    const results = passingResults();
    results["11"] = {
      ...(results["11"] as object),
      concurrent: {
        attempts: 5,
        accepted: 1,
        refusedAsDuplicate: 4,
        otherRefusals: [],
        connectorCalls: 2,
      },
    };
    expect(statusesFor(results)["11"]).toBe("FAIL");
  });

  it("test 12 fails when the replay after restart creates a refund", () => {
    const results = passingResults();
    results["12"] = {
      ...(results["12"] as object),
      refundsAfterRestart: 1,
    };
    expect(statusesFor(results)["12"]).toBe("FAIL");
  });

  it("test 12 is BLOCKED without a database, and is not PASS", () => {
    const results = passingResults();
    results["12"] = {
      status: "BLOCKED",
      reason: "FSAT_DATABASE_URL is not set",
    };
    expect(statusesFor(results)["12"]).toBe("BLOCKED");
  });

  it("test 13 fails on a 200 answer, the known-failure answer a stale build gave", () => {
    const results = passingResults();
    results["13"] = {
      ...(results["13"] as object),
      firstStatus: 200,
      firstUnknown: false,
    };
    expect(statusesFor(results)["13"]).toBe("FAIL");
  });

  it("test 13 fails when the replay creates a second refund", () => {
    const results = passingResults();
    results["13"] = {
      ...(results["13"] as object),
      refundsAfterReplay: 2,
    };
    expect(statusesFor(results)["13"]).toBe("FAIL");
  });

  it("test 14 fails when the verifier accepts the tampered record", () => {
    const results = passingResults();
    results["14"] = {
      tamperedChanged: true,
      verifier: { exitCode: 0, output: { valid: true } },
    };
    expect(statusesFor(results)["14"]).toBe("FAIL");
  });

  it("test 15 fails when the correspondence check did not pass", () => {
    const results = passingResults();
    results["15"] = {
      verifier: {
        exitCode: 0,
        output: { valid: true, correspondence: { status: "failed" } },
      },
    };
    expect(statusesFor(results)["15"]).toBe("FAIL");
  });
});
