import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PostgresPoolFactory } from "@parmana/storage";

import {
  checkSchema,
  createSchemaGate,
  createSchemaWriteGuard,
  pendingMigrations,
  schemaGateFromEnvironment,
  type SchemaQueryClient,
} from "../../src/schema/schemaGate.js";

const EXPECTED = ["a.sql", "b.sql", "c.sql"];

/** A fake client. `tableExists` and `applied` are what the database would hold. */
function fakeClient(options: {
  readonly tableExists?: boolean;
  readonly applied?: readonly string[];
  readonly fail?: boolean;
}): SchemaQueryClient & { calls: number } {
  const client = {
    calls: 0,
    async query(sql: string) {
      client.calls += 1;
      if (options.fail === true)
        throw new Error("connection refused at db.internal");
      if (sql.includes("to_regclass")) {
        return { rows: [{ present: options.tableExists ?? true }] };
      }
      return { rows: (options.applied ?? []).map((name) => ({ name })) };
    },
  };
  return client;
}

function fakeResponse() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      return res;
    },
  };
  return res;
}

describe("pendingMigrations", () => {
  it("returns expected names that are not applied, in manifest order", () => {
    expect(pendingMigrations(EXPECTED, new Set(["b.sql"]))).toEqual([
      "a.sql",
      "c.sql",
    ]);
  });

  it("returns nothing when every expected name is applied", () => {
    expect(pendingMigrations(EXPECTED, new Set(EXPECTED))).toEqual([]);
  });

  it("ignores applied names the build does not expect", () => {
    expect(
      pendingMigrations(EXPECTED, new Set([...EXPECTED, "old.sql"])),
    ).toEqual([]);
  });
});

describe("checkSchema", () => {
  it("is current when every expected migration is recorded", async () => {
    const state = await checkSchema(
      fakeClient({ applied: EXPECTED }),
      EXPECTED,
    );
    expect(state).toEqual({ state: "current", expectedCount: 3 });
  });

  it("is behind, listing the pending names, when one is missing", async () => {
    const state = await checkSchema(
      fakeClient({ applied: ["a.sql", "b.sql"] }),
      EXPECTED,
    );
    expect(state).toEqual({
      state: "behind",
      expectedCount: 3,
      pending: ["c.sql"],
    });
  });

  it("is behind with every name pending when the tracking table does not exist", async () => {
    const state = await checkSchema(
      fakeClient({ tableExists: false }),
      EXPECTED,
    );
    expect(state).toEqual({
      state: "behind",
      expectedCount: 3,
      pending: EXPECTED,
    });
  });

  it("never creates the tracking table", async () => {
    const seen: string[] = [];
    const client: SchemaQueryClient = {
      async query(sql: string) {
        seen.push(sql);
        if (sql.includes("to_regclass")) return { rows: [{ present: true }] };
        return { rows: EXPECTED.map((name) => ({ name })) };
      },
    };
    await checkSchema(client, EXPECTED);
    expect(
      seen.some((sql) => /create|insert|update|delete|alter/i.test(sql)),
    ).toBe(false);
  });

  it("is unknown when the database fails, and does not echo the database error", async () => {
    const state = await checkSchema(fakeClient({ fail: true }), EXPECTED);
    expect(state).toEqual({ state: "unknown", reason: "schema check failed" });
    expect(JSON.stringify(state)).not.toContain("db.internal");
  });
});

describe("createSchemaGate", () => {
  it("caches the result for the TTL, then checks again", async () => {
    let now = 0;
    const client = fakeClient({ applied: EXPECTED });
    const gate = createSchemaGate({
      client,
      expected: EXPECTED,
      cacheMs: 1000,
      now: () => now,
    });

    await gate.current();
    await gate.current();
    expect(client.calls).toBe(2); // one to_regclass and one select, once

    now = 1500;
    await gate.current();
    expect(client.calls).toBe(4);
  });
});

describe("createSchemaWriteGuard", () => {
  const behind = createSchemaGate({
    client: fakeClient({ applied: ["a.sql"] }),
    expected: EXPECTED,
  });
  const current = createSchemaGate({
    client: fakeClient({ applied: EXPECTED }),
    expected: EXPECTED,
  });
  const unknown = createSchemaGate({
    client: fakeClient({ fail: true }),
    expected: EXPECTED,
  });

  it("refuses a write with 503 schema_behind and the count, not the names", async () => {
    const guard = createSchemaWriteGuard(behind);
    const next = vi.fn();
    const res = fakeResponse();

    await guard({ method: "POST" } as never, res as never, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({
      error: "schema_behind",
      message: expect.any(String),
      pendingCount: 2,
    });
    expect(JSON.stringify(res.body)).not.toContain("b.sql");
  });

  it("lets a write through when the schema is current", async () => {
    const next = vi.fn();
    await createSchemaWriteGuard(current)(
      { method: "PUT" } as never,
      fakeResponse() as never,
      next,
    );
    expect(next).toHaveBeenCalledOnce();
  });

  it("refuses a write when the schema cannot be checked", async () => {
    const res = fakeResponse();
    const next = vi.fn();
    await createSchemaWriteGuard(unknown)(
      { method: "DELETE" } as never,
      res as never,
      next,
    );
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ error: "schema_unknown" });
  });

  it("never blocks reads, even when the schema is behind", async () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      const next = vi.fn();
      await createSchemaWriteGuard(behind)(
        { method } as never,
        fakeResponse() as never,
        next,
      );
      expect(next).toHaveBeenCalledOnce();
    }
  });
});

describe("both entry points mount the schema gate", () => {
  const repoRoot = new URL("../../../../", import.meta.url);
  for (const entry of ["packages/api/src/startServer.ts", "api/index.ts"]) {
    it(`${entry} passes schemaGateFromEnvironment() to createApp`, () => {
      const source = readFileSync(new URL(entry, repoRoot), "utf8");
      expect(source).toMatch(/schemaGate:\s*schemaGateFromEnvironment\(\)/);
    });
  }
});

describe("schemaGateFromEnvironment", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gates a Postgres-backed process even when NODE_ENV is test", () => {
    // The pool is stubbed: the gate is built without opening a connection.
    const create = vi
      .spyOn(PostgresPoolFactory, "create")
      .mockReturnValue({} as never);

    expect(
      schemaGateFromEnvironment({
        NODE_ENV: "test",
        PARMANA_STORAGE: "postgres",
      }),
    ).toBeDefined();
    expect(create).toHaveBeenCalledOnce();
  });

  it("gates nothing when storage is not Postgres, whatever NODE_ENV is", () => {
    const create = vi.spyOn(PostgresPoolFactory, "create");

    expect(
      schemaGateFromEnvironment({
        NODE_ENV: "production",
        PARMANA_STORAGE: "memory",
      }),
    ).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });
});
