/**
 * Read-only export of the v1 policies stored in the `policies` table.
 *
 *   DATABASE_URL=... npx tsx scripts/export-v1-policies.ts --out <file.json>
 *
 * It reads every row of `policies` inside a read-only transaction, so it cannot change the database.
 * It writes all rows to the file given with --out, and prints a summary: how many versions each
 * policy has, and when each was last updated. It prints no policy content.
 *
 * The output file holds policy rules. Keep it out of git. Do not commit it.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { Pool } from "pg";

export interface PolicyRow {
  readonly policy_name: string;
  readonly policy_version: string;
  readonly content_json: unknown;
  readonly updated_at: Date | string;
}

export interface PolicySummaryLine {
  readonly policyName: string;
  readonly versions: number;
  readonly latestUpdate: string;
}

/** Groups the rows by policy name: how many versions each has, and the latest update. */
export function summarise(rows: readonly PolicyRow[]): PolicySummaryLine[] {
  const byName = new Map<string, { versions: number; latest: Date }>();
  for (const row of rows) {
    const updated = new Date(row.updated_at);
    const current = byName.get(row.policy_name);
    if (current === undefined) {
      byName.set(row.policy_name, { versions: 1, latest: updated });
    } else {
      current.versions += 1;
      if (updated > current.latest) current.latest = updated;
    }
  }
  return [...byName]
    .map(([policyName, { versions, latest }]) => ({
      policyName,
      versions,
      latestUpdate: latest.toISOString(),
    }))
    .sort((a, b) => a.policyName.localeCompare(b.policyName));
}

function outputPath(argv: readonly string[]): string {
  const index = argv.indexOf("--out");
  const value = index === -1 ? undefined : argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new Error("Usage: export-v1-policies.ts --out <file.json>");
  }
  return resolve(value);
}

async function main(): Promise<void> {
  const out = outputPath(process.argv.slice(2));
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const { rows } = await client.query<PolicyRow>(
      "SELECT policy_name, policy_version, content_json, updated_at FROM policies ORDER BY policy_name, policy_version",
    );
    await client.query("COMMIT");

    writeFileSync(out, JSON.stringify(rows, null, 2) + "\n", { mode: 0o600 });

    const summary = summarise(rows);
    console.log(
      `Exported ${rows.length} policy version(s) for ${summary.length} policy name(s) to ${out}.`,
    );
    for (const line of summary) {
      console.log(
        `  ${line.policyName}: ${line.versions} version(s), last updated ${line.latestUpdate}`,
      );
    }
    console.log("The file contains policy rules. Do not commit it.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
