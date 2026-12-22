import { generateKeyPairSync, sign } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  canonicalPolicyChangeApprovalRecord,
  CanonicalSerializer,
} from "@parmana/crypto";

import {
  type LoggedApprovalRecord,
  verifyRecordSignature,
} from "../policy-approval-log/policyApprovalLog.js";

/**
 * Regression for the refund-authorization 1.0.0 approval, which the
 * governance export rejected with "the signature does not verify". The
 * server signs stepUpAuthorization (D40); the export's verifier did not
 * include it, so every record with a step-up authorization failed.
 *
 * These tests sign records the way the server does (through the shared
 * canonical definition) and check that the export verifies them.
 */

const serializer = new CanonicalSerializer();
const keyId = "alias/parmana-prod";
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
const keys = { [keyId]: [pem] };

function base(): Omit<LoggedApprovalRecord, "signature"> {
  return {
    policyChangeApprovalRecordId: "da9c3251-2198-4d69-814e-9159eb667771",
    pendingPolicyChangeId: "9694b7a1-e74b-4928-a0a5-2489d849dafa",
    policyName: "refund-authorization",
    policyVersion: "1.0.0",
    proposedBy: "maker",
    approvedBy: "checker",
    proposedAt: "2026-12-20T10:00:00.000Z",
    approvedAt: "2026-12-21T08:39:34.933Z",
    contentHashAfter: "a".repeat(64),
  };
}

function signed(
  body: Omit<LoggedApprovalRecord, "signature">,
): LoggedApprovalRecord {
  const bytes = serializer.serialize(canonicalPolicyChangeApprovalRecord(body));
  const value = sign(null, bytes, privateKey).toString("base64");
  return { ...body, signature: { algorithm: "ed25519", keyId, value } };
}

describe("governance export verifies server-signed approvals", () => {
  it("verifies a record without a step-up authorization", () => {
    expect(verifyRecordSignature(signed(base()), keys)).toBe(true);
  });

  it("verifies a record that carries a step-up authorization", () => {
    const record = signed({
      ...base(),
      stepUpAuthorization: {
        payload: {
          approverId: "checker",
          expiresAt: "2026-12-21T09:00:00.000Z",
        },
        signature: "c2ln",
        keyId: "step-up-key",
      },
    } as Omit<LoggedApprovalRecord, "signature">);
    expect(verifyRecordSignature(record, keys)).toBe(true);
  });

  it("rejects a record whose step-up authorization was altered after signing", () => {
    const record = signed({
      ...base(),
      stepUpAuthorization: { payload: { approverId: "checker" } },
    } as Omit<LoggedApprovalRecord, "signature">);
    const tampered = {
      ...record,
      stepUpAuthorization: { payload: { approverId: "someone-else" } },
    } as LoggedApprovalRecord;
    expect(verifyRecordSignature(tampered, keys)).toBe(false);
  });
});
