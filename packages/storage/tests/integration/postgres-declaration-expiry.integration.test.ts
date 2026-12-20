import crypto from "node:crypto";

import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InvalidStatusTransitionError } from "@parmana/shared";

import { PostgresTransactionStatusEventRepository } from "../../src/postgres/PostgresTransactionStatusEventRepository.js";

import { insertBusinessTransaction } from "../helpers/business-transaction-fixture.js";

import { resolveDatabaseGate } from "../helpers/database-availability.js";

/**
 * Declaration expiry against a real Postgres, with migration
 * 20261216120000 applied. Writes rows it does not delete. Never point it at
 * production.
 */
const databaseConfigured = resolveDatabaseGate(
  "Declaration expiry (EXPIRED status)",
);

const OLD = new Date("2026-01-01T00:00:00.000Z");

describe.skipIf(!databaseConfigured)("declaration expiry (live)", () => {
  let pool: Pool;
  let repository: PostgresTransactionStatusEventRepository;

  beforeAll(() => {
    pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    repository = new PostgresTransactionStatusEventRepository(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function declaredAt(occurredAt: Date): Promise<string> {
    const id = `expiry-live-${crypto.randomUUID()}`;
    await insertBusinessTransaction(pool, id);
    await repository.append({
      eventId: crypto.randomUUID(),
      businessTransactionId: id,
      from: null,
      to: "RECEIVED",
      stage: "declare",
      occurredAt,
    });
    return id;
  }

  it("lists a stale RECEIVED declaration and no other", async () => {
    const stale = await declaredAt(OLD);
    const fresh = await declaredAt(new Date());
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const found = await repository.declaredBefore(cutoff, 10_000);

    expect(found).toContain(stale);
    expect(found).not.toContain(fresh);
  });

  it("stops listing a declaration once it has moved on", async () => {
    const id = await declaredAt(OLD);
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    expect(await repository.declaredBefore(cutoff, 10_000)).toContain(id);

    await repository.append({
      eventId: crypto.randomUUID(),
      businessTransactionId: id,
      from: "RECEIVED",
      to: "POLICY_EVALUATED",
      stage: "decide",
      occurredAt: new Date(),
    });

    expect(await repository.declaredBefore(cutoff, 10_000)).not.toContain(id);
  });

  it("writes EXPIRED from RECEIVED, and refuses any move after it", async () => {
    const id = await declaredAt(OLD);

    const expired = await repository.append({
      eventId: crypto.randomUUID(),
      businessTransactionId: id,
      from: "RECEIVED",
      to: "EXPIRED",
      stage: "expire",
      occurredAt: new Date(),
      reason: "declaration not released within the window",
    });

    expect(expired.status).toBe("EXPIRED");
    expect(expired.stage).toBe("expire");

    await expect(
      repository.append({
        eventId: crypto.randomUUID(),
        businessTransactionId: id,
        from: "EXPIRED",
        to: "POLICY_EVALUATED",
        stage: "decide",
        occurredAt: new Date(),
      }),
    ).rejects.toBeInstanceOf(InvalidStatusTransitionError);
  });
});
