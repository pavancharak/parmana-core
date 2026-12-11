import { describe, expect, it } from "vitest";
import { policyV2 } from "@parmana/policy";

import {
  PolicyV2DecisionService,
  type PolicyV2StateStore,
} from "../../src/policyV2/policyV2Decisions.js";

/**
 * Known gaps in policy version 2, written as tests.
 *
 * Each gap has two parts:
 *  - a normal test that proves the setup works, so a broken fixture fails loudly;
 *  - a `it.fails` test that asserts the behaviour we want. It passes while the gap exists.
 *    When the gap is fixed the assertion holds, `it.fails` reports a failure, and the test
 *    must be changed from `it.fails` to `it`. That flip is the signal that the gap is closed.
 *
 * `it.fails` passes on any thrown error, so the setup tests above it are what keep a broken
 * fixture from looking like a fixed gap.
 */

const NOW = new Date("2026-11-17T10:00:00Z");
const CAPABILITY = "erp:pay-invoice";

/** In-memory store with the same version and chain rules as the Postgres one. */
function memoryStore() {
  const state = new Map<string, { body: unknown; version: number }>();
  const evidence: policyV2.evidence.EvidenceRecord[] = [];
  // Nonces recorded by committed decisions, as the Postgres store records them.
  const usedNonces = new Set<string>();
  return {
    async load<T>(component: string) {
      return state.get(component) as { body: T; version: number } | undefined;
    },
    async save(component: string, body: unknown, readVersion: number) {
      const current = state.get(component)?.version ?? 0;
      if (current !== readVersion) {
        throw new policyV2.persistence.PersistenceConflictError(
          `${component} changed since it was read.`,
        );
      }
      state.set(component, { body, version: current + 1 });
      return current + 1;
    },
    // Sequential tests: nothing else runs for a capability, so the lock passes straight through.
    async withCapabilityLock<T>(_capability: string, decide: () => Promise<T>) {
      return decide();
    },
    async commitDecision(commit: policyV2.persistence.DecisionCommit) {
      const last = evidence.at(-1)?.hash ?? "genesis";
      if (commit.record.prevHash !== last) {
        throw new policyV2.persistence.PersistenceConflictError(
          "Does not link.",
        );
      }
      for (const component of ["review", "alerts"] as const) {
        const written = commit[component];
        if (
          written !== undefined &&
          (state.get(component)?.version ?? 0) !== written.readVersion
        ) {
          throw new policyV2.persistence.PersistenceConflictError(
            `${component} changed.`,
          );
        }
      }
      for (const n of commit.nonces ?? []) {
        if (usedNonces.has(n.nonce))
          throw new policyV2.persistence.PersistenceConflictError(
            "A nonce in this decision has already been used.",
          );
      }
      evidence.push(commit.record);
      for (const n of commit.nonces ?? []) usedNonces.add(n.nonce);
      for (const component of ["review", "alerts"] as const) {
        const written = commit[component];
        if (written !== undefined) {
          state.set(component, {
            body: written.body,
            version: written.readVersion + 1,
          });
        }
      }
    },
    async appendEvidence(record: policyV2.evidence.EvidenceRecord) {
      evidence.push(record);
    },
    async commitSnapshots(commit: policyV2.persistence.SnapshotCommit) {
      for (const component of ["review", "alerts"] as const) {
        const written = commit[component];
        if (written !== undefined) {
          state.set(component, {
            body: written.body,
            version: written.readVersion + 1,
          });
        }
      }
    },
    async readEvidence() {
      return [...evidence];
    },
  };
}

/**
 * An approved policy whose only non-reject rule is a review, triggered by an untrusted
 * boolean the caller sends. The review rule is the first tier, so a flagged request is held.
 */
async function approvedReviewStore() {
  const owner: policyV2.register.Person = {
    id: "owner-1",
    roles: ["parmana-owner"],
  };
  const register = new policyV2.register.PolicyRegister(() => NOW);
  register.bootstrapOwner("owner-1");
  register.grantRole(owner, "action-1", "action-owner");
  register.grantRole(owner, "second-1", "second-approver");
  register.grantRole(owner, "gate-1", "operator");
  register.grantRole(owner, "gate-1", "gate-owner");
  register.grantRole(owner, "gate-2", "operator");
  register.grantRole(owner, "gate-2", "gate-owner");
  register.registerAction(
    {
      capability: CAPABILITY,
      owner: "action-1",
      successor: "action-2",
      reviewers: ["rev-1", "rev-2", "rev-3"],
      review: { reviewWindowBusinessDays: 1, approvalValidityMinutes: 15 },
    },
    owner,
  );
  // The go-live gate needs a recorded test for every tier the policy uses: review and reject here.
  register.recordTest(CAPABILITY, "reject", {
    id: "gate-1",
    roles: ["gate-owner"],
  });
  register.recordTest(CAPABILITY, "review", {
    id: "gate-1",
    roles: ["gate-owner"],
  });
  const policy = {
    policyId: "flagged-review",
    policyVersion: "2.0.0",
    schemaVersion: "2.0.0",
    capability: CAPABILITY,
    description: "Holds flagged requests for review, rejects the rest.",
    owner: "finance-owner",
    signals: {
      riskFlag: { type: "boolean", provenance: "untrusted" },
    },
    review: { reviewWindowBusinessDays: 1, approvalValidityMinutes: 15 },
    rules: [
      {
        id: "review-flagged",
        tier: "review",
        when: { fact: "riskFlag", operator: "is_true" },
        outcome: { action: "review", reason: "Flagged for review." },
      },
      {
        id: "reject-all",
        tier: "reject",
        when: { always: true },
        outcome: { action: "reject", reason: "Rejected." },
      },
    ],
  };
  register.proposePolicy(policy, { id: "action-1", roles: [] });
  register.approvePolicy(CAPABILITY, "2.0.0", {
    id: "second-1",
    roles: ["second-approver"],
  });
  register.runGoLive(CAPABILITY, { id: "gate-1", roles: ["gate-owner"] });

  const store = memoryStore();
  await store.save("register", register.snapshot(), 0);
  return store as unknown as PolicyV2StateStore;
}

function serviceFor(store: PolicyV2StateStore): PolicyV2DecisionService {
  return new PolicyV2DecisionService({
    store,
    enabledCapabilities: new Set([CAPABILITY]),
    sources: async () => {
      throw new Error("no source");
    },
    now: () => NOW,
  });
}

const FLAGGED = {
  capability: CAPABILITY,
  transactionId: "tx-1",
  target: "invoice-1",
  parameters: {},
  signals: { riskFlag: true },
};

describe("policy v2 gap: repeated requests", () => {
  it("setup: a flagged request is held for review and nothing is released", async () => {
    const response = await serviceFor(await approvedReviewStore()).decide(
      FLAGGED,
      "partner-a",
    );
    expect(response.outcome).toBe("REVIEW");
    expect(response.released).toBe(false);
    expect(response.reviewId).toBeDefined();
  });

  // Fixed: the same held request, sent twice, returns the open item instead of opening another.
  // Was an it.fails gap until the service reused open review items.
  it("an identical held request reuses the open review item", async () => {
    const svc = serviceFor(await approvedReviewStore());
    const first = await svc.decide(FLAGGED, "partner-a");
    const second = await svc.decide(FLAGGED, "partner-a");
    expect(second.reviewId).toBe(first.reviewId);
  });
});

describe("policy v2 gap: cumulative amounts", () => {
  // Marker, not a behaviour test. v1 reserves cumulative amounts on release; v2 has no such
  // reservation. This fails once a reservation function is added to the v2 modules, which is
  // the point at which this gap should be rewritten as a behaviour test.
  it.fails("GAP: v2 has a cumulative amount reservation", () => {
    const exported = [
      ...Object.keys(policyV2.decision),
      ...Object.keys(policyV2.review),
      ...Object.keys(policyV2.approvals),
    ];
    expect(exported.some((name) => /reserv|cumulat/i.test(name))).toBe(true);
  });
});

describe("policy v2: release boundary", () => {
  // This is by design for now, not a gap. The decision response says released: false,
  // and the service never calls an executor. Checked here so the boundary is on record.
  it("never reports a release from the decision service", async () => {
    const approved = await serviceFor(await approvedReviewStore()).decide(
      { ...FLAGGED, signals: { riskFlag: false } },
      "partner-a",
    );
    expect(approved.outcome).toBe("REJECT");
    expect(approved.released).toBe(false);
  });
});
