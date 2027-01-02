// Parmana Stage A journey, runtime path: one refund decided and recorded by core's
// runtime, released through core's release adapter to a separate executor process,
// and checked by the independent verifier.
//
// Run with tsx, from the core root, after `npm run build:packages` in core and
// `npm run build` in the executor:
//   npx tsx scripts/fsat/stage-a-runtime-journey.ts
//
// What is real: core's RuntimeFactory, policy evaluation, authorization signing,
// ExecutionGateway verification, GatewayExternalAdapter (release signing and its URL and
// address checks), the executor process, and the parmana-verifier CLI.
//
// What is replaced (see lib/executor-rig.mjs for the rig):
//   - The adapter's last network hop goes to a local TLS front end.
//   - The refundable fact comes from the examples' demo trusted source, which answers
//     with the values the transaction declares. The policy is a test fixture
//     (scripts/fsat/policies/payment-refund-demo). It is not the production policy.
//   - The manager approval is signed by the examples' demo approver, for the exact amount.
//   - Keys, the certificate and the fake Razorpay are made for each run.
//
// Environment:
//   FSAT_EXECUTOR_DIR    default: /home/user/parmana-executor
//   FSAT_VERIFIER_DIR    default: /home/user/parmana-verifier
//   FSAT_RUNTIME_REPORT  path for the JSON result. Default: fsat-runtime-journey.json

import { spawnSync } from "node:child_process";
import { generateKeyPairSync, createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The test key registry for policy approvals: the examples set these in local mode.
process.env.NODE_ENV = "test";

import type {
  AuthorityGrant,
  BusinessTransaction,
  ExecutionResult,
} from "@parmana/shared";
import type { Connector, ConnectorRequest } from "@parmana/execution-gateway";
import type { Policy } from "@parmana/policy";

const here = dirname(fileURLToPath(import.meta.url));
const coreDir = resolve(here, "..", "..");
const executorDir =
  process.env.FSAT_EXECUTOR_DIR ?? "/home/user/parmana-executor";
const verifierDir =
  process.env.FSAT_VERIFIER_DIR ?? "/home/user/parmana-verifier";
const reportPath =
  process.env.FSAT_RUNTIME_REPORT ?? "fsat-runtime-journey.json";

const { startRig, sendToRig, AUDIENCE } =
  await import("./lib/executor-rig.mjs");

// Keys for this run. The example key ids are the ones the examples' helpers expect.
const keyDir = mkdtempSync(join(tmpdir(), "fsat-runtime-keys-"));
const work = mkdtempSync(join(tmpdir(), "fsat-runtime-work-"));
const defaultKeys = generateKeyPairSync("ed25519");
const publicPem = defaultKeys.publicKey.export({
  type: "spki",
  format: "pem",
}) as string;
for (const keyId of ["default", "gateway", "signal-verifier"]) {
  const pair =
    keyId === "default" ? defaultKeys : generateKeyPairSync("ed25519");
  writeFileSync(
    join(keyDir, `${keyId}.private.pem`),
    pair.privateKey.export({ type: "pkcs8", format: "pem" }),
  );
  writeFileSync(
    join(keyDir, `${keyId}.public.pem`),
    pair.publicKey.export({ type: "spki", format: "pem" }),
  );
}
process.env.PARMANA_KEY_DIR = keyDir;
const approvalFile = join(work, "policy-approval-keys.json");
writeFileSync(approvalFile, JSON.stringify({ default: [publicPem] }));
process.env.PARMANA_POLICY_APPROVAL_KEYS_FILE = approvalFile;

// Core packages and the examples' helpers. Loaded after the environment is set.
const { FileKeyProvider } = await import("@parmana/crypto");
const { MemoryNonceStore } = await import("@parmana/envelope-verifier");
const {
  MemoryBusinessTransactionRepository,
  MemoryExecutionTrustRecordRepository,
} = await import("@parmana/storage");
const { RuntimeFactory } = await import("@parmana/runtime");
const { ExecutionGateway, GatewayExternalAdapter } =
  await import("@parmana/execution-gateway");
const { governedPolicyDirectory } =
  await import("../../examples/shared/helpers/demo-policy-governance.js");
const {
  demoApprovalSignalVerifier,
  withDemoApproval,
  DEMO_APPROVER,
  DEMO_APPROVER_PUBLIC_KEY_PEM,
  DEMO_CAPABILITIES,
} = await import("../../examples/shared/helpers/demo-approval.js");
const { StaticBusinessSignalSourceRegistry } = await import("@parmana/runtime");

const CAPABILITY = "payments:refund";
const TARGET = "pay_TestPayment01";
const PUBLIC_ADDRESS = "93.184.216.34";
const WRONG_AUDIENCE = "https://other-parmana.example.test/execute";
// The canonical refund policy: core binds payments:refund to this exact version.
const POLICY_DIR = join(coreDir, "policies");
const POLICY_NAME = "refund-authorization";
const POLICY_VERSION = "2.1.0";

const rig = await startRig({ executorDir, keyDir, publicKeyPem: publicPem });

// The business source the policy names (eligibility-source). Test stand-in: it answers with
// the values the transaction declares, as the examples' demo source does, under the name
// this policy uses. The policy itself is the canonical one, unchanged.
let currentSignals: Record<string, unknown> = {};
const eligibilitySource = {
  name: "eligibility-source",
  async resolve(query: { signalKey: string }) {
    const value = currentSignals[query.signalKey];
    if (value === undefined) {
      return {
        kind: "not_found" as const,
        reason: `no declared value for ${query.signalKey}`,
      };
    }
    return {
      kind: "observed" as const,
      value: value as never,
      sourceIdentity: "eligibility-source",
      observedAt: new Date(),
      validUntil: new Date(Date.now() + 60_000),
    };
  },
};
const journeySources = () =>
  new StaticBusinessSignalSourceRegistry([eligibilitySource as never]);

// The runtime's signal-state check: nothing in this test changes between authorization and release.
class NothingChangedSignalVerifier {
  async findViolations(): Promise<readonly never[]> {
    return [];
  }
}

const policyJson = JSON.parse(
  readFileSync(
    join(POLICY_DIR, POLICY_NAME, POLICY_VERSION, "policy.json"),
    "utf8",
  ),
);
const governed = await governedPolicyDirectory(POLICY_DIR);
const gatewayPublicKey = await new FileKeyProvider().getPublicKey("default");

function refundTransaction(btx: string, amount: number) {
  return {
    businessTransactionId: btx,
    metadata: {
      businessTransactionId: btx,
      correlationId: `corr-${btx}`,
      submittedBy: "fsat-stage-a",
    },
    authority: {
      authorityId: "authority-001",
      authorityType: "USER",
      principalId: "refund.operator",
      displayName: "Refund Operator",
      issuedAt: "2026-01-01T00:00:00Z",
    },
    authorization: {
      authorizationId: `authorization-${btx}`,
      authorityId: "authority-001",
      purpose: "Payment refund",
      issuedAt: "2026-01-01T00:00:00Z",
    },
    intent: {
      intentId: `intent-${btx}`,
      authorizationId: `authorization-${btx}`,
      action: CAPABILITY,
      target: TARGET,
      parameters: { amount },
      createdAt: "2026-01-01T00:00:00Z",
    },
    policy: {
      name: POLICY_NAME,
      version: POLICY_VERSION,
      schemaVersion: "1.0.0",
    },
    signals: { eligible: true, amount },
    status: "RECEIVED",
    createdAt: "2026-01-01T00:00:00Z",
  };
}

// One runtime per scenario, so each scenario can change the connector's endpoint or clock.
// The executor's release ledger is shared, as it is in a real deployment.
let transportTamper: ((body: string) => string) | undefined;
let clockOffsetMs = 0;
let sentBodies: string[] = [];
let lastAnswer: { status: number; body: string } | null = null;

// The gateway's connector slot (the one the examples use) takes {transaction, authorization,
// verification}. This translates that request into the adapter's request and release context.
// The adapter still builds and signs the release, and runs its own checks. The gateway has
// already verified the authorization before it calls the connector.
type GatewayRequest = {
  transaction: {
    businessTransactionId: string;
    action: string;
    target: string;
    parameters: Record<string, unknown>;
  };
  authorization: {
    payload: {
      authorizationId: string;
      policyName: string;
      policyVersion: string;
    };
  };
};
type AdapterLike = {
  execute(
    request: unknown,
    context: unknown,
  ): Promise<{
    success: boolean;
    metadata?: Readonly<Record<string, unknown>>;
  }>;
};

function asGatewayConnector(adapter: AdapterLike) {
  return {
    async execute(req: GatewayRequest) {
      const t = req.transaction;
      const payload = req.authorization.payload;
      const response = await adapter.execute(
        {
          capability: t.action,
          businessTransactionId: t.businessTransactionId,
          action: t.action,
          target: t.target,
          parameters: t.parameters,
        },
        {
          credential: { providerId: "fsat", credentialId: "none", value: null },
          timeoutMs: 10000,
          requestedAt: new Date(),
          release: {
            authorizationId: payload.authorizationId,
            policy: {
              name: payload.policyName,
              version: payload.policyVersion,
            },
            approvals: [],
            conditions: [],
          },
        },
      );
      return {
        businessTransactionId: t.businessTransactionId,
        action: t.action,
        target: t.target,
        parameters: t.parameters,
        success: response.success,
        executedAt: new Date(),
        metadata: response.metadata,
      };
    },
  };
}

function buildRuntime(endpointUrl: string) {
  const connector = new GatewayExternalAdapter({
    target: {
      capability: CAPABILITY,
      endpointUrl,
      allowedParameters: ["amount"],
      timeoutMs: 10000,
    },
    lookup: async () => [{ address: PUBLIC_ADDRESS, family: 4 }],
    transport: async ({
      body,
      timeoutMs,
    }: {
      body: string;
      timeoutMs: number;
    }) => {
      const text = transportTamper ? transportTamper(body) : body;
      sentBodies.push(body);
      lastAnswer = await sendToRig(rig, text, timeoutMs);
      return lastAnswer;
    },
    now: () => new Date(Date.now() + clockOffsetMs),
  });
  const gateway = new ExecutionGateway({
    signalStateVerifier: new NothingChangedSignalVerifier(),
    policyRepository: governed.policyRepository,
    policyApprovalVerifier: governed.policyApprovalVerifier,
    publicKey: gatewayPublicKey,
    nonceStore: new MemoryNonceStore(),
    connector: asGatewayConnector(connector),
  });
  return RuntimeFactory.create(
    new MemoryBusinessTransactionRepository(),
    new MemoryExecutionTrustRecordRepository(),
    governed.policyRepository,
    gateway,
    undefined,
    demoApprovalSignalVerifier(),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    journeySources(),
  );
}

async function scenario(
  name: string,
  opts: {
    btx: string;
    amount: number;
    endpointUrl?: string;
    tamper?: (body: string) => string;
    clockOffsetMs?: number;
  },
) {
  transportTamper = opts.tamper;
  clockOffsetMs = opts.clockOffsetMs ?? 0;
  sentBodies = [];
  lastAnswer = null;
  const before = rig.refunds.length;
  const outcome: Record<string, unknown> = {
    name,
    btx: opts.btx,
    amount: opts.amount,
  };
  let record: unknown;
  try {
    const application = buildRuntime(opts.endpointUrl ?? AUDIENCE);
    const transaction = refundTransaction(opts.btx, opts.amount);
    currentSignals = transaction.signals;
    record = await application.execute(
      await withDemoApproval(transaction as never, policyJson),
    );
    outcome.refused = false;
  } catch (error) {
    outcome.refused = true;
    outcome.reason = String((error as Error).message ?? error).slice(0, 300);
  }
  outcome.releasesSent = sentBodies.length;
  outcome.executorAnswer = lastAnswer
    ? { status: lastAnswer.status, body: lastAnswer.body.slice(0, 300) }
    : null;
  outcome.refundsCreated = rig.refunds.length - before;
  if (record !== undefined) outcome.record = record;
  console.error(
    "SCENARIO",
    name,
    JSON.stringify({ ...outcome, record: undefined }).slice(0, 700),
  );
  transportTamper = undefined;
  clockOffsetMs = 0;
  return { outcome, sent: sentBodies };
}

const results: Record<string, Record<string, unknown>> = {};

// 01: the runtime decides, releases, and records; the executor refunds once.
// A new business transaction id for each run. The executor's release ledger keeps every id it has
// answered, so a fixed id would be answered from an earlier run on the same database.
const RUN_ID = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const valid = await scenario("valid", {
  btx: `txn-rt-01-${RUN_ID}`,
  amount: 3000,
});
results["01"] = valid.outcome;
const recordFile = join(work, "record.json");
if (valid.outcome.record !== undefined)
  writeFileSync(recordFile, JSON.stringify(valid.outcome.record, null, 2));
const validRelease = valid.sent[0];

// 02: above the permitted limit. The runtime refuses before any release.
const above = await scenario("above-limit", {
  btx: "txn-rt-02",
  amount: 60000,
});
results["02"] = above.outcome;

// 03: the amount is changed between authorization and the executor.
results["03"] = (
  await scenario("changed", {
    btx: "txn-rt-03",
    amount: 3000,
    tamper: (body) => {
      const parsed = JSON.parse(body);
      parsed.release.parameters.amount = 9000;
      return JSON.stringify(parsed);
    },
  })
).outcome;

// 04: the vendor (target) is changed between authorization and the executor.
results["04"] = (
  await scenario("vendor-changed", {
    btx: "txn-rt-04",
    amount: 3000,
    tamper: (body) => {
      const parsed = JSON.parse(body);
      parsed.release.target = "pay_OtherPayment99";
      return JSON.stringify(parsed);
    },
  })
).outcome;

// 05: the same signed release, sent again, is answered from the ledger and refunds nothing more.
const refundsBeforeReplay = rig.refunds.length;
const replayAnswer = await sendToRig(rig, validRelease);
results["05"] = {
  name: "replay",
  httpStatus: replayAnswer.status,
  refundsCreated: rig.refunds.length - refundsBeforeReplay,
  executorAnswer: {
    status: replayAnswer.status,
    body: replayAnswer.body.slice(0, 300),
  },
};

// 06: the release is signed two hours in the past.
results["06"] = (
  await scenario("expired", {
    btx: "txn-rt-06",
    amount: 3000,
    clockOffsetMs: -2 * 3600 * 1000,
  })
).outcome;

// 08: one signature character changed in transit.
results["08"] = (
  await scenario("bad-signature", {
    btx: "txn-rt-08",
    amount: 3000,
    tamper: (body) => {
      const parsed = JSON.parse(body);
      const v: string = parsed.signature.value;
      parsed.signature.value = (v[0] === "A" ? "B" : "A") + v.slice(1);
      return JSON.stringify(parsed);
    },
  })
).outcome;

// 09: the release names another endpoint than the executor's audience.
results["09"] = (
  await scenario("wrong-audience", {
    btx: "txn-rt-09",
    amount: 3000,
    endpointUrl: WRONG_AUDIENCE,
  })
).outcome;

// 07: revoked authority. The policy requires an authority grant (as examples/09 does). The
// caller's grant is revoked, so the runtime refuses before any release. A control with an
// active grant for the same caller and amount must release, so the refusal is the revocation.
const AGENT_DIR = join(coreDir, "examples", "09-per-agent-authority");
const agentGoverned = await governedPolicyDirectory(
  join(AGENT_DIR, "policies"),
);
const agentPolicyJson = JSON.parse(
  readFileSync(
    join(AGENT_DIR, "policies", "agent-payment-limit", "1.0.0", "policy.json"),
    "utf8",
  ),
) as Policy;
const agentBase = JSON.parse(
  readFileSync(join(AGENT_DIR, "transaction.json"), "utf8"),
) as BusinessTransaction;
const { demoTrustedSources } =
  await import("../../examples/shared/helpers/demo-trusted-sources.js");

async function grantScenario(
  name: string,
  grant: AuthorityGrant | null,
): Promise<{
  name: string;
  refused: boolean;
  reason?: string;
  releasesSent: number;
}> {
  let releasesSent = 0;
  const connector: Connector = {
    async execute(req: ConnectorRequest): Promise<ExecutionResult> {
      releasesSent++;
      return {
        businessTransactionId: req.transaction.businessTransactionId,
        action: req.transaction.action,
        target: req.transaction.target,
        parameters: req.transaction.parameters,
        success: true,
        executedAt: new Date(),
      };
    },
  };
  const grants = {
    async findActive(callerId: string): Promise<AuthorityGrant | null> {
      return grant !== null && grant.callerId === callerId ? grant : null;
    },
  };
  const gateway = new ExecutionGateway({
    signalStateVerifier: {
      async findViolations() {
        return [];
      },
    },
    policyRepository: agentGoverned.policyRepository,
    policyApprovalVerifier: agentGoverned.policyApprovalVerifier,
    publicKey: gatewayPublicKey,
    nonceStore: new MemoryNonceStore(),
    connector,
    authorityGrants: grants,
  });
  const application = RuntimeFactory.create(
    new MemoryBusinessTransactionRepository(),
    new MemoryExecutionTrustRecordRepository(),
    agentGoverned.policyRepository,
    gateway,
    undefined,
    demoApprovalSignalVerifier(),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    demoTrustedSources(),
    grants,
  );
  const transaction = {
    ...agentBase,
    businessTransactionId: `txn-${name}`,
    metadata: { ...agentBase.metadata, businessTransactionId: `txn-${name}` },
    authorization: {
      ...agentBase.authorization,
      authorizationId: `authorization-${name}`,
    },
    intent: { ...agentBase.intent, authorizationId: `authorization-${name}` },
  } as BusinessTransaction;
  const error = await application
    .execute(await withDemoApproval(transaction, agentPolicyJson))
    .then(
      () => undefined,
      (caught: unknown) =>
        caught instanceof Error ? caught.message : String(caught),
    );
  return { name, refused: error !== undefined, reason: error, releasesSent };
}

const activeGrant = (validUntil: Date): AuthorityGrant =>
  ({
    grantId: "grant-agent-ops-7",
    callerId: "agent-ops-7",
    capability: "payment-limit",
    limits: { "parameters.amount": { max: 10000 } },
    validFrom: new Date(Date.now() - 86400000),
    validUntil,
    status: "active",
    grantedAt: new Date(Date.now() - 86400000),
  }) as AuthorityGrant;

const revokedOutcome = await grantScenario("revoked", {
  ...activeGrant(new Date(Date.now() + 30 * 86400000)),
  status: "revoked",
  revokedAt: new Date(),
} as AuthorityGrant);
const controlOutcome = await grantScenario(
  "control",
  activeGrant(new Date(Date.now() + 30 * 86400000)),
);
results["07"] = {
  name: "revoked-authority",
  revoked: revokedOutcome,
  control: controlOutcome,
};

// 10: the policy changes after the decision. The authorization is signed over the policy content the
// runtime decided with. The control releases it under that content. In the changed case the same
// release reaches a gateway whose policy repository holds an edited copy (one rule threshold changed).
// The gateway recomputes the policy hash at release and must refuse, with nothing released.
async function policyChangeScenario(): Promise<{
  control: { released: boolean; connectorCalls: number };
  changed: {
    valid: boolean;
    policyContentMismatch: boolean;
    connectorCalls: number;
    reason?: string;
  };
}> {
  const captured: ConnectorRequest[] = [];
  const recordingConnector: Connector = {
    async execute(req: ConnectorRequest): Promise<ExecutionResult> {
      captured.push(req);
      return {
        businessTransactionId: req.transaction.businessTransactionId,
        action: req.transaction.action,
        target: req.transaction.target,
        parameters: req.transaction.parameters,
        success: true,
        executedAt: new Date(),
      };
    },
  };
  const activeGrants = {
    async findActive(callerId: string): Promise<AuthorityGrant | null> {
      return callerId === "agent-ops-7"
        ? ({
            grantId: "grant-agent-ops-7",
            callerId,
            capability: "payment-limit",
            limits: { "parameters.amount": { max: 10000 } },
            validFrom: new Date(Date.now() - 86400000),
            validUntil: new Date(Date.now() + 30 * 86400000),
            status: "active",
            grantedAt: new Date(Date.now() - 86400000),
          } as AuthorityGrant)
        : null;
    },
  };
  const transaction = {
    ...agentBase,
    businessTransactionId: "txn-policy-10",
    metadata: { ...agentBase.metadata, businessTransactionId: "txn-policy-10" },
    authorization: {
      ...agentBase.authorization,
      authorizationId: "authorization-policy-10",
    },
    intent: { ...agentBase.intent, authorizationId: "authorization-policy-10" },
  } as BusinessTransaction;

  const makeGateway = (repository: unknown, connector: Connector) =>
    new ExecutionGateway({
      signalStateVerifier: {
        async findViolations() {
          return [];
        },
      },
      policyRepository: repository as never,
      policyApprovalVerifier: agentGoverned.policyApprovalVerifier,
      publicKey: gatewayPublicKey,
      nonceStore: new MemoryNonceStore(),
      connector,
      authorityGrants: activeGrants,
    });

  const application = RuntimeFactory.create(
    new MemoryBusinessTransactionRepository(),
    new MemoryExecutionTrustRecordRepository(),
    agentGoverned.policyRepository,
    makeGateway(agentGoverned.policyRepository, recordingConnector),
    undefined,
    demoApprovalSignalVerifier(),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    demoTrustedSources(),
    activeGrants,
  );
  const controlReleased = await application
    .execute(await withDemoApproval(transaction, agentPolicyJson))
    .then(
      () => true,
      () => false,
    );
  const released = captured[0];
  if (!released) {
    throw new Error(
      "policy test: the control was not released, so there is no signed release to replay",
    );
  }

  // The edited policy: one threshold changed, under the same name and version.
  const edited = JSON.parse(JSON.stringify(agentPolicyJson)) as Policy;
  const rule = edited.rules[0] as unknown as {
    condition: { all: { fact: string; value?: unknown }[] };
  };
  const amountCheck = rule.condition.all.find((c) => c.fact === "amount");
  if (!amountCheck)
    throw new Error("policy test: the amount rule was not found");
  amountCheck.value = 100;
  const editedRepository = {
    async load(name: string, version: string) {
      return name === edited.policyId && version === edited.policyVersion
        ? edited
        : agentGoverned.policyRepository.load(name, version);
    },
  };

  let changedCalls = 0;
  const changedGateway = makeGateway(editedRepository, {
    async execute(): Promise<ExecutionResult> {
      changedCalls++;
      throw new Error("must not be called");
    },
  });
  const request = {
    businessTransactionId: released.transaction.businessTransactionId,
    action: released.transaction.action,
    target: released.transaction.target,
    parameters: released.transaction.parameters,
    signals: released.transaction.signals,
    authorization: released.authorization,
  };
  const verdict = await changedGateway.verify(request as never);
  // A fresh gateway: verify() consumed this request's nonce, which would add a second failure.
  const freshGateway = makeGateway(editedRepository, {
    async execute(): Promise<ExecutionResult> {
      changedCalls++;
      throw new Error("must not be called");
    },
  });
  const refused = await freshGateway.execute(request as never).then(
    () => undefined,
    (caught: unknown) =>
      caught instanceof Error ? caught.message : String(caught),
  );
  return {
    control: { released: controlReleased, connectorCalls: captured.length },
    changed: {
      valid: verdict.result.valid,
      policyContentMismatch: verdict.result.policyContentMismatch !== undefined,
      connectorCalls: changedCalls,
      reason: refused,
    },
  };
}

results["10"] = { name: "policy-changed", ...(await policyChangeScenario()) };

// 11: concurrent duplicates. Several submissions of the same business transaction arrive at once.
// Exactly one is accepted and released. The rest are refused as duplicates, and nothing is released
// twice. The control sends one submission, which must release once. Each case uses its own runtime,
// connector and transaction repository.
async function duplicateScenario(
  id: string,
  attempts: number,
): Promise<{
  attempts: number;
  accepted: number;
  refusedAsDuplicate: number;
  otherRefusals: string[];
  connectorCalls: number;
}> {
  const { setTimeout: sleep } = await import("node:timers/promises");
  const captured: ConnectorRequest[] = [];
  const recordingConnector: Connector = {
    async execute(req: ConnectorRequest): Promise<ExecutionResult> {
      // A short delay, so the attempts overlap inside the runtime rather than run one after another.
      await sleep(25);
      captured.push(req);
      return {
        businessTransactionId: req.transaction.businessTransactionId,
        action: req.transaction.action,
        target: req.transaction.target,
        parameters: req.transaction.parameters,
        success: true,
        executedAt: new Date(),
      };
    },
  };
  const activeGrants = {
    async findActive(callerId: string): Promise<AuthorityGrant | null> {
      return callerId === "agent-ops-7"
        ? ({
            grantId: "grant-agent-ops-7",
            callerId,
            capability: "payment-limit",
            limits: { "parameters.amount": { max: 10000 } },
            validFrom: new Date(Date.now() - 86400000),
            validUntil: new Date(Date.now() + 30 * 86400000),
            status: "active",
            grantedAt: new Date(Date.now() - 86400000),
          } as AuthorityGrant)
        : null;
    },
  };
  const gateway = new ExecutionGateway({
    signalStateVerifier: {
      async findViolations() {
        return [];
      },
    },
    policyRepository: agentGoverned.policyRepository,
    policyApprovalVerifier: agentGoverned.policyApprovalVerifier,
    publicKey: gatewayPublicKey,
    nonceStore: new MemoryNonceStore(),
    connector: recordingConnector,
    authorityGrants: activeGrants,
  });
  const application = RuntimeFactory.create(
    new MemoryBusinessTransactionRepository(),
    new MemoryExecutionTrustRecordRepository(),
    agentGoverned.policyRepository,
    gateway,
    undefined,
    demoApprovalSignalVerifier(),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    demoTrustedSources(),
    activeGrants,
  );
  const transaction = {
    ...agentBase,
    businessTransactionId: id,
    metadata: { ...agentBase.metadata, businessTransactionId: id },
    authorization: {
      ...agentBase.authorization,
      authorizationId: `authorization-${id}`,
    },
    intent: { ...agentBase.intent, authorizationId: `authorization-${id}` },
  } as BusinessTransaction;
  const copies = await Promise.all(
    Array.from({ length: attempts }, () =>
      withDemoApproval(transaction, agentPolicyJson),
    ),
  );
  const settled = await Promise.allSettled(
    copies.map((copy) => application.execute(copy)),
  );
  let accepted = 0;
  let refusedAsDuplicate = 0;
  const otherRefusals: string[] = [];
  for (const outcome of settled) {
    if (outcome.status === "fulfilled") {
      accepted++;
    } else {
      const message =
        outcome.reason instanceof Error
          ? outcome.reason.message
          : String(outcome.reason);
      if (/DUPLICATE_BUSINESS_TRANSACTION|already exists/.test(message)) {
        refusedAsDuplicate++;
      } else {
        otherRefusals.push(message.slice(0, 200));
      }
    }
  }
  return {
    attempts,
    accepted,
    refusedAsDuplicate,
    otherRefusals,
    connectorCalls: captured.length,
  };
}

results["11"] = {
  name: "concurrent-duplicates",
  control: await duplicateScenario("txn-dup-11-control", 1),
  concurrent: await duplicateScenario("txn-dup-11", 5),
};

// 12: executor restart. The executor keeps its release ledger in Postgres. The release from test 01 is
// sent to a first executor, which refuses nothing and runs the refund once. That executor is stopped, and
// a second one starts on the same database. Replaying the same release must get the stored answer, with
// no second refund. This needs a disposable database, given in FSAT_DATABASE_URL. Without it the test is
// BLOCKED, not run, because the memory ledger does not survive a restart.
const databaseUrl = process.env.FSAT_DATABASE_URL;
if (databaseUrl === undefined || databaseUrl === "") {
  results["12"] = {
    name: "executor-restart",
    status: "BLOCKED",
    reason:
      "FSAT_DATABASE_URL is not set. The executor's Postgres release ledger needs a disposable database.",
  };
} else {
  const first = await startRig({
    executorDir,
    keyDir,
    publicKeyPem: publicPem,
    databaseUrl,
  });
  const firstRun = await sendToRig(first, validRelease).then(
    async (answer) => {
      await first.stop();
      return { answer, refunds: first.refunds.length };
    },
    async (error: unknown) => {
      await first.stop();
      throw error;
    },
  );
  const second = await startRig({
    executorDir,
    keyDir,
    publicKeyPem: publicPem,
    databaseUrl,
  });
  try {
    const replayAnswer = await sendToRig(second, validRelease);
    results["12"] = {
      name: "executor-restart",
      status: "RUN",
      firstStatus: firstRun.answer.status,
      firstRefunds: firstRun.refunds,
      firstBody: firstRun.answer.body.slice(0, 300),
      replayStatus: replayAnswer.status,
      refundsAfterRestart: second.refunds.length,
      replayAnswer: replayAnswer.body.slice(0, 300),
    };
  } finally {
    await second.stop();
  }
}

// 13: provider timeout. The executor gives Razorpay a short budget. The fake provider creates the refund
// but answers only after the budget has passed. The executor must not report success. The refund exists
// once at the provider, and a replay of the same release must not create a second one.
{
  const slow = await startRig({
    executorDir,
    keyDir,
    publicKeyPem: publicPem,
    connectorTimeoutMs: 1500,
    refundDelayMs: 4000,
  });
  try {
    const first = await sendToRig(slow, validRelease);
    const refundsAfterTimeout = slow.refunds.length;
    const replay = await sendToRig(slow, validRelease);
    results["13"] = {
      name: "provider-timeout",
      status: "RUN",
      firstStatus: first.status,
      firstBody: first.body.slice(0, 300),
      firstUnknown:
        first.status === 502 &&
        first.body.includes("EXECUTION_OUTCOME_UNKNOWN"),
      refundsAfterTimeout,
      replayStatus: replay.status,
      refundsAfterReplay: slow.refunds.length,
    };
  } finally {
    await slow.stop();
  }
}

// 14 and 15: the verifier. Its trust file holds only core's public key, unsigned, as the test vectors do.
const verifierBin = join(verifierDir, "bin", "parmana-verify.mjs");
const fingerprint =
  "sha256:" +
  createHash("sha256")
    .update(defaultKeys.publicKey.export({ type: "spki", format: "der" }))
    .digest("hex");
const trustFile = join(work, "trust.json");
writeFileSync(
  trustFile,
  JSON.stringify({
    note: "FSAT Stage A test trust file: the journey's core public key. Unsigned.",
    keys: [
      {
        keyId: "default",
        algorithm: "ed25519",
        publicKeyPem: publicPem,
        fingerprint,
        validFrom: "2000-01-01T00:00:00.000Z",
        validUntil: null,
        compromised: false,
      },
    ],
    approvers: [
      {
        approverId: DEMO_APPROVER.approverId,
        keyId: DEMO_APPROVER.keyId,
        algorithm: "ed25519",
        publicKeyPem: DEMO_APPROVER_PUBLIC_KEY_PEM,
        capabilities: [...DEMO_CAPABILITIES],
        validFrom: "2000-01-01T00:00:00.000Z",
        validUntil: null,
        revoked: false,
      },
    ],
  }),
);

function verify(recordPath: string) {
  const run = spawnSync(
    process.execPath,
    [verifierBin, recordPath, trustFile, "--unsigned-trust"],
    { encoding: "utf8", timeout: 60000 },
  );
  try {
    return { exitCode: run.status, output: JSON.parse(run.stdout) };
  } catch {
    return {
      exitCode: run.status,
      output: null,
      stderr: (run.stderr ?? "").slice(0, 300),
    };
  }
}

const verified = verify(recordFile);
const tampered = JSON.parse(readFileSync(recordFile, "utf8"));
const tamperedFile = join(work, "record-tampered.json");
const tamperedText = JSON.stringify(tampered).replace(
  /"amount":3000/,
  '"amount":9000',
);
writeFileSync(tamperedFile, tamperedText);
const tamperedVerified = verify(tamperedFile);

results["14"] = {
  name: "tamper-with-evidence",
  tamperedChanged: tamperedText !== JSON.stringify(tampered),
  verifier: tamperedVerified,
};
results["15"] = { name: "independent-verification", verifier: verified };

const report = {
  generatedAt: new Date().toISOString(),
  coreDir,
  executorDir,
  verifierDir,
  fingerprint: rig.fingerprint,
  results: Object.fromEntries(
    Object.entries(results).map(([k, v]) => [k, stripRecord(v)]),
  ),
  finalRefunds: rig.refunds,
};

function stripRecord(value: Record<string, unknown>) {
  const rest = { ...value };
  delete rest.record;
  return rest;
}

writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
await rig.stop();
console.log(JSON.stringify(report.results, null, 2).slice(0, 4000));
