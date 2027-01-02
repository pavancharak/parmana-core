import { createPrivateKey } from "node:crypto";
import "dotenv/config";

import { inboundSignersFromKeys } from "./inbound/inboundSigners.js";
import { buildGovernanceAppOptions } from "./governance/governanceAppOptions.js";
import { DEFAULT_SECONDARY_KEY_ID, PolicyChangeCrypto } from "@parmana/crypto";
import { describeEffectiveCrypto, loadConfig } from "@parmana/shared";

import { assertStorageConfigured } from "./bootstrap/assertStorageConfigured.js";
import { assertKmsOnlySigning } from "./bootstrap/assertKmsOnlySigning.js";
import {
  assertKmsSigningKeyReachable,
  assertSecondaryKeySecretReachable,
  assertSigningKeyMaterialConfigured,
} from "./bootstrap/assertSigningKeyMaterialConfigured.js";
import { loadKeyMaterialFromSecretsManager } from "./bootstrap/loadKeyMaterialFromSecretsManager.js";
import { createGracefulShutdown } from "./bootstrap/createGracefulShutdown.js";
import { createExecutionSystem } from "./bootstrap/createExecutionSystem.js";
import { createApplication, policyRepository } from "./application.js";
import { startRefusalOutboxDrain } from "./bootstrap/startRefusalOutboxDrain.js";
import { startOutcomeReconciler } from "./bootstrap/startOutcomeReconciler.js";
import { createOutcomeResolvers } from "./bootstrap/createOutcomeResolvers.js";
import { createExecutionOutcomeStore } from "./bootstrap/createExecutionOutcomeStore.js";
import { createCallerAuthenticator } from "./bootstrap/createCallerAuthenticator.js";
import { assertPolicyGovernanceIntegrityAtStartup } from "./governance/verifyPolicyGovernanceIntegrityAtStartup.js";
import {
  externalConnectorRepository,
  policyChangeApprovalRecordRepository,
} from "./repositories.js";
import { createParameterSchemaLookup } from "./bootstrap/createParameterSchemaLookup.js";
import {
  assertBuiltInCapabilitiesBound,
  BUILT_IN_PARAMETER_SCHEMAS,
} from "./bootstrap/builtInCapabilities.js";
import { schedulePolicyGovernanceIntegrityCheck } from "./bootstrap/schedulePolicyGovernanceIntegrityCheck.js";
import { createRateLimitStore } from "./bootstrap/createRateLimitStore.js";
import { createSandboxOptions } from "./bootstrap/createSandboxOptions.js";
import { createKillSwitch } from "./bootstrap/createKillSwitch.js";
import {
  bootstrapPolicyV2Owner,
  createPolicyV2Runtime,
  startPolicyV2Sweeps,
} from "./policyV2/createPolicyV2Runtime.js";
import { policyV2ChannelsFromEnv } from "./policyV2/sesEmailChannel.js";
import { createAlertSink } from "./bootstrap/createAlertSink.js";
import { createApp } from "./app.js";
import { schemaGateFromEnvironment } from "./schema/schemaGate.js";
import {
  assertListedRootIsBundled,
  distrustCompromisedRoots,
} from "./bootstrap/distrustCompromisedRoots.js";
import type { BusinessSignalSourceRegistry } from "@parmana/runtime";

/**
 * Options for startServer. Production passes none. The Python live-server tests pass an in-process
 * business signal source (test-support/start-test-server.ts); no deployment ever does.
 */
export interface StartServerOptions {
  /** The registry that answers a policy's signalSources. Defaults to the one registered through maker checker. */
  readonly businessSignalSources?: BusinessSignalSourceRegistry;
}

/** Starts the API server: every bootstrap step, then the port. See server.ts for the entry point. */
export async function startServer(
  options: StartServerOptions = {},
): Promise<void> {
  // AC-16: every built-in capability with a parameter schema must have a policy binding (or a
  // reviewed allowlist entry) before the server serves anything. Fails closed at startup.
  assertBuiltInCapabilitiesBound(Object.keys(BUILT_IN_PARAMETER_SCHEMAS));

  /**
   * Fail-closed startup validation, before any other bootstrap runs and
   * before the port is ever bound. Everything else this module calls
   * below already fails closed once invoked (createNonceStore,
   * createCallerAuditSink, createCallerAuthenticator, ...) — these two
   * run first specifically because nothing else in this codebase
   * validates them eagerly: durable storage is normally validated
   * lazily (repositories.ts's Proxy, deliberately, so test collection on
   * a machine with no credentials doesn't construct a live Supabase
   * client — see assertStorageConfigured.ts), and signing key material
   * is normally validated lazily too (FileKeyProvider, only on the first
   * sign/verify call — see assertSigningKeyMaterialConfigured.ts).
   * Without these, a misconfigured process could bind the port, pass
   * /health, and only fail on its first real request.
   */
  // Before any outbound TLS connection: see distrustCompromisedRoots.ts.
  const listedRoots = assertListedRootIsBundled();
  const distrusted = distrustCompromisedRoots();
  console.log(
    JSON.stringify({
      event: "runtime",
      node: process.version,
      distrustedRootsBundled: listedRoots.matched,
      distrustedRootsRemoved: distrusted.removed,
    }),
  );

  assertStorageConfigured();
  await loadKeyMaterialFromSecretsManager(loadConfig().keys.keyDirectory);
  assertKmsOnlySigning();
  assertSigningKeyMaterialConfigured();
  await assertKmsSigningKeyReachable();
  await assertSecondaryKeySecretReachable();

  // ADR-0014: PARMANA_CORS_ORIGINS and sandbox mode, refused at startup
  // when unsafe (see createSandboxOptions).
  const sandbox = createSandboxOptions();

  const executionSystem = await createExecutionSystem();

  const policyV2 = createPolicyV2Runtime(
    process.env,
    policyV2ChannelsFromEnv(process.env),
  );
  if (policyV2) await bootstrapPolicyV2Owner(policyV2);
  // ADR-0017: the kill switch is off unless KILL_SWITCH_ENABLED=true. A trip closes open reviews
  // through the policy v2 runtime, when it is on, so a reset cannot revive them.
  const killSwitch = createKillSwitch(
    policyV2
      ? async (at: Date) => {
          await policyV2.closeOpenReviews(at);
        }
      : undefined,
  );
  const policyV2SweepTimer = startPolicyV2Sweeps(policyV2);

  const application = createApplication(
    executionSystem,
    undefined,
    killSwitch,
    createAlertSink(),
    options.businessSignalSources,
  );

  const callerAuth = createCallerAuthenticator();

  // RFC-0021: refusals whose record could not be written at the time are
  // written later from the outbox. See startRefusalOutboxDrain.
  const refusalOutboxTimer = startRefusalOutboxDrain(application);

  // G-125 Part 3: settle stuck executions the connectors can prove, and report
  // the rest. Off when PARMANA_OUTCOME_RECONCILE_SECONDS=0.
  //
  // D45 step 4: a settled outcome is applied to its execution's trust record
  // (evidence, then complete or fail) before the outcome row is written.
  //
  const outcomeReconcileTimer = startOutcomeReconciler(
    createExecutionOutcomeStore(),
    createOutcomeResolvers(),
    process.env,
    undefined,
    async (row, settlement) => {
      if (row.businessTransactionId === undefined) {
        throw new Error(
          `Outcome row ${row.nonce} has no business transaction.`,
        );
      }

      await application.settleExecutionOutcome(
        row.businessTransactionId,
        settlement,
      );
    },
  );

  const executeRateLimitStore = createRateLimitStore("execute:");

  // /health and /ready use the in-process limiter, not Postgres. They are
  // liveness and readiness probes, so they must answer while the database is
  // down. A Postgres-backed limiter here made /health return 500 during a
  // database outage (see docs/internal/testing/FAULT-INJECTION.md, finding 2).
  // Each instance limits its own probes, which is the right scope for them.

  const publicRateLimitStore = createRateLimitStore("public:");
  const authFailureRateLimitStore = createRateLimitStore("auth-failure:");

  /**
   * Inbound refund decisions (RFC-0025). Enabled only when INBOUND_AUDIENCE is set. Fails closed:
   * if it is enabled and the gateway signing key cannot be read, the server does not start.
   * Decisions are stored through the inbound decision repository.
   */
  function inboundDecisionOptions():
    Parameters<typeof createApp>[1]["inboundDecisions"] | undefined {
    const audience = process.env.INBOUND_AUDIENCE;
    if (!audience) return undefined;
    const keyId = process.env.PARMANA_GATEWAY_KEY_ID;
    const material = process.env.PARMANA_KEY_MATERIAL_JSON
      ? (JSON.parse(process.env.PARMANA_KEY_MATERIAL_JSON) as Record<
          string,
          { privateKeyPem?: string }
        >)
      : undefined;
    const pem = keyId && material?.[keyId]?.privateKeyPem;
    if (!pem) {
      throw new Error(
        "INBOUND_AUDIENCE is set, but PARMANA_KEY_MATERIAL_JSON does not hold a private key for PARMANA_GATEWAY_KEY_ID.",
      );
    }
    const privateKey = createPrivateKey(pem);
    // The post-quantum secondary signature (ML-DSA-65) over the same canonical bytes. Fail closed: a
    // missing secondary key stops startup, so no decision can ever be issued with only one signature.
    const secondaryPem = material?.[DEFAULT_SECONDARY_KEY_ID]?.privateKeyPem;
    if (!secondaryPem) {
      throw new Error(
        `INBOUND_AUDIENCE is set, but PARMANA_KEY_MATERIAL_JSON does not hold the ${DEFAULT_SECONDARY_KEY_ID} (ML-DSA-65) private key.`,
      );
    }
    const secondaryPrivateKey = createPrivateKey(secondaryPem);
    // Both signatures go through their providers, and a key of the wrong type stops startup.
    return {
      audience,
      ...inboundSignersFromKeys(privateKey, secondaryPrivateKey),
    };
  }

  const inboundDecisions = inboundDecisionOptions();

  const app = createApp(application, {
    schemaGate: schemaGateFromEnvironment(),
    ...(killSwitch ? { killSwitch } : {}),
    ...(policyV2 ? { policyV2Decisions: policyV2.decisions } : {}),
    ...(policyV2 ? { policyV2Register: policyV2.register } : {}),
    ...(policyV2 ? { policyV2Reviews: policyV2.reviews } : {}),
    ...(policyV2 ? { policyV2Replay: policyV2.replay } : {}),
    ...(policyV2 ? { policyV2Console: policyV2.console } : {}),
    ...(policyV2 ? { policyV2Bounces: policyV2.bounces } : {}),
    ...(policyV2?.events ? { policyV2Events: policyV2.events } : {}),
    ...(inboundDecisions ? { inboundDecisions } : {}),
    callerAuth: callerAuth.disabled
      ? "disabled"
      : {
          authenticator: callerAuth.authenticator,
          auditSink: callerAuth.auditSink,
        },
    // Built-in connector schemas, from the shared SDK (ACC-D3). Each capability's refund amount is
    // checked before policy evaluation.
    parameterSchemaFor: createParameterSchemaLookup(
      BUILT_IN_PARAMETER_SCHEMAS,
      externalConnectorRepository,
    ),
    rateLimit: {
      ...loadConfig().rateLimit,
      ...(executeRateLimitStore ? { executeStore: executeRateLimitStore } : {}),
      ...(publicRateLimitStore ? { publicStore: publicRateLimitStore } : {}),
      ...(authFailureRateLimitStore
        ? { authFailureStore: authFailureRateLimitStore }
        : {}),
    },
    ...buildGovernanceAppOptions({
      callerAuthDisabled: callerAuth.disabled,
      checkersVariable: process.env.POLICY_CHANGE_CHECKERS,
      keys: loadConfig().auth.keys,
    }),
    ...(sandbox.sandboxApprover
      ? { sandboxApprover: sandbox.sandboxApprover }
      : {}),
    corsOrigins: sandbox.corsOrigins,
    // On by default. Only the exact value "false" turns it off, so a typo fails safe.
    requireHttps:
      (process.env.PARMANA_REQUIRE_HTTPS ?? "true").trim().toLowerCase() !==
      "false",
  });

  // PaaS platforms (Railway, Render, etc.) commonly inject PORT
  // dynamically at deploy time and expect the process to bind to
  // whatever value they provide, not a hardcoded default — Config.ts's
  // api.port already reads process.env.PORT with a 3000 fallback for
  // local development, so this is the only place that needs to change to
  // stop hardcoding it.
  const PORT = loadConfig().api.port;
  const HOST = process.env.HOST ?? "0.0.0.0";

  /**
   * Policy Governance integrity check, before the port opens. A mismatch
   * between an approved policy and its live file, or a check that cannot
   * run at all, stops the server from starting. Refusing to start is the
   * only safe answer: the server would otherwise decide under a policy
   * nobody can show was approved. The periodic re-run below stays
   * fail-open, so drift found during uptime is logged.
   */
  try {
    await assertPolicyGovernanceIntegrityAtStartup({
      policyRepository,
      policyChangeCrypto: new PolicyChangeCrypto(),
      policyChangeApprovalRecordRepository,
    });
  } catch (error) {
    console.error({
      event: "policy_governance_integrity_startup_refused",
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }

  // The settings that decide how this process signs, logged once so a deployment shows what it runs.
  // Contains no secret values, names or ARNs (see EffectiveConfig.ts).
  console.log({
    event: "effective_crypto_config",
    ...describeEffectiveCrypto(loadConfig()),
  });

  const server = app.listen(PORT, HOST, () => {
    console.log(`API running on http://${HOST}:${PORT}`);
  });

  /**
   * Policy Governance integrity check, again on a fixed interval for the
   * rest of this process's uptime -- see schedulePolicyGovernanceIntegrityCheck.ts for why the
   * startup-only run above leaves a gap between deploys.
   */
  schedulePolicyGovernanceIntegrityCheck();

  // Declarations that are never released are expired, so they cannot be
  // released later. A sweep that changes nothing writes nothing. Unref'd, so
  // it never keeps the process alive. See DECLARATION_MAX_AGE_MS.
  const DECLARATION_SWEEP_INTERVAL_MS = 15 * 60 * 1000;
  const declarationExpiryTimer = setInterval(() => {
    application.expireStaleDeclarations().catch((error: unknown) => {
      console.error("Declaration expiry sweep failed.", error);
    });
  }, DECLARATION_SWEEP_INTERVAL_MS);
  declarationExpiryTimer.unref();

  // Graceful shutdown on SIGTERM/SIGINT — see createGracefulShutdown.ts
  // for the full reasoning and what it guards against.
  const SHUTDOWN_TIMEOUT_MS = Number(process.env.SHUTDOWN_TIMEOUT_MS ?? 10_000);
  const shutdown = createGracefulShutdown({
    server,
    timeoutMs: SHUTDOWN_TIMEOUT_MS,
    onShutdown: () => {
      if (policyV2SweepTimer !== undefined) clearInterval(policyV2SweepTimer);
      clearInterval(declarationExpiryTimer);
      clearInterval(refusalOutboxTimer);
      if (outcomeReconcileTimer !== undefined)
        clearInterval(outcomeReconcileTimer);
    },
  });

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}
