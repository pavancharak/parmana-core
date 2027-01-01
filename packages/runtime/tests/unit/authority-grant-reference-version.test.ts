import { describe, expect, it } from "vitest";

import { PolicyAction, type Policy } from "@parmana/policy";
import { AuthorityStatus, type AuthorityGrant } from "@parmana/shared";

import { AuthorityGrantEvaluator } from "../../src/authority/AuthorityGrantEvaluator.js";

// D46 step 2: the decision's grant reference carries the grant's version, so a
// decision names the exact grant state it rested on. A grant with no recorded
// version reads as version 1.

const NOW = new Date("2026-10-11T12:00:00.000Z");

const POLICY: Policy = {
  policyId: "release-goods",
  policyVersion: "1.0.0",
  schemaVersion: "1.0.0",
  requireAuthorityGrant: true,
  rules: [
    {
      id: "always",
      condition: { always: true },
      outcome: { action: PolicyAction.REJECT, reason: "test" },
    },
  ],
};

function grant(overrides: Partial<AuthorityGrant> = {}): AuthorityGrant {
  return {
    grantId: "grant-1",
    callerId: "agent-x",
    capability: "erp:release-goods",
    validFrom: new Date("2026-10-01T00:00:00.000Z"),
    validUntil: new Date("2026-12-31T00:00:00.000Z"),
    status: "active",
    grantedAt: new Date("2026-10-01T00:00:00.000Z"),
    ...overrides,
  };
}

function referenceFor(found: AuthorityGrant) {
  return new AuthorityGrantEvaluator(
    {
      async findActive() {
        return found;
      },
    },
    { now: () => NOW },
  ).evaluate({
    policy: POLICY,
    callerId: "agent-x",
    capability: "erp:release-goods",
    intent: {
      target: "invoices/INV-1",
      parameters: { amount: 1, currency: "INR" },
    },
  });
}

describe("authority grant reference version (D46 step 2)", () => {
  it("carries the version of the grant the decision rested on", async () => {
    const assessment = await referenceFor(grant({ version: 3 }));

    expect(assessment?.status).toBe(AuthorityStatus.AUTHORIZED);
    expect(assessment?.grant?.version).toBe(3);
  });

  it("a grant with no recorded version reads as version 1", async () => {
    const assessment = await referenceFor(grant());

    expect(assessment?.grant?.version).toBe(1);
  });
});
