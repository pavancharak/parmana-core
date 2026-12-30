import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { PolicyChangeApprovalRecord } from "@parmana/shared";

import { PolicyChangeCrypto } from "../../src/PolicyChangeCrypto.js";
import { PINNED_POLICY_APPROVAL_KEYS } from "../../src/pinnedPolicyApprovalKeys.js";
import { renderPinnedKeys } from "../../../../scripts/write-pinned-approval-keys.js";

const repoRoot = new URL("../../../../", import.meta.url);

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, repoRoot), "utf8"));
}

describe("policy approval verification against pinned keys", () => {
  it("verifies every approval in the committed ledger with the production defaults", async () => {
    const lines = readFileSync(
      new URL("governance/policy-approvals.jsonl", repoRoot),
      "utf8",
    )
      .split("\n")
      .filter((line) => line.trim() !== "");
    const crypto = new PolicyChangeCrypto(PINNED_POLICY_APPROVAL_KEYS);

    const results = await Promise.all(
      lines.map((line) => {
        const { record } = JSON.parse(line) as {
          record: PolicyChangeApprovalRecord;
        };
        return crypto.verify({
          ...record,
          proposedAt: new Date(record.proposedAt),
          approvedAt: new Date(record.approvedAt),
        });
      }),
    );

    expect(lines.length).toBeGreaterThan(0);
    expect(results.every((ok) => ok)).toBe(true);
  });

  it("refuses to verify a record whose keyId has no pinned key, without fetching any key", async () => {
    const crypto = new PolicyChangeCrypto({});
    const record = {
      policyChangeApprovalRecordId: "pcar-x",
      pendingPolicyChangeId: "ppc-x",
      policyName: "payment-limit",
      policyVersion: "1.0.0",
      proposedBy: "human-maker",
      approvedBy: "human-checker",
      proposedAt: new Date("2026-08-01T00:00:00.000Z"),
      approvedAt: new Date("2026-08-01T00:05:00.000Z"),
      contentHashAfter: "sha256-x",
      signature: {
        algorithm: "ed25519",
        keyId: "alias/not-pinned",
        value: "AAAA",
        signedAt: new Date("2026-08-01T00:05:00.000Z"),
      },
    } as PolicyChangeApprovalRecord;

    await expect(crypto.verify(record)).resolves.toBe(false);
  });

  it.each(["constructor", "__proto__", "toString"])(
    "returns false, rather than throwing, for an inherited property name as keyId (%s)",
    async (keyId) => {
      const crypto = new PolicyChangeCrypto(PINNED_POLICY_APPROVAL_KEYS);
      const record = {
        policyChangeApprovalRecordId: "pcar-x",
        pendingPolicyChangeId: "ppc-x",
        policyName: "payment-limit",
        policyVersion: "1.0.0",
        proposedBy: "human-maker",
        approvedBy: "human-checker",
        proposedAt: new Date("2026-08-01T00:00:00.000Z"),
        approvedAt: new Date("2026-08-01T00:05:00.000Z"),
        contentHashAfter: "sha256-x",
        signature: {
          algorithm: "ed25519",
          keyId,
          value: "AAAA",
          signedAt: new Date("2026-08-01T00:05:00.000Z"),
        },
      } as PolicyChangeApprovalRecord;

      await expect(crypto.verify(record)).resolves.toBe(false);
    },
  );

  it("keeps the generated pinned module in step with the reviewed registry", () => {
    const registry = readJson("governance/policy-approval-keys.json") as Record<
      string,
      string[]
    >;
    const committed = readFileSync(
      new URL("packages/crypto/src/pinnedPolicyApprovalKeys.ts", repoRoot),
      "utf8",
    );

    expect(committed).toBe(renderPinnedKeys(registry));
    expect(Object.keys(PINNED_POLICY_APPROVAL_KEYS).sort()).toEqual(
      Object.keys(registry).sort(),
    );
  });
});
