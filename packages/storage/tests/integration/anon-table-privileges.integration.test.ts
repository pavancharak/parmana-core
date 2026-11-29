import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { resolveDatabaseGate } from "../helpers/database-availability.js";

/**
 * Runs against a real Postgres with every migration applied. It reads the catalog and
 * runs one probe inside a rolled back transaction. It writes nothing that persists.
 * Never point it at production.
 *
 * Deny by default: no public table may grant any privilege to anon, authenticated or
 * PUBLIC. A later migration that grants to one of them fails this test, and so does a
 * new table that receives such a grant by default.
 */
const databaseConfigured = resolveDatabaseGate(
  "Table privileges for anon, authenticated and PUBLIC",
);

/**
 * Lists every privilege that reaches anon, authenticated or PUBLIC on a public
 * relation. $1 narrows the list to one relation name, or is null for all of them.
 */
const EXPOSED_PRIVILEGES_SQL = `
  SELECT c.relname AS table_name,
         COALESCE(g.rolname, 'PUBLIC') AS grantee,
         a.privilege_type
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) AS a
    LEFT JOIN pg_roles g ON g.oid = a.grantee
   WHERE n.nspname = 'public'
     AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
     AND (a.grantee = 0 OR g.rolname IN ('anon', 'authenticated'))
     AND ($1::text IS NULL OR c.relname = $1)
   ORDER BY 1, 2, 3
`;

describe.skipIf(!databaseConfigured)(
  "no public table is reachable by anon, authenticated or PUBLIC",
  () => {
    let pool: Pool;

    beforeAll(() => {
      pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    });

    afterAll(async () => {
      await pool.end();
    });

    it("no existing public table grants any privilege to anon, authenticated or PUBLIC", async () => {
      const { rows } = await pool.query(EXPOSED_PRIVILEGES_SQL, [null]);
      expect(rows).toEqual([]);
    });

    it("a table created later gets no grant to anon, authenticated or PUBLIC by default", async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(
          "CREATE TABLE anon_default_privilege_probe (id integer)",
        );
        const { rows } = await client.query(EXPOSED_PRIVILEGES_SQL, [
          "anon_default_privilege_probe",
        ]);
        await client.query("ROLLBACK");
        expect(rows).toEqual([]);
      } finally {
        client.release();
      }
    });

    it("the anon role is refused by Postgres when it reads a governed table", async () => {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SET LOCAL ROLE anon");
        await expect(
          client.query("SELECT 1 FROM policy_change_approval_records LIMIT 0"),
        ).rejects.toMatchObject({ code: "42501" });
        await client.query("ROLLBACK");
      } finally {
        client.release();
      }
    });
  },
);
