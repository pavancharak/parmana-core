import type { QueryClient } from "./runMigrations.js";

/**
 * Detects a migration that is recorded as applied while the schema it
 * describes is not in place. Happens when someone changes the production
 * schema by hand, outside the migration history: the runner then records
 * nothing for that change, and a later run of the same migration fails.
 *
 * Checks the column renames a migration makes (`ALTER TABLE t RENAME COLUMN
 * a TO b`). For each rename, the column `b` must exist and `a` must not.
 */

export interface ColumnRename {
  readonly table: string;
  readonly from: string;
  readonly to: string;
}

export interface RenameDrift {
  readonly migration: string;
  readonly rename: ColumnRename;
  readonly problem: "not renamed" | "missing";
}

const RENAME_PATTERN =
  /ALTER\s+TABLE\s+(\w+)\s+RENAME\s+COLUMN\s+(\w+)\s+TO\s+(\w+)\s*;/gi;

/** Column renames in a migration's SQL, comments left out. */
export function parseColumnRenames(sql: string): ColumnRename[] {
  const withoutComments = sql.replace(/--[^\n]*/g, "");
  const renames: ColumnRename[] = [];
  for (const match of withoutComments.matchAll(RENAME_PATTERN)) {
    renames.push({ table: match[1], from: match[2], to: match[3] });
  }
  return renames;
}

async function columnsOf(
  client: QueryClient,
  table: string,
): Promise<Set<string>> {
  const { rows } = await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );
  return new Set(rows.map((row) => String(row.column_name)));
}

/**
 * The drifted renames among the given applied migrations. `sqlByName` maps
 * a migration file name to its SQL.
 */
export async function findRenameDrift(
  client: QueryClient,
  appliedNames: readonly string[],
  sqlByName: ReadonlyMap<string, string>,
): Promise<RenameDrift[]> {
  const drift: RenameDrift[] = [];
  const columnCache = new Map<string, Set<string>>();

  for (const migration of appliedNames) {
    const sql = sqlByName.get(migration);
    if (sql === undefined) continue;

    for (const rename of parseColumnRenames(sql)) {
      let columns = columnCache.get(rename.table);
      if (columns === undefined) {
        columns = await columnsOf(client, rename.table);
        columnCache.set(rename.table, columns);
      }

      if (columns.has(rename.from)) {
        drift.push({ migration, rename, problem: "not renamed" });
      } else if (!columns.has(rename.to)) {
        drift.push({ migration, rename, problem: "missing" });
      }
    }
  }

  return drift;
}
