import { generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
  ApprovalArtifactSigner,
  approvalRequestDigest,
} from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type { SignedApproval } from "@parmana/shared";

import { approvalRequestDigest as sdkApprovalRequestDigest } from "../../../../typescript/src/crypto/approval.js";

import { StaticApprovalIssuerRegistry } from "../../src/ApprovalIssuerRegistry.js";
import { ApprovalVerifier } from "../../src/ApprovalVerifier.js";

/**
 * Full-request binding: an approval is valid only for the exact request the approver reviewed. Changing the
 * action, the target or any parameter after signing must invalidate it.
 */

const REVIEWED = {
  action: "erp:invoice-pay",
  intentTarget: "supplier-7",
  intentParameters: { amount: 75_000, currency: "INR", ref: "ORD-1042" },
};

const { privateKey, publicKey } = generateKeyPairSync("ed25519");

async function signReviewed(): Promise<SignedApproval> {
  return new ApprovalArtifactSigner().sign(
    {
      approverId: "manager-priya",
      keyId: "manager-priya-key-1",
      capability: "erp:invoice-pay",
      requestFacts: REVIEWED,
      resourceId: "ORD-1042",
      scope: { field: "resourceId", comparator: "eq", value: "ORD-1042" },
      ttlSeconds: 900,
    },
    privateKey,
  );
}

function verifier() {
  return new ApprovalVerifier({
    crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
    issuerRegistry: new StaticApprovalIssuerRegistry([
      {
        approverId: "manager-priya",
        keyId: "manager-priya-key-1",
        publicKey,
        revoked: false,
        capabilities: ["erp:invoice-pay"],
      },
    ]),
    nonceStore: new MemoryNonceStore(),
  });
}

function check(requestFacts: typeof REVIEWED) {
  return {
    action: requestFacts.action,
    requestFacts,
    resourceId: "ORD-1042",
    requestedValue: "ORD-1042",
    scopeField: "resourceId",
  };
}

describe("full-request binding", () => {
  it("accepts an approval for exactly the reviewed request", async () => {
    const approval = JSON.parse(JSON.stringify(await signReviewed()));
    const result = await verifier().verify(approval, check(REVIEWED));

    expect(result.checks.requestMatches).toBe(true);
    expect(result.valid).toBe(true);
  });

  it.each([
    [
      "the amount",
      {
        ...REVIEWED,
        intentParameters: { ...REVIEWED.intentParameters, amount: 99_000 },
      },
    ],
    [
      "the currency",
      {
        ...REVIEWED,
        intentParameters: { ...REVIEWED.intentParameters, currency: "USD" },
      },
    ],
    [
      "an added parameter",
      {
        ...REVIEWED,
        intentParameters: { ...REVIEWED.intentParameters, note: "x" },
      },
    ],
    ["the target", { ...REVIEWED, intentTarget: "supplier-8" }],
    ["the action", { ...REVIEWED, action: "erp:invoice-cancel" }],
  ])(
    "refuses the approval when %s changes after the approver reviewed it",
    async (_label, changed) => {
      const approval = JSON.parse(JSON.stringify(await signReviewed()));
      const result = await verifier().verify(
        approval,
        check(changed as typeof REVIEWED),
      );

      expect(result.checks.requestMatches).toBe(false);
      expect(result.valid).toBe(false);
    },
  );

  it("ignores the business transaction ID, so a re-sent request can use the same approval", async () => {
    const approval = JSON.parse(JSON.stringify(await signReviewed()));
    const result = await verifier().verify(approval, check({ ...REVIEWED }));

    expect(result.valid).toBe(true);
  });

  it("refuses an approval whose signed digest was changed after signing", async () => {
    const approval = JSON.parse(JSON.stringify(await signReviewed()));
    approval.payload.requestDigest = "0".repeat(64);
    const result = await verifier().verify(approval, check(REVIEWED));

    expect(result.checks.signatureVerified).toBe(false);
    expect(result.valid).toBe(false);
  });

  it("gives the same digest whatever the key order of the parameters", async () => {
    const reordered = {
      action: REVIEWED.action,
      intentTarget: REVIEWED.intentTarget,
      intentParameters: { ref: "ORD-1042", currency: "INR", amount: 75_000 },
    };

    expect(
      await approvalRequestDigest(APPROVAL_ARTIFACT_CRYPTO_PROVIDER, reordered),
    ).toBe(
      await approvalRequestDigest(APPROVAL_ARTIFACT_CRYPTO_PROVIDER, REVIEWED),
    );
  });

  it("the SDK and the server compute the same digest", async () => {
    const samples = [
      { action: "billing:adjust" },
      { action: "billing:adjust", intentTarget: "acme/api#42" },
      REVIEWED,
      {
        action: "erp:invoice-pay",
        intentParameters: { z: 1, a: { y: [2, "x"], b: null } },
      },
    ];

    for (const facts of samples) {
      expect(sdkApprovalRequestDigest(facts)).toBe(
        await approvalRequestDigest(APPROVAL_ARTIFACT_CRYPTO_PROVIDER, facts),
      );
    }
  });
});
