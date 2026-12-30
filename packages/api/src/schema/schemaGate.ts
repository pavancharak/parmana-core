import type { NextFunction, Request, RequestHandler, Response } from "express";

import { isPostgresStorage } from "@parmana/shared";
import { PostgresPoolFactory } from "@parmana/storage";

import { EXPECTED_MIGRATIONS } from "./migrationManifest.js";

/**
 * Code must not serve writes ahead of its database schema.
 *
 * The incident of 29 December 2026: a migration was merged and deployed, but not applied to
 * production until a reviewer approved it. Every request that used the new column failed with
 * a 500. This module makes the service check its schema. When the database is behind the
 * migrations this build expects, writes are refused with 503 until it catches up. Reads keep
 * working, so the service can still report and be investigated. Decision record:
 * testing/decision-proposal-2026-12-29-schema-before-code.md.
 *
 * The check reads parmana_schema_migrations, which the migration tool writes. It never
 * creates that table and never writes to the database.
 */

/** The part of a pg client this module uses, so tests can pass a fake. */
export interface SchemaQueryClient {
  query(
    sql: string,
    values?: readonly unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
}

export type SchemaState =
  | { readonly state: "current"; readonly expectedCount: number }
  | {
      readonly state: "behind";
      readonly expectedCount: number;
      /** Names are for logs. They are not sent to callers. */
      readonly pending: readonly string[];
    }
  | { readonly state: "unknown"; readonly reason: string };

export const SCHEMA_CACHE_MS = 15_000;

/** Expected migrations that are not recorded as applied, in manifest order. */
export function pendingMigrations(
  expected: readonly string[],
  applied: ReadonlySet<string>,
): string[] {
  return expected.filter((name) => !applied.has(name));
}

export async function checkSchema(
  client: SchemaQueryClient,
  expected: readonly string[] = EXPECTED_MIGRATIONS,
): Promise<SchemaState> {
  try {
    const present = await client.query(
      "SELECT to_regclass('parmana_schema_migrations') IS NOT NULL AS present",
    );
    if (present.rows[0]?.present !== true) {
      return {
        state: "behind",
        expectedCount: expected.length,
        pending: [...expected],
      };
    }

    const { rows } = await client.query(
      "SELECT name FROM parmana_schema_migrations",
    );
    const applied = new Set(rows.map((row) => String(row.name)));
    const pending = pendingMigrations(expected, applied);

    if (pending.length === 0) {
      return { state: "current", expectedCount: expected.length };
    }
    return { state: "behind", expectedCount: expected.length, pending };
  } catch {
    // The database error is not returned: it can name hosts and roles.
    return { state: "unknown", reason: "schema check failed" };
  }
}

export interface SchemaGate {
  /** The schema state, cached for SCHEMA_CACHE_MS so a request does not cost a query. */
  current(): Promise<SchemaState>;
}

export function createSchemaGate(options: {
  readonly client: SchemaQueryClient;
  readonly expected?: readonly string[];
  readonly cacheMs?: number;
  readonly now?: () => number;
}): SchemaGate {
  const cacheMs = options.cacheMs ?? SCHEMA_CACHE_MS;
  const now = options.now ?? Date.now;
  let cached:
    { readonly at: number; readonly result: Promise<SchemaState> } | undefined;

  return {
    current(): Promise<SchemaState> {
      if (cached !== undefined && now() - cached.at < cacheMs) {
        return cached.result;
      }
      const result = checkSchema(options.client, options.expected);
      cached = { at: now(), result };
      return result;
    },
  };
}

/** Refuses every write while the schema is behind or cannot be checked. Reads pass. */
export function createSchemaWriteGuard(gate: SchemaGate): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (
      req.method === "GET" ||
      req.method === "HEAD" ||
      req.method === "OPTIONS"
    ) {
      next();
      return;
    }

    const state = await gate.current();
    if (state.state === "current") {
      next();
      return;
    }

    if (state.state === "behind") {
      console.warn(
        JSON.stringify({
          event: "schema_behind_write_refused",
          pendingCount: state.pending.length,
          pending: state.pending,
        }),
      );
      res.status(503).json({
        error: "schema_behind",
        message:
          "The database is missing migrations this version needs. Writes are refused until it is up to date.",
        pendingCount: state.pending.length,
      });
      return;
    }

    res.status(503).json({
      error: "schema_unknown",
      message:
        "The database schema could not be checked. Writes are refused until it can be.",
    });
  };
}

/**
 * The gate for this process, or undefined when storage is not Postgres (the in-memory
 * store), where there is no schema to check. NODE_ENV is deliberately not consulted: a
 * Postgres-backed process is gated whatever its NODE_ENV, so a production process that
 * runs with NODE_ENV=test is still refused when its schema is behind.
 */
export function schemaGateFromEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): SchemaGate | undefined {
  if (!isPostgresStorage(env.PARMANA_STORAGE)) {
    return undefined;
  }
  return createSchemaGate({ client: PostgresPoolFactory.create() });
}
