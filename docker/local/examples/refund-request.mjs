// Prints a complete POST /execute request body for an `erp:invoice-pay` under
// the shipped `release-with-approval` policy, with fresh UUIDs, for trying the
// self hosted deployment. Runs inside the API image, so the host needs only
// Docker:
//
//   docker compose run --rm --no-deps --entrypoint node setup \
//     /app/docker/local/examples/refund-request.mjs \
//     --amount 500 > refund.json
//
// Options:
//   --amount <number>                 amount to release (required)
//   --order-id <id>                   the order (default: a new one). The
//                                     Intent target is erp://invoices/<order-id>,
//                                     and an approval covers that one target.
//                                     Pass the order the approval names.
//   --approval-file <path>            a signed approval, the JSON printed by
//                                     scripts/sign-approval.ts. Sends it in
//                                     signals.approvalArtifact. Sign it with
//                                     --capability erp:invoice-pay,
//                                     --resource-id erp://invoices/<order-id>,
//                                     and --max-amount at least --amount.
//   --principal-id <id>               who the request acts for (default
//                                     local-operator). An API key may only
//                                     act for its own caller ID unless it
//                                     lists other principal IDs.
//
// The shipped release-with-approval 1.0.0 policy decides from facts that
// Parmana gathers itself, not from the caller:
//   - eligible: the eligibility source confirms the subject is eligible for
//     this amount. This script sends no eligibility claim. Parmana asks the
//     source, and refuses when it is not registered or does not confirm.
//   - signedApproval: a signed approval covers this exact amount on this
//     exact target (G-75). Without --approval-file the policy rejects.
// The script sends only the approval artifact and the amount in the
// Intent's parameters, so the caller cannot approve on its own claims.
// --manager-approved is no longer accepted; it was a caller claim.

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

function option(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function fail(message) {
  console.error(`[refund-request] ${message}`);
  process.exit(1);
}

const amount = Number(option("--amount"));
if (!Number.isFinite(amount) || amount <= 0) {
  fail("--amount must be a positive number.");
}

if (process.argv.includes("--manager-approved")) {
  fail(
    "--manager-approved was removed: release-with-approval does not accept caller claims. Pass --approval-file with a signed approval instead.",
  );
}

const approvalFile = option("--approval-file");
let approvalArtifact;
if (approvalFile !== undefined) {
  try {
    approvalArtifact = JSON.parse(readFileSync(approvalFile, "utf8"));
  } catch (error) {
    fail(`--approval-file could not be read as JSON: ${error.message}`);
  }
}

const principalId = option("--principal-id") ?? "local-operator";

const businessTransactionId = randomUUID();
const authorityId = randomUUID();
const authorizationId = randomUUID();
const orderId =
  option("--order-id") ?? `order-${businessTransactionId.slice(0, 8)}`;
const now = new Date().toISOString();

const request = {
  businessTransactionId,
  metadata: {
    businessTransactionId,
    correlationId: randomUUID(),
    createdBy: principalId,
    createdAt: now,
  },
  authority: {
    authorityId,
    authorityType: "USER",
    principalId,
    displayName: principalId,
    issuedAt: now,
  },
  authorization: {
    authorizationId,
    authorityId,
    purpose: "Customer refund",
    authorizedAt: now,
  },
  intent: {
    intentId: randomUUID(),
    authorizationId,
    action: "erp:invoice-pay",
    target: `erp://invoices/${orderId}`,
    parameters: { orderId, transactionId: `txn-${orderId}`, amount },
    createdAt: now,
  },
  policy: {
    name: "release-with-approval",
    version: "1.0.0",
    schemaVersion: "1.0.0",
  },
  signals: {
    // The policy binds signals.amount to parameters.amount. The server
    // rejects the request if they differ, so the caller states the amount
    // the Intent already carries. This is not a caller claim of a fact.
    amount,
    ...(approvalArtifact !== undefined ? { approvalArtifact } : {}),
  },
};

console.log(JSON.stringify(request, null, 2));
