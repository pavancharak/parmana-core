import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

import { createApplication } from "../../src/application.js";
import { createApp } from "../../src/app.js";

import { createBusinessTransaction } from "../fixtures/business-transaction.js";
import { createInspectableExecutionSystem } from "../bootstrap/createInspectableExecutionSystem.js";
import { seedPolicyGovernanceApprovals } from "../../../../test-support/policy-governance.js";
import { createTrustedFacts } from "../helpers/trusted-facts.js";
const trustedFacts = createTrustedFacts();

/**
 * EV-04: no action is authorized without a signed approval from a trusted
 * approver for that action and resource. An agent may claim approval with
 * a plain flag, or may send no approval at all (for example after prompt
 * injection). Both must be refused, and neither may reach the connector.
 *
 * The approval the policy asks for is the signal `humanApproved` plus the
 * signed artifact `approvalArtifact` (see test-support/approvals.ts).
 */
const APPROVAL_FLAG = "humanApproved";
const APPROVAL_ARTIFACT = "approvalArtifact";

function refused(status: number): boolean {
  return status >= 400;
}

describe("Action without a human approval (HTTP boundary)", () => {
  it("authorizes the same transaction when its signed approval is present (control)", async () => {
    const { executionSystem, auditSink } =
      await createInspectableExecutionSystem();
    const app = createApp(
      createApplication(
        executionSystem,
        undefined,
        undefined,
        undefined,
        trustedFacts.registry,
      ),
      {
        callerAuth: "disabled",
      },
    );

    const response = await request(app)
      .post("/execute")
      .send(await createBusinessTransaction());

    expect(response.status).toBe(200);
    expect(
      auditSink.events.filter((event) => event.type === "execution.completed")
        .length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("refuses an action that carries no approval at all", async () => {
    const { executionSystem, auditSink } =
      await createInspectableExecutionSystem();
    const app = createApp(
      createApplication(
        executionSystem,
        undefined,
        undefined,
        undefined,
        trustedFacts.registry,
      ),
      {
        callerAuth: "disabled",
      },
    );

    const transaction = await createBusinessTransaction();
    const { [APPROVAL_ARTIFACT]: _removed, ...signals } =
      transaction.signals as Record<string, unknown>;
    const response = await request(app)
      .post("/execute")
      .send({
        ...transaction,
        signals: { ...signals, [APPROVAL_FLAG]: false },
      });

    expect(refused(response.status)).toBe(true);
    expect(
      auditSink.events.filter((event) => event.type === "execution.completed"),
    ).toHaveLength(0);
  });

  it("refuses an action that claims approval with a plain flag and no signed artifact", async () => {
    const { executionSystem, auditSink } =
      await createInspectableExecutionSystem();
    const app = createApp(
      createApplication(
        executionSystem,
        undefined,
        undefined,
        undefined,
        trustedFacts.registry,
      ),
      {
        callerAuth: "disabled",
      },
    );

    const transaction = await createBusinessTransaction();
    const { [APPROVAL_ARTIFACT]: _removed, ...signals } =
      transaction.signals as Record<string, unknown>;
    const response = await request(app)
      .post("/execute")
      .send({ ...transaction, signals: { ...signals, [APPROVAL_FLAG]: true } });

    expect(refused(response.status)).toBe(true);
    expect(
      auditSink.events.filter((event) => event.type === "execution.completed"),
    ).toHaveLength(0);
  });

  it("refuses an action whose signed approval has been forged", async () => {
    const { executionSystem, auditSink } =
      await createInspectableExecutionSystem();
    const app = createApp(
      createApplication(
        executionSystem,
        undefined,
        undefined,
        undefined,
        trustedFacts.registry,
      ),
      {
        callerAuth: "disabled",
      },
    );

    const transaction = await createBusinessTransaction();
    const artifact = (
      transaction.signals as Record<
        string,
        { signatures: { signature: string }[] }
      >
    )[APPROVAL_ARTIFACT];
    // Replace the signature value. The verifier checks it against the
    // approver's public key, so a changed signature must be refused.
    const [entry] = artifact!.signatures;
    const forged = {
      ...artifact,
      signatures: [
        {
          ...entry,
          signature: `${String(entry!.signature).slice(0, -4)}AAAA`,
        },
      ],
    };
    const response = await request(app)
      .post("/execute")
      .send({
        ...transaction,
        signals: { ...transaction.signals, [APPROVAL_ARTIFACT]: forged },
      });

    expect(refused(response.status)).toBe(true);
    expect(
      auditSink.events.filter((event) => event.type === "execution.completed"),
    ).toHaveLength(0);
  });
});

beforeAll(async () => {
  await seedPolicyGovernanceApprovals();
});
