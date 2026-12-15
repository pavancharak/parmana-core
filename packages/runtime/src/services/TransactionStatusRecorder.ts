import { randomUUID } from "node:crypto";

import {
  InvalidStatusTransitionError,
  type ApprovalNonceConsumption,
  type AppendTransactionStatusEvent,
  type TransactionStatus,
  type TransactionStatusEvent,
  type TransactionStatusEventRepository,
  type TransactionStatusStage,
} from "@parmana/shared";

/**
 * How long a declared transaction may wait for its release, counted from its
 * RECEIVED event. Past it, the declaration is EXPIRED and can no longer be
 * released. One day is the default. Changing it is a decision for the owner,
 * so it is a named constant and not configuration.
 */
export const DECLARATION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Records a business transaction's status as append-only events (decision D23,
 * design sections 3 and 5).
 *
 * `advance` reads the current status and asks the repository to append the
 * next one. The repository checks the expected status and the transition table
 * under the transaction's row lock, so a stale read cannot skip a step: a
 * concurrent writer makes the append fail with INVALID_STATUS_TRANSITION (409).
 */
export class TransactionStatusRecorder {
  constructor(
    private readonly events: TransactionStatusEventRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly newEventId: () => string = () => randomUUID(),
  ) {}

  async advance(
    businessTransactionId: string,
    to: TransactionStatus,
    stage: TransactionStatusStage,
    options: {
      reason?: string;
      recordRef?: string;
      consumeApprovalNonces?: readonly ApprovalNonceConsumption[];
    } = {},
  ): Promise<TransactionStatusEvent> {
    const current = await this.events.current(businessTransactionId);

    return this.events.append({
      eventId: this.newEventId(),
      businessTransactionId,
      from: current?.status ?? null,
      to,
      stage,
      occurredAt: this.now(),
      ...(options.reason !== undefined && { reason: options.reason }),
      ...(options.recordRef !== undefined && { recordRef: options.recordRef }),
      ...(options.consumeApprovalNonces !== undefined && {
        consumeApprovalNonces: options.consumeApprovalNonces,
      }),
    });
  }

  /**
   * The RECEIVED event the declare stage writes, built here so a declaration
   * store can write it together with the transaction (design section 3).
   */
  /**
   * Moves a declaration to EXPIRED if it is RECEIVED and older than
   * DECLARATION_MAX_AGE_MS. Returns true when the declaration is expired after
   * the call, whether this call expired it or it already was. Returns false
   * when it is not expired, including when it moved on while this ran.
   *
   * The append checks the expected status under the row lock, so this cannot
   * overwrite a release that has started. A release that wins the race makes
   * the append fail; the status is then read again and the release goes on,
   * and its own append refuses it if it is no longer RECEIVED.
   */
  async expireIfStale(businessTransactionId: string): Promise<boolean> {
    const outcome = await this.tryExpire(businessTransactionId);
    return outcome !== "not_expired";
  }

  /**
   * Expires up to `limit` stale declarations, oldest first. Returns how many
   * were expired by this call. Safe to run from several processes at once: a
   * declaration that another process expires first is not counted here.
   */
  async expireStale(limit: number): Promise<number> {
    const cutoff = new Date(this.now().getTime() - DECLARATION_MAX_AGE_MS);
    const ids = await this.events.declaredBefore(cutoff, limit);

    let expired = 0;
    for (const id of ids) {
      if ((await this.tryExpire(id)) === "expired") expired += 1;
    }

    return expired;
  }

  /**
   * One expiry attempt. "expired": this call moved it. "already_expired": it
   * was EXPIRED before, or another writer expired it first. "not_expired": it
   * is not a stale RECEIVED declaration, or it moved on while this ran.
   */
  private async tryExpire(
    businessTransactionId: string,
  ): Promise<"expired" | "already_expired" | "not_expired"> {
    const current = await this.events.current(businessTransactionId);

    if (current?.status === "EXPIRED") return "already_expired";
    if (current?.status !== "RECEIVED") return "not_expired";
    if (!this.isStale(current)) return "not_expired";

    try {
      await this.events.append({
        eventId: this.newEventId(),
        businessTransactionId,
        from: "RECEIVED",
        to: "EXPIRED",
        stage: "expire",
        occurredAt: this.now(),
        reason: `declaration not released within ${DECLARATION_MAX_AGE_MS} ms`,
      });
      return "expired";
    } catch (error) {
      if (!(error instanceof InvalidStatusTransitionError)) throw error;

      const after = await this.events.current(businessTransactionId);
      return after?.status === "EXPIRED" ? "already_expired" : "not_expired";
    }
  }

  private isStale(received: TransactionStatusEvent): boolean {
    return (
      this.now().getTime() - received.occurredAt.getTime() >
      DECLARATION_MAX_AGE_MS
    );
  }

  declarationEvent(
    businessTransactionId: string,
  ): AppendTransactionStatusEvent {
    return {
      eventId: this.newEventId(),
      businessTransactionId,
      from: null,
      to: "RECEIVED",
      stage: "declare",
      occurredAt: this.now(),
    };
  }

  current(
    businessTransactionId: string,
  ): Promise<TransactionStatusEvent | null> {
    return this.events.current(businessTransactionId);
  }

  history(
    businessTransactionId: string,
  ): Promise<readonly TransactionStatusEvent[]> {
    return this.events.history(businessTransactionId);
  }
}
