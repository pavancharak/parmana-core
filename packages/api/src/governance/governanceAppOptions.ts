/**
 * The one place that builds core's governance options for createApp.
 *
 * Both entry points call this: startServer.ts (local runs and tests) and
 * api/index.ts (Vercel production). Neither lists these options by hand,
 * so a new governance option cannot be wired into one entry point and missed
 * in the other. tests/unit/composition-root.test.ts enforces that.
 */
import type { ApiKeyEntry } from "@parmana/shared";

import type { PolicyChangeStepUpVerifier } from "../auth/PolicyChangeStepUpVerifier.js";
import { createPolicyChangeStepUpVerifier } from "../bootstrap/createPolicyChangeStepUpVerifier.js";
import { createPolicyChangeApprovalService } from "../bootstrap/createPolicyChangeApprovalService.js";

import type { PolicyChangeApprovalService } from "./PolicyChangeApprovalService.js";
import {
  parsePolicyChangeCheckers,
  type PolicyChangeCheckerScope,
} from "./policyChangeCheckers.js";
import {
  buildCallerPersonIndex,
  type CallerPersonIndex,
} from "./personSeparation.js";

export interface GovernanceAppOptions {
  readonly policyChangeCheckers: PolicyChangeCheckerScope;
  readonly callerPersonIndex: CallerPersonIndex;
  readonly stepUpVerifier?: PolicyChangeStepUpVerifier;
  readonly policyChangeApprovalService?: PolicyChangeApprovalService;
}

export interface GovernanceAppInput {
  /** True only when caller authentication is disabled for local development. */
  readonly callerAuthDisabled: boolean;
  /** The raw POLICY_CHANGE_CHECKERS value. */
  readonly checkersVariable: string | undefined;
  /** The configured API key entries, from PARMANA_API_KEYS. */
  readonly keys: readonly ApiKeyEntry[];
}

export function buildGovernanceAppOptions(
  input: GovernanceAppInput,
): GovernanceAppOptions {
  return {
    policyChangeCheckers: parsePolicyChangeCheckers(input.checkersVariable),
    callerPersonIndex: buildCallerPersonIndex(input.keys),
    ...(input.callerAuthDisabled
      ? {}
      : {
          stepUpVerifier: createPolicyChangeStepUpVerifier(),
          policyChangeApprovalService: createPolicyChangeApprovalService(),
        }),
  };
}
