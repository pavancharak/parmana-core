import { describe, it, expect } from "vitest";

import type { PolicyChangeApprovalRecord } from "@parmana/shared";

import { PolicyChangeCrypto, SignerBootstrap } from "../../src/index.js";

/**
 * The public key of the local test signer, pinned under its keyId, so these tests verify
 * what they sign. Production verification uses the reviewed registry instead.
 */
async function pinnedFromLocalSigner(
  keyId: string,
): Promise<Record<string, string>> {
  const signer = await SignerBootstrap.create();
  const key = await signer.getPublicKey(keyId);
  return { [keyId]: key.export({ type: "spki", format: "pem" }).toString() };
}

function draftRecord(
  overrides: Partial<PolicyChangeApprovalRecord> = {},
): Omit<PolicyChangeApprovalRecord, "signature"> {
  return {
    policyChangeApprovalRecordId: "pcar-1",
    pendingPolicyChangeId: "ppc-1",
    policyName: "payment-limit",
    policyVersion: "2.0.0",
    proposedBy: "human-maker",
    approvedBy: "human-checker",
    proposedAt: new Date("2026-08-01T00:00:00.000Z"),
    approvedAt: new Date("2026-08-01T00:05:00.000Z"),
    contentHashBefore: "sha256-before",
    contentHashAfter: "sha256-after",
    ...overrides,
  };
}

describe("PolicyChangeCrypto sign/verify", () => {
  it("signs and verifies a round-tripped record", async () => {
    const crypto = new PolicyChangeCrypto(
      await pinnedFromLocalSigner("default"),
    );

    const draft = draftRecord();

    const signature = await crypto.sign(draft as PolicyChangeApprovalRecord);

    const record: PolicyChangeApprovalRecord = {
      ...draft,
      signature,
    };

    const transported = JSON.parse(
      JSON.stringify(record),
    ) as PolicyChangeApprovalRecord;

    await expect(crypto.verify(transported)).resolves.toBe(true);
  });

  it("verifies a record with no contentHashBefore (a brand-new policy version)", async () => {
    const crypto = new PolicyChangeCrypto(
      await pinnedFromLocalSigner("default"),
    );

    const draft = draftRecord();
    delete (draft as { contentHashBefore?: string }).contentHashBefore;

    const signature = await crypto.sign(draft as PolicyChangeApprovalRecord);

    const record: PolicyChangeApprovalRecord = {
      ...draft,
      signature,
    };

    await expect(crypto.verify(record)).resolves.toBe(true);
  });

  it("rejects a record whose content was tampered with after signing", async () => {
    const crypto = new PolicyChangeCrypto(
      await pinnedFromLocalSigner("default"),
    );

    const draft = draftRecord();
    const signature = await crypto.sign(draft as PolicyChangeApprovalRecord);

    const tampered: PolicyChangeApprovalRecord = {
      ...draft,
      contentHashAfter: "sha256-attacker-controlled",
      signature,
    };

    await expect(crypto.verify(tampered)).resolves.toBe(false);
  });

  it("rejects a record with a tampered approvedBy field", async () => {
    const crypto = new PolicyChangeCrypto(
      await pinnedFromLocalSigner("default"),
    );

    const draft = draftRecord();
    const signature = await crypto.sign(draft as PolicyChangeApprovalRecord);

    const tampered: PolicyChangeApprovalRecord = {
      ...draft,
      approvedBy: "attacker-controlled-checker",
      signature,
    };

    await expect(crypto.verify(tampered)).resolves.toBe(false);
  });

  it("hashPolicyContent is deterministic for the same content and differs for different content", async () => {
    const crypto = new PolicyChangeCrypto(
      await pinnedFromLocalSigner("default"),
    );

    const content = { policyId: "payment-limit", policyVersion: "2.0.0" };

    const first = await crypto.hashPolicyContent(content);
    const second = await crypto.hashPolicyContent(content);
    const different = await crypto.hashPolicyContent({
      ...content,
      policyVersion: "3.0.0",
    });

    expect(first).toBe(second);
    expect(first).not.toBe(different);
  });
});

describe("PolicyChangeCrypto with the step-up authorization (D40)", () => {
  const stepUp = {
    payload: {
      version: 1,
      nonce: "nonce-1",
      pendingPolicyChangeId: "ppc-1",
      action: "approve",
      authorizedAt: "2026-08-01T00:04:00.000Z",
      expiresAt: "2026-08-01T00:09:00.000Z",
    },
    signature: "c2lnbmF0dXJl",
    keyId: "checker-1",
    algorithm: "ed25519",
  } as unknown as PolicyChangeApprovalRecord["stepUpAuthorization"];

  it("signs and verifies a record that carries its step-up authorization, through JSON", async () => {
    const crypto = new PolicyChangeCrypto(
      await pinnedFromLocalSigner("default"),
    );
    const draft = draftRecord({ stepUpAuthorization: stepUp });

    const signature = await crypto.sign(draft as PolicyChangeApprovalRecord);
    const record: PolicyChangeApprovalRecord = { ...draft, signature };
    const transported = JSON.parse(
      JSON.stringify(record),
    ) as PolicyChangeApprovalRecord;

    await expect(crypto.verify(transported)).resolves.toBe(true);
  });

  it("rejects a record whose embedded step-up authorization was altered after signing", async () => {
    const crypto = new PolicyChangeCrypto(
      await pinnedFromLocalSigner("default"),
    );
    const draft = draftRecord({ stepUpAuthorization: stepUp });

    const signature = await crypto.sign(draft as PolicyChangeApprovalRecord);
    const record: PolicyChangeApprovalRecord = { ...draft, signature };
    const tampered = JSON.parse(
      JSON.stringify(record),
    ) as PolicyChangeApprovalRecord & {
      stepUpAuthorization: { payload: { action: string } };
    };
    tampered.stepUpAuthorization.payload.action = "reject";

    await expect(crypto.verify(tampered)).resolves.toBe(false);
  });
});
