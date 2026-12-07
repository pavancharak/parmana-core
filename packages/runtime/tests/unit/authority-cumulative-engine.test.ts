import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ApprovalNonceAlreadyConsumedError } from "@parmana/shared";
import { ApprovalSignalVerifier, ApprovalVerifier } from "@parmana/approval";
import { APPROVAL_ARTIFACT_CRYPTO_PROVIDER } from "@parmana/crypto";
import { MemoryApprovalNonceLedger } from "@parmana/storage";
import {
  AuthorityType,
  BusinessTransactionStatus,
  type AuthorityGrant,
  type BusinessTransaction,
  type ExecutionTrustRecord,
  type ExecutionTrustRecordRepository,
  type RefusalRecord,
  type RefusalRecordRepository,
} from "@parmana/shared";
import {
  PolicyAction,
  type Policy,
  type PolicyRepository,
} from "@parmana/policy";

import { RuntimeBuilder } from "../../src/RuntimeBuilder.js";
import { RuntimeError } from "../../src/errors/RuntimeError.js";
import type { AuthorityGrantSource } from "../../src/authority/AuthorityGrantEvaluator.js";
import { InMemoryCumulativeLedger } from "../../src/authority/CumulativeLedger.js";

import {
  testApprovalIssuerRegistry,
  testApprovalSignalVerifier,
  withTestApproval,
} from "../../../../test-support/approvals.js";
import { useSingleSignatureMode } from "../../../../test-support/single-signature-mode.js";

useSingleSignatureMode();

/**
 * Gap 3 through the real engine: only a released request reserves its grant's
 * cumulative amounts. A probe or a decision-only call reserves nothing, and a
 * request whose amounts no longer fit is refused, not released.
 */

let keyDir: string;
let previousKeyDir: string | undefined;

beforeEach(() => {
  keyDir = mkdtempSync(join(tmpdir(), "parmana-cumulative-engine-keys-"));
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  writeFileSync(
    join(keyDir, "default.private.pem"),
    privateKey.export({ format: "pem", type: "pkcs8" }),
  );
  writeFileSync(
    join(keyDir, "default.public.pem"),
    publicKey.export({ format: "pem", type: "spki" }),
  );
  previousKeyDir = process.env.PARMANA_KEY_DIR;
  process.env.PARMANA_KEY_DIR = keyDir;
});

afterEach(() => {
  if (previousKeyDir === undefined) delete process.env.PARMANA_KEY_DIR;
  else process.env.PARMANA_KEY_DIR = previousKeyDir;
  rmSync(keyDir, { recursive: true, force: true });
});

class TrustRecords implements ExecutionTrustRecordRepository {
  public created: ExecutionTrustRecord[] = [];
  async create(record: ExecutionTrustRecord): Promise<ExecutionTrustRecord> {
    this.created.push(record);
    return record;
  }
  async findByTransactionId(): Promise<null> {
    return null;
  }
  async appendExecution(): Promise<void> {}
  async replaceExecution(): Promise<void> {}
  async appendVerification(): Promise<void> {}
  async appendReceipt(): Promise<void> {}
}

class RefusalRecords implements RefusalRecordRepository {
  public created: RefusalRecord[] = [];
  async create(record: RefusalRecord): Promise<RefusalRecord> {
    this.created.push(record);
    return record;
  }
  async findByTransactionId(): Promise<null> {
    return null;
  }
}

const POLICY: Policy = {
  policyId: "release-goods",
  policyVersion: "1.0.0",
  schemaVersion: "1.0.0",
  requireAuthorityGrant: true,
  signalsSchema: { warehouseApproved: "boolean" },
  approvalSignals: {
    warehouseApproved: { resourceId: "parameters.invoiceId" },
  },
  rules: [
    {
      id: "approve-release",
      condition: { fact: "warehouseApproved", operator: "is_true" },
      outcome: { action: PolicyAction.APPROVE, reason: "Approved." },
    },
  ],
};

function repository(policy: Policy): PolicyRepository {
  return {
    async load() {
      return policy;
    },
    async save() {
      throw new Error("not used");
    },
  };
}

const CAPPED_GRANT: AuthorityGrant = {
  grantId: "grant-cap",
  callerId: "agent-x",
  capability: "release-goods",
  limits: { "parameters.amount": { cumulativeMax: 100000 } },
  validFrom: new Date(Date.now() - 86_400_000),
  validUntil: new Date(Date.now() + 86_400_000),
  status: "active",
  grantedAt: new Date(Date.now() - 86_400_000),
};

class Grants implements AuthorityGrantSource {
  async findActive(callerId: string, capability: string) {
    return callerId === "agent-x" && capability === "release-goods"
      ? CAPPED_GRANT
      : null;
  }
}

function transaction(amount: number): BusinessTransaction {
  const at = new Date("2026-10-11T00:00:00Z");
  return {
    businessTransactionId: `txn-${crypto.randomUUID()}`,
    metadata: { businessTransactionId: "txn", submittedBy: "agent-x" },
    authority: {
      authorityId: "a-1",
      authorityType: AuthorityType.SERVICE,
      principalId: "agent-x",
      issuedAt: at,
    },
    authorization: {
      authorizationId: "z-1",
      authorityId: "a-1",
      purpose: "test",
      issuedAt: at,
    },
    intent: {
      intentId: "i-1",
      authorizationId: "z-1",
      action: "release-goods",
      target: "invoices/INV-1",
      parameters: { invoiceId: "INV-1", amount },
      createdAt: at,
    },
    policy: { name: "release-goods", version: "1.0.0", schemaVersion: "1.0.0" },
    signals: {} as never,
    status: BusinessTransactionStatus.RECEIVED,
    createdAt: at,
  };
}

/** A status recorder stub: records each step, and can refuse the APPROVED write as an approval race does. */
function statusRecorder(options: { raceOnApproved?: boolean } = {}) {
  const steps: string[] = [];
  return {
    steps,
    advance: async (_id: string, to: string) => {
      steps.push(to);
      if (to === "APPROVED" && options.raceOnApproved === true) {
        throw new ApprovalNonceAlreadyConsumedError("nonce-1");
      }
      return {};
    },
  };
}

function build(
  ledger: InMemoryCumulativeLedger,
  status?: ReturnType<typeof statusRecorder>,
) {
  const builder = new RuntimeBuilder()
    .withPolicyRepository(repository(POLICY))
    .withAuthorityGrants(new Grants())
    .withCumulativeLedger(ledger);
  if (status === undefined) {
    builder.withSignalStateVerifier(testApprovalSignalVerifier());
  } else {
    // With status events on, the engine checks approval nonces through the ledger interface.
    builder.withSignalStateVerifier(
      new ApprovalSignalVerifier(
        new ApprovalVerifier({
          crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
          issuerRegistry: testApprovalIssuerRegistry(),
          nonceStore: new MemoryApprovalNonceLedger(),
        }),
      ),
    );
    builder.withTransactionStatusRecorder(status as never);
  }
  return builder.build(new TrustRecords(), new RefusalRecords());
}

describe("cumulative cap through the engine (gap 3)", () => {
  it("a probe does not reserve, however often it approves", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const runtime = build(ledger);
    const tx = await withTestApproval(transaction(90000), POLICY);

    for (let i = 0; i < 5; i++) {
      await runtime.decide(tx as never, { probe: true });
    }
    expect(ledger.total("grant-cap", "parameters.amount")).toBe(0);
  });

  it("a decision alone reserves nothing", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const runtime = build(ledger);

    for (let i = 0; i < 5; i++) {
      const tx = await withTestApproval(transaction(90000), POLICY);
      await runtime.decide(tx as never);
    }
    expect(ledger.total("grant-cap", "parameters.amount")).toBe(0);
  });

  it("an executed request reserves its amount, and the one over the cap is refused", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const runtime = build(ledger);

    await runtime.execute(await withTestApproval(transaction(40000), POLICY));
    await runtime.execute(await withTestApproval(transaction(40000), POLICY));
    expect(ledger.total("grant-cap", "parameters.amount")).toBe(80000);

    await expect(
      runtime.execute(await withTestApproval(transaction(30000), POLICY)),
    ).rejects.toBeInstanceOf(RuntimeError);
    expect(ledger.total("grant-cap", "parameters.amount")).toBe(80000);
  });

  it("the same 30000 request succeeds on a fresh ledger, so the cap is what refused it", async () => {
    const runtime = build(new InMemoryCumulativeLedger());
    await expect(
      runtime.execute(await withTestApproval(transaction(30000), POLICY)),
    ).resolves.toBeDefined();
  });

  it("with status events on, an executed request is recorded as APPROVED and reserves its amount", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const status = statusRecorder();
    const runtime = build(ledger, status);

    await runtime.execute(await withTestApproval(transaction(40000), POLICY));
    expect(status.steps).toContain("APPROVED");
    expect(ledger.total("grant-cap", "parameters.amount")).toBe(40000);
  });

  it("an approval race at the APPROVED write refuses the request and gives its amount back", async () => {
    const ledger = new InMemoryCumulativeLedger();
    const runtime = build(ledger, statusRecorder());
    await runtime.execute(await withTestApproval(transaction(40000), POLICY));
    expect(ledger.total("grant-cap", "parameters.amount")).toBe(40000);

    const raced = build(ledger, statusRecorder({ raceOnApproved: true }));
    await expect(
      raced.execute(await withTestApproval(transaction(30000), POLICY)),
    ).rejects.toBeInstanceOf(RuntimeError);
    // The reservation taken for the raced request was released again.
    expect(ledger.total("grant-cap", "parameters.amount")).toBe(40000);
  });

  it("a released request carries the Intent's contextDigest in its signed authorization", async () => {
    const runtime = build(new InMemoryCumulativeLedger());
    const digest = "b".repeat(64);
    const base = await withTestApproval(transaction(10000), POLICY);
    const result = await runtime.execute({
      ...base,
      intent: { ...base.intent, contextDigest: digest },
    });
    expect(result.context.authorization?.payload.contextDigest).toBe(digest);
  });

  it("a request without a contextDigest carries none", async () => {
    const runtime = build(new InMemoryCumulativeLedger());
    const result = await runtime.execute(
      await withTestApproval(transaction(10000), POLICY),
    );
    expect(result.context.authorization?.payload).not.toHaveProperty(
      "contextDigest",
    );
  });
});
