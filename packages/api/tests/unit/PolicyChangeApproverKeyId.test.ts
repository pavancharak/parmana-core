import { createHash, createPublicKey, generateKeyPairSync } from "node:crypto";

import { describe, expect, it } from "vitest";

import { PolicyNotFoundError } from "@parmana/policy";
import type { Policy, PolicyRepository } from "@parmana/policy";
import { PolicyChangeCrypto } from "@parmana/crypto";
import type { PendingPolicyChange } from "@parmana/shared";
import { PendingPolicyChangeStatus } from "@parmana/shared";
import { MemoryPolicyChangeApprovalRecordRepository } from "@parmana/storage";

import { PolicyChangeApprovalService } from "../../src/governance/PolicyChangeApprovalService.js";
import { LOCAL_APPROVAL_KEY_PINS } from "../../../../test-support/policy-approval-pins.js";

function pendingChange(): PendingPolicyChange {
  return {
    pendingPolicyChangeId: "ppc-approver-key-id-test",
    policyName: "payment-limit",
    policyVersion: "1.0.0",
    proposedContent: {
      policyId: "payment-limit",
      policyVersion: "1.0.0",
      schemaVersion: "1.0.0",
      rules: [],
    },
    proposedBy: "pavancharak",
    proposedAt: new Date("2026-08-01T00:00:00.000Z"),
    status: PendingPolicyChangeStatus.PENDING_APPROVAL,
    reason: "test",
  };
}

const savingPolicyRepository: PolicyRepository = {
  async load(): Promise<Policy> {
    throw new PolicyNotFoundError("payment-limit", "1.0.0");
  },
  async save(): Promise<void> {},
};

// Same derivation as requireStepUpAuthorization: SHA-256 of the
// registered public key as SPKI DER.
function fingerprintOf(publicKeyPem: string): string {
  return createHash("sha256")
    .update(
      createPublicKey(publicKeyPem).export({ type: "spki", format: "der" }),
    )
    .digest("hex");
}

describe("PolicyChangeApprovalService: approverKeyId is recorded and signed", () => {
  it("stores the approverKeyId it was given and the signature verifies", async () => {
    const { publicKey } = generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    const fingerprint = fingerprintOf(publicKey);

    const repository = new MemoryPolicyChangeApprovalRecordRepository();
    const service = new PolicyChangeApprovalService({
      policyRepository: savingPolicyRepository,
      policyChangeCrypto: new PolicyChangeCrypto(LOCAL_APPROVAL_KEY_PINS),
      policyChangeApprovalRecordRepository: repository,
    });

    await service.approve(pendingChange(), "mamta-checker", fingerprint);

    const [record] = await repository.list();
    expect(record?.approverKeyId).toBe(fingerprint);
    await expect(
      new PolicyChangeCrypto(LOCAL_APPROVAL_KEY_PINS).verify(record!),
    ).resolves.toBe(true);
  });

  it("breaks the signature when the stored approverKeyId is changed", async () => {
    const { publicKey } = generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });

    const repository = new MemoryPolicyChangeApprovalRecordRepository();
    const service = new PolicyChangeApprovalService({
      policyRepository: savingPolicyRepository,
      policyChangeCrypto: new PolicyChangeCrypto(LOCAL_APPROVAL_KEY_PINS),
      policyChangeApprovalRecordRepository: repository,
    });

    await service.approve(
      pendingChange(),
      "mamta-checker",
      fingerprintOf(publicKey),
    );

    const [record] = await repository.list();
    const tampered = { ...record!, approverKeyId: "a-different-key" };

    await expect(
      new PolicyChangeCrypto(LOCAL_APPROVAL_KEY_PINS).verify(tampered),
    ).resolves.toBe(false);
  });
});
