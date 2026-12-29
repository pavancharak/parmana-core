import express from "express";
import documentationRoutes from "./routes/documentation.js";
import referenceRoutes from "./routes/reference.js";

import { createErrorHandler } from "./middleware/error-handler.js";
import { createCallerAuthMiddleware } from "./middleware/caller-auth.js";
import { createCorsMiddleware } from "./middleware/cors.js";
import { createRequireHttpsMiddleware } from "./middleware/require-https.js";
import { createSecurityHeadersMiddleware } from "./middleware/security-headers.js";
import {
  createExecuteRateLimiter,
  createAuthFailureRateLimiter,
  createHealthReadyRateLimiter,
  createPublicRateLimiter,
} from "./middleware/rate-limit.js";
import type { Store } from "express-rate-limit";

import policyRoutes from "./routes/policies.js";
import { createPendingPolicyChangesRouter } from "./routes/pending-policy-changes.js";
import { createApprovalIssuersRouter } from "./routes/approval-issuers.js";
import { createExternalConnectorsRouter } from "./routes/external-connectors.js";
import { createBusinessSignalSourcesRouter } from "./routes/business-signal-sources.js";
import { createAuthorityGrantsRouter } from "./routes/authority-grants.js";
import { DecisionOutcome, type EndpointAddressLookup } from "@parmana/shared";
import { CapabilityPolicyBinder } from "@parmana/policy";
import { createCurrentPolicyVersionSource } from "./bootstrap/createCurrentPolicyVersionSource.js";
import { createExternalPolicyBindingSource } from "./bootstrap/createExternalPolicyBindingSource.js";
import type { ExecutionTrustApplication } from "@parmana/runtime";

import { createExecuteRouter } from "./routes/execute.js";
import type { ParameterSchemaLookup } from "./routes/execute.js";
import { createInboundCheckRouter } from "./routes/inbound-checks.js";
import { createKillSwitchRouter } from "./routes/kill-switch.js";
import { killSwitchGuard } from "./killSwitch/killSwitchGuard.js";
import type { PolicyV2DecisionService } from "./policyV2/policyV2Decisions.js";
import type { PolicyV2RegisterService } from "./policyV2/policyV2Register.js";
import type { PolicyV2ReviewService } from "./policyV2/policyV2Reviews.js";
import { createPolicyV2ReviewsRouter } from "./routes/policy-v2-reviews.js";
import { createPolicyV2ReplayRouter } from "./routes/policy-v2-replay.js";
import { createPolicyV2ConsoleRouter } from "./routes/policy-v2-console.js";
import { createPolicyV2BouncesRouter } from "./routes/policy-v2-bounces.js";
import {
  createPolicyV2EventsRouter,
  type PolicyV2EventsEndpoint,
} from "./routes/policy-v2-events.js";
import type { PolicyV2BounceService } from "./policyV2/policyV2Bounces.js";
import type { PolicyV2ConsoleService } from "./policyV2/policyV2Console.js";
import type { PolicyV2ReplayService } from "./policyV2/policyV2Replay.js";
import { createPolicyV2DecisionsRouter } from "./routes/policy-v2-decisions.js";
import { createPolicyV2RegisterRouter } from "./routes/policy-v2-register.js";
import type { KillSwitchService } from "./killSwitch/KillSwitchService.js";
import healthRoutes from "./routes/health.js";
import openapiRoutes from "./routes/openapi.js";
import handbookPdfRoutes from "./routes/handbook-pdf.js";
import openapiJsonRoutes from "./routes/openapi-json.js";
import apiManifestRoutes from "./routes/api-manifest.js";
import { createReceiptRouter } from "./routes/receipt.js";

import { createReplayRouter } from "./routes/replay.js";
import { createReceiptGetRouter } from "./routes/receipt-get.js";
import { createTransactionsRouter } from "./routes/transactions.js";
import { createCallersMeRouter } from "./routes/callers-me.js";
import { createPolicyInEffectRouter } from "./routes/policy-in-effect.js";
import { createTrustRecordsRouter } from "./routes/trust-records.js";
import { createVerifyGetRouter } from "./routes/verify-get.js";
import { createVerifyRouter } from "./routes/verify.js";
import { createRefusalVerifyRouter } from "./routes/refusal-verify.js";
import { createInboundDecisionRouter } from "./routes/inbound-decisions.js";
import { createInboundOutcomeRouter } from "./routes/inbound-outcomes.js";
import {
  authorityGrantRepository,
  inboundCheckRepository,
  inboundDecisionRepository,
  inboundOutcomeRepository,
} from "./repositories.js";
import {
  createExecutionIntentsRouter,
  createExecutionIntentVerifyRouter,
} from "./routes/execution-intents.js";
import { createRefusalGetRouter } from "./routes/refusal-get.js";
import { createAuditVerifyRouter } from "./routes/audit-verify.js";
import { createReadyRouter } from "./routes/ready.js";
import {
  createSchemaWriteGuard,
  type SchemaGate,
} from "./schema/schemaGate.js";
import { createKeysRouter } from "./routes/keys.js";
import { createHandbookRouter } from "./routes/handbook.js";
import {
  createSandboxApprovalsRouter,
  type SandboxApprover,
} from "./routes/sandbox-approvals.js";

import versionRoutes from "./routes/version.js";

import type { CallerAuthenticator } from "./auth/CallerAuthenticator.js";
import type { CallerAuditSink } from "./auth/CallerAuditSink.js";
import type { PolicyChangeStepUpVerifier } from "./auth/PolicyChangeStepUpVerifier.js";
import type { PolicyChangeApprovalService } from "./governance/PolicyChangeApprovalService.js";
import type { PolicyChangeCheckerScope } from "./governance/policyChangeCheckers.js";
import type { CallerPersonIndex } from "./governance/personSeparation.js";

/**
 * Every call site must state its caller-auth choice explicitly:
 * either a real authenticator/auditSink pair, or the literal
 * string "disabled" to mount the app with no caller-auth
 * middleware at all. There is no default: silently omitting
 * this option is exactly the failure mode this type exists to
 * rule out (see docs/internal/CLAIMS.md and the July 2026 audit closeout).
 */
export type CallerAuthOption =
  | "disabled"
  | {
      readonly authenticator: CallerAuthenticator;
      readonly auditSink: CallerAuditSink;
    };

/**
 * Optional, unlike callerAuth: every existing call site (roughly twenty
 * test files, plus server.ts) predates rate limiting, and requiring
 * this field would force every one of them to state a value it has no
 * opinion about. Omitted entirely, this deployment gets
 * DEFAULT_EXECUTE_PER_MINUTE/DEFAULT_HEALTH_PER_MINUTE below -- the same
 * numbers packages/shared/src/config/Config.ts falls back to when
 * RATE_LIMIT_EXECUTE_PER_MINUTE/RATE_LIMIT_HEALTH_PER_MINUTE are unset,
 * so server.ts's real wiring and a bare createApp(application, {
 * callerAuth }) call behave identically unless a test deliberately
 * overrides one to exercise 429 behavior.
 */
export interface RateLimitOption {
  readonly executePerMinute: number;
  readonly healthPerMinute: number;

  /**
   * Separate Store instances for the execute and health/ready limiters
   * (see createRateLimitStore.ts). Deliberately two distinct fields,
   * not one shared `store` (this field's original, single-store shape,
   * found 2026-09-15 to be a real production bug): express-rate-limit
   * v8 refuses to let the same Store instance back more than one
   * limiter (`ERR_ERL_STORE_REUSE`), throwing at limiter construction
   * time -- passing one shared instance to both createExecuteRateLimiter
   * and createHealthReadyRateLimiter crashed every request on a fresh
   * Vercel cold start. Optional: omitted, each limiter falls back to
   * express-rate-limit's own in-process MemoryStore, exactly the
   * behavior every existing call site had before this field existed.
   */
  readonly executeStore?: Store;

  readonly healthStore?: Store;

  /**
   * The unauthenticated verify routes and /handbook, keyed by IP (G-78).
   * Optional, defaulting to DEFAULT_PUBLIC_PER_MINUTE, so existing call
   * sites need no change.
   */
  readonly publicPerMinute?: number;

  readonly publicStore?: Store;

  /**
   * Failed caller authentications per IP per minute (401s only). Every
   * one writes a signed caller.rejected audit event; see
   * createAuthFailureRateLimiter. Defaults to
   * DEFAULT_AUTH_FAILURE_PER_MINUTE.
   */
  readonly authFailurePerMinute?: number;

  readonly authFailureStore?: Store;
}

const DEFAULT_EXECUTE_PER_MINUTE = 30;
const DEFAULT_HEALTH_PER_MINUTE = 300;
const DEFAULT_PUBLIC_PER_MINUTE = 60;
const DEFAULT_AUTH_FAILURE_PER_MINUTE = 30;

export interface CreateAppOptions {
  /** Present on Postgres storage. Absent in tests and the in-memory store. */
  readonly schemaGate?: SchemaGate | undefined;
  readonly callerAuth: CallerAuthOption;
  /** Parameter schema lookup by capability (ACC-D2, ACC-D3). Absent by default: opt-in rollout. */
  readonly parameterSchemaFor?: ParameterSchemaLookup;
  readonly rateLimit?: RateLimitOption;

  /**
   * Inbound refund decisions (RFC-0025). Mounted only when given. `sign` signs the canonical
   * decision bytes with Parmana's key. Every decision issued is stored through the repository.
   */
  readonly inboundDecisions?: {
    readonly audience: string;
    readonly sign: (canonicalBytes: Buffer) => Promise<string>;
    /** Optional ML-DSA-65 signature over the same canonical bytes, returned and stored with each check. */
    readonly signSecondary?: (canonicalBytes: Buffer) => Promise<string>;
  };

  /**
   * Verifies the step-up authorization envelope required on POST
   * /policies/pending-changes/:id/approve and .../reject (Policy
   * Governance, maker-checker, Layer 4) -- see
   * PolicyChangeStepUpVerifier and requireStepUpAuthorization in
   * pending-policy-changes.ts. Optional at this type's level, the same
   * way auditSink threading elsewhere in this file is conditional on
   * callerAuth, but NOT optional in effect once callerAuth is enabled:
   * approve/reject fail closed (StepUpAuthorizationInvalidError) when
   * this is undefined, exactly as when it is provided but the
   * envelope itself is missing or invalid. Omitted in the
   * callerAuth-disabled case (local development/tutorials only) since
   * neither endpoint is reachable without a caller identity there.
   */
  readonly stepUpVerifier?: PolicyChangeStepUpVerifier;
  /** Operator kill switch (ADR-0017). Mounted only when supplied; the server supplies a durable one when KILL_SWITCH_ENABLED=true. */
  readonly killSwitch?: KillSwitchService;
  /** Policy version 2 decisions, first slice. Mounted only when supplied. Behind caller auth. */
  readonly policyV2Decisions?: PolicyV2DecisionService;
  /** Policy version 2 register write path. Mounted only when supplied. Behind caller auth. */
  readonly policyV2Register?: PolicyV2RegisterService;
  /** Reviewers' decisions on review items. Mounted only when supplied. Behind caller auth. */
  readonly policyV2Reviews?: PolicyV2ReviewService;
  /** Replay of recorded policy version 2 decisions. Mounted only when supplied. Behind caller auth. */
  readonly policyV2Replay?: PolicyV2ReplayService;
  /** The governance console, served as HTML. Mounted only when supplied. Behind caller auth. */
  readonly policyV2Console?: PolicyV2ConsoleService;
  /** Amazon SNS posts SES bounces and complaints here. Outside caller auth: each message is verified. */
  readonly policyV2Bounces?: PolicyV2BounceService;
  /** The neutral delivery-events endpoint, signed with a shared secret. Outside caller auth. */
  readonly policyV2Events?: PolicyV2EventsEndpoint;
  /** Which callers may approve each policy's changes (G-50). Unset lists no one. */
  readonly policyChangeCheckers?: PolicyChangeCheckerScope;
  /** callerId -> personId, for separation of duties by person. Unset refuses every approval. */
  readonly callerPersonIndex?: CallerPersonIndex;

  /**
   * Resolves an approved pending policy change into its live
   * policies/{name}/{version}/policy.json write and signed
   * PolicyChangeApprovalRecord (Policy Governance, maker-checker) --
   * see PolicyChangeApprovalService and pending-policy-changes.ts's
   * approve handler. Optional at this type's level for the same
   * reason stepUpVerifier is: omitted entirely in the
   * callerAuth-disabled case, where the endpoint is unreachable
   * anyway. NOT optional in effect once callerAuth is enabled --
   * approve fails closed (a plain thrown Error, surfaced as a 500 by
   * the global error handler) when this is undefined but an approval
   * is actually attempted, rather than silently resolving the pending
   * change with no corresponding live effect.
   */
  readonly policyChangeApprovalService?: PolicyChangeApprovalService;

  /**
   * How /external-connectors and /business-signal-sources resolve an
   * endpoint's host to check its address (ADR-0013, RFC-0023). Defaults to the system resolver; tests pass
   * their own so they need no network.
   */
  readonly externalEndpointLookup?: EndpointAddressLookup;

  /**
   * Origins allowed to call the API from a browser (ADR-0014,
   * PARMANA_CORS_ORIGINS). Omitted or empty: no CORS header is sent.
   */
  readonly corsOrigins?: readonly string[];
  /** Refuse plain-HTTP requests (except health and readiness probes). Off unless set. */
  readonly requireHttps?: boolean;

  /**
   * The sandbox's demo approver (ADR-0014, PARMANA_SANDBOX=true). When
   * present, POST /sandbox/approvals exists; otherwise it does not.
   * createSandboxOptions() refuses it outside sandbox mode and while any
   * built in connector is configured.
   */
  readonly sandboxApprover?: SandboxApprover;
}

export function createApp(
  application: ExecutionTrustApplication,
  options: CreateAppOptions,
) {
  const app = express();

  /**
   * Trust exactly one proxy hop: the platform's edge, the only reverse
   * proxy in front of this app.
   * Without this, Express ignores X-Forwarded-For and ignores
   * X-Forwarded-Proto, so req.ip and req.protocol/req.secure both
   * reflect the proxy's own connection to this process rather than the
   * original client's.
   */
  app.set("trust proxy", 1);

  /** Do not advertise the framework. */
  app.disable("x-powered-by");

  app.use(createSecurityHeadersMiddleware());

  if (options.requireHttps === true) {
    app.use(createRequireHttpsMiddleware());
  }

  if (options.corsOrigins !== undefined && options.corsOrigins.length > 0) {
    app.use(createCorsMiddleware(options.corsOrigins));
  }

  const executePerMinute =
    options.rateLimit?.executePerMinute ?? DEFAULT_EXECUTE_PER_MINUTE;
  const healthPerMinute =
    options.rateLimit?.healthPerMinute ?? DEFAULT_HEALTH_PER_MINUTE;
  const publicPerMinute =
    options.rateLimit?.publicPerMinute ?? DEFAULT_PUBLIC_PER_MINUTE;
  const authFailurePerMinute =
    options.rateLimit?.authFailurePerMinute ?? DEFAULT_AUTH_FAILURE_PER_MINUTE;

  app.use(express.json());

  /**
   * System
   *
   * /health, /ready, /openapi.yaml, /openapi.json, /api-manifest.json,
   * /documentation, and /reference are the routes exempt from caller
   * authentication: liveness/readiness
   * probes and API documentation consumers must be able to reach them
   * with no credential (a caller cannot discover how to get a key from a
   * spec it is not allowed to read, and a PaaS orchestrator has no API
   * key at all). Everything below this line, including "/" and
   * "/version", sits behind the middleware when it is provided.
   */
  const healthReadyRateLimiter = createHealthReadyRateLimiter(
    healthPerMinute,
    options.rateLimit?.healthStore,
  );

  app.use("/health", healthReadyRateLimiter, healthRoutes);

  /**
   * Refuses writes while the database is behind the migrations this build expects (see
   * schema/schemaGate.ts). Mounted after the probes, so /health and /ready always answer.
   */
  if (options.schemaGate !== undefined) {
    app.use(createSchemaWriteGuard(options.schemaGate));
  }
  app.use(
    "/ready",
    healthReadyRateLimiter,
    createReadyRouter({
      authDisabled: options.callerAuth === "disabled",
      schemaGate: options.schemaGate,
    }),
  );
  app.use("/openapi.yaml", openapiRoutes);
  app.use("/parmana-handbook.pdf", handbookPdfRoutes);
  app.use("/openapi.json", openapiJsonRoutes);
  app.use("/api-manifest.json", apiManifestRoutes);
  app.use("/documentation", documentationRoutes);
  app.use("/reference", referenceRoutes);

  /**
   * RFC-0021: deliberately exempt from caller-auth, alongside the
   * system routes above -- this is the unauthenticated, third-party
   * signature-verification capability, not a data-access route. Its
   * ownership-scoped counterpart, GET /refusal/:businessTransactionId,
   * is mounted below the middleware with everything else.
   */
  const publicRateLimiter = createPublicRateLimiter(
    publicPerMinute,
    options.rateLimit?.publicStore,
  );

  app.use(
    "/refusal/verify",
    publicRateLimiter,
    createRefusalVerifyRouter(application),
  );

  /**
   * ADR-0012: the same unauthenticated, third-party signature verification
   * capability for Execution Intents. Takes the intent itself and reads no
   * storage. The data routes are mounted below the caller-auth middleware.
   */
  app.use(
    "/execution-intents/verify",
    publicRateLimiter,
    createExecutionIntentVerifyRouter(application),
  );

  /**
   * Audit-sink signing milestone: the same unauthenticated,
   * third-party-verifiable capability as POST /refusal/verify above,
   * over the durable caller_audit_events audit trail instead of Refusal
   * Records. No ExecutionTrustApplication dependency -- verification
   * here is pure signature-over-bytes, with no database lookup
   * involved.
   */
  app.use("/audit/verify", publicRateLimiter, createAuditVerifyRouter());

  /**
   * PQC audit RED-2 (docs/internal/VERIFICATION-GAPS.md): public-key discovery,
   * the same unauthenticated-by-necessity category as
   * /refusal/verify and /audit/verify above -- a third party fetching
   * the key it needs to independently verify a signature cannot be
   * required to already hold a Parmana credential to reach it.
   * Defines its own full paths (/keys/:keyId and
   * /.well-known/jwks.json) rather than being mounted at a prefix; see
   * keys.ts's own comment for why.
   */
  app.use(["/keys", "/.well-known/jwks.json"], publicRateLimiter);
  app.use(createKeysRouter());

  /**
   * Handbook download-lead capture (docs/site/handbook/download.mdx):
   * a visitor downloading the handbook has no Parmana credential yet,
   * so this is exempt from caller-auth for the same reason every
   * other route in this block is.
   */
  app.use("/handbook", publicRateLimiter, createHandbookRouter());

  if (options.policyV2Bounces !== undefined) {
    app.use(
      "/v2/notifications",
      createPolicyV2BouncesRouter(options.policyV2Bounces),
    );
  }
  if (options.policyV2Events !== undefined) {
    app.use(
      "/v2/notifications/events",
      createPolicyV2EventsRouter(options.policyV2Events),
    );
  }
  if (options.callerAuth !== "disabled") {
    app.use(
      createAuthFailureRateLimiter(
        authFailurePerMinute,
        options.rateLimit?.authFailureStore,
      ),
    );

    app.use(
      createCallerAuthMiddleware(
        options.callerAuth.authenticator,
        options.callerAuth.auditSink,
      ),
    );
  }
  app.get("/", (_req, res) => {
    res.json({
      name: "Parmana",
      status: "UP",
    });
  });

  app.use("/version", versionRoutes);

  /**
   * Caller identity/scope self-lookup ("show me this agent's identity
   * and exactly what it's authorized to do").
   */
  app.use("/callers/me", createCallersMeRouter());

  // The v2 decision and review routes can approve, so the operator kill switch guards them too
  // (ADR-0017). With no kill switch supplied, no guard runs, as for the other routes.
  const v2KillSwitchGuards =
    options.killSwitch === undefined
      ? []
      : [killSwitchGuard(options.killSwitch)];
  if (options.policyV2Decisions !== undefined) {
    app.use(
      "/v2/decisions",
      ...v2KillSwitchGuards,
      createPolicyV2DecisionsRouter(options.policyV2Decisions),
    );
  }

  if (options.policyV2Register !== undefined) {
    app.use(
      "/v2/register",
      createPolicyV2RegisterRouter(options.policyV2Register),
    );
  }

  if (options.policyV2Reviews !== undefined) {
    app.use(
      "/v2/reviews",
      ...v2KillSwitchGuards,
      createPolicyV2ReviewsRouter(options.policyV2Reviews),
    );
  }
  if (options.policyV2Replay !== undefined) {
    app.use("/v2/evidence", createPolicyV2ReplayRouter(options.policyV2Replay));
  }
  if (options.policyV2Console !== undefined) {
    app.use(
      "/v2/console",
      createPolicyV2ConsoleRouter(options.policyV2Console),
    );
  }

  /**
   * ADR-0014: the sandbox's demo approver. Exists only in sandbox mode.
   * Behind caller authentication (the published demo key) and the
   * per address public limit.
   */
  if (options.sandboxApprover !== undefined) {
    app.use(
      "/sandbox/approvals",
      publicRateLimiter,
      createSandboxApprovalsRouter(options.sandboxApprover),
    );
  }

  /**
   * Rate limiting on /execute is keyed by authenticated caller identity
   * (req.callerId), so it is only meaningful -- and only mounted -- when
   * caller-auth itself is enabled. When callerAuth is "disabled" (local
   * development/tutorials only, never a real deployment), there is no
   * caller identity to key off, so this is skipped entirely rather than
   * silently falling back to an IP-keyed limit that would defeat the
   * whole point of keying by caller in the first place.
   */
  //
  // Operator kill switch (ADR-0017). The trip, reset and status routes are
  // mounted without the guard, so the switch can always be cleared. The guard
  // runs before execute, transactions and the two approval routes.
  //
  // Mounted only when a kill switch is supplied. The server supplies a durable
  // one (Postgres) when KILL_SWITCH_ENABLED=true; see ADR-0017 and
  // bootstrap/createKillSwitch.ts. With the variable unset, no kill switch is
  // mounted and no guard runs.
  //
  const killSwitch = options.killSwitch;
  const killSwitchGuards =
    killSwitch === undefined ? [] : [killSwitchGuard(killSwitch)];

  if (killSwitch !== undefined) {
    app.use("/kill-switch", createKillSwitchRouter(killSwitch));
    app.post(
      "/policies/pending-changes/:id/approve",
      killSwitchGuard(killSwitch),
    );
    app.post("/sandbox/approvals", killSwitchGuard(killSwitch));
  }

  app.use(
    "/execute",
    ...killSwitchGuards,
    ...(options.callerAuth !== "disabled"
      ? [
          createExecuteRateLimiter(
            executePerMinute,
            options.rateLimit?.executeStore,
          ),
        ]
      : []),
    createExecuteRouter(
      application,
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
      options.parameterSchemaFor,
    ),
  );

  /**
   * Verification
   */
  app.use("/verify", createVerifyRouter(application));

  app.use("/verification", createVerifyGetRouter(application));

  /**
   * Refusal Records (RFC-0021)
   *
   * Ownership-scoped lookup by ID -- the unauthenticated verification
   * route (POST /refusal/verify) is mounted above, before caller-auth.
   */
  app.use("/refusal", createRefusalGetRouter(application));

  /**
   * Execution Intents (ADR-0012)
   */
  app.use("/execution-intents", createExecutionIntentsRouter(application));
  /**
   * Receipts
   */
  if (options.inboundDecisions) {
    app.use(
      "/v1/inbound/outcomes",
      createInboundOutcomeRouter({
        findDecision: async (decisionId) => {
          const decision = await inboundDecisionRepository.findById(decisionId);
          return decision
            ? {
                decisionId: decision.decisionId,
                partnerId: decision.partnerId,
                subjectId: decision.subjectId,
                limitInr: decision.limitInr,
              }
            : null;
        },
        store: {
          append: (record) =>
            inboundOutcomeRepository.append({
              ...record,
              recordedAt: new Date(record.recordedAt),
            }),
        },
      }),
    );
    app.use(
      "/v1/inbound/decisions",
      createInboundDecisionRouter({
        audience: options.inboundDecisions.audience,
        sign: options.inboundDecisions.sign,
        store: {
          append: (record) =>
            inboundDecisionRepository.append({
              ...record,
              issuedAt: new Date(),
            }),
        },
        findGrant: (partnerId) =>
          authorityGrantRepository.findActive(partnerId, "inbound:release"),
      }),
    );
    // The policy bound to each capability: the same binder the policy-in-effect route uses.
    const inboundPolicyBinder = new CapabilityPolicyBinder(
      createCurrentPolicyVersionSource(),
      createExternalPolicyBindingSource(),
    );
    app.use(
      "/v1/inbound/checks",
      createInboundCheckRouter({
        audience: options.inboundDecisions.audience,
        sign: options.inboundDecisions.sign,
        findCheck: (decisionId) => inboundCheckRepository.findById(decisionId),
        redeem: (decisionId, expiresAt) =>
          inboundCheckRepository.redeem(decisionId, expiresAt),
        ...(options.inboundDecisions.signSecondary
          ? { signSecondary: options.inboundDecisions.signSecondary }
          : {}),
        findGrant: (callerId, capability) =>
          authorityGrantRepository.findActive(callerId, capability),
        policyInEffect: (capability) =>
          inboundPolicyBinder.policyInEffect(capability),
        decide: async (request, options) => {
          const result = await application.decideInbound(request, options);
          return {
            approved: result.decision.outcome === DecisionOutcome.APPROVED,
            ...(result.decision.reason !== undefined
              ? { reason: result.decision.reason }
              : {}),
            // G-143: the verified approvals that decided this request, for the record.
            approvals: result.usedApprovals.map((use) => ({
              approvalId: use.approvalId,
              approverId: use.approverId,
              keyId: use.keyId,
              issuedAt: use.issuedAt,
              nonce: use.nonce,
              expiresAt: use.expiresAt,
            })),
          };
        },
        store: {
          append: (record) =>
            inboundCheckRepository.append({
              ...record,
              issuedAt: new Date(),
            }),
          appendConsumingApprovals: (record, approvals) =>
            inboundCheckRepository.appendConsumingApprovals(
              { ...record, issuedAt: new Date() },
              approvals,
            ),
        },
      }),
    );
  }
  app.use("/receipt", createReceiptRouter(application));
  app.use("/receipt/latest", createReceiptGetRouter(application));

  /**
   * Business Transactions
   */
  app.use(
    "/transactions",
    ...killSwitchGuards,
    createTransactionsRouter(
      application,
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
    ),
  );

  /**
   * Policies
   */
  app.use("/policies", policyRoutes);

  /**
   * The policy a capability's requests must declare right now (G-66
   * follow up), so agents need not write a version into their code.
   */
  app.use(
    "/policies",
    createPolicyInEffectRouter(
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
    ),
  );

  /**
   * Policy Governance (maker-checker). Mounted at the same /policies
   * prefix as the router above -- path shapes don't collide (see
   * pending-policy-changes.ts's own routes).
   */
  app.use(
    "/policies",
    createPendingPolicyChangesRouter(
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
      options.stepUpVerifier,
      options.policyChangeApprovalService,
      options.policyChangeCheckers,
      options.callerPersonIndex,
    ),
  );

  /**
   * Execution Trust Records
   */
  app.use(
    "/approval-issuers",
    createApprovalIssuersRouter(
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
      options.stepUpVerifier,
    ),
  );

  /**
   * External connectors (ADR-0013), maker checker.
   */
  app.use(
    "/external-connectors",
    createExternalConnectorsRouter(
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
      options.stepUpVerifier,
      undefined,
      options.externalEndpointLookup,
    ),
  );

  /**
   * Business signal sources (RFC-0023 phase 2), maker checker.
   */
  app.use(
    "/business-signal-sources",
    createBusinessSignalSourcesRouter(
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
      options.stepUpVerifier,
      undefined,
      options.externalEndpointLookup,
    ),
  );

  /**
   * Per-agent authority grants (RFC-0023 phase 3): maker checker for
   * which caller may have which capability decided, within which limits,
   * until when.
   */
  app.use(
    "/authority-grants",
    createAuthorityGrantsRouter(
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
      options.stepUpVerifier,
    ),
  );

  app.use("/trust-records", createTrustRecordsRouter(application));

  /**
   * Replay
   */
  app.use("/replay", createReplayRouter(application));

  /**
   * Unmatched routes
   *
   * Express answers an unknown path with an HTML page. Every other refusal
   * of this API is JSON with an `error` message and, where useful, a `code`,
   * so an unknown route gets the same shape. Registered after all routes.
   */
  app.use((_req, res) => {
    res
      .status(404)
      .json({ error: "Route not found.", code: "ROUTE_NOT_FOUND" });
  });

  /**
   * Error handling
   *
   * Must be registered after all routes. Threaded with the same
   * auditSink every other caller-facing route uses (G-29,
   * docs/internal/VERIFICATION-GAPS.md) so the one rejection category this file
   * itself fully handles -- a malformed/oversized request body, rejected
   * by express.json() before caller-auth middleware or any route handler
   * ever runs -- gets a best-effort audit record too, not only the
   * correct HTTP response.
   */
  app.use(
    createErrorHandler(
      options.callerAuth !== "disabled"
        ? options.callerAuth.auditSink
        : undefined,
    ),
  );

  return app;
}
