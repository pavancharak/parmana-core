import { BusinessTransaction } from "./business-transaction.js";
import { Execution } from "./execution.js";
import { Verification } from "./verification.js";
import { Receipt } from "./receipt.js";
import { SignatureEntry } from "./signature-entry.js";
import type { AnySignedExecutionAuthorization } from "./execution-authorization.js";
import type { AnySignedApproval } from "./approval-artifact.js";
import { EvidenceAnchor } from "./evidence-anchor.js";
import type { HashAlgorithm } from "../config/CryptoAlgorithms.js";

/**
 * Parmana Trust Core
 *
 * Execution Trust Record
 *
 * Canonical immutable record representing everything
 * Parmana knows about a Business Transaction.
 *
 * The Execution Trust Record is the authoritative
 * source for replay, verification, audit, and
 * receipt generation.
 */
export interface ExecutionTrustRecord {
  /**
   * Unique Execution Trust Record identifier.
   */
  readonly trustRecordId: string;

  /**
   * Business Transaction identifier.
   */
  readonly businessTransactionId: string;

  /**
   * Canonical Business Transaction.
   */
  readonly transaction: BusinessTransaction;

  /**
   * Execution history.
   *
   * Multiple Executions may exist for long-running
   * workflows, retries, or future execution models.
   */
  readonly executions: readonly Execution[];

  /**
   * Verification history.
   *
   * Every verification produces a new immutable
   * Verification artifact.
   */
  readonly verifications: readonly Verification[];

  /**
   * Receipt history.
   *
   * Receipts are immutable cryptographic attestations
   * of Execution Trust Record state.
   */
  readonly receipts: readonly Receipt[];

  /**
   * The Signed Execution Authorization the Execution Gateway accepted
   * for this transaction -- the exact nonce, expiry, businessTransaction/
   * policy/signals hashes, and signature ExecutionGateway.verify()
   * checked before dispatching to a connector.
   *
   * Absent for any Trust Record built before this field existed, or
   * for a transaction that never reached execution (e.g. a policy
   * rejection, which never produces an authorization at all). Absent
   * is not a defect: it means "no authorization exists for this
   * record," not "one exists but wasn't captured." A present value is
   * included in the canonical hash/signature (see
   * VerificationCrypto.canonicalRecord()) so a loaded record's
   * authorization cannot be swapped or stripped without invalidating
   * trustRecordHash/signature -- verified independently of the
   * authorization's own embedded signature, which an auditor can also
   * check on its own terms via AuthorizationVerifier (@parmana/crypto).
   */
  readonly authorization?: AnySignedExecutionAuthorization;

  /**
   * The signed approvals the action relied on, in full (D39): each is the
   * artifact the approver signed, which the approval signal verified before
   * the authorization was issued. Absent when no approval was used. A record
   * that carries one is covered by the whole-record signature, so an approval
   * cannot be swapped or stripped without breaking it, and an approval that
   * does not verify refuses the record at verification.
   */
  readonly approvals?: readonly AnySignedApproval[];

  /**
   * Canonical hash of the Execution Trust Record.
   *
   * Computed over the canonical serialized form of
   * this aggregate.
   */
  readonly trustRecordHash: string;

  /**
   * Cryptographic signature over the canonical
   * Execution Trust Record.
   *
   * This proves the Trust Record was produced by
   * Parmana and has not been modified since signing.
   */

  /**
   * Envelope schema version (Hybrid Signature Support milestone,
   * Phase A). Absent means schema v1: exactly today's shape,
   * `signature` is the sole cryptographic attestation. Present and
   * >= 2 means `signatures` (below) was populated at signing time and
   * MUST be independently verified in full -- see
   * HybridSignatureProvider (@parmana/crypto). Optional rather than
   * defaulted so every pre-existing construction site (including
   * historical records already in storage) keeps compiling and
   * verifying unchanged; readers MUST treat an absent value as v1.
   */
  readonly schemaVersion?: number;

  /**
   * Hash algorithm that produced `trustRecordHash` (decision D28). Set
   * before the record is signed, so the whole-record signatures cover it.
   * Required on schema version 3 records: a verifier rejects a v3 record
   * that omits it, or names a hash it does not implement. Optional in the
   * type only so that records written before D28 still type-check.
   */
  readonly hashAlgorithm?: HashAlgorithm;

  /**
   * Additional signatures over this record, one per algorithm,
   * produced only when CRYPTO_MODE=hybrid was active at signing time.
   * `signature` above remains the authoritative single-algorithm
   * attestation (unchanged, always present); this array is additive
   * proof that a second, independent algorithm also signed the same
   * content. A verifier that finds this array non-empty MUST require
   * every entry to verify -- a missing or malformed entry is a
   * rejection, never a silent fallback to `signature` alone.
   */
  readonly signatures?: readonly SignatureEntry[];

  /**
   * UTC timestamp when the Execution Trust Record
   * was first created.
   */
  readonly createdAt: Date;

  /**
   * UTC timestamp when the Execution Trust Record
   * was last extended with a new immutable artifact.
   */
  readonly updatedAt: Date;

  /**
   * Explicit binding artifact linking policy-governance provenance
   * (transaction.policy.contentHash/governanceAnchor, G-24/G-45) to
   * what a connector actually did (executions[].evidence.attributes.connector,
   * G-46) -- see EvidenceAnchor's own doc comment
   * (docs/internal/VERIFICATION-GAPS.md G-45's residual "Record 3 is outside
   * all three [policy-governance] mechanisms" note). Absent on a
   * Trust Record built before this field existed.
   */
  readonly evidenceAnchor?: EvidenceAnchor;
}
