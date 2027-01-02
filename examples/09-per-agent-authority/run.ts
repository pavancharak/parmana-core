import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { FileKeyProvider } from "@parmana/crypto";
import {
  MemoryBusinessTransactionRepository,
  MemoryExecutionIntentRepository,
  MemoryExecutionTrustRecordRepository,
} from "@parmana/storage";
import { ExecutionGateway } from "@parmana/execution-gateway";
import type { Connector, ConnectorRequest } from "@parmana/execution-gateway";
import { RuntimeFactory } from "@parmana/runtime";
import type { AuthorityGrantSource } from "@parmana/runtime";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type {
  AuthorityGrant,
  BusinessTransaction,
  ExecutionResult,
} from "@parmana/shared";
import type { Policy, SignalStateVerifier } from "@parmana/policy";

import { print, printHeading } from "../shared/helpers/print.js";
import {
  demoApprovalSignalVerifier,
  withDemoApproval,
} from "../shared/helpers/demo-approval.js";
import { demoTrustedSources } from "../shared/helpers/demo-trusted-sources.js";
import { governedPolicyDirectory } from "../shared/helpers/demo-policy-governance.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = __dirname;

//
// Per-agent authority (RFC-0023 phase 3, claim 2.55).
//
// A policy that sets requireAuthorityGrant decides a request only when its
// authenticated caller (metadata.submittedBy) holds an authority grant in force for
// the action, and the request is within the grant's limits. The check runs before any
// business system is asked, and it fails closed. This example runs four requests:
//
//   1. An agent with a grant, within its limit: released.
//   2. The same agent, above its limit: refused, nothing released.
//   3. An agent with no grant: refused, nothing released.
//   4. An agent whose grant has expired: refused, nothing released.
//
// In production, grants are approved through maker checker and kept in a repository.
// This example uses a small in-memory source that stands in for that repository.
//

class NothingChangedSignalVerifier implements SignalStateVerifier {
  async findViolations(): Promise<[]> {
    return [];
  }
}

class RecordingConnector implements Connector {
  public readonly requests: ConnectorRequest[] = [];

  async execute(request: ConnectorRequest): Promise<ExecutionResult> {
    this.requests.push(request);
    return {
      businessTransactionId: request.transaction.businessTransactionId,
      action: request.transaction.action,
      target: request.transaction.target,
      parameters: request.transaction.parameters,
      success: true,
      executedAt: new Date(),
    };
  }
}

/** Stands in for the grant repository. findActive returns the grant for a caller and action. */
class GrantRegistry implements AuthorityGrantSource {
  constructor(private readonly grants: readonly AuthorityGrant[]) {}

  async findActive(
    callerId: string,
    capability: string,
  ): Promise<AuthorityGrant | null> {
    return (
      this.grants.find(
        (grant) =>
          grant.callerId === callerId &&
          grant.capability === capability &&
          grant.status === "active",
      ) ?? null
    );
  }
}

const DAY = 24 * 60 * 60 * 1000;

// The policy this example submits under. Passed to the approval helper so it reads this copy.
const POLICY = JSON.parse(
  readFileSync(
    path.join(root, "policies", "agent-payment-limit", "1.0.0", "policy.json"),
    "utf8",
  ),
) as Policy;

function grant(
  callerId: string,
  validUntil: Date,
  maxAmount: number,
): AuthorityGrant {
  return {
    grantId: `grant-${callerId}`,
    callerId,
    capability: "payment-limit",
    limits: { "parameters.amount": { max: maxAmount } },
    validFrom: new Date(Date.now() - DAY),
    validUntil,
    status: "active",
    grantedAt: new Date(Date.now() - DAY),
  } as AuthorityGrant;
}

/** A transaction for one caller and one amount, built from the example's transaction file. */
function transactionFor(
  base: BusinessTransaction,
  id: string,
  caller: string,
  amount: number,
): BusinessTransaction {
  return {
    ...base,
    businessTransactionId: id,
    metadata: {
      ...base.metadata,
      businessTransactionId: id,
      submittedBy: caller,
    },
    authorization: {
      ...base.authorization,
      authorizationId: `authorization-${id}`,
    },
    intent: {
      ...base.intent,
      authorizationId: `authorization-${id}`,
      parameters: { ...base.intent.parameters, amount },
    },
    signals: { ...base.signals, amount },
  } as BusinessTransaction;
}

async function buildRuntime(grants: AuthorityGrantSource) {
  const policies = await governedPolicyDirectory(path.join(root, "policies"));
  const connector = new RecordingConnector();
  const gateway = new ExecutionGateway({
    signalStateVerifier: new NothingChangedSignalVerifier(),
    policyRepository: policies.policyRepository,
    policyApprovalVerifier: policies.policyApprovalVerifier,
    publicKey: await new FileKeyProvider().getPublicKey("default"),
    nonceStore: new MemoryNonceStore(),
    connector,
    // The gateway re-checks the grant at release, against the same registry.
    authorityGrants: grants,
  });

  const application = RuntimeFactory.create(
    new MemoryBusinessTransactionRepository(),
    new MemoryExecutionTrustRecordRepository(),
    policies.policyRepository,
    gateway,
    undefined,
    demoApprovalSignalVerifier(),
    undefined,
    undefined,
    undefined,
    new MemoryExecutionIntentRepository(),
    undefined,
    undefined,
    undefined,
    demoTrustedSources(),
    grants,
  );
  return { application, connector };
}

async function submit(
  grants: AuthorityGrantSource,
  transaction: BusinessTransaction,
): Promise<{
  released: boolean;
  refusal: string | null;
  connectorCalls: number;
}> {
  const { application, connector } = await buildRuntime(grants);
  const refusal = await application
    .execute(await withDemoApproval(transaction, POLICY))
    .then(
      () => null,
      (error: unknown) =>
        error instanceof Error ? error.message : String(error),
    );
  return {
    released: refusal === null,
    refusal,
    connectorCalls: connector.requests.length,
  };
}

async function main(): Promise<void> {
  console.log("========================================");
  console.log(" Parmana Example 09 - Per-Agent Authority");
  console.log("========================================");

  const base = JSON.parse(
    readFileSync(path.join(root, "transaction.json"), "utf8"),
  ) as BusinessTransaction;

  const inForce = new Date(Date.now() + 30 * DAY);
  const registry = new GrantRegistry([
    grant("agent-ops-7", inForce, 10000),
    grant("agent-expired", new Date(Date.now() - DAY), 10000),
  ]);

  const unexpected: string[] = [];

  //
  // Scenario 1: a grant holder, within its limit.
  //
  printHeading("AGENT agent-ops-7: Scenario 1 - Within the grant's limit");
  const within = await submit(
    registry,
    transactionFor(base, "txn-agent-001", "agent-ops-7", 5000),
  );
  print("Result", within);
  if (!within.released || within.connectorCalls !== 1) {
    unexpected.push("1 not released");
  }

  //
  // Scenario 2: the same holder, above its limit.
  //
  printHeading("AGENT agent-ops-7: Scenario 2 - Above the grant's limit");
  const above = await submit(
    registry,
    transactionFor(base, "txn-agent-002", "agent-ops-7", 20000),
  );
  print("Result", above);
  if (above.released || above.connectorCalls !== 0) {
    unexpected.push("2 released above the limit");
  } else if (!/outside the authority grant/.test(above.refusal ?? "")) {
    unexpected.push("2 refused for another reason");
  }

  //
  // Scenario 3: an agent with no grant.
  //
  printHeading("AGENT agent-unlisted: Scenario 3 - No grant");
  const none = await submit(
    registry,
    transactionFor(base, "txn-agent-003", "agent-unlisted", 5000),
  );
  print("Result", none);
  if (none.released || none.connectorCalls !== 0) {
    unexpected.push("3 released without a grant");
  } else if (!/holds no authority grant/.test(none.refusal ?? "")) {
    unexpected.push("3 refused for another reason");
  }

  //
  // Scenario 4: a grant that has expired.
  //
  printHeading("AGENT agent-expired: Scenario 4 - Expired grant");
  const expired = await submit(
    registry,
    transactionFor(base, "txn-agent-004", "agent-expired", 5000),
  );
  print("Result", expired);
  if (expired.released || expired.connectorCalls !== 0) {
    unexpected.push("4 released on an expired grant");
  } else if (!/expired/.test(expired.refusal ?? "")) {
    unexpected.push("4 refused for another reason");
  }

  console.log();
  if (unexpected.length === 0) {
    console.log(
      "✓ A caller acts only within a grant in force. Above its limit, without a grant, or after expiry, nothing is released.",
    );
  } else {
    console.error("✗ Unexpected results:");
    for (const line of unexpected) console.error(`  - ${line}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
