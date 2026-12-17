/**
 * Review for policy version 2 (design 4.6, 5.5 and 5.6).
 *
 * A decision that the policy sends to review opens a review item. The item is its
 * own record, and it refers back to the decision that opened it. Reviewers approve
 * or reject the exact value the source established; they cannot change it. A high-
 * value item needs two reviewers. An item that is not decided in its window expires
 * as REVIEW_EXPIRED, and is never approved by default. The final result is a separate
 * record that refers back to the item. The caller sees only a status and a reason code.
 *
 * Used by the runtime: the decision service opens items, the reviewer route decides them, and the sweeps expire them.
 */

import { createHash } from "node:crypto";

import { canonicalize } from "./sourceAnswer.js";

import { viewDigest, type ApprovalView } from "./approvals.js";

/** The longest review window (design 5.6, decision D11). */
export const MAX_REVIEW_WINDOW_BUSINESS_DAYS = 3;

export type ReviewStatus =
  "open" | "assigned" | "approved" | "refused" | "expired";

export interface ReviewGrant {
  readonly reviewerId: string;
  readonly capability: string;
  /** The largest amount this reviewer may decide. Undefined means no amount limit. */
  readonly maxAmount?: number;
  readonly revoked: boolean;
}

export interface ReviewerDecision {
  readonly reviewerId: string;
  readonly decision: "approve" | "reject";
  readonly at: string;
}

/** A decision's evidence record: its record id and its hash in the evidence chain. */
export interface DecisionRecordRef {
  readonly recordId: string;
  readonly hash: string;
}

export interface ReviewItem {
  readonly id: string;
  readonly capability: string;
  readonly target: string;
  readonly requester: string;
  /** The evidence record of the decision that opened the review, and that record's hash. */
  readonly decisionRecord: DecisionRecordRef;
  /** Reference to the decision that opened the review: its policy hash and matched rule. */
  readonly decisionRef: {
    readonly policyHash: string;
    readonly matchedRuleId: string;
  };
  readonly reason: string;
  readonly view: ApprovalView;
  readonly digest: string;
  /**
   * The identity of the held action (see reviewIdentity). While the item is open or assigned,
   * at most one such item may exist for an identity; the store enforces it. Undefined for items
   * opened before identities existed.
   */
  readonly identity?: string;
  readonly highValue: boolean;
  readonly amount?: number;
  readonly requiredApprovals: number;
  readonly openedAt: string;
  readonly dueAt: string;
  readonly status: ReviewStatus;
  readonly assignedTo: readonly string[];
  readonly decisions: readonly ReviewerDecision[];
}

/** The final record of a review. It is separate from the item and refers back to it. */
export interface ReviewResult {
  readonly reviewId: string;
  readonly outcome: "APPROVED" | "REFUSED" | "EXPIRED";
  readonly decidedBy: readonly string[];
  readonly digest: string;
  readonly at: string;
  /** The decision this outcome finishes: its evidence record id and hash. */
  readonly decisionRecord: DecisionRecordRef;
  /** SHA-256 of the outcome's canonical form, including the decision reference. */
  readonly outcomeHash: string;
}

function outcomeDigest(result: Omit<ReviewResult, "outcomeHash">): string {
  return createHash("sha256")
    .update(
      canonicalize({
        reviewId: result.reviewId,
        outcome: result.outcome,
        decidedBy: result.decidedBy,
        digest: result.digest,
        at: result.at,
        decisionRecord: result.decisionRecord,
      }),
    )
    .digest("hex");
}

/** True only if the outcome's hash matches its contents, including the decision it refers to. */
export function verifyReviewResult(result: ReviewResult): boolean {
  const { outcomeHash, ...rest } = result;
  return outcomeDigest(rest) === outcomeHash;
}

export interface ReviewEvent {
  readonly at: string;
  readonly by: string;
  readonly event: string;
  readonly detail: string;
}

/** What the caller may see about a review: a status and a reason code, never the reviewers. */
export interface CallerView {
  readonly status: "pending" | "approved" | "refused" | "expired";
  readonly reasonCode:
    "UNDER_REVIEW" | "REVIEW_APPROVED" | "REVIEW_REFUSED" | "REVIEW_EXPIRED";
}

export interface OpenInput {
  readonly capability: string;
  readonly target: string;
  readonly requester: string;
  readonly decisionRecord: DecisionRecordRef;
  readonly decisionRef: {
    readonly policyHash: string;
    readonly matchedRuleId: string;
  };
  readonly reason: string;
  readonly view: ApprovalView;
  readonly highValue: boolean;
  readonly amount?: number;
  readonly windowBusinessDays: number;
  readonly identity?: string;
}

/**
 * The identity of a held action: the capability, the target, the values the decision used, and
 * the policy version and rule that routed it to review. The same request under the same policy
 * has the same identity. The same values under a different policy, or a different rule, do not,
 * so a policy change can never reuse an item whose reason was a different policy.
 */
export function reviewIdentity(input: {
  readonly capability: string;
  readonly target: string;
  readonly values: unknown;
  readonly policyHash: string;
  readonly matchedRuleId: string;
}): string {
  return createHash("sha256").update(canonicalize(input)).digest("hex");
}

/** Adds business days (Monday to Friday). Public holidays are not modelled, and are listed in the design as open. */
export function addBusinessDays(from: Date, days: number): Date {
  const result = new Date(from.getTime());
  let remaining = days;
  while (remaining > 0) {
    result.setUTCDate(result.getUTCDate() + 1);
    const day = result.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return result;
}

/** The review queue's contents as plain data. */
export interface ReviewSnapshot {
  readonly items: readonly ReviewItem[];
  readonly results: readonly ReviewResult[];
  readonly grants: readonly ReviewGrant[];
  readonly events: readonly ReviewEvent[];
  readonly alerted: readonly string[];
  readonly counter: number;
}

export class ReviewQueue {
  private readonly items = new Map<string, ReviewItem>();
  private readonly results = new Map<string, ReviewResult>();
  private readonly grants = new Map<string, ReviewGrant>();
  private readonly events: ReviewEvent[] = [];
  private readonly alerted = new Set<string>();
  private counter = 0;

  constructor(private readonly now: () => Date = () => new Date()) {}

  // ---- Grants --------------------------------------------------------------

  /** Grants a reviewer the right to decide items for a capability, up to an amount. Granted by the Parmana owner. */
  grant(by: string, grant: Omit<ReviewGrant, "revoked">): void {
    this.grants.set(`${grant.capability}/${grant.reviewerId}`, {
      ...grant,
      revoked: false,
    });
    this.record(
      by,
      "grant.added",
      `${grant.reviewerId} for ${grant.capability}`,
    );
  }

  revokeGrant(by: string, reviewerId: string, capability: string): void {
    const key = `${capability}/${reviewerId}`;
    const existing = this.grants.get(key);
    if (existing !== undefined)
      this.grants.set(key, { ...existing, revoked: true });
    this.record(by, "grant.revoked", `${reviewerId} for ${capability}`);
  }

  /** Replaces the grants with the register's. The register is the source of truth for reviewer grants. */
  replaceGrants(grants: readonly Omit<ReviewGrant, "revoked">[]): void {
    this.grants.clear();
    for (const grant of grants) {
      this.grants.set(`${grant.capability}/${grant.reviewerId}`, {
        ...grant,
        revoked: false,
      });
    }
  }

  // ---- Items ---------------------------------------------------------------

  /** Opens a review item for a decision the policy sent to review. */
  open(input: OpenInput): ReviewItem {
    if (
      !(input.windowBusinessDays > 0) ||
      input.windowBusinessDays > MAX_REVIEW_WINDOW_BUSINESS_DAYS
    ) {
      throw new Error(
        `The review window must be between 1 and ${MAX_REVIEW_WINDOW_BUSINESS_DAYS} business days.`,
      );
    }
    const openedAt = this.now();
    this.counter += 1;
    const id = `review-${this.counter}`;
    const item: ReviewItem = {
      id,
      capability: input.capability,
      target: input.target,
      requester: input.requester,
      decisionRef: input.decisionRef,
      reason: input.reason,
      view: input.view,
      digest: viewDigest(input.view),
      ...(input.identity !== undefined && { identity: input.identity }),
      highValue: input.highValue,
      ...(input.amount !== undefined && { amount: input.amount }),
      decisionRecord: input.decisionRecord,
      requiredApprovals: input.highValue ? 2 : 1,
      openedAt: openedAt.toISOString(),
      dueAt: addBusinessDays(openedAt, input.windowBusinessDays).toISOString(),
      status: "open",
      assignedTo: [],
      decisions: [],
    };
    this.items.set(id, item);
    this.record(
      input.requester,
      "review.opened",
      `${id} for ${input.capability} ${input.target}`,
    );
    return item;
  }

  /** A reviewer decides. Approve or reject only; there is no way to change the value. */
  decide(
    id: string,
    reviewerId: string,
    decision: "approve" | "reject",
  ): ReviewItem | ReviewResult {
    if (decision !== "approve" && decision !== "reject") {
      throw new Error(
        "A reviewer may only approve or reject. The value cannot be changed.",
      );
    }
    const item = this.requireOpen(id);
    this.requireEligible(item, reviewerId);
    if (item.decisions.some((d) => d.reviewerId === reviewerId)) {
      throw new Error(`${reviewerId} has already decided this item.`);
    }
    const at = this.now().toISOString();
    const decisions = [...item.decisions, { reviewerId, decision, at }];
    const assignedTo = item.assignedTo.includes(reviewerId)
      ? item.assignedTo
      : [...item.assignedTo, reviewerId];
    this.record(reviewerId, "review.decided", `${id}: ${decision}`);

    if (decision === "reject") {
      return this.finish(item, "REFUSED", decisions, assignedTo, at);
    }
    const approvals = decisions.filter((d) => d.decision === "approve").length;
    if (approvals >= item.requiredApprovals) {
      return this.finish(item, "APPROVED", decisions, assignedTo, at);
    }
    const updated: ReviewItem = {
      ...item,
      decisions,
      assignedTo,
      status: "assigned",
    };
    this.items.set(id, updated);
    return updated;
  }

  /** A reviewer hands the item to a backup holding a grant for the same capability. */
  handover(id: string, fromReviewer: string, toReviewer: string): ReviewItem {
    const item = this.requireOpen(id);
    if (!item.assignedTo.includes(fromReviewer))
      throw new Error(`${fromReviewer} is not assigned to this item.`);
    this.requireEligible(item, toReviewer);
    const updated: ReviewItem = {
      ...item,
      assignedTo: item.assignedTo.map((r) =>
        r === fromReviewer ? toReviewer : r,
      ),
    };
    this.items.set(id, updated);
    this.record(fromReviewer, "review.handed-over", `${id} to ${toReviewer}`);
    return updated;
  }

  /**
   * Alerts due at this time. The half-window reminder fires once per item, and the
   * expiry closes any item past its window as REVIEW_EXPIRED. Nothing is approved by default.
   */
  sweep(): { reminders: string[]; expired: ReviewResult[] } {
    const nowMs = this.now().getTime();
    const reminders: string[] = [];
    const expired: ReviewResult[] = [];
    for (const item of [...this.items.values()]) {
      if (
        item.status === "approved" ||
        item.status === "refused" ||
        item.status === "expired"
      )
        continue;
      const opened = Date.parse(item.openedAt);
      const due = Date.parse(item.dueAt);
      if (nowMs >= due) {
        expired.push(
          this.finish(
            item,
            "EXPIRED",
            item.decisions,
            item.assignedTo,
            this.now().toISOString(),
          ),
        );
      } else if (
        nowMs >= opened + (due - opened) / 2 &&
        !this.alerted.has(item.id)
      ) {
        this.alerted.add(item.id);
        reminders.push(item.id);
        this.record(
          "system",
          "review.reminder",
          `${item.id} past half its window`,
        );
      }
    }
    return { reminders, expired };
  }

  /**
   * Closes every item that is not yet final, as expired, with no approval. Used when the operator
   * kill switch trips (ADR-0017): an open review must not be decided after a reset, because the stop
   * has to reach pending work as well as new work. Returns one result for each item closed.
   */
  expireOpen(reason: string): ReviewResult[] {
    const closed: ReviewResult[] = [];
    for (const item of [...this.items.values()]) {
      if (
        item.status === "approved" ||
        item.status === "refused" ||
        item.status === "expired"
      )
        continue;
      closed.push(
        this.finish(
          item,
          "EXPIRED",
          item.decisions,
          item.assignedTo,
          this.now().toISOString(),
        ),
      );
      this.record(
        "system",
        "review.closed_by_kill_switch",
        `${item.id}: ${reason}`,
      );
    }
    return closed;
  }

  // ---- Reading -------------------------------------------------------------

  get(id: string): ReviewItem | undefined {
    return this.items.get(id);
  }

  result(id: string): ReviewResult | undefined {
    return this.results.get(id);
  }

  /** What the caller may see: a status and a reason code. Never the reviewers or the item. */
  callerView(id: string): CallerView | undefined {
    const item = this.items.get(id);
    if (item === undefined) return undefined;
    switch (item.status) {
      case "approved":
        return { status: "approved", reasonCode: "REVIEW_APPROVED" };
      case "refused":
        return { status: "refused", reasonCode: "REVIEW_REFUSED" };
      case "expired":
        return { status: "expired", reasonCode: "REVIEW_EXPIRED" };
      default:
        return { status: "pending", reasonCode: "UNDER_REVIEW" };
    }
  }

  /** The queue's contents as plain data, for storage. */
  snapshot(): ReviewSnapshot {
    return {
      items: [...this.items.values()],
      results: [...this.results.values()],
      grants: [...this.grants.values()],
      events: [...this.events],
      alerted: [...this.alerted],
      counter: this.counter,
    };
  }

  /** Replaces the queue's contents with a snapshot taken earlier. */
  load(snapshot: ReviewSnapshot): void {
    // A stored snapshot must hold every part. A partial one fails here, with the missing part
    // named, instead of as a TypeError while the queue is read.
    for (const part of [
      "items",
      "results",
      "grants",
      "events",
      "alerted",
    ] as const) {
      if (!Array.isArray(snapshot[part])) {
        throw new Error(
          `The stored review state is malformed: '${part}' must be a list. Restore it from a complete snapshot before serving decisions.`,
        );
      }
    }
    if (typeof snapshot.counter !== "number") {
      throw new Error(
        "The stored review state is malformed: 'counter' must be a number.",
      );
    }
    this.items.clear();
    this.results.clear();
    this.grants.clear();
    this.events.length = 0;
    this.alerted.clear();
    for (const item of snapshot.items) this.items.set(item.id, item);
    for (const result of snapshot.results)
      this.results.set(result.reviewId, result);
    for (const grant of snapshot.grants)
      this.grants.set(`${grant.capability}/${grant.reviewerId}`, grant);
    this.events.push(...snapshot.events);
    for (const id of snapshot.alerted) this.alerted.add(id);
    this.counter = snapshot.counter;
  }

  /** Every item, open or closed, oldest first. */
  listItems(): readonly ReviewItem[] {
    return [...this.items.values()];
  }

  /** Whether a reviewer may decide this item now: an active grant that covers it, and not the requester. */
  canReview(id: string, reviewerId: string): boolean {
    const item = this.items.get(id);
    if (item === undefined) return false;
    try {
      this.requireEligible(item, reviewerId);
      return true;
    } catch {
      return false;
    }
  }

  auditLog(): readonly ReviewEvent[] {
    return [...this.events];
  }

  // ---- Internals -----------------------------------------------------------

  private requireOpen(id: string): ReviewItem {
    const item = this.items.get(id);
    if (item === undefined) throw new Error(`Review "${id}" does not exist.`);
    if (
      item.status === "approved" ||
      item.status === "refused" ||
      item.status === "expired"
    ) {
      throw new Error(`Review "${id}" is already ${item.status}.`);
    }
    if (this.now().getTime() >= Date.parse(item.dueAt))
      throw new Error(`Review "${id}" has passed its window.`);
    return item;
  }

  /** A reviewer must hold an active grant for the capability, cover the amount, and not be the requester. */
  private requireEligible(item: ReviewItem, reviewerId: string): void {
    if (reviewerId === item.requester)
      throw new Error("The requester cannot review their own request.");
    const grant = this.grants.get(`${item.capability}/${reviewerId}`);
    if (grant === undefined || grant.revoked)
      throw new Error(
        `${reviewerId} holds no active grant for ${item.capability}.`,
      );
    if (
      item.amount !== undefined &&
      grant.maxAmount !== undefined &&
      item.amount > grant.maxAmount
    ) {
      throw new Error(
        `${reviewerId}'s grant does not cover an amount of ${item.amount}.`,
      );
    }
  }

  private finish(
    item: ReviewItem,
    outcome: "APPROVED" | "REFUSED" | "EXPIRED",
    decisions: readonly ReviewerDecision[],
    assignedTo: readonly string[],
    at: string,
  ): ReviewResult {
    const status: ReviewStatus =
      outcome === "APPROVED"
        ? "approved"
        : outcome === "REFUSED"
          ? "refused"
          : "expired";
    this.items.set(item.id, { ...item, status, decisions, assignedTo });
    const unsigned = {
      reviewId: item.id,
      outcome,
      decidedBy: decisions.map((d) => d.reviewerId),
      digest: item.digest,
      at,
      decisionRecord: item.decisionRecord,
    };
    const result: ReviewResult = {
      ...unsigned,
      outcomeHash: outcomeDigest(unsigned),
    };
    this.results.set(item.id, result);
    this.record("system", "review.closed", `${item.id}: ${outcome}`);
    return result;
  }

  private record(by: string, event: string, detail: string): void {
    this.events.push({ at: this.now().toISOString(), by, event, detail });
  }
}
