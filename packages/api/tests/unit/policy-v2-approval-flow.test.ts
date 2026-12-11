import { describe, expect, it } from "vitest";
import { policyV2 } from "@parmana/policy";

import {
  APPROVED_TARGET,
  CAPABILITY,
  approvalRegister,
  memoryStore,
  approvalServiceFor,
  signedApproval,
} from "../helpers/policy-v2-test-store.js";

/**
 * The approval flow through the decision service: a payment is approved only when the finance
 * approver has signed its exact amount, and each approval is spent once. These run on the
 * in-memory store, which records nonces at commit as Postgres does.
 */

function paymentRequest(
  transactionId: string,
  amount: number,
  approval?: unknown,
) {
  return {
    capability: CAPABILITY,
    transactionId,
    target: APPROVED_TARGET,
    parameters: {},
    signals: { invoiceAmount: amount },
    ...(approval !== undefined
      ? { approvals: { financeApproval: approval } }
      : {}),
  };
}

async function storeWithApprovalPolicy() {
  const store = memoryStore();
  await store.save("register", approvalRegister().snapshot(), 0);
  return store;
}

describe("the approval flow through the decision service", () => {
  it("rejects a payment that carries no approval", async () => {
    const store = await storeWithApprovalPolicy();
    const outcome = await approvalServiceFor(store).decide(
      paymentRequest("tx-1", 9000),
      "partner-a",
    );
    expect(outcome.outcome).toBe("REJECT");
  });

  it("approves a payment whose exact amount the approver signed, and spends the approval", async () => {
    const store = await storeWithApprovalPolicy();
    const service = approvalServiceFor(store);
    const approval = await signedApproval(9000, "nonce-once");

    const first = await service.decide(
      paymentRequest("tx-1", 9000, approval),
      "partner-a",
    );
    expect(first.outcome).toBe("APPROVE");
    expect(first.released).toBe(false);

    // The same approval, on another payment, is spent: it no longer approves anything.
    const replay = await service.decide(
      paymentRequest("tx-2", 9000, approval),
      "partner-a",
    );
    expect(replay.outcome).toBe("REJECT");
    expect(await store.readEvidence()).toHaveLength(2);
  });

  it("does not approve a different amount from the one signed", async () => {
    const store = await storeWithApprovalPolicy();
    const outcome = await approvalServiceFor(store).decide(
      paymentRequest("tx-1", 9500, await signedApproval(9000, "nonce-other")),
      "partner-a",
    );
    expect(outcome.outcome).toBe("REJECT");
  });

  it("keeps an approval unspent when the first try is refused before it commits", async () => {
    const store = await storeWithApprovalPolicy();
    // The first commit loses a race before it writes anything: the decision is tried again.
    let refusals = 1;
    const racing = {
      ...store,
      commitDecision: async (commit: policyV2.persistence.DecisionCommit) => {
        if (refusals > 0) {
          refusals -= 1;
          throw new policyV2.persistence.PersistenceConflictError(
            "Lost a race.",
          );
        }
        return store.commitDecision(commit);
      },
    };
    const approval = await signedApproval(9000, "nonce-retry");

    const outcome = await approvalServiceFor(racing).decide(
      paymentRequest("tx-1", 9000, approval),
      "partner-a",
    );

    expect(outcome.outcome).toBe("APPROVE");
    expect(await store.readEvidence()).toHaveLength(1);
    // The approval's nonce is spent once, by the commit that succeeded (the source answer's is too).
    expect(store.usedNonces.has("nonce-retry")).toBe(true);
    expect(store.usedNonces.size).toBe(2);
  });
});
