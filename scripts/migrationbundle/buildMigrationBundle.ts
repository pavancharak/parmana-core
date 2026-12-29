import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Builds scripts/apply-all-migrations.sql: every file in supabase/migrations/,
 * in filename order, unmodified, behind one shared header. It is for people who
 * apply the schema by pasting one file into the Supabase SQL Editor.
 *
 * The CLI (scripts/generate-migration-bundle.ts) writes the file.
 * tests/architecture/migration-bundle-up-to-date.test.ts fails when the
 * committed file differs from this output, so a new migration cannot be added
 * without the bundle following.
 */

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

export const MIGRATIONS_DIRECTORY = "supabase/migrations";
export const BUNDLE_FILE = "scripts/apply-all-migrations.sql";

const RULE =
  "-- =============================================================================";

export function buildMigrationBundle(): string {
  const header = readFileSync(
    join(repoRoot, "scripts", "migrationbundle", "header.txt"),
    "utf8",
  );

  const files = readdirSync(join(repoRoot, MIGRATIONS_DIRECTORY))
    .filter((name) => name.endsWith(".sql"))
    .sort();

  const blocks = files.map((name) => {
    const content = readFileSync(
      join(repoRoot, MIGRATIONS_DIRECTORY, name),
      "utf8",
    ).trimEnd();

    return `${RULE}\n-- Source: ${MIGRATIONS_DIRECTORY}/${name}\n${content}\n`;
  });

  // Records every file above in parmana_schema_migrations, the table the migration tool and
  // the API's schema gate read. Without it, a database loaded from this bundle looks like it
  // has no migrations applied. The table definition matches runMigrations.ts, and ON CONFLICT
  // keeps a re-run harmless.
  const recorded = files.map((name) => `('${name}')`).join(",\n  ");
  const record = `${RULE}
-- Records each file above in parmana_schema_migrations, so the migration tool and the API see them as applied.
CREATE TABLE IF NOT EXISTS parmana_schema_migrations (
  name       text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO parmana_schema_migrations (name) VALUES
  ${recorded}
ON CONFLICT (name) DO NOTHING;
`;

  return header + blocks.join("\n\n") + "\n\n" + record;
}
