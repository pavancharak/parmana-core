import { describe, expect, it } from "vitest";

import { RuntimeAuthorizationSigner } from "../../src/RuntimeAuthorizationSigner.js";

import type { ExecutableContent } from "@parmana/shared";

/**
 * D29 step 3: the runtime signs the authorization as the configured payload
 * version. Version 1 (the default) keeps the single-signature envelope;
 * version 2 signs one signatures entry.
 */

const CONTENT: ExecutableContent = {
  businessTransactionId: "txn-runtime-version",
  action: "erp:create-invoice",
  target: "customer-42",
  parameters: { amount: 1 },
};

const input = {
  decisionId: "decision-runtime-version",
  decisionOutcome: "APPROVED" as const,
  businessTransactionId: CONTENT.businessTransactionId,
  policyName: "policy-a",
  policyVersion: "1.0.0",
  signalsHash: "signals-hash",
  executableContent: CONTENT,
};

describe("RuntimeAuthorizationSigner payload version (D29 step 3)", () => {
  it("signs version 1 by default", async () => {
    const signed = await new RuntimeAuthorizationSigner().sign(input, 120);

    expect(signed.payload.version).toBe(1);
    expect(signed).toHaveProperty("signature");
    expect(signed).toHaveProperty("keyId");
  });

  it("signs version 2, with one signatures entry, when configured", async () => {
    const signed = await new RuntimeAuthorizationSigner(undefined, 2).sign(
      input,
      120,
    );

    expect(signed.payload.version).toBe(2);
    if (!("signatures" in signed)) {
      throw new Error("expected a version-2 envelope");
    }
    expect(signed.signatures).toHaveLength(1);
    expect(signed.signatures[0]?.signature.length).toBeGreaterThan(0);
  });
});
