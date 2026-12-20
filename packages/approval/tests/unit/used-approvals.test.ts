import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  ApprovalArtifactSigner,
} from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type {
  Policy,
  PolicySignals,
  SignalStateVerificationRequest,
  UsedApproval,
} from "@parmana/policy";
import type { ApprovalScope, SignedApproval } from "@parmana/shared";

import { StaticApprovalIssuerRegistry } from "../../src/ApprovalIssuerRegistry.js";
import { ApprovalSignalVerifier } from "../../src/ApprovalSignalVerifier.js";
import { ApprovalVerifier } from "../../src/ApprovalVerifier.js";

/** G-143: the verifier reports the approval it accepted, and only that. */

const approverKeys = generateKeyPairSync("ed25519");

function setup() {
  const approvalVerifier = new ApprovalVerifier({
    crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
    issuerRegistry: new StaticApprovalIssuerRegistry([
      {
        approverId: "approver-1",
        keyId: "approver-1-key-1",
        publicKey: approverKeys.publicKey,
        revoked: false,
        capabilities: ["billing:adjust"],
      },
    ]),
    nonceStore: new MemoryNonceStore(),
  });
  return new ApprovalSignalVerifier(approvalVerifier);
}

async function sign(scope: ApprovalScope): Promise<SignedApproval> {
  const approval = await new ApprovalArtifactSigner().sign(
    {
      approverId: "approver-1",
      keyId: "approver-1-key-1",
      requestFacts: {
        action: "billing:adjust",
        intentParameters: { orderId: "order-1", amount: 75_000 },
      },
      capability: "billing:adjust",
      resourceId: "order-1",
      scope,
      ttlSeconds: 900,
    },
    approverKeys.privateKey,
  );
  return JSON.parse(JSON.stringify(approval));
}

const POLICY = {
  policyId: "test-policy",
  policyVersion: "1.0.0",
  schemaVersion: "1.0.0",
  approvalSignals: {
    signedApproval: {
      resourceId: "parameters.orderId",
      value: "parameters.amount",
    },
  },
  rules: [],
} as unknown as Policy;

function request(
  usedApprovals: UsedApproval[],
  overrides: Partial<SignalStateVerificationRequest> = {},
): SignalStateVerificationRequest {
  return {
    action: "billing:adjust",
    businessTransactionId: "bt-used-1",
    intentParameters: { orderId: "order-1", amount: 75_000 },
    stage: "authorize",
    policy: POLICY,
    usedApprovals: { add: (approval) => usedApprovals.push(approval) },
    ...overrides,
  };
}

describe("ApprovalSignalVerifier reports the approval it accepted (G-143)", () => {
  it("reports approver, key, approval id and time for an accepted approval", async () => {
    const verifier = setup();
    const used: UsedApproval[] = [];
    const artifact = await sign({
      field: "value",
      comparator: "lte",
      value: 75_000,
    });

    const violations = await verifier.findViolations(request(used), {
      signedApproval: true,
      approvalArtifact: JSON.parse(JSON.stringify(artifact)),
    } as PolicySignals);

    expect(violations).toEqual([]);
    expect(used).toHaveLength(1);
    expect(used[0]).toEqual({
      signalKey: "signedApproval",
      // The whole signed artifact, so the trust record can carry it (D39).
      artifact: JSON.parse(JSON.stringify(artifact)),
      approvalId: artifact.payload.approvalId,
      approverId: "approver-1",
      keyId: "approver-1-key-1",
      issuedAt: artifact.payload.issuedAt,
      nonce: artifact.payload.nonce,
      expiresAt: artifact.payload.expiresAt,
    });
  });

  it("reports nothing for a refused approval", async () => {
    const verifier = setup();
    const used: UsedApproval[] = [];
    const artifact = await sign({
      field: "value",
      comparator: "lte",
      value: 10,
    });

    const violations = await verifier.findViolations(request(used), {
      signedApproval: true,
      approvalArtifact: JSON.parse(JSON.stringify(artifact)),
    } as PolicySignals);

    expect(violations).toHaveLength(1);
    expect(used).toEqual([]);
  });

  it("works without a collector, as before", async () => {
    const verifier = setup();
    const artifact = await sign({
      field: "value",
      comparator: "lte",
      value: 75_000,
    });
    const violations = await verifier.findViolations(
      { ...request([]), usedApprovals: undefined },
      {
        signedApproval: true,
        approvalArtifact: JSON.parse(JSON.stringify(artifact)),
      } as PolicySignals,
    );
    expect(violations).toEqual([]);
  });
});

describe("ApprovalSignalVerifier with deferred consumption (G-143, O1)", () => {
  it("does not consume the nonce when consumption is deferred, and reports it for the caller", async () => {
    const verifier = setup();
    const artifact = await sign({
      field: "value",
      comparator: "lte",
      value: 75_000,
    });
    const signals = {
      signedApproval: true,
      approvalArtifact: JSON.parse(JSON.stringify(artifact)),
    } as PolicySignals;

    const first: UsedApproval[] = [];
    expect(
      await verifier.findViolations(
        { ...request(first), deferApprovalConsumption: true },
        signals,
      ),
    ).toEqual([]);
    expect(first[0]?.nonce).toBe(artifact.payload.nonce);
    expect(first[0]?.expiresAt).toBe(artifact.payload.expiresAt);

    // Still unconsumed: the same approval verifies again while consumption is deferred.
    const second: UsedApproval[] = [];
    expect(
      await verifier.findViolations(
        { ...request(second), deferApprovalConsumption: true },
        signals,
      ),
    ).toEqual([]);
  });

  it("still consumes the nonce when consumption is not deferred (the execute path)", async () => {
    const verifier = setup();
    const artifact = await sign({
      field: "value",
      comparator: "lte",
      value: 75_000,
    });
    const signals = {
      signedApproval: true,
      approvalArtifact: JSON.parse(JSON.stringify(artifact)),
    } as PolicySignals;

    expect(await verifier.findViolations(request([]), signals)).toEqual([]);
    expect(await verifier.findViolations(request([]), signals)).toHaveLength(1);
  });
});
