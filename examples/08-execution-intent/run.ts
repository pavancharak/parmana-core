import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { ExecutionIntentCrypto, FileKeyProvider } from "@parmana/crypto";
import {
  MemoryBusinessTransactionRepository,
  MemoryExecutionIntentRepository,
  MemoryExecutionTrustRecordRepository,
} from "@parmana/storage";
import { ExecutionGateway } from "@parmana/execution-gateway";
import type { Connector, ConnectorRequest } from "@parmana/execution-gateway";
import { RuntimeFactory } from "@parmana/runtime";
import { MemoryNonceStore } from "@parmana/envelope-verifier";
import type {
  BusinessTransaction,
  ExecutionIntentRepository,
  ExecutionResult,
  StoredExecutionIntent,
} from "@parmana/shared";
import type { SignalStateVerifier } from "@parmana/policy";

import { print, printHeading } from "../shared/helpers/print.js";
import {
  demoApprovalSignalVerifier,
  withDemoApproval,
} from "../shared/helpers/demo-approval.js";
import { demoTrustedSources } from "../shared/helpers/demo-trusted-sources.js";
import { governedPolicyDirectory } from "../shared/helpers/demo-policy-governance.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = __dirname;
const repoRoot = path.resolve(__dirname, "..", "..");

//
// Execution Intent (ADR-0012, claim 2.39).
//
// Before an approved action is released to a connector, Parmana signs an Execution
// Intent and stores it. The intent names the action, the target, the policy and the
// authorization, but not the raw parameters. Three things follow, and this example
// shows each one:
//
//   1. A released action always has a stored, signed intent that a caller can
//      verify with the public key alone.
//   2. If the intent cannot be stored, nothing is released. The caller gets
//      EXECUTION_INTENT_UNAVAILABLE, and the connector is never called.
//   3. The intent's stored state moves from PREPARED to RELEASED, then FINALIZED,
//      and the finalized intent points at the trust record it produced.
//

class NothingChangedSignalVerifier implements SignalStateVerifier {
  async findViolations(): Promise<[]> {
    return [];
  }
}

/** Records every request the gateway forwards. Nothing leaves this process. */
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

/**
 * An intent store whose create() fails, as a database outage would. Everything else
 * delegates to the real in-memory store.
 */
class UnavailableIntentStore extends MemoryExecutionIntentRepository {
  override async create(): Promise<never> {
    throw new Error("intent store is unreachable");
  }
}

async function buildRuntime(intents: ExecutionIntentRepository) {
  const policyDirectory = await governedPolicyDirectory(
    path.join(repoRoot, "fixtures", "policies"),
  );
  const connector = new RecordingConnector();
  const gateway = new ExecutionGateway({
    signalStateVerifier: new NothingChangedSignalVerifier(),
    policyRepository: policyDirectory.policyRepository,
    policyApprovalVerifier: policyDirectory.policyApprovalVerifier,
    publicKey: await new FileKeyProvider().getPublicKey("default"),
    nonceStore: new MemoryNonceStore(),
    connector,
  });

  const application = RuntimeFactory.create(
    new MemoryBusinessTransactionRepository(),
    new MemoryExecutionTrustRecordRepository(),
    policyDirectory.policyRepository,
    gateway,
    undefined,
    demoApprovalSignalVerifier(),
    undefined,
    undefined,
    undefined,
    intents,
    undefined,
    undefined,
    undefined,
    demoTrustedSources(),
  );
  return { application, connector };
}

async function main(): Promise<void> {
  console.log("========================================");
  console.log(" Parmana Example 08 - Execution Intent");
  console.log("========================================");

  const transaction = JSON.parse(
    readFileSync(path.join(root, "transaction.json"), "utf8"),
  ) as BusinessTransaction;

  const unexpected: string[] = [];

  //
  // Scenario 1: the intent is signed and stored before release.
  //
  printHeading("PARMANA SIDE: Scenario 1 - Intent stored before release");

  const intents = new MemoryExecutionIntentRepository();
  const first = await buildRuntime(intents);

  const trustRecord = await first.application.execute(
    await withDemoApproval(transaction),
  );
  console.log("The action was released once. The connector received:");
  console.log(`  ${first.connector.requests.length} request(s)`);

  const stored: StoredExecutionIntent | null =
    await intents.findByTransactionId(transaction.businessTransactionId);
  if (!stored) {
    unexpected.push("1 no intent was stored");
  } else {
    print("Stored intent (signed fields)", stored.intent);
    console.log(`State: ${stored.status.state}`);

    const valid = await new ExecutionIntentCrypto().verify(stored.intent);
    console.log(`Signature verifies with the public key: ${valid}`);
    if (!valid) unexpected.push("1 intent signature does not verify");

    const raw = JSON.stringify(stored.intent);
    // A leak is a parameter name and value together, as they appear in the parameters object. A bare
    // value can match inside a hash or signature by chance, so the value alone is not checked.
    const leaksParameters = Object.entries(
      transaction.intent.parameters ?? {},
    ).some(([key, value]) =>
      raw.includes(`${JSON.stringify(key)}:${JSON.stringify(value)}`),
    );
    console.log(
      `The intent carries the raw parameters: ${leaksParameters} (it must not)`,
    );
    if (leaksParameters) unexpected.push("1 intent carries raw parameters");

    if (stored.status.state !== "FINALIZED") {
      unexpected.push(
        `1 intent state is ${stored.status.state}, expected FINALIZED`,
      );
    }
    if (stored.intent.action !== transaction.intent.action) {
      unexpected.push("1 intent action does not match the transaction");
    }
  }
  print("Trust record", trustRecord);

  //
  // Scenario 2: the intent store is down. Nothing is released.
  //
  printHeading("PARMANA SIDE: Scenario 2 - Intent store unavailable");

  const broken = new UnavailableIntentStore();
  const second = await buildRuntime(broken);
  const second_transaction: BusinessTransaction = {
    ...transaction,
    businessTransactionId: "txn-intent-002",
    metadata: {
      ...transaction.metadata,
      businessTransactionId: "txn-intent-002",
    },
    authorization: {
      ...transaction.authorization,
      authorizationId: "authorization-002",
    },
    intent: {
      ...transaction.intent,
      authorizationId: "authorization-002",
    },
  };
  const refusal = await second.application
    .execute(await withDemoApproval(second_transaction))
    .then(
      () => null,
      (error: unknown) =>
        error instanceof Error ? error.message : String(error),
    );

  console.log(`Caller received: ${refusal ?? "(no error)"}`);
  console.log(
    `The connector was called ${second.connector.requests.length} time(s).`,
  );
  if (refusal === null) {
    unexpected.push("2 the action was not refused");
  }
  if (second.connector.requests.length !== 0) {
    unexpected.push("2 the connector was called");
  }

  console.log();
  if (unexpected.length === 0) {
    console.log(
      "✓ An intent is stored before release. When it cannot be stored, nothing is released.",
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
