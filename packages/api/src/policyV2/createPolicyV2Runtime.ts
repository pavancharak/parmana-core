import { policyV2 } from "@parmana/policy";
import { PostgresPoolFactory } from "@parmana/storage";

import { assertDatabaseUrlConfigured } from "../bootstrap/assertDatabaseUrlConfigured.js";

import { PolicyV2DecisionService } from "./policyV2Decisions.js";
import { createPolicyV2SourceClient } from "./policyV2SourceClient.js";
import { PolicyV2RegisterService } from "./policyV2Register.js";
import { PolicyV2ReviewService } from "./policyV2Reviews.js";
import { PolicyV2SweepService } from "./policyV2Sweeps.js";
import { PolicyV2ReplayService } from "./policyV2Replay.js";
import { PolicyV2ConsoleService } from "./policyV2Console.js";
import {
  PolicyV2BounceService,
  PolicyV2EventService,
} from "./policyV2Bounces.js";
import type { PolicyV2EventsEndpoint } from "../routes/policy-v2-events.js";
import type { NotificationChannels } from "./policyV2Notifications.js";

/**
 * The source client for sourced claims. PARMANA_POLICY_V2_SOURCE_URL names the source adapter and
 * PARMANA_POLICY_V2_SOURCE_TOKEN is its bearer token. Without a URL no source is connected, and
 * every sourced claim refuses with SOURCE_UNAVAILABLE. A URL without a token stops the start-up.
 */
export function sourceClientFrom(
  env: NodeJS.ProcessEnv,
): policyV2.decision.SourceClient {
  const url = env.PARMANA_POLICY_V2_SOURCE_URL?.trim();
  if (url === undefined || url === "") {
    return async () => {
      throw new Error("No source integration is connected.");
    };
  }
  const token = env.PARMANA_POLICY_V2_SOURCE_TOKEN?.trim();
  if (token === undefined || token === "") {
    throw new Error(
      "PARMANA_POLICY_V2_SOURCE_TOKEN must be set when PARMANA_POLICY_V2_SOURCE_URL is set.",
    );
  }
  return createPolicyV2SourceClient({ url, token });
}

const CLOSE_REVIEWS_ATTEMPTS = 3;

/**
 * Closes every open review as expired, and closes the alert for each one, written with the versions
 * they were read at (as the sweeps do), so a reviewer's decision that lands in between is not
 * overwritten. Both snapshots are written together, so a review is never closed without its alert.
 */
export async function closeOpenReviewsIn(
  store: policyV2.persistence.PolicyV2Store,
  at: Date,
): Promise<number> {
  let lastError: unknown;
  for (let attempt = 0; attempt < CLOSE_REVIEWS_ATTEMPTS; attempt += 1) {
    try {
      const reviewState =
        await store.load<policyV2.review.ReviewSnapshot>("review");
      if (reviewState === undefined) return 0;
      const alertState =
        await store.load<policyV2.alerts.AlertSnapshot>("alerts");

      const queue = new policyV2.review.ReviewQueue(() => at);
      queue.load(reviewState.body);
      const closed = queue.expireOpen("the operator kill switch was tripped");
      if (closed.length === 0) return 0;

      // Closing an alert sends nothing, so the notifier is never called here.
      const board = new policyV2.alerts.AlertBoard(
        () => at,
        () => false,
      );
      if (alertState !== undefined) board.load(alertState.body);
      for (const result of closed) {
        const alert = board.findByRef(`review-${result.reviewId}`);
        if (alert !== undefined && alert.status === "open") {
          board.closeByProcess(
            alert.id,
            "The review was closed when the kill switch tripped.",
            "system",
          );
        }
      }

      await store.commitSnapshots({
        review: { body: queue.snapshot(), readVersion: reviewState.version },
        alerts: {
          body: board.snapshot(),
          readVersion: alertState?.version ?? 0,
        },
      });
      return closed.length;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export interface PolicyV2Runtime {
  readonly decisions: PolicyV2DecisionService;
  readonly register: PolicyV2RegisterService;
  readonly reviews: PolicyV2ReviewService;
  readonly sweeps: PolicyV2SweepService;
  /**
   * Closes every open review as expired, for the kill switch (ADR-0017). Returns the count closed.
   * Retries a write that loses a race with a reviewer, then gives up and throws.
   */
  readonly closeOpenReviews: (at: Date) => Promise<number>;
  readonly replay: PolicyV2ReplayService;
  readonly console: PolicyV2ConsoleService;
  /** Amazon SNS reports from SES. Off unless PARMANA_POLICY_V2_SNS_EVENTS is true. */
  readonly bounces?: PolicyV2BounceService;
  /** The neutral events endpoint. Off unless PARMANA_POLICY_V2_EVENTS_SECRET is set. */
  readonly events?: PolicyV2EventsEndpoint;
}

/**
 * Builds the policy version 2 runtime from the environment. Off unless
 * PARMANA_POLICY_V2_DECISIONS is "true". When it is on, PARMANA_POLICY_V2_CAPABILITIES names the
 * capabilities that accept decisions, and the database must be configured. The register's write
 * path is on whenever the runtime is on.
 */
export function createPolicyV2Runtime(
  env: NodeJS.ProcessEnv = process.env,
  /** The channels that send alerts. None by default: alerts are then shown on the console only. */
  channels: NotificationChannels = {},
): PolicyV2Runtime | undefined {
  const flag = env.PARMANA_POLICY_V2_DECISIONS;
  if (flag === undefined || flag.trim() === "" || flag === "false") {
    return undefined;
  }
  if (flag !== "true") {
    throw new Error(
      `PARMANA_POLICY_V2_DECISIONS must be "true" or "false", got "${flag}".`,
    );
  }

  const capabilities = (env.PARMANA_POLICY_V2_CAPABILITIES ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c !== "");
  if (capabilities.length === 0) {
    throw new Error(
      "PARMANA_POLICY_V2_CAPABILITIES must name at least one capability when policy version 2 decisions are on.",
    );
  }

  assertDatabaseUrlConfigured("PolicyV2");
  const pool = PostgresPoolFactory.create();
  const store = new policyV2.persistence.PolicyV2Store(pool);

  const deliveries = new policyV2.persistence.PolicyV2DeliveryStore(pool);
  const isSuppressed = (address: string) => deliveries.isSuppressed(address);

  const decisions = new PolicyV2DecisionService({
    isSuppressed,
    channels,
    store,
    enabledCapabilities: new Set(capabilities),
    sources: sourceClientFrom(env),
    nonces: new policyV2.persistence.PolicyV2NonceStore(pool),
  });

  const register = new PolicyV2RegisterService({ state: store });
  const reviews = new PolicyV2ReviewService({ store });

  const sweeps = new PolicyV2SweepService({ store, channels, isSuppressed });
  const closeOpenReviews = (at: Date) => closeOpenReviewsIn(store, at);

  const replay = new PolicyV2ReplayService({ store });
  const console = new PolicyV2ConsoleService({ store });
  const coreDeps = { deliveries, state: store, now: () => new Date() };
  const bounces =
    env.PARMANA_POLICY_V2_SNS_EVENTS === "true"
      ? new PolicyV2BounceService({
          ...coreDeps,
          fetchCertificate: fetchText,
          confirmSubscription: async (url) => {
            const response = await fetch(url);
            if (!response.ok)
              throw new Error(
                `The subscription could not be confirmed (${response.status}).`,
              );
          },
        })
      : undefined;
  const eventsSecret = env.PARMANA_POLICY_V2_EVENTS_SECRET?.trim();
  if (
    eventsSecret !== undefined &&
    eventsSecret !== "" &&
    eventsSecret.length < 32
  ) {
    throw new Error(
      "PARMANA_POLICY_V2_EVENTS_SECRET must be at least 32 characters.",
    );
  }
  const events =
    eventsSecret !== undefined && eventsSecret !== ""
      ? { service: new PolicyV2EventService(coreDeps), secret: eventsSecret }
      : undefined;

  return {
    decisions,
    register,
    reviews,
    sweeps,
    closeOpenReviews,
    replay,
    console,
    ...(bounces !== undefined ? { bounces } : {}),
    ...(events !== undefined ? { events } : {}),
  };
}

/**
 * Sets up the first Parmana owner from PARMANA_POLICY_V2_BOOTSTRAP_OWNER. It takes effect only
 * while the register has no owner, so setting it again later changes nothing. Returns true if
 * an owner was set up by this call.
 */
export async function bootstrapPolicyV2Owner(
  runtime: PolicyV2Runtime,
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  const owner = env.PARMANA_POLICY_V2_BOOTSTRAP_OWNER?.trim();
  if (owner === undefined || owner === "") return false;
  return runtime.register.bootstrapOwner(owner);
}

/**
 * The interval, in seconds, at which the sweeps run, from PARMANA_POLICY_V2_SWEEP_SECONDS. Unset
 * means the sweeps do not run on a timer. A value that is not a whole number from 1 to 86400 is
 * refused.
 */
export function policyV2SweepSecondsFrom(
  env: NodeJS.ProcessEnv = process.env,
): number | undefined {
  const raw = env.PARMANA_POLICY_V2_SWEEP_SECONDS;
  if (raw === undefined || raw.trim() === "") return undefined;
  if (!/^\d+$/.test(raw.trim()) || Number(raw) < 1 || Number(raw) > 86400) {
    throw new Error(
      `PARMANA_POLICY_V2_SWEEP_SECONDS must be a whole number from 1 to 86400, got "${raw}".`,
    );
  }
  return Number(raw);
}

/**
 * Runs the sweeps on an interval. A sweep that loses a race to another writer is skipped, and the
 * next run picks it up. Any other failure is passed to onError.
 */
export function startPolicyV2SweepTimer(
  sweeps: PolicyV2SweepService,
  seconds: number,
  onError: (error: unknown) => void,
): ReturnType<typeof setInterval> {
  return setInterval(() => {
    sweeps.run().catch((error: unknown) => {
      if (error instanceof policyV2.persistence.PersistenceConflictError)
        return;
      onError(error);
    });
  }, seconds * 1000);
}

/**
 * Starts the sweep timer for a runtime, if PARMANA_POLICY_V2_SWEEP_SECONDS is set. Returns the
 * timer so the caller can clear it on shutdown, or undefined if no timer was started.
 */
export function startPolicyV2Sweeps(
  runtime: PolicyV2Runtime | undefined,
  env: NodeJS.ProcessEnv = process.env,
  onError: (error: unknown) => void = (error) => {
    console.error("Policy version 2 sweep failed.", error);
  },
): ReturnType<typeof setInterval> | undefined {
  if (runtime === undefined) return undefined;
  const seconds = policyV2SweepSecondsFrom(env);
  if (seconds === undefined) return undefined;
  return startPolicyV2SweepTimer(runtime.sweeps, seconds, onError);
}

/** Fetches the text at an SNS address. */
async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(
      `The SNS certificate could not be fetched (${response.status}).`,
    );
  return response.text();
}
