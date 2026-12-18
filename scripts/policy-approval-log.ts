import "dotenv/config";

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import pg from "pg";

import {
  appendFromDatabase,
  unmatchedRecords,
  checkChain,
  checkPolicyCoverage,
  checkSignatures,
  withRetiredPolicies,
  isAppendOnly,
  normalizeDbRow,
  parseLog,
  recordFromRow,
  serializeLog,
  type LoggedApprovalRecord,
  type LogEntry,
  type PublicKeys,
} from "./policy-approval-log/policyApprovalLog.js";

/**
 * The public log of policy change approvals. See
 * governance/README.md for what it proves and how to check it.
 *
 *   npx tsx scripts/policy-approval-log.ts verify [--require-coverage] [--base <git ref>]
 *       Offline: the hash chain, every record's signature, that every
 *       policies/{name}/{version}/policy.json matches its latest logged
 *       approval (reported; fails only with --require-coverage), and with
 *       --base, that the log only grew since that commit.
 *
 *   npx tsx scripts/policy-approval-log.ts export [--policy <name>]
 *       Appends the database's approval records the log does not hold
 *       yet, and fetches any public key it has not seen. Needs
 *       CI_DATABASE_URL (the read only policy reader role) and
 *       optionally PARMANA_API_URL (default: production). Refuses to
 *       write if a logged record changed or disappeared in the database.
 *       Refuses, and writes nothing, if a record to be appended does not
 *       match a policies/{name}/{version}/policy.json in this repository,
 *       or an archived version in governance/retired/{name}/{version}/policy.json.
 *       With --policy, appends only that policy's missing records.
 *
 *   npx tsx scripts/policy-approval-log.ts check-db
 *       Same comparison as export, without writing: fails if the log is
 *       behind the database or disagrees with it.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Where the log, the keys and the policies live. Each defaults to this checkout,
// and each can be set to another folder, so an organization's own repository can
// be the root of its own governance. A relative value is resolved from the
// current directory, as PARMANA_POLICY_DIR is for the server.
function resolveDir(value: string | undefined, fallback: string): string {
  return value !== undefined && value.trim() !== ""
    ? path.resolve(process.cwd(), value)
    : fallback;
}
const governanceDir = resolveDir(
  process.env.PARMANA_GOVERNANCE_DIR,
  path.join(root, "governance"),
);
const policiesDir = resolveDir(
  process.env.PARMANA_POLICY_DIR,
  path.join(root, "policies"),
);
const LOG_FILE = "policy-approvals.jsonl";
const KEYS_FILE = "policy-approval-keys.json";
const LOG_PATH = path.join(governanceDir, LOG_FILE);
const KEYS_PATH = path.join(governanceDir, KEYS_FILE);
const DEFAULT_API_URL = "https://parmana-api-real.vercel.app";

function readLog(): LogEntry[] {
  const file = LOG_PATH;
  return existsSync(file) ? parseLog(readFileSync(file, "utf8")) : [];
}

/** Retired versions kept under governance/retired/{name}/{version}/policy.json. */
function readRetired(): Map<string, unknown> {
  const retired = new Map<string, unknown>();
  const dir = path.join(governanceDir, "retired");
  if (!existsSync(dir)) return retired;
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    for (const version of readdirSync(path.join(dir, name.name), {
      withFileTypes: true,
    })) {
      const file = path.join(dir, name.name, version.name, "policy.json");
      if (version.isDirectory() && existsSync(file))
        retired.set(
          `${name.name}/${version.name}`,
          JSON.parse(readFileSync(file, "utf8")),
        );
    }
  }
  return retired;
}

function readKeys(): Record<string, string[]> {
  const file = KEYS_PATH;
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, string[]>)
    : {};
}

function readPolicies(): Map<string, unknown> {
  const policies = new Map<string, unknown>();
  const dir = policiesDir;
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    for (const version of readdirSync(path.join(dir, name.name), {
      withFileTypes: true,
    })) {
      const file = path.join(dir, name.name, version.name, "policy.json");
      if (version.isDirectory() && existsSync(file)) {
        policies.set(
          `${name.name}/${version.name}`,
          JSON.parse(readFileSync(file, "utf8")),
        );
      }
    }
  }
  return policies;
}

function logAtRef(ref: string): LogEntry[] {
  // The commit must exist, or the append only check would pass by
  // comparing against nothing.
  execFileSync("git", ["cat-file", "-e", `${ref}^{commit}`], {
    cwd: governanceDir,
    stdio: "ignore",
  });
  let text: string;
  try {
    // "./" makes git resolve the path from the governance folder, wherever it is.
    text = execFileSync("git", ["show", `${ref}:./${LOG_FILE}`], {
      cwd: governanceDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    // The log did not exist yet at that commit.
    return [];
  }
  return parseLog(text);
}

function report(title: string, problems: readonly string[]): void {
  if (problems.length === 0) return;
  console.error(`\n${title}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
}

function verify(args: string[]): number {
  const entries = readLog();
  const keys: PublicKeys = readKeys();
  const chain = checkChain(entries);
  const signatures = checkSignatures(entries, keys);
  const coverage = checkPolicyCoverage(entries, readPolicies());
  const baseIndex = args.indexOf("--base");
  const base = baseIndex >= 0 ? args[baseIndex + 1] : undefined;
  const appendOnly =
    base === undefined || isAppendOnly(logAtRef(base), entries)
      ? []
      : [
          `${LOG_FILE} changed or removed entries that ${base} has; it may only grow.`,
        ];
  const requireCoverage = args.includes("--require-coverage");

  console.log(`${LOG_PATH}: ${entries.length} approvals.`);
  report("Chain", chain);
  report("Signatures", signatures);
  report("Append only", appendOnly);
  report(
    requireCoverage ? "Policy files" : "Policy files (not enforced yet)",
    coverage,
  );

  const failed =
    chain.length +
    signatures.length +
    appendOnly.length +
    (requireCoverage ? coverage.length : 0);
  console.log(
    failed === 0
      ? "The log verifies: the chain is intact and every signature checks out."
      : `\n${failed} problem(s).`,
  );
  return failed === 0 ? 0 : 1;
}

/**
 * Reads the approval records directly from PostgreSQL, through the read-only
 * role named in CI_DATABASE_URL. That role has SELECT on
 * policy_change_approval_records only, under RLS (see
 * supabase/migrations/20260818150000_add_ci_read_only_policy_for_approval_records.sql).
 * It is not DATABASE_URL, which bypasses RLS.
 */
async function databaseRecords(): Promise<LoggedApprovalRecord[]> {
  const url = process.env.CI_DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set CI_DATABASE_URL to the read-only policy approval reader role.",
    );
  }
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  try {
    const { rows } = await pool.query(
      "SELECT * FROM policy_change_approval_records " +
        // Ascending, so the last row is the most recent. On a tie the
        // insertion order decides, as in the repository queries
        // (migration 20261115120000); NULLS FIRST keeps rows from before
        // the column existed below a new record with the same approved_at.
        "ORDER BY approved_at ASC, approval_sequence ASC NULLS FIRST, policy_change_approval_record_id ASC",
    );
    return rows.map((row) =>
      recordFromRow(normalizeDbRow(row as Record<string, unknown>)),
    );
  } finally {
    await pool.end();
  }
}

async function exportOrCheck(write: boolean, only?: string): Promise<number> {
  const current = readLog();
  const records = await databaseRecords();
  const include = (record: LoggedApprovalRecord) =>
    only === undefined || record.policyName === only;

  // Refuse before writing if any record about to be appended does not match a
  // policy file in this repository. Nothing is written in that case.
  const logged = new Set(
    current.map((entry) => entry.record.policyChangeApprovalRecordId),
  );
  const fresh = records.filter(
    (record) =>
      !logged.has(record.policyChangeApprovalRecordId) && include(record),
  );
  const unmatched = unmatchedRecords(
    fresh,
    withRetiredPolicies(readPolicies(), readRetired()),
  );
  if (unmatched.length > 0) {
    report(
      "Database approvals that this repository's policies do not match",
      unmatched,
    );
    return 1;
  }

  const { entries, added, problems } = appendFromDatabase(
    current,
    records,
    include,
  );
  if (problems.length > 0) {
    report("The database disagrees with the log", problems);
    return 1;
  }
  if (!write) {
    if (added > 0) {
      console.error(
        `The log is behind the database by ${added} approval(s). Run export.`,
      );
      return 1;
    }
    console.log(`The log matches the database (${entries.length} approvals).`);
    return 0;
  }

  const keys = readKeys();
  const apiUrl = process.env.PARMANA_API_URL ?? DEFAULT_API_URL;
  for (const keyId of new Set(
    entries.map((entry) => entry.record.signature.keyId),
  )) {
    if (keys[keyId]) continue;
    const response = await fetch(`${apiUrl}/keys/${encodeURIComponent(keyId)}`);
    if (!response.ok)
      throw new Error(`Fetching key "${keyId}" failed: ${response.status}`);
    keys[keyId] = [((await response.json()) as { pem: string }).pem];
  }
  mkdirSync(governanceDir, { recursive: true });
  writeFileSync(LOG_PATH, serializeLog(entries));
  writeFileSync(KEYS_PATH, `${JSON.stringify(keys, null, 2)}\n`);
  console.log(
    `Appended ${added} approval(s); the log now holds ${entries.length}.`,
  );
  return verify([]);
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  if (command === "verify") process.exit(verify(args));
  const policyAt = args.indexOf("--policy");
  const only = policyAt >= 0 ? args[policyAt + 1] : undefined;
  if (policyAt >= 0 && (only === undefined || only.startsWith("--"))) {
    console.error(
      "--policy needs a policy name, for example --policy release-with-approval",
    );
    process.exit(2);
  }
  if (
    (command === "export" || command === "check-db") &&
    !process.env.CI_DATABASE_URL
  ) {
    console.error(
      "Set CI_DATABASE_URL to the read-only policy approval reader role.",
    );
    process.exit(2);
  }
  if (command === "export") process.exit(await exportOrCheck(true, only));
  if (command === "check-db") process.exit(await exportOrCheck(false, only));
  console.error(
    "Usage: policy-approval-log.ts verify|export|check-db [--policy <name>]",
  );
  process.exit(2);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
