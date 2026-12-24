import { createPublicKey } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ApprovalVerifier,
  StaticApprovalIssuerRegistry,
} from "@parmana/approval";
import {
  APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  verifyExecutionTrustRecordOffline,
} from "@parmana/crypto";
import {
  StaticBusinessSignalSourceRegistry,
  type BusinessSignalSource,
} from "@parmana/runtime";
import { MemoryApprovalNonceLedger } from "@parmana/storage";
import type { BusinessTransaction } from "@parmana/shared";

import { createApp } from "../../packages/api/src/app.js";
import { createApplication } from "../../packages/api/src/application.js";
import { createInspectableExecutionSystem } from "../../packages/api/tests/bootstrap/createInspectableExecutionSystem.js";
import { seedPolicyGovernanceApprovals } from "../../test-support/policy-governance.js";

import {
  REFUND_APPROVAL_ACTION,
  parseRefundApprovalArguments,
} from "../approve-refund.js";
import { generateApproverKey } from "../generate-approver-key.js";
import { signApproval } from "../sign-approval.js";

/**
 * C5: a refund request carrying a command-signed approval, through the HTTP
 * boundary. The approval is produced by scripts/approve-refund.ts exactly as a
 * manager would run it. The server verifies it with the approver's public key
 * (not a test signer) and the shipped refund-authorization/2.0.0 policy decides.
 */

const APPROVER = { approverId: "manager-priya", keyId: "manager-priya-key-1" };
const PAYMENT = "pay_1042";
// Within the 2.0.0 maximum of 50,000 (refuse-above-maximum).
const AMOUNT = 40_000;
const REFUND_POLICY_REFERENCE = {
  name: "refund-authorization",
  version: "2.0.0",
  schemaVersion: "1.0.0",
};

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

beforeAll(async () => {
  await seedPolicyGovernanceApprovals();
});

interface ApproverKey {
  readonly dir: string;
  readonly publicKeyPath: string;
  readonly privateKeyPath: string;
}

function makeApproverKey(): ApproverKey {
  const dir = mkdtempSync(join(tmpdir(), "parmana-refund-api-"));
  dirs.push(dir);
  const files = generateApproverKey(dir, APPROVER.approverId, APPROVER.keyId);
  return {
    dir,
    publicKeyPath: files.publicKeyPath,
    privateKeyPath: files.privateKeyPath,
  };
}

/**
 * The manager's signing step, as scripts/approve-refund.ts runs it. The
 * reviewed request is written to a file: the action, the payment (the intent
 * target) and the amount (the intent parameters).
 */
async function managerSignsRefund(
  key: ApproverKey,
  reviewed: { readonly target: string; readonly amount: number },
) {
  const requestPath = join(key.dir, `request-${crypto.randomUUID()}.json`);
  writeFileSync(
    requestPath,
    JSON.stringify({
      action: REFUND_APPROVAL_ACTION,
      intentTarget: reviewed.target,
      intentParameters: { amount: reviewed.amount },
    }),
  );

  const parsed = parseRefundApprovalArguments([
    "--private-key-file",
    key.privateKeyPath,
    "--approver-id",
    APPROVER.approverId,
    "--key-id",
    APPROVER.keyId,
    "--capability",
    REFUND_APPROVAL_ACTION,
    "--resource-id",
    reviewed.target,
    "--request-file",
    requestPath,
    "--max-amount",
    String(AMOUNT),
    "--confirm-amount",
    String(reviewed.amount),
  ]);

  return JSON.parse(JSON.stringify(await signApproval(parsed)));
}

/** The server's approval trust: only the approver whose key the test made. */
function serverApprovalVerifier(key: ApproverKey): ApprovalVerifier {
  return new ApprovalVerifier({
    crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
    issuerRegistry: new StaticApprovalIssuerRegistry([
      {
        approverId: APPROVER.approverId,
        keyId: APPROVER.keyId,
        publicKey: createPublicKey(readFileSync(key.publicKeyPath, "utf8")),
        revoked: false,
        capabilities: [REFUND_APPROVAL_ACTION],
      },
    ]),
    nonceStore: new MemoryApprovalNonceLedger(),
  });
}

/**
 * The eligibility source the 2.0.0 policy names: it answers the claim subject.eligible for the
 * payment (the target), and the answer is what the policy's `eligible` signal becomes.
 */
function eligibilitySource(refundable: boolean): BusinessSignalSource {
  return {
    name: "eligibility-source",
    async resolve(query) {
      if (
        query.signalKey !== "eligible" ||
        query.claim !== "subject.eligible"
      ) {
        return { kind: "not_found", reason: `no fact ${query.signalKey}` };
      }
      return {
        kind: "observed",
        value: refundable,
        sourceIdentity: "eligibility-source",
        observedAt: new Date(),
        validUntil: new Date(Date.now() + 60_000),
      };
    },
  };
}

interface Run {
  readonly app: ReturnType<typeof createApp>;
  readonly auditSink: { readonly events: readonly { type: string }[] };
  /** How many times the refund connector actually ran. */
  readonly connectorCalls: { count: number };
}

async function buildApp(
  key: ApproverKey,
  refundable = true,
  providerTimeout = false,
): Promise<Run> {
  const connectorCalls = { count: 0 };
  const { executionSystem, auditSink } = await createInspectableExecutionSystem(
    {
      capability: REFUND_APPROVAL_ACTION,
      executor: {
        async execute(executableContent) {
          connectorCalls.count += 1;
          if (providerTimeout) {
            throw new Error("provider timeout");
          }
          return {
            ...executableContent,
            success: true,
            executedAt: new Date(),
            metadata: {},
          };
        },
      },
    },
  );
  const application = createApplication(
    executionSystem,
    serverApprovalVerifier(key),
    undefined,
    undefined,
    new StaticBusinessSignalSourceRegistry([eligibilitySource(refundable)]),
  );
  return {
    app: createApp(application, { callerAuth: "disabled" }),
    auditSink,
    connectorCalls,
  };
}

/**
 * The transaction an agent sends. The policy binds amount to intent.parameters.amount, so the
 * caller's declared amount must match the intent.
 */
function refundTransaction(
  approval: unknown,
  overrides: { readonly target?: string; readonly amount?: number } = {},
): BusinessTransaction {
  const businessTransactionId = crypto.randomUUID();
  const authorityId = crypto.randomUUID();
  const authorizationId = crypto.randomUUID();
  const intentId = crypto.randomUUID();
  const target = overrides.target ?? PAYMENT;
  const amount = overrides.amount ?? AMOUNT;

  return {
    businessTransactionId,
    metadata: {
      businessTransactionId,
      correlationId: crypto.randomUUID(),
      createdBy: "refund-api-test",
      createdAt: new Date(),
    },
    authority: {
      authorityId,
      authorityType: "USER",
      principalId: "refund-agent",
      displayName: "Refund agent",
      issuedAt: new Date(),
    },
    authorization: {
      authorizationId,
      authorityId,
      purpose: "Refund a payment",
      authorizedAt: new Date(),
    },
    intent: {
      intentId,
      authorizationId,
      action: REFUND_APPROVAL_ACTION,
      target,
      parameters: Object.freeze({ amount }),
      createdAt: new Date(),
    },
    policy: REFUND_POLICY_REFERENCE,
    // The caller declares only the amount the policy binds. Eligibility and the signed
    // approval are established by the server, never declared here.
    // signedApproval is declared, and the approval artifact is what verifies it.
    signals: {
      amount,
      signedApproval: true,
      approvalArtifact: approval,
    },
    decision: { outcome: "APPROVED" },
    status: "APPROVED",
    createdAt: new Date(),
  } as unknown as BusinessTransaction;
}

function completed(run: Run): number {
  return run.auditSink.events.filter(
    (event) => event.type === "execution.completed",
  ).length;
}

describe("refund approval signed by the command, through the API", () => {
  it("a refund for the approved payment and amount is authorized and executed", async () => {
    const key = makeApproverKey();
    const run = await buildApp(key);
    const approval = await managerSignsRefund(key, {
      target: PAYMENT,
      amount: AMOUNT,
    });

    const response = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval));

    expect(response.status).toBe(200);
    expect(run.connectorCalls.count).toBe(1);
    expect(completed(run)).toBeGreaterThanOrEqual(1);
  });

  it("is refused when the amount exceeds what the manager approved", async () => {
    const key = makeApproverKey();
    const run = await buildApp(key);
    const approval = await managerSignsRefund(key, {
      target: PAYMENT,
      amount: AMOUNT,
    });

    const response = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval, { amount: AMOUNT + 1_000 }));

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(run.connectorCalls.count).toBe(0);
    expect(completed(run)).toBe(0);
  });

  it("refuses a beneficiary change: a refund to a different payment than the one approved", async () => {
    const key = makeApproverKey();
    const run = await buildApp(key);
    const approval = await managerSignsRefund(key, {
      target: PAYMENT,
      amount: AMOUNT,
    });

    const response = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval, { target: "pay_9999" }));

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(run.connectorCalls.count).toBe(0);
    expect(completed(run)).toBe(0);
  });

  it("is refused when the payment source says the payment is not refundable", async () => {
    const key = makeApproverKey();
    const run = await buildApp(key, false);
    const approval = await managerSignsRefund(key, {
      target: PAYMENT,
      amount: AMOUNT,
    });

    const response = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval));

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(run.connectorCalls.count).toBe(0);
    expect(completed(run)).toBe(0);
  });

  it("reports a provider timeout as unknown, not as a completed refund, and does not allow a retry", async () => {
    const key = makeApproverKey();
    const run = await buildApp(key, true, true);
    const approval = await managerSignsRefund(key, {
      target: PAYMENT,
      amount: AMOUNT,
    });

    const response = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval));

    expect(response.status).toBe(502);
    expect(response.body.code).toBe("EXECUTION_OUTCOME_UNKNOWN");
    expect(response.body.executionStatus).toBe("EXECUTION_UNKNOWN");
    expect(response.body.error).toMatch(/whether it was performed is unknown/);
    expect(run.connectorCalls.count).toBe(1);
    expect(completed(run)).toBe(0);
  });

  it("a refund's trust record verifies offline with the published public key alone, and a changed copy fails", async () => {
    const key = makeApproverKey();
    const run = await buildApp(key);
    const approval = await managerSignsRefund(key, {
      target: PAYMENT,
      amount: AMOUNT,
    });

    const executed = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval));
    expect(executed.status).toBe(200);

    const published = await request(run.app).get("/keys/default");
    expect(published.status).toBe(200);
    const publicKeys = { default: published.body.pem as string };

    const record = executed.body;
    const genuine = await verifyExecutionTrustRecordOffline(record, publicKeys);
    expect(genuine.valid).toBe(true);

    const changed = JSON.parse(JSON.stringify(record));
    changed.transaction.intent.parameters.amount = AMOUNT + 1;
    const tampered = await verifyExecutionTrustRecordOffline(
      changed,
      publicKeys,
    );
    expect(tampered.valid).toBe(false);
  });

  it("is refused a second time: the approval is single use", async () => {
    const key = makeApproverKey();
    const run = await buildApp(key);
    const approval = await managerSignsRefund(key, {
      target: PAYMENT,
      amount: AMOUNT,
    });

    const first = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval));
    const second = await request(run.app)
      .post("/execute")
      .send(refundTransaction(approval));

    expect(first.status).toBe(200);
    expect(second.status).toBeGreaterThanOrEqual(400);
    expect(run.connectorCalls.count).toBe(1);
  });
});
