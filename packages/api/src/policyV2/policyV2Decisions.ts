/**
 * Runtime decisions under policy version 2, first slice.
 *
 * A decision is run and recorded: the outcome, the signed inputs and the snapshot of keys and
 * thresholds go into the hash-chained evidence log. A decision that needs review opens a review
 * item and an alert. Nothing is released. The caller receives the outcome and a record id, and
 * the response states released: false. No executor is called from here.
 *
 * Not yet built, and so refused or left out:
 *   - source integrations, so sourced values refuse with SOURCE_UNAVAILABLE;
 *   - approver key registration, so approvals refuse;
 */

import { createHash } from "node:crypto";

import { policyV2 } from "@parmana/policy";

import {
  dispatchNotifications,
  NotificationOutbox,
  recordDeliveryFailures,
  type NotificationChannels,
} from "./policyV2Notifications.js";

export type PolicyV2Component = policyV2.persistence.Component;

/** The part of the store the service uses. The Postgres store satisfies it; tests use an in-memory one. */
export interface PolicyV2StateStore {
  load<T>(
    component: PolicyV2Component,
  ): Promise<{ readonly body: T; readonly version: number } | undefined>;
  save(
    component: PolicyV2Component,
    body: unknown,
    readVersion: number,
  ): Promise<number>;
  commitDecision(commit: policyV2.persistence.DecisionCommit): Promise<void>;
  commitSnapshots(commit: policyV2.persistence.SnapshotCommit): Promise<void>;
  readEvidence(): Promise<policyV2.evidence.EvidenceRecord[]>;
  findDecision(
    caller: string,
    key: string,
    now: Date,
  ): Promise<policyV2.persistence.IdempotencyEntry | undefined>;
  /** Runs one decision with no other decision for the same capability running. */
  withCapabilityLock<T>(
    capability: string,
    decide: () => Promise<T>,
  ): Promise<T>;
}

export class PolicyV2NotEnabledError extends Error {
  constructor(capability: string) {
    super(`Policy version 2 is not enabled for "${capability}".`);
    this.name = "PolicyV2NotEnabledError";
  }
}

/** The idempotency key was already used for a different request. Nothing is decided. */
export class IdempotencyKeyReusedError extends Error {
  constructor() {
    super(
      "This Idempotency-Key was already used for a different request. Use a new key.",
    );
    this.name = "IdempotencyKeyReusedError";
  }
}

/** The hash a key is bound to: the canonical form of the request, whatever order its fields came in. */
export function requestHashOf(
  request: policyV2.decision.DecisionRequest,
): string {
  return createHash("sha256")
    .update(policyV2.sourceAnswer.canonicalize(request))
    .digest("hex");
}

export interface PolicyV2DecisionServiceOptions {
  readonly store: PolicyV2StateStore;
  /** Capabilities that accept decisions. Any other capability is refused before anything is read. */
  readonly enabledCapabilities: ReadonlySet<string>;
  /** Approved policy versions by capability. */
  readonly sources: policyV2.decision.SourceClient;
  /**
   * Checks and records used nonces. A decision checks them read-only and records the ones it used
   * only when it commits. Durable in production; in memory when none is given.
   */
  readonly nonces?: policyV2.sourceAnswer.NonceStore &
    policyV2.sourceAnswer.NonceLedger;
  /** The channels that send alerts. A channel that is not configured is skipped. */
  readonly channels?: NotificationChannels;
  readonly isSuppressed?: (address: string) => Promise<boolean>;
  readonly now?: () => Date;
}

export interface PolicyV2DecisionResponse {
  readonly outcome: policyV2.decision.Outcome;
  readonly reason: string;
  readonly tier?: string;
  readonly refusal?: policyV2.decision.Refusal;
  readonly recordId: string;
  /** Always false in this slice. Nothing is released from here. */
  readonly released: false;
  /** Set when the decision is waiting for review. The caller can read its status by this id. */
  readonly reviewId?: string;
}

/** Reviews are assigned to the reviewers' queue, not to one person, until assignment is built. */
const REVIEW_ASSIGNEE = "reviewers";

/**
 * How many times a decision is tried when another writer saved first. Each try reads the stored
 * state again. Nothing is written before the commit, and nonces are recorded only by the commit,
 * so a try that is refused leaves no trace and the approval it checked is still usable.
 */
const MAX_DECISION_ATTEMPTS = 3;

interface DecisionProgress {
  /** Set once the decision's commit has succeeded. A conflict after that is not retried. */
  committed: boolean;
}

export class PolicyV2DecisionService {
  private readonly clock: () => Date;
  private readonly nonces: policyV2.sourceAnswer.NonceStore &
    policyV2.sourceAnswer.NonceLedger;

  constructor(private readonly options: PolicyV2DecisionServiceOptions) {
    this.clock = options.now ?? (() => new Date());
    this.nonces =
      options.nonces ?? new policyV2.sourceAnswer.MemoryNonceStore(this.clock);
  }

  /**
   * Decides one request. Decisions for the same capability run one at a time, here and in every
   * process, so two identical requests are decided in order: the second sees the first's review item
   * and spent approvals. A try still refused because another writer saved first (a review, a sweep)
   * is decided again, from the state now stored, up to MAX_DECISION_ATTEMPTS. A conflict after the
   * commit is never retried: the decision has been recorded, and running it again would record it
   * twice.
   */
  async decide(
    request: policyV2.decision.DecisionRequest,
    caller: string,
    idempotencyKey?: string,
  ): Promise<PolicyV2DecisionResponse> {
    if (!this.options.enabledCapabilities.has(request.capability)) {
      throw new PolicyV2NotEnabledError(request.capability);
    }
    return this.options.store.withCapabilityLock(request.capability, () =>
      this.decideWithRetry(request, caller, idempotencyKey),
    );
  }

  private async decideWithRetry(
    request: policyV2.decision.DecisionRequest,
    caller: string,
    idempotencyKey: string | undefined,
  ): Promise<PolicyV2DecisionResponse> {
    for (let attempt = 1; ; attempt += 1) {
      const progress: DecisionProgress = { committed: false };
      try {
        return await this.decideOnce(request, caller, progress, idempotencyKey);
      } catch (error) {
        const retry =
          error instanceof policyV2.persistence.PersistenceConflictError &&
          !progress.committed &&
          attempt < MAX_DECISION_ATTEMPTS;
        if (!retry) throw error;
      }
    }
  }

  private async decideOnce(
    request: policyV2.decision.DecisionRequest,
    caller: string,
    progress: DecisionProgress,
    idempotencyKey: string | undefined,
  ): Promise<PolicyV2DecisionResponse> {
    if (!this.options.enabledCapabilities.has(request.capability)) {
      throw new PolicyV2NotEnabledError(request.capability);
    }
    const now = this.clock();
    const store = this.options.store;

    // A key already used is answered from the stored response: nothing is decided, recorded or
    // spent again. The same key with a different request is refused, not answered.
    const requestHash = requestHashOf(request);
    if (idempotencyKey !== undefined) {
      const prior = await store.findDecision(caller, idempotencyKey, now);
      if (prior !== undefined) {
        if (prior.requestHash !== requestHash)
          throw new IdempotencyKeyReusedError();
        return prior.response as PolicyV2DecisionResponse;
      }
    }

    const registerState =
      await store.load<policyV2.register.RegisterSnapshot>("register");
    const reviewState =
      await store.load<policyV2.review.ReviewSnapshot>("review");
    const alertState =
      await store.load<policyV2.alerts.AlertSnapshot>("alerts");

    const register = new policyV2.register.PolicyRegister(this.clock);
    if (registerState !== undefined) register.load(registerState.body);
    const queue = new policyV2.review.ReviewQueue(this.clock);
    if (reviewState !== undefined) queue.load(reviewState.body);
    queue.replaceGrants(
      register.activeReviewGrants().map((grant) => ({
        reviewerId: grant.reviewerId,
        capability: grant.capability,
        ...(grant.maxAmount !== undefined
          ? { maxAmount: grant.maxAmount }
          : {}),
      })),
    );
    const outbox = new NotificationOutbox();
    const board = new policyV2.alerts.AlertBoard(
      this.clock,
      outbox.notify,
      () => true,
    );
    if (alertState !== undefined) board.load(alertState.body);

    const log = new policyV2.evidence.EvidenceLog();
    log.load(await store.readEvidence());

    const approvers = approverKeysFrom(register);
    // Nonces are checked here and recorded only with the commit below, so a decision that is
    // refused before it commits leaves its approvals and source answers unspent.
    const nonces = new policyV2.sourceAnswer.DeferredNonceStore(this.nonces);
    const decision = await policyV2.decision.decide(request, {
      policies: approvedPolicyFrom(register),
      approvedButNotLive: (capability: string) =>
        register.approvedButNotLive(capability),
      register,
      sources: this.options.sources,
      nonces,
      approvals: policyV2.approvals.approvalChecker({
        approvers,
        nonces,
      }),
      now: this.clock,
    });

    const policy = approvedPolicyFrom(register)(request.capability)?.policy as
      { thresholds?: Record<string, unknown> } | undefined;
    const snapshot = policyV2.evidence.snapshotFor(
      policy,
      request.capability,
      decision.inputs,
      register,
      approvers,
    );
    // The evidence append is the commit point: it refuses unless it links to the last stored record.
    const record = policyV2.evidence.recordDecision(
      log,
      request,
      decision,
      snapshot,
      now,
    );

    let reviewId: string | undefined;
    let reviewed = false;
    if (decision.outcome === "REVIEW") {
      const view = {
        capability: request.capability,
        target: request.target,
        values: decision.values,
      } as unknown as policyV2.approvals.ApprovalView;

      // The same held action is already waiting for review: return that item rather than opening a
      // second one. The identity covers the values, the policy version and the rule, so a policy
      // change never reuses an item. Only an item still open or assigned counts. The store also
      // refuses a second open item for the same identity, so two concurrent requests cannot both
      // open one; the loser gets a conflict and, on retry, finds the item here.
      const identity = policyV2.review.reviewIdentity({
        capability: request.capability,
        target: request.target,
        values: decision.values,
        policyHash: decision.policy.hash,
        matchedRuleId: decision.matchedRuleId ?? "",
      });
      const existing = queue
        .listItems()
        .find(
          (item) =>
            (item.status === "open" || item.status === "assigned") &&
            item.identity === identity,
        );

      if (existing !== undefined) {
        reviewId = existing.id;
      } else {
        // highValue is set true until the risk function is wired. That only requires more reviewers, so it fails safe.
        const item = queue.open({
          capability: request.capability,
          decisionRecord: { recordId: record.recordId, hash: record.hash },
          target: request.target,
          requester: caller,
          decisionRef: {
            policyHash: decision.policy.hash,
            matchedRuleId: decision.matchedRuleId ?? "",
          },
          reason: decision.reason,
          view,
          highValue: true,
          windowBusinessDays: policyV2.review.MAX_REVIEW_WINDOW_BUSINESS_DAYS,
          identity,
        });
        board.raise({
          ref: `review-${item.id}`,
          kind: "review",
          class: "immediate",
          assignee: REVIEW_ASSIGNEE,
          openedAt: now.toISOString(),
          deadline: policyV2.review
            .addBusinessDays(
              now,
              policyV2.review.MAX_REVIEW_WINDOW_BUSINESS_DAYS,
            )
            .toISOString(),
          explanation: `A decision on ${request.capability} for ${request.target} is waiting for review.`,
          consequence:
            "The decision is not released until it is reviewed. If the window passes, it expires.",
          steps: ["Review the decision, then approve or reject it."],
          helpRef: "reviewers",
        });
        reviewId = item.id;
        reviewed = true;
      }
    }

    const response: PolicyV2DecisionResponse = {
      outcome: decision.outcome,
      reason: decision.reason,
      ...(decision.tier !== undefined ? { tier: decision.tier } : {}),
      ...(decision.refusal !== undefined ? { refusal: decision.refusal } : {}),
      recordId: record.recordId,
      released: false,
      ...(reviewId !== undefined ? { reviewId } : {}),
    };

    await store.commitDecision({
      record,
      ...(reviewed
        ? {
            review: {
              body: queue.snapshot(),
              readVersion: reviewState?.version ?? 0,
            },
            alerts: {
              body: board.snapshot(),
              readVersion: alertState?.version ?? 0,
            },
          }
        : {}),
      nonces: nonces.used(),
      ...(idempotencyKey !== undefined
        ? {
            idempotency: {
              caller,
              key: idempotencyKey,
              requestHash,
              response,
              storedAt: now,
              expiresAt: new Date(
                now.getTime() + policyV2.persistence.IDEMPOTENCY_RETENTION_MS,
              ),
            },
          }
        : {}),
    });
    progress.committed = true;

    const delivery = await dispatchNotifications(outbox.take(), {
      register,
      channels: this.options.channels ?? {},
      ...(this.options.isSuppressed !== undefined
        ? { isSuppressed: this.options.isSuppressed }
        : {}),
    });
    await recordDeliveryFailures(store, delivery.failures, now);

    return response;
  }
}

/** The approver keys the register holds, as the approval checker reads them. Only active keys count; revoked keys stay so they can be refused by name. */
export function approverKeysFrom(
  register: policyV2.register.PolicyRegister,
): policyV2.approvals.ApproverKeys {
  const keys = new policyV2.approvals.ApproverKeys();
  for (const key of register.listApproverKeys()) {
    if (key.status === "pending") continue;
    keys.register(key.approverId, key.keyId, key.publicKeyPem);
    if (key.status === "revoked") keys.revoke(key.approverId, key.keyId);
  }
  return keys;
}

/**
 * The policy a decision may use for each capability: the approved version, once the action has
 * passed the go-live gate. Read from the register at each decision, so an approval counts at once.
 */
export function approvedPolicyFrom(
  register: policyV2.register.PolicyRegister,
): (capability: string) => policyV2.decision.ApprovedPolicy | undefined {
  return (capability) => {
    const active = register.activePolicy(capability);
    return active === undefined ? undefined : { policy: active.policy };
  };
}
