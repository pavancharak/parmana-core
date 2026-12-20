import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { beforeAll, describe, expect, it } from "vitest";

import { PolicyChangeCrypto } from "@parmana/crypto";
import type { PolicyChangeApprovalRecord } from "@parmana/shared";

import {
  appendFromDatabase,
  checkChain,
  checkPolicyCoverage,
  checkSignatures,
  isAppendOnly,
  normalizeDbRow,
  parseLog,
  unmatchedRecords,
  withRetiredPolicies,
  recordFromRow,
  serializeLog,
  sha256Hex,
  verifyRecordSignature,
  type LoggedApprovalRecord,
  type LogEntry,
} from "../policy-approval-log/policyApprovalLog.js";

/**
 * The public policy approval log must verify records signed by the
 * server's own PolicyChangeCrypto, read back the way Supabase returns
 * them, and must catch every change to the log: an edited, removed or
 * reordered entry, and a database record that changed after it was
 * logged.
 */

const crypto = new PolicyChangeCrypto();
let keys: Record<string, string[]>;

async function signedRow(
  index: number,
  overrides: Partial<PolicyChangeApprovalRecord> = {},
): Promise<Record<string, unknown>> {
  const draft = {
    policyChangeApprovalRecordId: `pcar-${index}`,
    pendingPolicyChangeId: `ppc-${index}`,
    policyName: "release-with-approval",
    policyVersion: "1.2.0",
    proposedBy: "human-maker",
    approvedBy: "human-checker",
    proposedAt: new Date(Date.UTC(2026, 8, 1, 0, index)),
    approvedAt: new Date(Date.UTC(2026, 8, 1, 1, index)),
    contentHashAfter: `hash-${index}`,
    ...overrides,
  } as PolicyChangeApprovalRecord;
  const signature = await crypto.sign(draft);
  // As Supabase returns a row: snake_case, timestamps with an offset,
  // absent optional values as null, the signature as stored JSON.
  return {
    policy_change_approval_record_id: draft.policyChangeApprovalRecordId,
    pending_policy_change_id: draft.pendingPolicyChangeId,
    policy_name: draft.policyName,
    policy_version: draft.policyVersion,
    proposed_by: draft.proposedBy,
    approved_by: draft.approvedBy,
    proposed_at: draft.proposedAt.toISOString().replace("Z", "+00:00"),
    approved_at: draft.approvedAt.toISOString().replace("Z", "+00:00"),
    content_hash_before: draft.contentHashBefore ?? null,
    content_hash_after: draft.contentHashAfter,
    previous_record_hash: draft.previousRecordHash ?? null,
    signature_json: JSON.parse(JSON.stringify(signature)),
  };
}

let records: LoggedApprovalRecord[];
let log: LogEntry[];

beforeAll(async () => {
  const keyDir = process.env.PARMANA_KEY_DIR!;
  keys = {
    default: [readFileSync(path.join(keyDir, "default.public.pem"), "utf8")],
  };
  records = [
    recordFromRow(await signedRow(1)),
    recordFromRow(
      await signedRow(2, {
        contentHashBefore: "hash-1",
        previousRecordHash: "prev-1",
      }),
    ),
    recordFromRow(
      await signedRow(3, {
        policyName: "github-pr-approval",
        policyVersion: "1.1.0",
      }),
    ),
  ];
  log = appendFromDatabase([], records).entries;
});

const clone = (entries: readonly LogEntry[]) =>
  JSON.parse(JSON.stringify(entries)) as LogEntry[];

describe("export refuses approvals the repository does not match", () => {
  const content = { name: "p", rules: [1] };
  const hash = sha256Hex(content);
  const record = (
    policyName: string,
    policyVersion: string,
    contentHashAfter: string,
  ) =>
    ({
      policyChangeApprovalRecordId: `id-${policyName}-${policyVersion}`,
      pendingPolicyChangeId: "pending",
      policyName,
      policyVersion,
      proposedBy: "a",
      approvedBy: "b",
      proposedAt: "2026-11-01T10:00:00.000Z",
      approvedAt: "2026-11-01T10:05:00.000Z",
      contentHashAfter,
      signature: { algorithm: "ed25519", keyId: "k", value: "v" },
    }) as unknown as LoggedApprovalRecord;

  it("accepts a record whose approved content matches the file", () => {
    const files = new Map([["p/1.0.0", content]]);
    expect(unmatchedRecords([record("p", "1.0.0", hash)], files)).toEqual([]);
  });

  it("refuses a record with no policy file in this repository", () => {
    const problems = unmatchedRecords(
      [record("eligibility-release", "1.1.0", hash)],
      new Map([["p/1.0.0", content]]),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/matches no policy file/);
  });

  it("refuses a record whose approved content differs from the file", () => {
    const problems = unmatchedRecords(
      [record("p", "1.0.0", "0".repeat(64))],
      new Map([["p/1.0.0", content]]),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/differs from/);
  });

  it("appends only the records the filter admits", () => {
    const wanted = record("p", "1.0.0", hash);
    const other = record("q", "1.0.0", hash);
    const { entries, added } = appendFromDatabase(
      [],
      [wanted, other],
      (r) => r.policyName === "p",
    );
    expect(added).toBe(1);
    expect(entries.map((e) => e.record.policyName)).toEqual(["p"]);
  });
});

describe("retired policies are checked by the same hash rule", () => {
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  );
  const archived = JSON.parse(
    readFileSync(
      path.join(repoRoot, "governance/retired/refund-signed/1.0.0/policy.json"),
      "utf8",
    ),
  ) as unknown;
  const record = (
    policyName: string,
    policyVersion: string,
    contentHashAfter: string,
  ) =>
    ({
      policyChangeApprovalRecordId: `id-${policyName}-${policyVersion}`,
      pendingPolicyChangeId: "pending",
      policyName,
      policyVersion,
      proposedBy: "a",
      approvedBy: "b",
      proposedAt: "2026-12-03T13:00:00.000Z",
      approvedAt: "2026-12-03T13:24:00.000Z",
      contentHashAfter,
      signature: { algorithm: "ed25519", keyId: "k", value: "v" },
    }) as unknown as LoggedApprovalRecord;

  it("archived refund-signed 1.0.0 hashes to the value its approval record stores", () => {
    expect(sha256Hex(archived)).toBe(
      "d0057d68f066219c730b06373b92ff421fe4be72c45631a71ad5fd757b2b573e",
    );
  });

  it("accepts an approval whose hash matches an archived version", () => {
    const known = withRetiredPolicies(
      new Map(),
      new Map([["refund-signed/1.0.0", archived]]),
    );
    expect(
      unmatchedRecords(
        [record("refund-signed", "1.0.0", sha256Hex(archived))],
        known,
      ),
    ).toEqual([]);
  });

  it("refuses an approval for an archived version whose hash differs", () => {
    const known = withRetiredPolicies(
      new Map(),
      new Map([["refund-signed/1.0.0", archived]]),
    );
    const problems = unmatchedRecords(
      [record("refund-signed", "1.0.0", "0".repeat(64))],
      known,
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/differs from/);
  });

  it("refuses a version that is neither live nor archived", () => {
    const known = withRetiredPolicies(
      new Map(),
      new Map([["refund-signed/1.0.0", archived]]),
    );
    const problems = unmatchedRecords(
      [record("refund-signed", "0.9.0", sha256Hex(archived))],
      known,
    );
    expect(problems[0]).toMatch(/matches no policy file/);
  });

  it("refuses a key that is both live and archived", () => {
    expect(() =>
      withRetiredPolicies(
        new Map([["refund-signed/1.0.0", archived]]),
        new Map([["refund-signed/1.0.0", archived]]),
      ),
    ).toThrow(/both in policies\/ and in governance\/retired/);
  });
});

describe("reading approval rows from PostgreSQL", () => {
  it("keeps milliseconds when a Date becomes the log's ISO timestamp", () => {
    const row = {
      policy_change_approval_record_id: "r1",
      pending_policy_change_id: "p1",
      policy_name: "n",
      policy_version: "1.0.0",
      proposed_by: "a",
      approved_by: "b",
      proposed_at: new Date("2026-11-01T10:00:00.123Z"),
      approved_at: new Date("2026-11-01T10:05:00.456Z"),
      content_hash_before: null,
      content_hash_after: "abc",
      previous_record_hash: null,
      signature_json: { algorithm: "ed25519", keyId: "k", value: "v" },
    };

    const record = recordFromRow(normalizeDbRow(row));

    expect(record.approvedAt).toBe("2026-11-01T10:05:00.456Z");
    expect(record.proposedAt).toBe("2026-11-01T10:00:00.123Z");
  });
});

describe("the policy approval log", () => {
  it("builds a chain whose every record verifies with the server's key", () => {
    expect(log).toHaveLength(3);
    expect(log[0]!.prevEntryHash).toBeNull();
    expect(log[1]!.prevEntryHash).toBe(log[0]!.entryHash);
    expect(checkChain(log)).toEqual([]);
    expect(checkSignatures(log, keys)).toEqual([]);
  });

  it("round trips through the file format", () => {
    const parsed = parseLog(serializeLog(log));
    expect(parsed).toEqual(log);
    expect(checkChain(parsed)).toEqual([]);
    expect(checkSignatures(parsed, keys)).toEqual([]);
  });

  it("verifies the same records the server's own verify accepts", async () => {
    const row = await signedRow(9, { contentHashBefore: "x" });
    const original = {
      ...recordFromRow(row),
      proposedAt: new Date(String(row.proposed_at)),
      approvedAt: new Date(String(row.approved_at)),
    } as unknown as PolicyChangeApprovalRecord;
    expect(await crypto.verify(original)).toBe(true);
    expect(
      checkSignatures(
        appendFromDatabase([], [recordFromRow(row)]).entries,
        keys,
      ),
    ).toEqual([]);
  });

  it("rejects a record edited after signing, even with the chain rebuilt", () => {
    const edited = records.map((record, index) =>
      index === 1 ? { ...record, approvedBy: "human-maker" } : record,
    );
    const rebuilt = appendFromDatabase([], edited).entries;
    expect(checkChain(rebuilt)).toEqual([]);
    expect(checkSignatures(rebuilt, keys)).toHaveLength(1);
  });

  it("rejects a record signed by another key", () => {
    const otherKey = {
      default: [
        "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA8DDY1SMMZC/HT+ec/tMAdxofJVCNTj/FFOVgqQKsUdY=\n-----END PUBLIC KEY-----\n",
      ],
    };
    expect(checkSignatures(log, otherKey)).toHaveLength(3);
  });

  it("detects an entry edited, removed or reordered in the file", () => {
    const edited = clone(log);
    (edited[0]!.record as { contentHashAfter: string }).contentHashAfter =
      "other";
    expect(checkChain(edited).length).toBeGreaterThan(0);

    const removed = clone(log).filter((_, index) => index !== 1);
    expect(checkChain(removed).length).toBeGreaterThan(0);

    const reordered = clone(log);
    [reordered[0], reordered[1]] = [reordered[1]!, reordered[0]!];
    expect(checkChain(reordered).length).toBeGreaterThan(0);
  });

  it("allows growth only: earlier entries may not change", () => {
    const first = appendFromDatabase([], records.slice(0, 2)).entries;
    expect(isAppendOnly(first, log)).toBe(true);
    expect(isAppendOnly(log, first)).toBe(false);
    const rewritten = appendFromDatabase(
      [],
      [
        records[0]!,
        { ...records[1]!, approvedBy: "someone-else" },
        records[2]!,
      ],
    ).entries;
    expect(isAppendOnly(first, rewritten)).toBe(false);
  });

  it("appends only new database records, in approval order", async () => {
    const extra = recordFromRow(await signedRow(4, { policyVersion: "1.3.0" }));
    const { entries, added, problems } = appendFromDatabase(log, [
      extra,
      ...records,
    ]);
    expect(problems).toEqual([]);
    expect(added).toBe(1);
    expect(entries.slice(0, 3)).toEqual(log);
    expect(entries[3]!.record).toEqual(extra);
    expect(checkChain(entries)).toEqual([]);
  });

  it("refuses when a logged record changed or disappeared in the database", () => {
    const changed = appendFromDatabase(log, [
      records[0]!,
      { ...records[1]!, contentHashAfter: "swapped" },
      records[2]!,
    ]);
    expect(changed.problems).toEqual([
      "record pcar-2 in the database differs from the logged copy.",
    ]);
    const deleted = appendFromDatabase(log, [records[0]!, records[2]!]);
    expect(deleted.problems).toEqual([
      "record pcar-2 is in the log but no longer in the database.",
    ]);
  });

  it("hashes policy content the way the server does", async () => {
    const content = {
      name: "release-with-approval",
      version: "1.2.0",
      rules: [{ id: "a" }],
    };
    expect(sha256Hex(content)).toBe(await crypto.hashPolicyContent(content));
  });

  it("reports policy files with no approval or a different approved content", async () => {
    const content = { name: "release-with-approval", rules: [] };
    const hash = await crypto.hashPolicyContent(content);
    const approved = appendFromDatabase(
      [],
      [{ ...records[0]!, contentHashAfter: hash }],
    ).entries;
    expect(
      checkPolicyCoverage(
        approved,
        new Map([["release-with-approval/1.2.0", content]]),
      ),
    ).toEqual([]);
    expect(
      checkPolicyCoverage(
        approved,
        new Map<string, unknown>([
          [
            "release-with-approval/1.2.0",
            { ...content, rules: [{ id: "new" }] },
          ],
          ["example-post-message/1.1.0", {}],
        ]),
      ),
    ).toEqual([
      "policies/example-post-message/1.1.0/policy.json has no approval in the log.",
      "policies/release-with-approval/1.2.0/policy.json does not match its latest logged approval.",
    ]);
  });
});

describe("the approver key ID is part of the signed record", () => {
  it("verifies a record signed with an approverKeyId, and reads the field back", async () => {
    const draft = {
      policyChangeApprovalRecordId: "pcar-approver",
      pendingPolicyChangeId: "ppc-approver",
      policyName: "release-with-approval",
      policyVersion: "1.2.0",
      proposedBy: "human-maker",
      approvedBy: "human-checker",
      approverKeyId: "approver-key-1",
      proposedAt: new Date(Date.UTC(2026, 8, 1, 0, 9)),
      approvedAt: new Date(Date.UTC(2026, 8, 1, 1, 9)),
      contentHashAfter: "hash-approver",
    } as PolicyChangeApprovalRecord;
    const signature = await crypto.sign(draft);
    const record = recordFromRow({
      policy_change_approval_record_id: draft.policyChangeApprovalRecordId,
      pending_policy_change_id: draft.pendingPolicyChangeId,
      policy_name: draft.policyName,
      policy_version: draft.policyVersion,
      proposed_by: draft.proposedBy,
      approved_by: draft.approvedBy,
      approver_key_id: "approver-key-1",
      proposed_at: draft.proposedAt.toISOString().replace("Z", "+00:00"),
      approved_at: draft.approvedAt.toISOString().replace("Z", "+00:00"),
      content_hash_before: null,
      content_hash_after: draft.contentHashAfter,
      previous_record_hash: null,
      signature_json: JSON.parse(JSON.stringify(signature)),
    });
    expect(record.approverKeyId).toBe("approver-key-1");
    expect(verifyRecordSignature(record, keys)).toBe(true);
  });
});
