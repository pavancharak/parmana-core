/**
 * Canonical execution evidence.
 *
 * Evidence returned by the enterprise execution
 * system after executing a Parmana-approved
 * BusinessTransaction.
 */
/**
 * What happened to an execution (D45): it succeeded, it failed, or it is
 * not known whether it ran (for example, the response was lost).
 */
export type EvidenceOutcome = "success" | "failed" | "unknown";

/**
 * The outcome of an evidence record. A record made before D45 has only the
 * boolean success: true reads as success, false as failed.
 */
export function evidenceOutcome(
  evidence: Pick<ExecutionEvidence, "success" | "outcome">,
): EvidenceOutcome {
  if (evidence.outcome !== undefined) {
    return evidence.outcome;
  }

  return evidence.success ? "success" : "failed";
}

export interface ExecutionEvidence {
  /**
   * BusinessTransaction this evidence belongs to.
   */
  readonly businessTransactionId: string;

  /**
   * Action actually executed.
   */
  readonly action: string;

  /**
   * Target actually executed.
   */
  readonly target: string;

  /**
   * Parameters actually used.
   */
  readonly parameters: Readonly<Record<string, unknown>>;

  /**
   * Whether execution succeeded. Kept for records made before D45; new
   * records set it to outcome === "success".
   */
  readonly success: boolean;

  /**
   * The explicit outcome (D45). Absent on records made before D45, which
   * read through evidenceOutcome.
   */
  readonly outcome?: "success" | "failed" | "unknown";

  /**
   * UTC execution timestamp.
   */
  readonly executedAt: Date;

  /**
   * Optional execution-system-specific evidence.
   */
  readonly attributes?: Readonly<Record<string, unknown>>;

  /**
   * Correspondence between the authorization and the content that was
   * dispatched. Absent on records written before this field existed; such
   * records are reported as "not checked", never as passed.
   */
  readonly correspondence?: ExecutionCorrespondence;
}

/**
 * Hash-level correspondence between an authorization and the dispatched
 * content. The dispatched hash is computed over the exact canonical content
 * passed to the connector, not over a redacted summary.
 */
export interface ExecutionCorrespondence {
  /** Version of this correspondence record. */
  readonly schemaVersion: 1;

  /** Nonce of the authorization this execution relied on. */
  readonly authorizationNonce: string;

  /** Authorization's businessTransactionHash (canonical content hash). */
  readonly authorizedContentHash: string;

  /** Canonical hash of the content actually passed to the connector. */
  readonly dispatchedContentHash: string;

  /** Policy content hash the authorization was signed against, when bound. */
  readonly policyContentHash?: string;

  /** Authority grant identifier the authorization relied on, when present. */
  readonly authorityGrantId?: string;

  /**
   * Where the dispatched hash was taken: "connector-wire" when the connector
   * hashed the body it sent, "gateway" when the gateway hashed the verified
   * content it handed over. Absent on records written before this field.
   */
  readonly dispatchedHashSource?: "gateway" | "connector-wire";

  /**
   * Context digest the authorization committed to, copied from the signed
   * authorization. Absent when the authorization carried none. Parmana does
   * not check the context itself; this only shows which one was signed.
   */
  readonly contextDigest?: string;
}
