import { policyV2 } from "@parmana/policy";

import {
  PolicyV2DecisionService,
  type PolicyV2StateStore,
} from "../../src/policyV2/policyV2Decisions.js";

/**
 * Shared in-memory fixtures for the policy version 2 decision service. The store has the same
 * version and chain rules as the Postgres one, and records nonces at commit as it does.
 */

export const NOW = new Date("2026-11-17T10:00:00Z");
export const CAPABILITY = "erp:pay-invoice";

/** A request for a policy that holds a flagged request for review and rejects the rest. */
export const FLAGGED = {
  capability: CAPABILITY,
  transactionId: "tx-1",
  target: "invoice-1",
  parameters: {},
  signals: { riskFlag: true },
};

export function memoryStore() {
  const state = new Map<string, { body: unknown; version: number }>();
  const evidence: policyV2.evidence.EvidenceRecord[] = [];
  const usedNonces = new Set<string>();
  return {
    evidence,
    usedNonces,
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
 * An approved policy whose only non-reject rule is a review, triggered by an untrusted boolean the
 * caller sends. The go-live gate needs a recorded test for each tier the policy uses.
 */
export function approvedReviewRegister(): policyV2.register.PolicyRegister {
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
  return register;
}

/** The approved register, saved into a fresh in-memory store. */
export async function approvedReviewStore(): Promise<
  ReturnType<typeof memoryStore>
> {
  const store = memoryStore();
  await store.save("register", approvedReviewRegister().snapshot(), 0);
  return store;
}

export function serviceFor(store: object): PolicyV2DecisionService {
  return new PolicyV2DecisionService({
    store: store as unknown as PolicyV2StateStore,
    enabledCapabilities: new Set([CAPABILITY]),
    sources: async () => {
      throw new Error("no source");
    },
    now: () => NOW,
  });
}
