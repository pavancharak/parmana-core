/**
 * Proposals used for cross-language ExecutableContent hashing vectors.
 *
 * Shared by scripts/generate-executable-content-vectors.ts (which records the expected hash)
 * and the vector tests. Each case is a shape a support-ticket or refund proposal can take.
 */

import type { ExecutableContent } from "../../../shared/src/domain/executable-content.js";

export const vectorCases: ReadonlyArray<{
  name: string;
  content: ExecutableContent;
}> = [
  {
    name: "ticket-route-nested-unicode",
    content: {
      businessTransactionId: "bt-1001",
      action: "ticket.route",
      target: "queue:billing",
      parameters: {
        priority: "high",
        tags: ["billing", "refund"],
        customer: { id: "c-42", name: "Zoë Åkesson" },
        confidence: 0.93,
      },
    },
  },
  {
    name: "refund-with-null-and-boolean",
    content: {
      businessTransactionId: "bt-2002",
      action: "refund.issue",
      target: "payments",
      parameters: {
        amount: 25000,
        currency: "INR",
        reference: "ord-7",
        note: null,
        approved: true,
      },
    },
  },
  {
    name: "keys-out-of-order-and-empty-containers",
    content: {
      businessTransactionId: "bt-3003",
      action: "vendor.pay",
      target: "ledger",
      parameters: { zeta: [], alpha: {}, mid: { b: 2, a: 1 } },
    },
  },
];
