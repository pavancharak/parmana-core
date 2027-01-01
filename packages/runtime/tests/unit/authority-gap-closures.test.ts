import { describe, expect, it } from "vitest";

import { PolicyAction, type Policy } from "@parmana/policy";
import { AuthorityStatus, type AuthorityGrant } from "@parmana/shared";

import {
  AuthorityGrantEvaluator,
  type AuthorityGrantSource,
} from "../../src/authority/AuthorityGrantEvaluator.js";

// Tests for the gaps the acceptance gap report named: the missing-authority scenario
// (DEC-001, DEC-006), fail-closed behaviour (AUT-008, SYS-001), revoked authority
// (AUT-006, SYS-005), and a request over a per-request limit (AUT-004, DEC-003).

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
    limits: { "parameters.amount": { max: 100000 } },
    validFrom: new Date("2026-10-01T00:00:00.000Z"),
    validUntil: new Date("2026-12-31T00:00:00.000Z"),
    status: "active",
    grantedAt: new Date("2026-10-01T00:00:00.000Z"),
    ...overrides,
  };
}

function sourceReturning(found: AuthorityGrant | null): AuthorityGrantSource {
  return {
    async findActive() {
      return found;
    },
  };
}

function evaluate(
  grants: AuthorityGrantSource | undefined,
  amount: number = 50000,
  callerId: string | undefined = "agent-x",
) {
  return new AuthorityGrantEvaluator(grants, { now: () => NOW }).evaluate({
    policy: POLICY,
    callerId,
    capability: "erp:release-goods",
    intent: {
      target: "invoices/INV-1",
      parameters: { amount, currency: "INR" },
    },
  });
}

describe("authority gap closures (acceptance gap report)", () => {
  it("no authority registered: the agent is not authorized (DEC-001, the no-authority scenario)", async () => {
    const assessment = await evaluate(sourceReturning(null));

    expect(assessment?.status).toBe(AuthorityStatus.NOT_AUTHORIZED);
  });

  it("no grant registry configured: authorization is unclear, not granted (AUT-008, SYS-001)", async () => {
    const assessment = await evaluate(undefined);

    expect(assessment?.status).toBe(AuthorityStatus.AUTHORITY_UNCLEAR);
  });

  it("a registry that fails to answer: authorization is unclear, not granted (AUT-008, SYS-001)", async () => {
    const failing: AuthorityGrantSource = {
      async findActive() {
        throw new Error("connection refused");
      },
    };

    const assessment = await evaluate(failing);

    expect(assessment?.status).toBe(AuthorityStatus.AUTHORITY_UNCLEAR);
  });

  it("a request over the per-request limit is refused (AUT-004, DEC-003)", async () => {
    const assessment = await evaluate(sourceReturning(grant()), 150000);

    expect(assessment?.status).not.toBe(AuthorityStatus.AUTHORIZED);
  });

  it("a revoked grant does not authorize, even if the registry returns it (AUT-006, SYS-005)", async () => {
    const revoked = grant({
      status: "revoked",
      revokedAt: new Date("2026-10-05T00:00:00.000Z"),
      revokedByChangeId: "change-9",
    });

    const assessment = await evaluate(sourceReturning(revoked));

    expect(assessment?.status).toBe(AuthorityStatus.NOT_AUTHORIZED);
  });
});
