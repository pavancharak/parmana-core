import { version1Authorization } from "../../shared/helpers/version1Authorization.js";
import { FileKeyProvider } from "@parmana/crypto";
import type { KeyObject } from "node:crypto";

import type {
  Policy,
  PolicyRepository,
  PolicySignals,
  SignalStateVerificationRequest,
  SignalStateVerifier,
  SignalStateViolation,
} from "@parmana/policy";

import {
  governedPolicyDirectory,
  type GovernedPolicies,
} from "../../shared/helpers/demo-policy-governance.js";

import { RuntimeBuilder } from "@parmana/runtime";

import { MemoryExecutionTrustRecordRepository } from "@parmana/storage";

import { MemoryNonceStore } from "@parmana/envelope-verifier";

import { ExecutionGateway, type Connector } from "@parmana/execution-gateway";

import type { ExecutionRequest } from "@parmana/execution-system";

import { toExecutableContent, type ExecutionResult } from "@parmana/shared";

import transaction from "./transaction.json" with { type: "json" };
import {
  demoApprovalSignalVerifier,
  withDemoApproval,
} from "../../shared/helpers/demo-approval.js";
import { withRequiredFields } from "../../shared/helpers/business-transaction.js";
import { demoTrustedSources } from "../../shared/helpers/demo-trusted-sources.js";

//
// A trivial Connector: this tutorial cares about whether the Execution
// Gateway forwards the request at all, not what a receiving system does
// with it.
//
class RecordingConnector implements Connector {
  public invoked = false;

  async execute(): Promise<ExecutionResult> {
    this.invoked = true;
    return {
      businessTransactionId: transaction.businessTransactionId,
      action: transaction.intent.action,
      target: transaction.intent.target,
      parameters: transaction.intent.parameters,
      success: true,
      executedAt: new Date(),
      metadata: {},
    };
  }
}

//
// The signal check is not what this tutorial is about, so both receiving
// systems use a check that finds nothing. Any refusal below is therefore
// caused by the policy check alone.
//
class NothingChangedVerifier implements SignalStateVerifier {
  async findViolations(
    _request: SignalStateVerificationRequest,
    _signals: PolicySignals,
  ): Promise<readonly SignalStateViolation[]> {
    return [];
  }
}

//
// Receiving System B's view of the policy repository. The policy at the
// authorized name and version has been edited in place after Parmana
// signed the authorization. Its name and version are unchanged, so the
// authorization still names the same policy. Its content is not.
//
class PolicyEditedInPlace implements PolicyRepository {
  constructor(
    private readonly inner: PolicyRepository,
    private readonly policyName: string,
    private readonly policyVersion: string,
  ) {}

  async load(name: string, version: string): Promise<Policy> {
    const policy = await this.inner.load(name, version);

    if (name !== this.policyName || version !== this.policyVersion) {
      return policy;
    }

    return {
      ...policy,
      description: "Edited in place after authorization.",
    };
  }

  save(name: string, version: string, content: Policy): Promise<void> {
    return this.inner.save(name, version, content);
  }

  listAll(): ReturnType<PolicyRepository["listAll"]> {
    return this.inner.listAll();
  }
}

//
// Receiving System C's view of the policy repository. The policy at the
// authorized name and version no longer exists.
//
class PolicyRemoved implements PolicyRepository {
  constructor(
    private readonly inner: PolicyRepository,
    private readonly policyName: string,
    private readonly policyVersion: string,
  ) {}

  async load(name: string, version: string): Promise<Policy> {
    if (name === this.policyName && version === this.policyVersion) {
      throw new Error(`Policy ${name}@${version} no longer exists.`);
    }

    return this.inner.load(name, version);
  }

  save(name: string, version: string, content: Policy): Promise<void> {
    return this.inner.save(name, version, content);
  }

  listAll(): ReturnType<PolicyRepository["listAll"]> {
    return this.inner.listAll();
  }
}

//
// Each check builds its own gateway, so each result stands on its own.
//
function buildGateway(
  policyRepository: PolicyRepository,
  policyApprovalVerifier: GovernedPolicies["policyApprovalVerifier"],
  publicKey: KeyObject,
  connector: Connector,
): ExecutionGateway {
  return new ExecutionGateway({
    policyRepository,
    policyApprovalVerifier,
    publicKey,
    nonceStore: new MemoryNonceStore(),
    signalStateVerifier: new NothingChangedVerifier(),
    connector,
  });
}

async function main(): Promise<void> {
  console.log();
  console.log("==================================================");
  console.log("Tutorial 112 - Policy Freshness at Execution");
  console.log("==================================================");
  console.log();

  //
  // Build Runtime and authorize the payment, as tutorial 98 does. Every
  // policy here is approved through Policy Governance.
  //
  const governed = await governedPolicyDirectory("fixtures/policies");

  const runtime = new RuntimeBuilder()
    .withBusinessSignalSources(demoTrustedSources())
    .withSignalStateVerifier(demoApprovalSignalVerifier())
    .withPolicyRepository(governed.policyRepository)
    .build(new MemoryExecutionTrustRecordRepository());

  console.log("Authorizing payment...");

  // A person signs an approval for this payment; the agent attaches it.
  const approved = await withDemoApproval(withRequiredFields(transaction));

  const { context } = await runtime.execute(approved);

  if (!context.authorization) {
    throw new Error("Execution Authorization was not generated.");
  }

  const { authorization } = context;
  const { policyName, policyVersion, policyContentHash } =
    authorization.payload;

  console.log("✓ Authorization signed.");
  console.log();
  console.log(`policy              : ${policyName} ${policyVersion}`);
  console.log(`policyContentHash   : ${policyContentHash}`);
  console.log(
    "(a hash of the exact policy document the decision was made under, signed into the authorization)",
  );
  console.log();

  //
  // The authorization is a portable artifact. Each receiving system below
  // checks it against the policy as that system holds it at execution
  // time, which may be minutes or days after Parmana signed it.
  //
  const publicKey = await new FileKeyProvider().getPublicKey(
    version1Authorization(authorization).keyId,
  );

  const request: ExecutionRequest = {
    ...toExecutableContent({
      businessTransactionId: transaction.businessTransactionId,
      action: transaction.intent.action,
      target: transaction.intent.target,
      parameters: transaction.intent.parameters,
    }),
    signals: approved.signals,
    authorization,
  };

  //
  // Receiving System A: holds the policy exactly as it was when Parmana
  // signed the authorization.
  //
  console.log("Receiving System A: policy unchanged");
  console.log("--------------------------------------------------");

  const connectorA = new RecordingConnector();

  await buildGateway(
    governed.policyRepository,
    governed.policyApprovalVerifier,
    publicKey,
    connectorA,
  ).execute(request);

  console.log(
    `✓ Policy re-verified, content unchanged. Connector invoked: ${connectorA.invoked}.`,
  );
  console.log();

  //
  // Receiving System B: the same authorization, but this system's policy
  // has been edited in place since authorization. Its content hash no
  // longer matches the one Parmana signed.
  //
  console.log("Receiving System B: policy edited in place");
  console.log("--------------------------------------------------");

  const connectorB = new RecordingConnector();

  const editedRepository = new PolicyEditedInPlace(
    governed.policyRepository,
    policyName,
    policyVersion,
  );

  const { result: resultB } = await buildGateway(
    editedRepository,
    governed.policyApprovalVerifier,
    publicKey,
    connectorB,
  ).verify(request);

  console.log(`Valid                : ${resultB.valid}`);
  console.log(`Signature Verified   : ${resultB.checks.signatureVerified}`);
  console.log(`Policy Still Current : ${resultB.checks.policyStillCurrent}`);
  console.log(
    `Mismatch             : ${JSON.stringify(resultB.policyContentMismatch)}`,
  );
  console.log();

  try {
    await buildGateway(
      editedRepository,
      governed.policyApprovalVerifier,
      publicKey,
      connectorB,
    ).execute(request);
    console.log("✗ Expected execution to be rejected.");
  } catch (error) {
    console.log(
      `✓ Execution rejected before the connector was invoked: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  console.log(`Connector invoked: ${connectorB.invoked}.`);
  console.log();

  //
  // Receiving System C: the policy at this name and version has been
  // removed. The gateway treats a missing policy the same way: the
  // authorization's policy is no longer verifiably current.
  //
  console.log("Receiving System C: policy removed");
  console.log("--------------------------------------------------");

  const connectorC = new RecordingConnector();

  const removedRepository = new PolicyRemoved(
    governed.policyRepository,
    policyName,
    policyVersion,
  );

  const { result: resultC } = await buildGateway(
    removedRepository,
    governed.policyApprovalVerifier,
    publicKey,
    connectorC,
  ).verify(request);

  console.log(`Valid                : ${resultC.valid}`);
  console.log(`Policy Still Current : ${resultC.checks.policyStillCurrent}`);
  console.log(
    `Mismatch             : ${JSON.stringify(resultC.policyContentMismatch)}`,
  );
  console.log();

  try {
    await buildGateway(
      removedRepository,
      governed.policyApprovalVerifier,
      publicKey,
      connectorC,
    ).execute(request);
    console.log("✗ Expected execution to be rejected.");
  } catch (error) {
    console.log(
      `✓ Execution rejected before the connector was invoked: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  console.log(`Connector invoked: ${connectorC.invoked}.`);
  console.log();

  console.log("Summary");
  console.log("--------------------------------------------------");
  console.log(
    "• The authorization's signature and expiry are valid in all three cases.",
  );
  console.log(
    "• The policy is current only where the content the receiving system holds matches the hash Parmana signed.",
  );
  console.log(
    "• A changed or removed policy is refused at execution, before the connector is invoked.",
  );
  console.log();
  console.log("Tutorial completed successfully.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
