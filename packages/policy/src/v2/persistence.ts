/**
 * Persistence for policy version 2 (migrations 20261118120000, 20261118130000 and 20261118140000).
 *
 * The register, the review queue and the alert board are saved as snapshots, each with a
 * version. A save names the version it read; if another writer has saved since, the save is
 * refused, so no change is overwritten silently.
 *
 * A register change is saved with its audit events in one transaction: the snapshot and the
 * audit rows are written together or not at all. Audit rows are append only.
 *
 * Evidence is appended, never updated. Each append runs under a database lock and is refused
 * unless it links to the record before it.
 */

import type { Pool, PoolClient } from "pg";

import type { EvidenceRecord } from "./evidence.js";
import type { NonceStore, UsedNonce } from "./sourceAnswer.js";

export type Component = "register" | "review" | "alerts";

export class PersistenceConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersistenceConflictError";
  }
}

export interface Saved<T> {
  readonly body: T;
  readonly version: number;
}

/** An audit event to append with a snapshot. */
export interface AuditRow {
  readonly component: Component;
  readonly at: string;
  readonly by: string;
  readonly event: string;
  readonly detail: string;
}

/** An audit row as stored, with its sequence number. */
export interface StoredAuditRow extends AuditRow {
  readonly seq: number;
}

/** A fixed lock key for the evidence log, so only one append runs at a time. */
const EVIDENCE_LOCK = 0x70_6f_6c_79; // "poly"

/** Writes a snapshot on the given connection, checking the version it read. */
async function writeSnapshot(
  client: PoolClient,
  component: Component,
  body: unknown,
  readVersion: number,
): Promise<number> {
  const json = JSON.stringify(body);
  let version: number;
  if (readVersion === 0) {
    const inserted = await client.query<{ version: number }>(
      `INSERT INTO policy_v2_state (component, body, version) VALUES ($1, $2, 1)
       ON CONFLICT (component) DO NOTHING RETURNING version`,
      [component, json],
    );
    if (inserted.rowCount === 0) {
      throw new PersistenceConflictError(
        `${component} was saved by another writer. Read it again and retry.`,
      );
    }
    version = 1;
  } else {
    const updated = await client.query<{ version: number }>(
      `UPDATE policy_v2_state SET body = $2, version = version + 1, updated_at = now()
       WHERE component = $1 AND version = $3 RETURNING version`,
      [component, json, readVersion],
    );
    if (updated.rowCount === 0) {
      throw new PersistenceConflictError(
        `${component} changed since it was read (version ${readVersion}). Read it again and retry.`,
      );
    }
    version = updated.rows[0]!.version;
  }
  if (component === "review") await syncReviewClaims(client, body);
  return version;
}

/**
 * Keeps policy_v2_review_claims equal to the open review items in the snapshot just written: a
 * claim for each open or assigned item that has an identity, and none for any other item. It runs
 * in the same transaction as the snapshot, so every writer of the review queue is covered.
 *
 * The unique index on the identity is the guarantee: two open items for one held action cannot
 * both be written. The writer that loses gets a PersistenceConflictError, not a second item.
 */
async function syncReviewClaims(
  client: PoolClient,
  body: unknown,
): Promise<void> {
  const items =
    (body as { items?: readonly ReviewClaimItem[] } | undefined)?.items ?? [];
  const open = items.filter(
    (item) =>
      (item.status === "open" || item.status === "assigned") &&
      item.identity !== undefined,
  );
  const ids = open.map((item) => item.id);
  const identities = open.map((item) => item.identity!);
  try {
    await client.query(
      "DELETE FROM policy_v2_review_claims WHERE NOT (item_id = ANY($1::text[]))",
      [ids],
    );
    if (ids.length > 0) {
      await client.query(
        `INSERT INTO policy_v2_review_claims (item_id, identity)
         SELECT * FROM unnest($1::text[], $2::text[])
         ON CONFLICT (item_id) DO NOTHING`,
        [ids, identities],
      );
    }
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new PersistenceConflictError(
        "An open review already exists for this held action. Read the review queue, and use that item.",
      );
    }
    throw error;
  }
}

interface ReviewClaimItem {
  readonly id: string;
  readonly status: string;
  readonly identity?: string;
}

/**
 * Appends an evidence record on the given connection, inside the caller's transaction. Takes the
 * evidence lock, so two appends cannot both link to the same record.
 */
async function insertEvidence(
  client: PoolClient,
  record: EvidenceRecord,
): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock($1)", [EVIDENCE_LOCK]);
  const last = await client.query<{ hash: string }>(
    "SELECT hash FROM policy_v2_evidence ORDER BY seq DESC LIMIT 1",
  );
  const lastHash = last.rows[0]?.hash ?? "genesis";
  if (record.prevHash !== lastHash) {
    throw new PersistenceConflictError(
      `The record does not link to the last stored record (${lastHash}).`,
    );
  }
  await client.query(
    `INSERT INTO policy_v2_evidence (record_id, policy_hash, prev_hash, hash, body, decided_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      record.recordId,
      record.policyHash,
      record.prevHash,
      record.hash,
      JSON.stringify(record),
      record.decidedAt,
    ],
  );
}

/** Snapshots written together, each at the version read. */
export interface SnapshotCommit {
  readonly review?: { readonly body: unknown; readonly readVersion: number };
  readonly alerts?: { readonly body: unknown; readonly readVersion: number };
}

/**
 * One decision's writes: its evidence record, the snapshots it changed (each at the version read),
 * and the approval and source-answer nonces it used. The nonces are recorded only with the commit,
 * so a decision that does not commit uses none of them.
 */
export interface DecisionCommit {
  readonly record: EvidenceRecord;
  readonly review?: { readonly body: unknown; readonly readVersion: number };
  readonly alerts?: { readonly body: unknown; readonly readVersion: number };
  readonly nonces?: readonly UsedNonce[];
  /** The caller's idempotency key for this decision, with the response a retry will get back. */
  readonly idempotency?: IdempotencyEntry;
}

/**
 * How long an idempotency key holds its stored response. A retry inside this window gets the same
 * response. After it, the key is free: the same key is a new decision. Retries are expected within
 * minutes, so a day is a generous window that keeps the table small.
 */
export const IDEMPOTENCY_RETENTION_MS = 24 * 60 * 60 * 1000;

/** A decision stored under a caller's idempotency key. */
export interface IdempotencyEntry {
  readonly caller: string;
  readonly key: string;
  readonly requestHash: string;
  readonly response: unknown;
  /** When the entry was stored, and when it stops holding its key. */
  readonly storedAt: Date;
  readonly expiresAt: Date;
}

/**
 * Serialises decisions for one capability, in this process and across processes. The in-process
 * queue means a waiting decision holds no database connection; the advisory lock holds across
 * processes. Other writers (reviews, sweeps) are not serialised by it and still rely on the
 * version checks.
 */
const capabilityQueues = new Map<string, Promise<void>>();

export class PolicyV2Store {
  constructor(private readonly pool: Pool) {}

  /** The saved snapshot of a component, with its version. Undefined if it has never been saved. */
  async load<T>(component: Component): Promise<Saved<T> | undefined> {
    const result = await this.pool.query<{ body: T; version: number }>(
      "SELECT body, version FROM policy_v2_state WHERE component = $1",
      [component],
    );
    const row = result.rows[0];
    return row === undefined
      ? undefined
      : { body: row.body, version: row.version };
  }

  /**
   * Saves a snapshot. Pass the version you read; 0 means the component has never been saved.
   * Returns the new version. Throws if another writer saved first.
   */
  async save(
    component: Component,
    body: unknown,
    readVersion: number,
  ): Promise<number> {
    return this.saveWithAudit(component, body, readVersion, []);
  }

  /**
   * Saves a snapshot and appends its audit events in one transaction. If the version check
   * fails, neither is written.
   */
  async saveWithAudit(
    component: Component,
    body: unknown,
    readVersion: number,
    events: readonly AuditRow[],
  ): Promise<number> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const version = await writeSnapshot(client, component, body, readVersion);
      for (const event of events) {
        await client.query(
          `INSERT INTO policy_v2_audit (component, at, by_id, event, detail)
           VALUES ($1, $2, $3, $4, $5)`,
          [event.component, event.at, event.by, event.event, event.detail],
        );
      }
      await client.query("COMMIT");
      return version;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * One page of a component's audit events, oldest first, after the sequence number given.
   * Each row carries its sequence number, so the next page starts after the last one.
   */
  async readAuditPage(
    component: Component,
    options: { readonly after: number; readonly limit: number },
  ): Promise<StoredAuditRow[]> {
    const result = await this.pool.query<{
      seq: string;
      component: Component;
      at: Date;
      by_id: string;
      event: string;
      detail: string;
    }>(
      `SELECT seq, component, at, by_id, event, detail FROM policy_v2_audit
       WHERE component = $1 AND seq > $2 ORDER BY seq LIMIT $3`,
      [component, options.after, options.limit],
    );
    return result.rows.map((row) => ({
      seq: Number(row.seq),
      component: row.component,
      at: new Date(row.at).toISOString(),
      by: row.by_id,
      event: row.event,
      detail: row.detail,
    }));
  }

  /**
   * Appends one evidence record. Refused unless it links to the last record stored, and runs
   * under a lock so two appends cannot both link to the same record.
   */
  async appendEvidence(record: EvidenceRecord): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await insertEvidence(client, record);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Writes the review and alert snapshots together, each at the version read. If either check
   * fails, neither is written. Used by the sweeps, which change no evidence.
   */
  async commitSnapshots(commit: SnapshotCommit): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      if (commit.review !== undefined)
        await writeSnapshot(
          client,
          "review",
          commit.review.body,
          commit.review.readVersion,
        );
      if (commit.alerts !== undefined)
        await writeSnapshot(
          client,
          "alerts",
          commit.alerts.body,
          commit.alerts.readVersion,
        );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Commits one policy version 2 decision: its evidence record, and the review and alert
   * snapshots it changed. All of them are written, or none is. A stale snapshot or a record that
   * does not link to the last one refuses the whole commit.
   */
  async commitDecision(commit: DecisionCommit): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await insertEvidence(client, commit.record);
      if (commit.review !== undefined)
        await writeSnapshot(
          client,
          "review",
          commit.review.body,
          commit.review.readVersion,
        );
      if (commit.alerts !== undefined)
        await writeSnapshot(
          client,
          "alerts",
          commit.alerts.body,
          commit.alerts.readVersion,
        );
      await recordNonces(client, commit.nonces ?? []);
      if (commit.idempotency !== undefined)
        await recordIdempotency(client, commit.idempotency);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Runs one decision for a capability with no other decision for that capability running, here or
   * in another process. A decision reads the state and then commits; serialising them removes the
   * race between two identical requests, rather than retrying it after the fact.
   */
  async withCapabilityLock<T>(
    capability: string,
    decide: () => Promise<T>,
  ): Promise<T> {
    const previous = capabilityQueues.get(capability) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const queued = previous.then(() => current);
    capabilityQueues.set(capability, queued);
    await previous;
    const client = await this.pool.connect();
    try {
      await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [
        `policy-v2-decision:${capability}`,
      ]);
      try {
        return await decide();
      } finally {
        await client.query(
          "SELECT pg_advisory_unlock(hashtextextended($1, 0))",
          [`policy-v2-decision:${capability}`],
        );
      }
    } finally {
      client.release();
      release();
      if (capabilityQueues.get(capability) === queued)
        capabilityQueues.delete(capability);
    }
  }

  /** The decision stored under a caller's idempotency key, if it is still held at `now`. */
  async findDecision(
    caller: string,
    key: string,
    now: Date,
  ): Promise<IdempotencyEntry | undefined> {
    const result = await this.pool.query<{
      request_hash: string;
      response: unknown;
      stored_at: Date;
      expires_at: Date;
    }>(
      `SELECT request_hash, response, stored_at, expires_at FROM policy_v2_idempotency
       WHERE caller_id = $1 AND idempotency_key = $2 AND expires_at > $3`,
      [caller, key, now.toISOString()],
    );
    const row = result.rows[0];
    return row === undefined
      ? undefined
      : {
          caller,
          key,
          requestHash: row.request_hash,
          response: row.response,
          storedAt: new Date(row.stored_at),
          expiresAt: new Date(row.expires_at),
        };
  }

  /** Every stored evidence record, oldest first. */
  async readEvidence(): Promise<EvidenceRecord[]> {
    const result = await this.pool.query<{ body: EvidenceRecord }>(
      "SELECT body FROM policy_v2_evidence ORDER BY seq ASC",
    );
    return result.rows.map((row) => row.body);
  }
}

/**
 * Nonces for source answers and approvals, stored in policy_v2_nonces. Each nonce is
 * recorded once. The insert is atomic, so two processes cannot both use the same nonce.
 * Expired rows are removed on each call, so the table holds only nonces still in force.
 */
export class PolicyV2NonceStore implements NonceStore {
  constructor(
    private readonly pool: Pool,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async consume(nonce: string, expiresAt: string): Promise<boolean> {
    await this.pool.query(
      "DELETE FROM policy_v2_nonces WHERE expires_at <= $1",
      [this.now().toISOString()],
    );
    const inserted = await this.pool.query(
      `INSERT INTO policy_v2_nonces (nonce, expires_at) VALUES ($1, $2)
       ON CONFLICT (nonce) DO NOTHING RETURNING nonce`,
      [nonce, expiresAt],
    );
    return (inserted.rowCount ?? 0) === 1;
  }

  /** Whether the nonce is recorded and still in force. Reads only. */
  async isConsumed(nonce: string): Promise<boolean> {
    const found = await this.pool.query(
      "SELECT 1 FROM policy_v2_nonces WHERE nonce = $1 AND expires_at > $2",
      [nonce, this.now().toISOString()],
    );
    return (found.rowCount ?? 0) > 0;
  }
}

/**
 * Records nonces on the given connection, inside the caller's transaction. A nonce that is
 * already recorded refuses the whole transaction: the decision that used it does not commit.
 */
async function recordNonces(
  client: PoolClient,
  nonces: readonly UsedNonce[],
): Promise<void> {
  for (const { nonce, expiresAt } of nonces) {
    try {
      await client.query(
        "INSERT INTO policy_v2_nonces (nonce, expires_at) VALUES ($1, $2)",
        [nonce, expiresAt],
      );
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        throw new PersistenceConflictError(
          "An approval or source answer in this decision has already been used.",
        );
      }
      throw error;
    }
  }
}

/**
 * Records a decision under its idempotency key, on the given connection. A key already used refuses
 * the transaction as a conflict, so the retry finds the stored response instead.
 */
async function recordIdempotency(
  client: PoolClient,
  entry: IdempotencyEntry,
): Promise<void> {
  // Keys that have expired are removed first. The table then holds only keys still in force, and the
  // caller's own expired key does not block a new decision under it.
  await client.query(
    "DELETE FROM policy_v2_idempotency WHERE expires_at <= $1",
    [entry.storedAt.toISOString()],
  );
  try {
    await client.query(
      `INSERT INTO policy_v2_idempotency
         (caller_id, idempotency_key, request_hash, response, stored_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        entry.caller,
        entry.key,
        entry.requestHash,
        JSON.stringify(entry.response),
        entry.storedAt.toISOString(),
        entry.expiresAt.toISOString(),
      ],
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw new PersistenceConflictError(
        "This idempotency key was just used by another request.",
      );
    }
    throw error;
  }
}

/** One delivery event reported for one recipient. */
export interface DeliveryEventRow {
  readonly eventKey: string;
  readonly eventType: "Bounce" | "Complaint" | "Delivery";
  readonly bounceType?: string;
  readonly messageId: string;
  readonly recipient: string;
  readonly detail: unknown;
}

/**
 * Delivery events reported by SES. An event is stored once, under its key, so a retried SNS
 * message does not count twice. A recipient with a permanent bounce or a complaint is suppressed.
 */
export class PolicyV2DeliveryStore {
  constructor(private readonly pool: Pool) {}

  /** Stores the events. Returns the keys of the ones that were new. */
  async recordEvents(events: readonly DeliveryEventRow[]): Promise<string[]> {
    const fresh: string[] = [];
    for (const event of events) {
      const inserted = await this.pool.query<{ event_key: string }>(
        `INSERT INTO policy_v2_delivery_events
           (event_key, event_type, bounce_type, message_id, recipient, detail)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (event_key) DO NOTHING RETURNING event_key`,
        [
          event.eventKey,
          event.eventType,
          event.bounceType ?? null,
          event.messageId,
          event.recipient.toLowerCase(),
          JSON.stringify(event.detail),
        ],
      );
      if ((inserted.rowCount ?? 0) === 1) fresh.push(event.eventKey);
    }
    return fresh;
  }

  /** True if SES reported a permanent bounce or a complaint for this address. */
  async isSuppressed(recipient: string): Promise<boolean> {
    const result = await this.pool.query(
      `SELECT 1 FROM policy_v2_delivery_events
       WHERE recipient = $1
         AND (event_type = 'Complaint' OR (event_type = 'Bounce' AND bounce_type = 'Permanent'))
       LIMIT 1`,
      [recipient.toLowerCase()],
    );
    return (result.rowCount ?? 0) > 0;
  }
}
