import { describe, expect, it } from "vitest";

import {
  findRenameDrift,
  parseColumnRenames,
} from "../migrations/renameDrift.js";
import type { QueryClient } from "../migrations/runMigrations.js";

/** A fake client that answers the column lookup from a table -> columns map. */
function fakeClient(tables: Record<string, string[]>): QueryClient {
  return {
    async query(_sql, values) {
      const table = String(values?.[0]);
      return {
        rows: (tables[table] ?? []).map((column_name) => ({ column_name })),
      };
    },
  };
}

const RENAME_SQL = `
  ALTER TABLE inbound_decisions RENAME COLUMN payment_id TO subject_id;
`;

describe("parseColumnRenames", () => {
  it("finds each rename, including inside a DO block", () => {
    const sql = `
      -- ALTER TABLE ignored RENAME COLUMN a TO b;
      DO $$ BEGIN
        ALTER TABLE inbound_outcomes RENAME COLUMN refund_id TO completion_id;
      END $$;
      ALTER TABLE inbound_decisions RENAME COLUMN payment_id TO subject_id;
    `;
    expect(parseColumnRenames(sql)).toEqual([
      { table: "inbound_outcomes", from: "refund_id", to: "completion_id" },
      { table: "inbound_decisions", from: "payment_id", to: "subject_id" },
    ]);
  });

  it("returns nothing for a migration with no renames", () => {
    expect(parseColumnRenames("CREATE TABLE t (id int);")).toEqual([]);
  });
});

describe("findRenameDrift", () => {
  const sqlByName = new Map([["20261212120000_rename.sql", RENAME_SQL]]);

  it("reports nothing when the rename is in place", async () => {
    const drift = await findRenameDrift(
      fakeClient({ inbound_decisions: ["id", "subject_id"] }),
      ["20261212120000_rename.sql"],
      sqlByName,
    );
    expect(drift).toEqual([]);
  });

  it("reports a recorded migration whose old column is still there", async () => {
    const drift = await findRenameDrift(
      fakeClient({ inbound_decisions: ["id", "payment_id"] }),
      ["20261212120000_rename.sql"],
      sqlByName,
    );
    expect(drift).toHaveLength(1);
    expect(drift[0].problem).toBe("not renamed");
  });

  it("reports a recorded migration where neither column exists", async () => {
    const drift = await findRenameDrift(
      fakeClient({ inbound_decisions: ["id"] }),
      ["20261212120000_rename.sql"],
      sqlByName,
    );
    expect(drift).toHaveLength(1);
    expect(drift[0].problem).toBe("missing");
  });

  it("checks only the migrations that are recorded as applied", async () => {
    const drift = await findRenameDrift(
      fakeClient({ inbound_decisions: ["id", "payment_id"] }),
      [],
      sqlByName,
    );
    expect(drift).toEqual([]);
  });
});
