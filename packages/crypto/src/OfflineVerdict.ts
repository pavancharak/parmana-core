import {
  verifyExecutionIntentOffline,
  verifyExecutionTrustRecordOffline,
} from "./OfflineVerifier.js";
import type { OfflineVerificationResult } from "./OfflineVerifier.js";

import type { ExecutionIntent, ExecutionTrustRecord } from "@parmana/shared";

/**
 * What an offline verification established (gap P4).
 *
 * - VALID: every check the caller asked for passed.
 * - VALID_PARTIAL: the checks passed, but a check that could have run did not (listed in `partial`).
 * - INVALID: a check failed.
 *
 * This module is a reporting layer over OfflineVerifier.ts. It does not change what is verified,
 * and it lives outside the frozen cryptographic core (D8), so the frozen file and its hash are unchanged.
 */
export type OfflineVerdict = "VALID" | "VALID_PARTIAL" | "INVALID";

export interface OfflineVerdictResult extends OfflineVerificationResult {
  readonly verdict: OfflineVerdict;
  readonly partial: readonly string[];
}

export type TrustRecordVerificationOptions = NonNullable<
  Parameters<typeof verifyExecutionTrustRecordOffline>[2]
>;

export const KEY_VALIDITY_NOT_CHECKED =
  "KEY_VALIDITY_NOT_CHECKED: no key validity windows were supplied (D30)";
export const INTENT_KEY_VALIDITY_NOT_CHECKED =
  "KEY_VALIDITY_NOT_CHECKED: intents have no key validity windows (D30)";

/** VALID only when nothing was skipped; otherwise a valid result is VALID_PARTIAL. */
export function verdictOf(
  result: Pick<OfflineVerificationResult, "valid">,
  partial: readonly string[],
): { readonly verdict: OfflineVerdict; readonly partial: readonly string[] } {
  if (!result.valid) {
    return { verdict: "INVALID", partial: [] };
  }
  return partial.length > 0
    ? { verdict: "VALID_PARTIAL", partial }
    : { verdict: "VALID", partial: [] };
}

/** Verifies an Execution Trust Record and reports a verdict. Key validity (D30) is checked when windows are supplied. */
export async function verifyTrustRecordWithVerdict(
  trustRecord: ExecutionTrustRecord,
  publicKeys: Readonly<Record<string, string>>,
  options: TrustRecordVerificationOptions = {},
): Promise<OfflineVerdictResult> {
  const result = await verifyExecutionTrustRecordOffline(
    trustRecord,
    publicKeys,
    options,
  );
  const partial =
    options.keyValidity === undefined ? [KEY_VALIDITY_NOT_CHECKED] : [];
  return { ...result, ...verdictOf(result, partial) };
}

/** Verifies an Execution Intent and reports a verdict. Intents carry no key validity windows, so a valid intent is VALID_PARTIAL. */
export async function verifyIntentWithVerdict(
  intent: ExecutionIntent,
  publicKeys: Readonly<Record<string, string>>,
): Promise<OfflineVerdictResult> {
  const result = await verifyExecutionIntentOffline(intent, publicKeys);
  return {
    ...result,
    ...verdictOf(result, [INTENT_KEY_VALIDITY_NOT_CHECKED]),
  };
}
