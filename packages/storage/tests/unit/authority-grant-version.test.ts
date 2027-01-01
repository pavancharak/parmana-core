import { describe, expect, it } from "vitest";

import {
  PendingPolicyChangeStatus,
  type AuthorityGrantChange,
  type AuthorityGrantChangeAction,
} from "@parmana/shared";

import { MemoryAuthorityGrantRepository } from "../../src/memory/MemoryAuthorityGrantRepository.js";

// D46 step 1: a grant carries a version, starting at 1. Grants made before
// versions existed read as version 1 (the Postgres column defaults to 1).

const AT = new Date("2026-10-11T12:00:00.000Z");

function grantChange(
  changeId: string,
  action: AuthorityGrantChangeAction,
): AuthorityGrantChange {
  return {
    changeId,
    action,
    callerId: "warehouse-agent",
    capability: "erp:release-goods",
    reason: "test",
    proposedBy: "maker",
    proposedAt: AT,
    status: PendingPolicyChangeStatus.PENDING_APPROVAL,
    ...(action === "grant" && {
      validUntil: new Date("2026-12-31T00:00:00.000Z"),
    }),
  };
}

describe("authority grant version (D46 step 1)", () => {
  it("a newly approved grant is version 1", async () => {
    const repository = new MemoryAuthorityGrantRepository();
    await repository.createChange(grantChange("change-1", "grant"));

    await repository.approveChange("change-1", "checker", AT);

    const active = await repository.findActive(
      "warehouse-agent",
      "erp:release-goods",
    );
    expect(active?.version).toBe(1);
  });

  it("a revoked grant keeps the version it was granted with", async () => {
    const repository = new MemoryAuthorityGrantRepository();
    await repository.createChange(grantChange("change-1", "grant"));
    await repository.approveChange("change-1", "checker", AT);
    await repository.createChange(grantChange("change-2", "revoke"));

    await repository.approveChange("change-2", "checker", AT);

    const [revoked] = await repository.listGrants();
    expect(revoked?.status).toBe("revoked");
    expect(revoked?.version).toBe(1);
  });
});
