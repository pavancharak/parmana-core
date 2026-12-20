import { generateKeyPairSync, type KeyObject } from "node:crypto";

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
  // One ledger for the store's lifetime, shared by every service built on it, as the Postgres
  // nonce table is shared by every process.
  const nonceLedger: policyV2.sourceAnswer.NonceStore &
    policyV2.sourceAnswer.NonceLedger = {
    async consume(nonce: string) {
      if (usedNonces.has(nonce)) return false;
      usedNonces.add(nonce);
      return true;
    },
    async isConsumed(nonce: string) {
      return usedNonces.has(nonce);
    },
  };
  const idempotent = new Map<string, policyV2.persistence.IdempotencyEntry>();
  const capabilityQueue = new Map<string, Promise<unknown>>();
  return {
    evidence,
    usedNonces,
    nonceLedger,
    async findDecision(caller: string, key: string, now: Date) {
      const entry = idempotent.get(`${caller}\u0000${key}`);
      return entry !== undefined && entry.expiresAt > now ? entry : undefined;
    },
    async withCapabilityLock<T>(capability: string, decide: () => Promise<T>) {
      const previous = capabilityQueue.get(capability) ?? Promise.resolve();
      const run = previous.then(decide, decide);
      capabilityQueue.set(
        capability,
        run.then(
          () => undefined,
          () => undefined,
        ),
      );
      return run;
    },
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
      const slot = commit.idempotency
        ? `${commit.idempotency.caller}\u0000${commit.idempotency.key}`
        : undefined;
      const held = slot !== undefined ? idempotent.get(slot) : undefined;
      if (
        held !== undefined &&
        commit.idempotency !== undefined &&
        held.expiresAt > commit.idempotency.storedAt
      )
        throw new policyV2.persistence.PersistenceConflictError(
          "This idempotency key was just used by another request.",
        );
      evidence.push(commit.record);
      for (const n of commit.nonces ?? []) usedNonces.add(n.nonce);
      if (slot !== undefined && commit.idempotency)
        idempotent.set(slot, commit.idempotency);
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

export const APPROVER = "finance-lead-1";
export const APPROVER_KEY = "finance-lead-1-key";
export const APPROVED_TARGET = "invoice-1";
export const SOURCE = "accounts";
export const SOURCE_KEY = "accounts-key";
const approverPair = generateKeyPairSync("ed25519");
const sourcePair = generateKeyPairSync("ed25519");
const pemOf = (key: KeyObject) =>
  key.export({ type: "spki", format: "pem" }).toString();

/**
 * An approve-tier policy (tier 2, which may read sourced facts): a payment is approved only when
 * the accounts source confirms the action is permitted and the finance approver has signed its
 * exact amount. Everything else is rejected.
 */
const APPROVAL_POLICY = {
  policyId: "payment-approval",
  policyVersion: "2.0.0",
  schemaVersion: "2.0.0",
  capability: CAPABILITY,
  description:
    "Approves a payment only when the accounts source confirms it is permitted and the finance approver has signed its exact amount.",
  owner: "action-1",
  signals: {
    actionPermitted: {
      type: "boolean",
      provenance: "sourced",
      source: SOURCE,
      claim: "action.permitted",
      subject: "target",
      maxAgeSeconds: 60,
    },
    invoiceAmount: { type: "number", provenance: "untrusted", unit: "USD" },
    financeApproval: {
      type: "approval",
      provenance: "approved",
      approvalFor: { resourceId: "target", value: "invoiceAmount" },
      scope: "exact",
    },
  },
  review: { reviewWindowBusinessDays: 1, approvalValidityMinutes: 15 },
  rules: [
    {
      id: "approve-permitted-and-signed",
      tier: "tier2",
      when: {
        all: [
          { fact: "actionPermitted", operator: "is_true" },
          { fact: "financeApproval", operator: "is_true" },
        ],
      },
      outcome: {
        action: "approve",
        reason:
          "The source confirms the action and the finance approver signed this amount.",
      },
    },
    {
      id: "reject-all",
      tier: "reject",
      when: { always: true },
      outcome: { action: "reject", reason: "Rejected." },
    },
  ],
};

/**
 * A register whose approve-tier policy is live, with the accounts source and one active approver
 * key. The owner proposes each, and a second approver confirms it, as the register requires.
 */
export function approvalRegister(): policyV2.register.PolicyRegister {
  const owner: policyV2.register.Person = {
    id: "owner-1",
    roles: ["parmana-owner"],
  };
  const second: policyV2.register.Person = {
    id: "second-1",
    roles: ["second-approver"],
  };
  const gate: policyV2.register.Person = {
    id: "gate-1",
    roles: ["gate-owner"],
  };
  const sourceOwner: policyV2.register.Person = {
    id: "src-owner",
    roles: ["source-owner"],
  };
  const register = new policyV2.register.PolicyRegister(() => NOW);
  register.bootstrapOwner("owner-1");
  register.grantRole(owner, "action-1", "action-owner");
  register.grantRole(owner, "second-1", "second-approver");
  register.grantRole(owner, "gate-1", "operator");
  register.grantRole(owner, "gate-1", "gate-owner");
  register.grantRole(owner, "gate-2", "operator");
  register.grantRole(owner, "gate-2", "gate-owner");
  register.proposeSource(
    {
      name: SOURCE,
      dataOwner: "owner",
      signer: { kind: "system" },
      keyId: SOURCE_KEY,
      publicKeyPem: pemOf(sourcePair.publicKey),
      claims: { "action.permitted": "" },
      canApprove: false,
    },
    sourceOwner,
  );
  register.approveSource(SOURCE, second);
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
  register.proposeApproverKey(
    {
      approverId: APPROVER,
      keyId: APPROVER_KEY,
      publicKeyPem: pemOf(approverPair.publicKey),
    },
    owner,
  );
  register.approveApproverKey(APPROVER, APPROVER_KEY, second);
  register.proposePolicy(APPROVAL_POLICY, { id: "action-1", roles: [] });
  register.approvePolicy(CAPABILITY, "2.0.0", second);
  register.recordTest(CAPABILITY, "reject", gate);
  register.recordTest(CAPABILITY, "tier2", gate);
  register.runGoLive(CAPABILITY, gate);
  return register;
}

/** Answers the decision's source queries with a signed answer from the accounts source. */
export function accountsSource(): policyV2.decision.SourceClient {
  return async (query) => {
    const nonce = `n-${Math.random().toString(36).slice(2)}`;
    return {
      issued: {
        source: query.source,
        signalKey: query.signalKey,
        claim: query.claim,
        subject: query.subject,
        action: query.action,
        transactionId: query.transactionId,
        nonce,
        expiresAt: new Date(NOW.getTime() + 86_400_000).toISOString(),
      },
      envelope: policyV2.sourceAnswer.signSourceAnswer(
        {
          version: 2,
          source: query.source,
          nonce,
          signalKey: query.signalKey,
          claim: query.claim,
          subject: query.subject,
          status: "observed",
          value: true,
          observedAt: new Date(NOW.getTime() - 1_000).toISOString(),
        },
        sourcePair.privateKey,
        SOURCE_KEY,
      ),
    };
  };
}

/** An approval, signed by the approver, for the exact amount shown on the target. */
export async function signedApproval(
  amount: number,
  nonce: string,
): Promise<unknown> {
  const view = {
    capability: CAPABILITY,
    target: APPROVED_TARGET,
    values: { invoiceAmount: { value: amount, provenance: "untrusted" } },
    missing: [],
    callerReason: "Invoice due.",
  } as unknown as policyV2.approvals.ApprovalView;
  return policyV2.approvals.signApproval({
    view,
    signal: "invoiceAmount",
    value: amount,
    confirmation: {
      digest: policyV2.approvals.viewDigest(view),
      confirmedAt: NOW.toISOString(),
      approverId: APPROVER,
    },
    approverId: APPROVER,
    keyId: APPROVER_KEY,
    privateKey: approverPair.privateKey,
    validityMinutes: 15,
    nonce,
    now: NOW,
  });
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

/** A service whose sources answer from the accounts source, sharing the store's nonce ledger. */
export function approvalServiceFor(store: {
  readonly nonceLedger: policyV2.sourceAnswer.NonceStore &
    policyV2.sourceAnswer.NonceLedger;
}): PolicyV2DecisionService {
  return new PolicyV2DecisionService({
    store: store as unknown as PolicyV2StateStore,
    enabledCapabilities: new Set([CAPABILITY]),
    sources: accountsSource(),
    nonces: store.nonceLedger,
    now: () => NOW,
  });
}
