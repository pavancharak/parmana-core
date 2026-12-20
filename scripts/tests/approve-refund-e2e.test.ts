import { createPublicKey } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  ApprovalVerifier,
  StaticApprovalIssuerRegistry,
} from "@parmana/approval";
import { APPROVAL_ARTIFACT_CRYPTO_PROVIDER } from "@parmana/crypto";
import { MemoryNonceStore } from "@parmana/envelope-verifier";

import {
  REFUND_APPROVAL_ACTION,
  parseRefundApprovalArguments,
} from "../approve-refund.js";
import { generateApproverKey } from "../generate-approver-key.js";
import { signApproval } from "../sign-approval.js";

const dirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "parmana-refund-e2e-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * End to end: the refund command signs an approval, and the server's
 * verifier accepts it for that payment and amount only, once, for 60 minutes.
 * The capability is payments:refund, the refund action.
 */
async function signRefund(amount: string, orderId = "ORD-1042") {
  const dir = tempDir();
  const files = generateApproverKey(
    dir,
    "manager-priya",
    "manager-priya-key-1",
  );

  const requestPath = join(dir, "request.json");
  const reviewed = {
    action: REFUND_APPROVAL_ACTION,
    intentTarget: orderId,
    intentParameters: { orderId, amount: 75_000 },
  };
  writeFileSync(requestPath, JSON.stringify(reviewed));

  const args = [
    "--private-key-file",
    files.privateKeyPath,
    "--approver-id",
    "manager-priya",
    "--key-id",
    "manager-priya-key-1",
    "--capability",
    REFUND_APPROVAL_ACTION,
    "--resource-id",
    orderId,
    "--request-file",
    requestPath,
    "--max-amount",
    "75000",
    "--confirm-amount",
    amount,
  ];

  const parsed = parseRefundApprovalArguments(args);
  const approval = await signApproval(parsed);

  const verifier = new ApprovalVerifier({
    crypto: APPROVAL_ARTIFACT_CRYPTO_PROVIDER,
    issuerRegistry: new StaticApprovalIssuerRegistry([
      {
        approverId: "manager-priya",
        keyId: "manager-priya-key-1",
        publicKey: createPublicKey(readFileSync(files.publicKeyPath, "utf8")),
        revoked: false,
        capabilities: [REFUND_APPROVAL_ACTION],
      },
    ]),
    nonceStore: new MemoryNonceStore(),
  });

  return { approval: JSON.parse(JSON.stringify(approval)), verifier, reviewed };
}

describe("refund approval, end to end", () => {
  it("is accepted for the payment and amount it covers, and only once", async () => {
    const { approval, verifier, reviewed } = await signRefund("75000");

    const request = {
      action: REFUND_APPROVAL_ACTION,
      requestFacts: reviewed,
      resourceId: "ORD-1042",
      requestedValue: 75_000,
    };

    expect((await verifier.verify(approval, request)).valid).toBe(true);
    expect((await verifier.verify(approval, request)).valid).toBe(false);
  });

  it("is refused for a larger amount than the manager approved", async () => {
    const { approval, verifier, reviewed } = await signRefund("75000");

    const result = await verifier.verify(approval, {
      action: REFUND_APPROVAL_ACTION,
      requestFacts: reviewed,
      resourceId: "ORD-1042",
      requestedValue: 76_000,
    });

    expect(result.valid).toBe(false);
  });

  it("is refused for a different payment", async () => {
    const { approval, verifier, reviewed } = await signRefund("75000");

    const result = await verifier.verify(approval, {
      action: REFUND_APPROVAL_ACTION,
      requestFacts: reviewed,
      resourceId: "ORD-9999",
      requestedValue: 75_000,
    });

    expect(result.valid).toBe(false);
  });

  it("lasts 60 minutes", async () => {
    const { approval } = await signRefund("75000");

    const issued = Date.parse(approval.payload.issuedAt);
    const expires = Date.parse(approval.payload.expiresAt);

    expect((expires - issued) / 1000).toBe(3600);
  });

  it("is not signed when the confirmed amount differs", () => {
    expect(() =>
      parseRefundApprovalArguments([
        "--max-amount",
        "75000",
        "--confirm-amount",
        "57000",
      ]),
    ).toThrow(/does not match/);
  });

  it("is refused when the policy caps validity below the approval's length", async () => {
    const { approval, verifier, reviewed } = await signRefund("75000");

    const base = {
      action: REFUND_APPROVAL_ACTION,
      requestFacts: reviewed,
      resourceId: "ORD-1042",
      requestedValue: 75_000,
    };

    // The command issues 60-minute approvals, so a 30-minute cap refuses them.
    expect(
      (await verifier.verify(approval, { ...base, maxValiditySeconds: 1800 }))
        .valid,
    ).toBe(false);
  });

  it("is accepted when the policy cap covers the approval's length", async () => {
    const { approval, verifier, reviewed } = await signRefund("75000");

    expect(
      (
        await verifier.verify(approval, {
          action: REFUND_APPROVAL_ACTION,
          requestFacts: reviewed,
          resourceId: "ORD-1042",
          requestedValue: 75_000,
          maxValiditySeconds: 3600,
        })
      ).valid,
    ).toBe(true);
  });
});
