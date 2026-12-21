/**
 * The exact fields of a Policy Change Approval Record that the server
 * signs. This is the single definition of those bytes: the server
 * (PolicyChangeCrypto) signs and verifies through it, and the public
 * governance log verifier (scripts/policy-approval-log) checks against
 * it. Keeping one definition means a new signed field cannot be added
 * on one side only, which is how the export's verifier fell behind
 * when stepUpAuthorization (D40) was added.
 *
 * Optional fields that are absent are left out of the canonical bytes
 * by the serializer, so records written before a field existed keep
 * the bytes they were signed with.
 */
export interface CanonicalPolicyChangeFields {
  readonly policyChangeApprovalRecordId: string;
  readonly pendingPolicyChangeId: string;
  readonly policyName: string;
  readonly policyVersion: string;
  readonly proposedBy: string;
  readonly approvedBy: string;
  readonly approverKeyId?: string;
  readonly proposedAt: Date | string;
  readonly approvedAt: Date | string;
  readonly contentHashBefore?: string;
  readonly contentHashAfter: string;
  readonly previousRecordHash?: string;
  /** D40. Absent on records written before it existed. */
  readonly stepUpAuthorization?: unknown;
}

export function canonicalPolicyChangeApprovalRecord(
  record: CanonicalPolicyChangeFields,
) {
  return {
    policyChangeApprovalRecordId: record.policyChangeApprovalRecordId,
    pendingPolicyChangeId: record.pendingPolicyChangeId,
    policyName: record.policyName,
    policyVersion: record.policyVersion,
    proposedBy: record.proposedBy,
    approvedBy: record.approvedBy,
    approverKeyId: record.approverKeyId,
    proposedAt: record.proposedAt,
    approvedAt: record.approvedAt,
    contentHashBefore: record.contentHashBefore,
    contentHashAfter: record.contentHashAfter,
    previousRecordHash: record.previousRecordHash,
    stepUpAuthorization: record.stepUpAuthorization,
  };
}
