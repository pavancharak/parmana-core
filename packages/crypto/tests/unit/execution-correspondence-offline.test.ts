import { describe, expect, it } from "vitest";

import type { ExecutionTrustRecord } from "@parmana/shared";

import { checkTrustRecordCorrespondenceOffline } from "../../src/ExecutionCorrespondenceOffline.js";

const AUTHORIZED_HASH = "hash-authorized";

function authorization() {
  return {
    payload: {
      nonce: "nonce-1",
      businessTransactionHash: AUTHORIZED_HASH,
      policyContentHash: "policy-hash",
      authorityGrant: { grantId: "grant-1" },
    },
  };
}

function correspondence(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    authorizationNonce: "nonce-1",
    authorizedContentHash: AUTHORIZED_HASH,
    dispatchedContentHash: AUTHORIZED_HASH,
    policyContentHash: "policy-hash",
    authorityGrantId: "grant-1",
    ...overrides,
  };
}

function execution(id: string, corr?: Record<string, unknown>) {
  return {
    executionId: id,
    evidence: corr === undefined ? undefined : { correspondence: corr },
  };
}

function record(
  executions: readonly unknown[],
  embedded: boolean = true,
): ExecutionTrustRecord {
  return {
    trustRecordId: "tr-1",
    executions,
    ...(embedded && { authorization: authorization() }),
  } as unknown as ExecutionTrustRecord;
}

describe("checkTrustRecordCorrespondenceOffline", () => {
  it("passes when every execution corresponds to the embedded authorization", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      record([execution("e1", correspondence())]),
    );

    expect(report.status).toBe("passed");
  });

  it("fails when a dispatched hash differs from the authorized hash", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      record([
        execution(
          "e1",
          correspondence({ dispatchedContentHash: "hash-changed" }),
        ),
      ]),
    );

    expect(report.status).toBe("failed");
  });

  it("fails when the record embeds no authorization", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      record([execution("e1", correspondence())], false),
    );

    expect(report.status).toBe("failed");
    expect(JSON.stringify(report)).toContain("no authorization");
  });

  it("reports not checked when the record has no executions", () => {
    expect(checkTrustRecordCorrespondenceOffline(record([])).status).toBe(
      "not_checked",
    );
  });

  it("reports not checked, not passed, for an execution without evidence", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      record([execution("e1")]),
    );

    expect(report.status).toBe("not_checked");
  });

  it("reports not checked, not passed, for evidence without correspondence fields", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      record([execution("e1", undefined)]),
    );

    expect(report.status).toBe("not_checked");
  });

  it("does not report passed when one execution passed and another is unchecked", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      record([execution("e1", correspondence()), execution("e2")]),
    );

    expect(report.status).toBe("not_checked");
  });

  it("reports failed even when another execution is unchecked", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      record([
        execution("e1", correspondence({ dispatchedContentHash: "other" })),
        execution("e2"),
      ]),
    );

    expect(report.status).toBe("failed");
  });
});

describe("checkTrustRecordCorrespondenceOffline: context digest", () => {
  const CONTEXT = "a".repeat(64);
  const OTHER_CONTEXT = "b".repeat(64);

  function withContext(digest: string | undefined) {
    return {
      payload: {
        ...authorization().payload,
        ...(digest !== undefined && { contextDigest: digest }),
      },
    };
  }

  function recordWithContext(
    executions: readonly unknown[],
    digest: string | undefined,
  ): ExecutionTrustRecord {
    return {
      trustRecordId: "tr-1",
      executions,
      authorization: withContext(digest),
    } as unknown as ExecutionTrustRecord;
  }

  it("passes and shows the signed digest when the record carries it unchanged", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      recordWithContext(
        [execution("e1", correspondence({ contextDigest: CONTEXT }))],
        CONTEXT,
      ),
    );

    expect(report.status).toBe("passed");
    expect(report.executions[0]?.contextDigest).toBe(CONTEXT);
  });

  it("fails when the authorization commits to a context the record omits", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      recordWithContext([execution("e1", correspondence())], CONTEXT),
    );

    expect(report.status).toBe("failed");
    expect(JSON.stringify(report)).toContain("contextDigest is missing");
  });

  it("fails when the record names a different context than the one signed", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      recordWithContext(
        [execution("e1", correspondence({ contextDigest: OTHER_CONTEXT }))],
        CONTEXT,
      ),
    );

    expect(report.status).toBe("failed");
    expect(JSON.stringify(report)).toContain("contextDigest differs");
  });

  it("fails when the record names a context the authorization never signed", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      recordWithContext(
        [execution("e1", correspondence({ contextDigest: CONTEXT }))],
        undefined,
      ),
    );

    expect(report.status).toBe("failed");
    expect(JSON.stringify(report)).toContain("authorization has none");
  });

  it("keeps passing records that carry no context on either side", () => {
    const report = checkTrustRecordCorrespondenceOffline(
      recordWithContext([execution("e1", correspondence())], undefined),
    );

    expect(report.status).toBe("passed");
    expect(report.executions[0]?.contextDigest).toBeUndefined();
  });
});
