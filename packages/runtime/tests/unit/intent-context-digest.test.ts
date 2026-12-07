import { describe, expect, it } from "vitest";

import {
  AuthorityType,
  BusinessTransactionStatus,
  type BusinessTransaction,
  type Intent,
} from "@parmana/shared";

import { BusinessTransactionValidator } from "../../src/validators/BusinessTransactionValidator.js";
import { BusinessTransactionValidationError } from "../../src/errors/BusinessTransactionValidationError.js";

/**
 * Gap 2: a caller may commit to the context its proposal rests on, as a SHA-256 hex digest on the Intent.
 * The digest is validated at intake and carried into the signed authorization.
 */

const DIGEST = "a".repeat(64);

function transactionFixture(
  intentExtra: Partial<Intent> = {},
): BusinessTransaction {
  const at = new Date("2026-10-11T00:00:00Z");
  return {
    businessTransactionId: "txn-1",
    metadata: { businessTransactionId: "txn-1", submittedBy: "agent-x" },
    authority: {
      authorityId: "a-1",
      authorityType: AuthorityType.SERVICE,
      principalId: "agent-x",
      issuedAt: at,
    },
    authorization: {
      authorizationId: "z-1",
      authorityId: "a-1",
      purpose: "test",
      issuedAt: at,
    },
    intent: {
      intentId: "i-1",
      authorizationId: "z-1",
      action: "release-goods",
      target: "invoices/INV-1",
      parameters: { amount: 1 },
      createdAt: at,
      ...intentExtra,
    },
    policy: { name: "release-goods", version: "1.0.0", schemaVersion: "1.0.0" },
    signals: {} as never,
    status: BusinessTransactionStatus.RECEIVED,
    createdAt: at,
  };
}

describe("Intent contextDigest", () => {
  it("accepts an absent digest, and a 64-character lowercase hex digest", () => {
    expect(() =>
      BusinessTransactionValidator.validate(transactionFixture()),
    ).not.toThrow();
    expect(() =>
      BusinessTransactionValidator.validate(
        transactionFixture({ contextDigest: DIGEST }),
      ),
    ).not.toThrow();
  });

  it.each([
    ["too short", "a".repeat(63)],
    ["too long", "a".repeat(65)],
    ["uppercase hex", "A".repeat(64)],
    ["non-hex", "g".repeat(64)],
    ["a number", 12345 as unknown as string],
    ["an empty string", ""],
  ])("refuses a digest that is %s", (_label, value) => {
    expect(() =>
      BusinessTransactionValidator.validate(
        transactionFixture({ contextDigest: value }),
      ),
    ).toThrow(BusinessTransactionValidationError);
  });
});
