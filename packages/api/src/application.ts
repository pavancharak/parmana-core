import path from "node:path";
import dotenv from "dotenv";

if (process.env.PARMANA_SKIP_DOTENV !== "1") {
  dotenv.config({
    path: path.resolve(process.cwd(), "../../.env"),
  });
}

import {
  KeyValidityStore,
  SOURCE_KEY_VALIDITY_FILE,
  SOURCE_KEY_VALIDITY_TRUST_ANCHOR_ENV,
} from "@parmana/crypto";
import { loadConfig } from "@parmana/shared";

import {
  CompositeSignalStateVerifier,
  FilePolicyRepository,
  PostgresPolicyRepository,
  type PolicyRepository,
} from "@parmana/policy";

import { PostgresPoolFactory } from "@parmana/storage";

import { RuntimeFactory } from "@parmana/runtime";
import { DecisionAlertHook, type AlertSink } from "@parmana/runtime";
import { killSwitchReleaseHook } from "./killSwitch/killSwitchReleaseHook.js";
import type { KillSwitchService } from "./killSwitch/KillSwitchService.js";

import type { ExecutionSystem } from "@parmana/execution-system";

import {
  businessTransactionRepository,
  transactionStatusEventRepository,
  transactionDeclarationStore,
  transactionExecutionLockStore,
  executionTrustRecordRepository,
  refusalRecordOutboxRepository,
  refusalRecordRepository,
  businessSignalSourceRepository,
  authorityGrantRepository,
  cumulativeGrantLedger,
} from "./repositories.js";
import { RepositoryBusinessSignalSourceRegistry } from "./business-sources/HttpBusinessSignalSource.js";
import type { BusinessSignalSourceRegistry } from "@parmana/runtime";

import type { ApprovalVerifier } from "@parmana/approval";

import { createApprovalVerifier } from "./bootstrap/createApprovalVerifier.js";
import { createCurrentPolicyVersionSource } from "./bootstrap/createCurrentPolicyVersionSource.js";
import { createExternalPolicyBindingSource } from "./bootstrap/createExternalPolicyBindingSource.js";
import { createApprovalSignalVerifier } from "./bootstrap/createApprovalSignalVerifier.js";
import { executionGatewaySignalStateVerifier } from "./bootstrap/executionGatewaySignalStateVerifier.js";
import { createPolicyExecutionVerifier } from "./bootstrap/createPolicyExecutionVerifier.js";
import { createPolicyGovernanceAnchorResolver } from "./bootstrap/createPolicyGovernanceAnchorResolver.js";
import { createSigningReadiness } from "./bootstrap/createSigningReadiness.js";
import { createExecutionIntents } from "./bootstrap/createExecutionIntents.js";
import { createApprovalNeededNotifier } from "./bootstrap/createApprovalNeededNotifier.js";

const config = loadConfig();

/**
 * FilePolicyRepository in tests and local dev (memory storage) --
 * writable disk in both cases, and preserves existing test fixtures'
 * assumption of file-backed policy content. PostgresPolicyRepository
 * whenever a real database is configured: Vercel's serverless
 * Functions run on a read-only filesystem, so
 * PolicyChangeApprovalService.approve()'s live-policy write fails
 * with EROFS against FilePolicyRepository in production -- see
 * migration 20260916060000's own doc comment.
 *
 * Constructed lazily, on first actual repository use, not as a
 * module-scope side effect -- the same discipline repositories.ts's
 * own lazyRepository() already established (G-15,
 * docs/internal/VERIFICATION-GAPS.md) and for the identical reason: importing
 * this module must never itself open a live Postgres connection via
 * PostgresPoolFactory.create(), only an actual load()/save()/listAll()
 * call should. An earlier version of this file got that wrong --
 * constructing PostgresPolicyRepository eagerly here meant
 * PostgresPoolFactory's singleton pool was created (against whatever
 * DATABASE_URL happened to be set at import time) before any caller
 * had a chance to configure it differently, which is exactly the
 * failure mode examples/tutorials/89-readiness-probe/run.ts's own
 * "genuinely unreachable database" scenario exists to test.
 */
let policyRepositoryInstance: PolicyRepository | undefined;

/**
 * The source key windows (D29 step 10), from source-key-validity.json in the key directory. Absent
 * file: no windows, as before. A tampered or unsigned file stops the process here, not later.
 */
function sourceKeyValidity(): KeyValidityStore {
  return KeyValidityStore.load(
    loadConfig().keys.keyDirectory ?? "./keys",
    process.env[SOURCE_KEY_VALIDITY_TRUST_ANCHOR_ENV],
    SOURCE_KEY_VALIDITY_FILE,
  );
}

// File-based policies need the directory. It is read here, at startup, so a missing directory
// still stops the server before it binds, as it did before the directory was read lazily.
const filePolicyDirectory =
  process.env.NODE_ENV === "test" || config.storage.provider === "memory"
    ? config.policy.directory
    : undefined;

function getPolicyRepository(): PolicyRepository {
  policyRepositoryInstance ??=
    process.env.NODE_ENV !== "test" && config.storage.provider !== "memory"
      ? new PostgresPolicyRepository(PostgresPoolFactory.create())
      : new FilePolicyRepository(
          filePolicyDirectory ?? config.policy.directory,
        );

  return policyRepositoryInstance;
}

export const policyRepository: PolicyRepository = new Proxy(
  {} as PolicyRepository,
  {
    get(_target, property, receiver) {
      return Reflect.get(getPolicyRepository(), property, receiver);
    },
  },
);

/**
 * One ApprovalVerifier for every capability, so an Approval Artifact is
 * single use across all of them (createApprovalVerifier.ts). It defaults
 * to the production one, which trusts only the approvers listed in
 * createApprovalIssuerRegistry.ts. Tutorials pass their own so an
 * approver key made in memory can sign approvals.
 */
export function createApplication(
  executionSystem: ExecutionSystem,
  approvalVerifier: ApprovalVerifier = createApprovalVerifier(),
  killSwitch?: KillSwitchService,
  alertSink?: AlertSink,
  /**
   * The registry that answers a policy's signalSources. Defaults to the business systems registered through
   * maker checker. Tests pass a registry they control; production never does.
   */
  businessSignalSources?: BusinessSignalSourceRegistry,
  /**
   * Public keys policy approval records verify against. Tests pass their own signer's key; production never does.
   */
  policyApprovalKeyPins?: Readonly<Record<string, string>>,
) {
  const signalStateVerifier = new CompositeSignalStateVerifier([
    createApprovalSignalVerifier(approvalVerifier),
  ]);

  //
  // G-31: binds the same composite verifier into the Execution
  // Gateway's late-bound signalStateVerifier singleton, so the exact
  // signals independently verified pre-authorization here are also
  // re-verifiable at the execution boundary -- see
  // executionGatewaySignalStateVerifier.ts's own doc comment.
  //
  executionGatewaySignalStateVerifier.bind(signalStateVerifier);

  return RuntimeFactory.create(
    businessTransactionRepository,
    executionTrustRecordRepository,
    policyRepository,
    executionSystem,
    refusalRecordRepository,
    signalStateVerifier,
    createPolicyExecutionVerifier(policyApprovalKeyPins),
    createPolicyGovernanceAnchorResolver(policyApprovalKeyPins),
    createSigningReadiness(),
    createExecutionIntents(),
    createCurrentPolicyVersionSource(),
    createApprovalNeededNotifier(),
    createExternalPolicyBindingSource(),
    // RFC-0023 phase 2: the business systems registered through maker
    // checker answer policies' signalSources.
    businessSignalSources ??
      new RepositoryBusinessSignalSourceRegistry(
        businessSignalSourceRepository,
        { keyValidity: sourceKeyValidity() },
      ),
    // RFC-0023 phase 3: the authority grants approved through maker
    // checker, for policies with requireAuthorityGrant.
    authorityGrantRepository,
    // ADR-0017: refuse a release made after a trip, not just a request that
    // arrives after one. See killSwitchReleaseHook.
    [
      ...(killSwitch === undefined ? [] : [killSwitchReleaseHook(killSwitch)]),
      // G-138: one alert per decision, sent without waiting for delivery.
      ...(alertSink === undefined ? [] : [new DecisionAlertHook(alertSink)]),
    ],
    // D23: each execute step is recorded as a status event.
    transactionStatusEventRepository,
    transactionDeclarationStore,
    transactionExecutionLockStore,
    refusalRecordOutboxRepository,
    // gap 3: running totals for grant cumulativeMax caps, shared across processes.
    cumulativeGrantLedger,
  );
}
