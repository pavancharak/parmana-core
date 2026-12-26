import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import app from "../test-app.js";
import { createBusinessTransaction } from "../fixtures/business-transaction.js";
import { seedPolicyGovernanceApprovals } from "../../../../test-support/policy-governance.js";
import { withTestApproval } from "../../../../test-support/approvals.js";

/**
 * The server writes a signed record with no outbound network. Run inside a network namespace
 * with no outbound route (operator runbook NO-NETWORK-TEST (private repository)). Executing a transaction
 * must store its Execution Trust Record in this process, with a SHA-256 hash, and the record
 * must be readable back from this server.
 */
beforeAll(async () => {
  await seedPolicyGovernanceApprovals();
});

describe("the server writes a signed record with no outbound network", () => {
  it("executes a transaction and stores its Execution Trust Record", async () => {
    const transaction = await withTestApproval(
      await createBusinessTransaction(),
    );

    const executed = await request(app).post("/execute").send(transaction);
    expect(executed.status).toBe(200);
    const trustRecordId = executed.body.trustRecordId;
    expect(typeof trustRecordId).toBe("string");

    const listed = await request(app).get("/trust-records");
    expect(listed.status).toBe(200);

    const record = (
      listed.body as Array<{ trustRecordId: string; trustRecordHash: string }>
    ).find((item) => item.trustRecordId === trustRecordId);
    expect(record).toBeDefined();
    expect(record?.trustRecordHash).toMatch(/^[0-9a-f]{64}$/);
  });
});
