import { createBusinessTransaction, ParmanaClient } from "@parmana/sdk";
import { readFileSync } from "node:fs";

const client = new ParmanaClient({
  endpoint: "https://parmana-api-real.vercel.app",
  apiKey: process.env.PARMANA_API_KEY!,
});

const inEffect = await client.policyInEffect("billing:adjust");

// The signed approval the approver sent, for this order and up to this amount.
const approval = JSON.parse(readFileSync("approval.json", "utf8"));

const transaction = createBusinessTransaction({
  principalId: (await client.caller()).callerId,
  purpose: "Refund order ORD-1042",
  action: "billing:adjust",
  target: "ORD-1042",
  parameters: { orderId: "ORD-1042", transactionId: "TXN-9", amount: 750 },
  policy: inEffect.policy,
  signals: {
    eligible: true,
    fraudCheckPassed: true,
    amount: 750,
    managerApproved: true,
    approvalArtifact: approval,
  },
});

// Declares only: the transaction is recorded as RECEIVED and nothing is released.
// Release it with executeTransaction(declared.businessTransactionId).
const declared = await client.declareTransaction(transaction);

console.log(declared.businessTransactionId, declared.status);
