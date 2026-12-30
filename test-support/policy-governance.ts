import { randomUUID } from "node:crypto";
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";

import { PolicyChangeCrypto } from "@parmana/crypto";
import { FilePolicyRepository } from "@parmana/policy";
import type { Policy, PolicyRepository } from "@parmana/policy";
import {
  ConflictError,
  PendingPolicyChangeStatus,
  type PendingPolicyChange,
} from "@parmana/shared";

import { PolicyChangeApprovalService } from "../packages/api/src/governance/PolicyChangeApprovalService.js";
import {
  pendingPolicyChangeRepository,
  policyChangeApprovalRecordRepository,
} from "../packages/api/src/repositories.js";
import { LOCAL_APPROVAL_KEY_PINS } from "./policy-approval-pins.js";

/**
 * TEST DATA ONLY. Never imported by production code.
 *
 * Seeds a signed policy-governance approval record for every policy version
 * under the policy directory, through the real PolicyChangeApprovalService,
 * into the same approval repository the runtime reads. Executions in tests
 * are then governed exactly as in production (D19). The maker and checker
 * are fixture identities, and the policy files are not rewritten: the save
 * step is a no-op.
 */
const FIXTURE_MAKER = "test-fixture-maker";
const FIXTURE_CHECKER = "test-fixture-checker";

/**
 * Several test files seed the same database in parallel, and the database
 * allows one open PENDING_APPROVAL change per policy version. A seed that
 * finds the slot taken waits for the other seed to finish, rather than
 * failing. If the slot stays taken past the wait, the open change is a
 * leftover from an earlier run and is closed, so the run is not blocked by
 * its own history.
 */
const CLAIM_WAIT_MS = 10_000;
const CLAIM_POLL_MS = 100;

let approvalCounter = 0;
const RUN_ID = randomUUID();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function closeOpenChange(
  pendingPolicyChangeId: string,
  reason: string,
): Promise<void> {
  try {
    await pendingPolicyChangeRepository.resolve(pendingPolicyChangeId, {
      outcome: "rejected",
      resolvedBy: FIXTURE_CHECKER,
      rejectionReason: reason,
    });
  } catch {
    // Already resolved by someone else. Nothing is left open, so nothing to do.
  }
}

async function createWhenSlotFree(change: PendingPolicyChange): Promise<void> {
  const deadline = Date.now() + CLAIM_WAIT_MS;

  for (;;) {
    try {
      await pendingPolicyChangeRepository.create(change);
      return;
    } catch (error) {
      if (!(error instanceof ConflictError)) {
        throw error;
      }

      if (Date.now() < deadline) {
        await sleep(CLAIM_POLL_MS);
        continue;
      }

      const stale = await pendingPolicyChangeRepository.findPending(
        change.policyName,
        change.policyVersion,
      );
      if (stale) {
        await closeOpenChange(
          stale.pendingPolicyChangeId,
          "test fixture: closed a change left open by an earlier run",
        );
      }
      // Try once more now that the slot is free; if another seed took it
      // in the meantime, the conflict is thrown again rather than hidden.
      await pendingPolicyChangeRepository.create(change);
      return;
    }
  }
}

function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10));
  const pb = b.split(".").map((n) => Number.parseInt(n, 10));
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

function policyService(policyDir: string): {
  base: FilePolicyRepository;
  service: PolicyChangeApprovalService;
} {
  const base = new FilePolicyRepository(policyDir);

  const readOnly: PolicyRepository = {
    load: (name, version) => base.load(name, version),
    save: async () => undefined,
  };

  return {
    base,
    service: new PolicyChangeApprovalService({
      policyRepository: readOnly,
      policyChangeCrypto: new PolicyChangeCrypto(LOCAL_APPROVAL_KEY_PINS),
      policyChangeApprovalRecordRepository,
    }),
  };
}

function policyDirectory(): string {
  return path.resolve(
    process.cwd(),
    process.env.PARMANA_POLICY_DIR ?? "./policies",
  );
}

/**
 * Approves one policy version, making it the version in effect. Each call
 * uses a new pending change id, so the approval is a new record, not a
 * repeat of an earlier one. A version approved earlier is superseded by a
 * later approval of the same policy name (PolicyGovernanceExecutionVerifier).
 */
export async function approvePolicyVersion(
  name: string,
  version: string,
  root: string = policyDirectory(),
): Promise<void> {
  const { base, service } = policyService(root);
  const policy: Policy = await base.load(name, version);

  approvalCounter += 1;

  const change: PendingPolicyChange = {
    // Unique per process and per run. A counter alone repeats across runs, and the
    // table is append-only, so a second run on the same database would collide.
    pendingPolicyChangeId: `test-ppc-${name}-${version}-${approvalCounter}-${RUN_ID}`,
    policyName: name,
    policyVersion: version,
    proposedContent:
      policy as unknown as PendingPolicyChange["proposedContent"],
    proposedBy: FIXTURE_MAKER,
    proposedAt: new Date("2026-11-14T00:00:00.000Z"),
    status: PendingPolicyChangeStatus.PENDING_APPROVAL,
    reason: "test fixture: seeded policy-governance approval",
  };

  // The change is stored before it is approved, as the production flow does.
  // Postgres enforces the approval's reference to it.
  await createWhenSlotFree(change);

  try {
    await service.approve(change, FIXTURE_CHECKER);
    // The approve route records the resolution after the approval (as in
    // pending-policy-changes.ts), so the change is no longer pending.
    await pendingPolicyChangeRepository.resolve(change.pendingPolicyChangeId, {
      outcome: "approved",
      resolvedBy: FIXTURE_CHECKER,
    });
  } catch (error) {
    // Never leave this change open. An open change blocks every later seed
    // of the same version, so a failure here would break the next run too.
    await closeOpenChange(
      change.pendingPolicyChangeId,
      "test fixture: approval did not complete",
    );
    throw error;
  }
}

/**
 * Approves every policy version under the policy directory, in ascending
 * version order, so the highest version of each name is the one in effect.
 * Older versions are superseded, as in production. A test that needs an
 * older version in effect calls approvePolicyVersion for it afterwards.
 */
export async function seedPolicyGovernanceApprovals(): Promise<void> {
  const shippedRoot = policyDirectory();
  const shipped = listPolicyVersions(shippedRoot);

  for (const [name, versions] of shipped) {
    for (const version of versions) {
      await approvePolicyVersion(name, version, shippedRoot);
    }
  }

  // Test-only policies under fixtures/policies are approved too, so a test
  // that runs one of them (for example payment-limit 1.0.0) finds it in effect
  // on a fresh database. A name the shipped directory holds keeps its shipped
  // versions: a fixture copy of it is skipped, so it never supersedes them.
  for (const [name, versions] of listPolicyVersions(fixturePolicyRoot)) {
    if (shipped.has(name)) {
      continue;
    }
    for (const version of versions) {
      await approvePolicyVersion(name, version, fixturePolicyRoot);
    }
  }
}

const fixturePolicyRoot = path.resolve(process.cwd(), "fixtures", "policies");

/** Policy name -> its version directories, in ascending version order. */
function listPolicyVersions(root: string): Map<string, string[]> {
  const found = new Map<string, string[]>();

  if (!existsSync(root)) {
    return found;
  }

  for (const name of readdirSync(root, { withFileTypes: true })) {
    if (!name.isDirectory()) {
      continue;
    }

    const versions = readdirSync(path.join(root, name.name), {
      withFileTypes: true,
    })
      .filter((v) => v.isDirectory())
      .map((v) => v.name)
      .sort(compareVersions);

    found.set(name.name, versions);
  }

  return found;
}
