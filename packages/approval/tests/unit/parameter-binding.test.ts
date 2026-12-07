import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  ApprovalArtifactSigner,
  approvalRequestDigest,
} from "@parmana/crypto";
import type { ApprovalRequestFacts } from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type {
  Policy,
  PolicySignals,
  SignalStateVerificationRequest,
} from "@parmana/policy";

import { StaticApprovalIssuerRegistry } from "../../src/ApprovalIssuerRegistry.js";
import { ApprovalSignalVerifier } from "../../src/ApprovalSignalVerifier.js";
import { ApprovalVerifier } from "../../src/ApprovalVerifier.js";

/**
 * RFC-0027: an approval covers every parameter of the request it was shown. These tests pin the refusal reason a
 * changed parameter gets, and the canonical form the digest uses, field type by field type.
 */

const approver = generateKeyPairSync("ed25519");

const REVIEWED: ApprovalRequestFacts = {
  action: "paytm:refund",
  intentTarget: "merchant-9",
  intentParameters: {
    orderId: "order-1",
    amount: 75_000,
    note: "goodwill refund",
  },
};

function setup() {
  const approvalVerifier = new ApprovalVerifier({
    crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
    issuerRegistry: new StaticApprovalIssuerRegistry([
      {
        approverId: "approver-1",
        keyId: "approver-1-key-1",
        publicKey: approver.publicKey,
        revoked: false,
        capabilities: ["paytm:refund"],
      },
    ]),
    nonceStore: new MemoryNonceStore(),
  });
  return new ApprovalSignalVerifier(approvalVerifier);
}

async function signReviewed(): Promise<PolicySignals["approvalArtifact"]> {
  const signed = await new ApprovalArtifactSigner().sign(
    {
      approverId: "approver-1",
      keyId: "approver-1-key-1",
      requestFacts: REVIEWED,
      capability: "paytm:refund",
      resourceId: "order-1",
      scope: { field: "value", comparator: "lte", value: 75_000 },
      ttlSeconds: 900,
    },
    approver.privateKey,
  );
  return JSON.parse(JSON.stringify(signed));
}

const POLICY = {
  policyId: "test-policy",
  policyVersion: "1.0.0",
  schemaVersion: "1.0.0",
  approvalSignals: {
    managerApproved: {
      resourceId: "parameters.orderId",
      value: "parameters.amount",
    },
  },
  rules: [],
} as unknown as Policy;

function request(
  intentParameters: Record<string, unknown>,
): SignalStateVerificationRequest {
  return {
    action: "paytm:refund",
    businessTransactionId: "bt-1",
    intentTarget: "merchant-9",
    intentParameters,
    stage: "authorize",
    policy: POLICY,
  } as SignalStateVerificationRequest;
}

describe("parameter binding at release", () => {
  it("accepts the request the approver reviewed", async () => {
    const verifier = setup();

    expect(
      await verifier.findViolations(request({ ...REVIEWED.intentParameters }), {
        managerApproved: true,
        approvalArtifact: await signReviewed(),
      }),
    ).toEqual([]);
  });

  it("refuses a changed non-scope parameter with PARAMETERS_CHANGED", async () => {
    const verifier = setup();

    const violations = await verifier.findViolations(
      request({ ...REVIEWED.intentParameters, note: "a different message" }),
      {
        managerApproved: true,
        approvalArtifact: await signReviewed(),
      },
    );

    expect(violations).toHaveLength(1);
    expect(violations[0]?.reason).toMatch(/^PARAMETERS_CHANGED/);
  });

  it("refuses a request whose parameter cannot be bound, without throwing", async () => {
    const verifier = setup();

    const violations = await verifier.findViolations(
      request({ ...REVIEWED.intentParameters, amount: Number.NaN }),
      {
        managerApproved: true,
        approvalArtifact: await signReviewed(),
      },
    );

    expect(violations).toHaveLength(1);
    expect(violations[0]?.reason ?? "").not.toMatch(/^PARAMETERS_CHANGED/);
  });
});

describe("canonical digest, field type by field type", () => {
  const digest = (facts: ApprovalRequestFacts) =>
    approvalRequestDigest(APPROVAL_ARTIFACT_CRYPTO_PROVIDER, facts);

  it("does not depend on key order", async () => {
    expect(
      await digest({
        action: "a",
        intentParameters: { x: 1, y: "two" },
      }),
    ).toBe(
      await digest({
        action: "a",
        intentParameters: { y: "two", x: 1 },
      }),
    );
  });

  it("treats an absent target and a null target alike", async () => {
    expect(await digest({ action: "a" })).toBe(
      await digest({ action: "a", intentTarget: undefined }),
    );
  });

  it("treats absent parameters and empty parameters alike", async () => {
    expect(await digest({ action: "a" })).toBe(
      await digest({ action: "a", intentParameters: {} }),
    );
  });

  it("keeps a string and a number apart", async () => {
    expect(
      await digest({ action: "a", intentParameters: { amount: "75000" } }),
    ).not.toBe(
      await digest({ action: "a", intentParameters: { amount: 75_000 } }),
    );
  });

  it("keeps array order significant", async () => {
    expect(
      await digest({ action: "a", intentParameters: { items: [1, 2] } }),
    ).not.toBe(
      await digest({ action: "a", intentParameters: { items: [2, 1] } }),
    );
  });

  it("binds a date by its ISO time", async () => {
    const first = new Date("2026-12-07T10:00:00.000Z");
    const second = new Date("2026-12-07T10:00:01.000Z");

    expect(
      await digest({ action: "a", intentParameters: { due: first } }),
    ).not.toBe(
      await digest({ action: "a", intentParameters: { due: second } }),
    );
  });

  it("binds nested values", async () => {
    expect(
      await digest({
        action: "a",
        intentParameters: { line: { sku: "A", qty: 2 } },
      }),
    ).not.toBe(
      await digest({
        action: "a",
        intentParameters: { line: { sku: "A", qty: 3 } },
      }),
    );
  });

  it("refuses NaN and Infinity, which JSON would otherwise write as null", async () => {
    await expect(
      digest({ action: "a", intentParameters: { amount: Number.NaN } }),
    ).rejects.toThrow(/not a finite number/);
    await expect(
      digest({
        action: "a",
        intentParameters: { amount: Number.POSITIVE_INFINITY },
      }),
    ).rejects.toThrow(/not a finite number/);
  });

  it("refuses to sign an approval over a non-finite parameter", async () => {
    await expect(
      new ApprovalArtifactSigner().sign(
        {
          approverId: "approver-1",
          keyId: "approver-1-key-1",
          requestFacts: {
            action: "paytm:refund",
            intentParameters: { amount: Number.NaN },
          },
          capability: "paytm:refund",
          resourceId: "order-1",
          scope: { field: "value", comparator: "lte", value: 1 },
          ttlSeconds: 900,
        },
        approver.privateKey,
      ),
    ).rejects.toThrow(/not a finite number/);
  });
});
