import { generateKeyPairSync } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";

import express from "express";

import {
  ApprovalSignalVerifier,
  ApprovalVerifier,
  StaticApprovalIssuerRegistry,
} from "@parmana/approval";
import {
  APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  ApprovalArtifactSigner,
  FileKeyProvider,
} from "@parmana/crypto";
import { EnvelopeVerifier, MemoryNonceStore } from "@parmana/envelope-verifier";
import { createExecuteRateLimiter } from "../../../packages/api/src/middleware/rate-limit.js";
import { requireParmanaAuthorization } from "@parmana/envelope-verifier/express";
import {
  ExecutionGateway,
  type Connector,
  type ConnectorRequest,
} from "@parmana/execution-gateway";

type GatewayRequest = Parameters<ExecutionGateway["verify"]>[0];
import type {
  SignalStateVerifier,
  SignalStateViolation,
} from "@parmana/policy";
import {
  RuntimeFactory,
  StaticBusinessSignalSourceRegistry,
  type BusinessSignalQuery,
  type BusinessSignalSource,
} from "@parmana/runtime";
import type { BusinessTransaction, ExecutionResult } from "@parmana/shared";
import {
  MemoryApprovalNonceLedger,
  MemoryBusinessTransactionRepository,
  MemoryExecutionTrustRecordRepository,
} from "@parmana/storage";

import { governedPolicyDirectory } from "../../shared/helpers/demo-policy-governance.js";
import { withRequiredFields } from "../../shared/helpers/business-transaction.js";

//
// Tutorial 129, end to end: the eligibility-release 1.1.0 policy, decided by the
// runtime, released through the ExecutionGateway to a receiving side, then
// receipted and verified. Every refund below goes through RuntimeFactory's
// execute(), the same path a production request takes.
//
// Still stand-ins, and labelled as such in the output:
//   * the "eligibility-source" signal source (an in-process table, not Razorpay's API);
//   * the manager's key (generated in memory, not a real approver);
//   * the release-time signal check (NothingChanged, as in example 04).
// Nothing here calls Razorpay. The receiving side is a local Express server.
//

const repoRoot = path.resolve(import.meta.dirname, "../../..");

const POLICY_NAME = "eligibility-release";
const POLICY_VERSION = "1.1.0";
const ACTION = "billing:adjust";
const MANAGER = { approverId: "manager-priya", keyId: "manager-priya-key-1" };

// ---------------------------------------------------------------------------
// Stand-in payment source (claim subject.eligible, source "eligibility-source").
// ---------------------------------------------------------------------------
const PAYMENTS: Record<string, { eligible: boolean }> = {
  "payments/pay_ABC123": { eligible: true },
  "payments/pay_DEF456": { eligible: false },
};
const OFFLINE_TARGET = "payments/pay_OFFLINE";

const razorpayStandIn: BusinessSignalSource = {
  name: "eligibility-source",
  resolve: async (query: BusinessSignalQuery) => {
    if (query.subject === OFFLINE_TARGET) {
      throw new Error("payment provider timed out");
    }
    const payment = PAYMENTS[query.subject];
    if (payment === undefined) {
      return { kind: "not_found", reason: "no such payment" };
    }
    const now = new Date();
    return {
      kind: "observed",
      value: payment.eligible,
      sourceIdentity: "razorpay:stand-in",
      observedAt: now,
      validUntil: new Date(now.getTime() + 60_000),
    } as const;
  },
};

// ---------------------------------------------------------------------------
// Manager approval: trusted only for ACTION, single-use, scoped to amount.
// ---------------------------------------------------------------------------
const managerKeys = generateKeyPairSync("ed25519");
const approvalSignalVerifier = new ApprovalSignalVerifier(
  new ApprovalVerifier({
    crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
    issuerRegistry: new StaticApprovalIssuerRegistry([
      {
        ...MANAGER,
        publicKey: managerKeys.publicKey,
        revoked: false,
        capabilities: [ACTION],
      },
    ]),
    nonceStore: new MemoryApprovalNonceLedger(),
  }),
);

// The return type is inferred from ApprovalArtifactSigner.sign, not written out:
// main has widened the approval types (SignedApproval | SignedApprovalV3), and
// an explicit annotation here breaks the build on the merged tree.
async function managerSigns(target: string, maxAmount: number) {
  return new ApprovalArtifactSigner().sign(
    {
      ...MANAGER,
      capability: ACTION,
      requestFacts: {
        action: ACTION,
        intentTarget: target,
        intentParameters: { amount: maxAmount },
      },
      resourceId: target,
      scope: { field: "value", comparator: "lte", value: maxAmount },
      ttlSeconds: 900,
    },
    managerKeys.privateKey,
  );
}

// ---------------------------------------------------------------------------
// Connector: records each call the gateway releases, then POSTs to the
// receiving side. Counting calls shows what was and was not released.
// ---------------------------------------------------------------------------
class RecordingConnector implements Connector {
  public calls: ConnectorRequest[] = [];
  public lastStatus?: number;
  constructor(private readonly baseUrl: string) {}

  async execute(request: ConnectorRequest): Promise<ExecutionResult> {
    this.calls.push(request);
    const response = await fetch(`${this.baseUrl}/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...request.transaction,
        authorization: request.authorization,
      }),
    });
    this.lastStatus = response.status;
    if (!response.ok) {
      throw new Error(`receiving side returned HTTP ${response.status}`);
    }
    return {
      businessTransactionId: request.transaction.businessTransactionId,
      action: request.transaction.action,
      target: request.transaction.target,
      parameters: request.transaction.parameters,
      success: true,
      executedAt: new Date(),
      metadata: (await response.json()) as Record<string, unknown>,
    };
  }
}

// ---------------------------------------------------------------------------
// Receiving side: holds only Parmana's public key, verifies each envelope.
// ---------------------------------------------------------------------------
async function startReceivingSide(): Promise<{
  url: string;
  server: Server;
}> {
  const publicKey = await new FileKeyProvider().getPublicKey("default");
  const verifier = new EnvelopeVerifier({
    publicKey,
    nonceStore: new MemoryNonceStore(),
  });
  const app = express();
  app.use(express.json());
  // Same limiter the production /execute route uses, so the example does not
  // model an unthrottled endpoint. It is keyed by caller id, which this stand-in
  // does not set, so every request shares one bucket: correct for a single
  // local tutorial caller.
  app.post(
    "/execute",
    createExecuteRateLimiter(60),
    requireParmanaAuthorization(verifier),
    (req, res) => {
      res.status(200).json({
        accepted: true,
        businessTransactionId: (req.body as { businessTransactionId?: string })
          .businessTransactionId,
      });
    },
  );
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    server,
  };
}

async function postTo(
  url: string,
  body: unknown,
): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${url}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

// Release-time signal check: nothing changed, as in example 04.
class NothingChangedSignalVerifier implements SignalStateVerifier {
  async findViolations(): Promise<readonly SignalStateViolation[]> {
    return [];
  }
}

function refundTransaction(
  id: string,
  target: string,
  amount: number,
  extra: { signals?: Record<string, unknown> } = {},
): BusinessTransaction {
  return withRequiredFields({
    businessTransactionId: id,
    policy: { name: POLICY_NAME, version: POLICY_VERSION },
    intent: {
      action: ACTION,
      target,
      parameters: { amount },
    },
    signals: extra.signals ?? {},
  } as never);
}

function heading(text: string): void {
  console.log(`\n==== ${text} ====`);
}

async function main(): Promise<void> {
  if (!process.env.PARMANA_KEY_DIR) {
    throw new Error(
      "Set PARMANA_KEY_DIR to a directory holding default.private.pem and default.public.pem.",
    );
  }

  heading("SETUP");
  const receiving = await startReceivingSide();
  console.log(`receiving side (local Express, not Razorpay): ${receiving.url}`);

  const governed = await governedPolicyDirectory(
    path.join(repoRoot, "fixtures", "policies"),
  );
  console.log(
    `policy ${POLICY_NAME} ${POLICY_VERSION}: governance approval record seeded, scratch dir ${governed.directory}`,
  );

  const connector = new RecordingConnector(receiving.url);
  const gateway = new ExecutionGateway({
    signalStateVerifier: new NothingChangedSignalVerifier(),
    policyRepository: governed.policyRepository,
    policyApprovalVerifier: governed.policyApprovalVerifier,
    publicKey: await new FileKeyProvider().getPublicKey("default"),
    nonceStore: new MemoryNonceStore(),
    connector,
  });

  const application = RuntimeFactory.create(
    new MemoryBusinessTransactionRepository(),
    new MemoryExecutionTrustRecordRepository(),
    governed.policyRepository,
    gateway,
    undefined,
    approvalSignalVerifier,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    new StaticBusinessSignalSourceRegistry([razorpayStandIn]),
  );

  // Runs one refund through the runtime. Returns what the runtime did.
  async function run(
    label: string,
    tx: BusinessTransaction,
  ): Promise<{ released: boolean; trustRecord?: unknown }> {
    const before = connector.calls.length;
    let outcome: string;
    let trustRecord: unknown;
    try {
      const result = await application.execute(tx);
      trustRecord = result;
      outcome = "runtime returned a trust record";
    } catch (error) {
      outcome = `runtime refused: ${(error as Error).message}`;
    }
    const released = connector.calls.length > before;
    console.log(`\n${label}`);
    console.log(`  ${outcome}`);
    console.log(`  released to connector: ${released}`);
    return { released, trustRecord };
  }

  // ---- Authorization and execution -------------------------------------
  heading("1. Refund on a eligible payment, with manager approval");
  const approval = await managerSigns("payments/pay_ABC123", 5_000);
  const happyTx = refundTransaction(
    "refund-001",
    "payments/pay_ABC123",
    5_000,
    {
      signals: { managerApproved: true, approvalArtifact: approval },
    },
  );
  const happy = await run("refund-001 (5000, approved)", happyTx);

  heading("2. Negative cases through the same runtime path");
  await run(
    "2a. Same approval sent again (must be refused: single use)",
    refundTransaction("refund-002", "payments/pay_ABC123", 5_000, {
      signals: { managerApproved: true, approvalArtifact: approval },
    }),
  );
  await run(
    "2b. Approval for 5000 used for 6000 (must be refused)",
    refundTransaction("refund-003", "payments/pay_ABC123", 6_000, {
      signals: {
        managerApproved: true,
        approvalArtifact: await managerSigns("payments/pay_ABC123", 5_000),
      },
    }),
  );
  await run(
    "2c. Payment already fully refunded, approval present (must be refused)",
    refundTransaction("refund-004", "payments/pay_DEF456", 5_000, {
      signals: {
        managerApproved: true,
        approvalArtifact: await managerSigns("payments/pay_DEF456", 5_000),
      },
    }),
  );
  await run(
    "2d. Caller declares eligible=true on a non-eligible payment (must be refused)",
    refundTransaction("refund-005", "payments/pay_DEF456", 5_000, {
      signals: {
        eligible: true,
        managerApproved: true,
        approvalArtifact: await managerSigns("payments/pay_DEF456", 5_000),
      },
    }),
  );
  await run(
    "2e. Payment provider unreachable (must be refused, fails closed)",
    refundTransaction("refund-006", OFFLINE_TARGET, 5_000, {
      signals: {
        managerApproved: true,
        approvalArtifact: await managerSigns(OFFLINE_TARGET, 5_000),
      },
    }),
  );

  // ---- Release boundary: receiving side ---------------------------------
  heading(
    "3. Receiving side: the released envelope, replayed, tampered, direct",
  );
  const releasedRequest = connector.calls.at(-1);
  if (releasedRequest === undefined) {
    throw new Error("no request was released; the happy path failed");
  }
  // Inferred, not annotated: main widened the authorization union, and an
  // explicit SignedExecutionAuthorization annotation no longer type-checks there.
  const authorization = releasedRequest.authorization;
  const wire = { ...releasedRequest.transaction, authorization };

  console.log(`connector -> receiving side HTTP ${connector.lastStatus}`);
  const replay = await postTo(receiving.url, wire);
  console.log(`replayed envelope        -> HTTP ${replay.status}`);
  const tampered = await postTo(receiving.url, {
    ...wire,
    authorization: {
      ...authorization,
      payload: { ...authorization.payload, decisionId: "tampered" },
    },
  });
  console.log(`tampered payload         -> HTTP ${tampered.status}`);
  const { authorization: _omitted, ...withoutAuth } = wire;
  const direct = await postTo(receiving.url, withoutAuth);
  console.log(`no authorization         -> HTTP ${direct.status}`);

  heading("4. Gateway: modified amount on an authorized envelope");
  const { result: modified } = await gateway.verify({
    ...releasedRequest.transaction,
    parameters: { ...releasedRequest.transaction.parameters, amount: 50_000 },
    authorization,
  } as GatewayRequest);
  console.log(`gateway valid: ${modified.valid}`);
  console.log(
    `businessTransactionHashMatches: ${modified.checks.businessTransactionHashMatches}`,
  );

  // ---- Evidence ----------------------------------------------------------
  heading("5. Evidence for refund-001");
  const verification = await application.verify("refund-001");
  console.log(`verify:  ${verification.status} - ${verification.message}`);
  const receipt = await application.generateReceipt("refund-001");
  console.log(`receipt: ${JSON.stringify(receipt).slice(0, 160)}...`);
  const replayed = await application.replay("refund-001");
  console.log(`replay:  ${JSON.stringify(replayed).slice(0, 200)}...`);
  const stored = await application.getTrustRecord("refund-001");
  if (stored === null) {
    throw new Error("no stored trust record for refund-001");
  }
  console.log(
    `stored trust record: ${stored.executions.length} execution(s), ` +
      `${stored.verifications.length} verification(s), ${stored.receipts.length} receipt(s)`,
  );
  if (verification.status !== "VERIFIED") {
    process.exitCode = 1;
    console.log("UNEXPECTED: verification did not return VERIFIED");
  }

  receiving.server.close();

  // Expected: 1 release; 2a-2e refused; 2a-2e released nothing.
  const expectedReleases = 1;
  const problems: string[] = [];
  if (!happy.released) problems.push("refund-001 was not released");
  if (connector.calls.length !== expectedReleases)
    problems.push(
      `connector called ${connector.calls.length} times, expected 1`,
    );
  if (replay.status !== 403) problems.push("replay not refused");
  if (tampered.status !== 403) problems.push("tampered payload not refused");
  if (direct.status !== 401) problems.push("direct call not refused");
  if (modified.valid !== false) problems.push("modified amount released");

  console.log();
  if (problems.length > 0) {
    console.log(`UNEXPECTED: ${problems.join("; ")}`);
    process.exitCode = 1;
  } else {
    console.log(
      "All checks as expected: one refund released, every other path refused.",
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
