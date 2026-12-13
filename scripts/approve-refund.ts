import { writeFileSync } from "node:fs";

import { readPolicyValidityCap } from "./approve-action.js";
import {
  parseSignApprovalArguments,
  readRequestFacts,
  signApproval,
  type SignApprovalArguments,
} from "./sign-approval.js";

/**
 * Refund-only approval command (Phase 1 of the manager approval plan).
 *
 * It wraps scripts/sign-approval.ts with fixed rules:
 *   - validity comes from the refund policy's cap for managerApproved, and is
 *     never more than REFUND_APPROVAL_TTL_SECONDS (60 minutes). With no cap in
 *     the policy it is 60 minutes. The --ttl-seconds option is refused.
 *   - --policy-file names the policy the approval is for, and is required.
 *   - a refund approval must name a maximum amount, and the approver must
 *     type the same amount again as --confirm-amount. A mismatch is refused
 *     before anything is signed.
 *
 * Run by the approver on their own machine. It never talks to the API.
 */

export const REFUND_APPROVAL_TTL_SECONDS = 60 * 60;

/** The one action this command approves. Matches the tutorial and the approver capabilities. */
export const REFUND_APPROVAL_ACTION = "payments:refund";

function flagValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 || index + 1 >= args.length ? undefined : args[index + 1];
}

/**
 * The validity for a refund approval: the policy's cap for managerApproved,
 * never more than 60 minutes. A policy with no cap gets the full 60 minutes.
 */
export function refundValiditySeconds(policyFile: string): number {
  const cap = readPolicyValidityCap(policyFile, "managerApproved");

  return cap === undefined
    ? REFUND_APPROVAL_TTL_SECONDS
    : Math.min(cap, REFUND_APPROVAL_TTL_SECONDS);
}

/**
 * Checks the refund rules, then parses the arguments with the given validity
 * (default 60 minutes). The --policy-file flag is not passed on to the shared
 * parser; the caller reads it with refundValiditySeconds.
 */
export function parseRefundApprovalArguments(
  args: string[],
  validitySeconds: number = REFUND_APPROVAL_TTL_SECONDS,
): SignApprovalArguments {
  if (args.includes("--ttl-seconds")) {
    throw new Error(
      `Refund approvals last ${REFUND_APPROVAL_TTL_SECONDS} seconds. --ttl-seconds is not accepted.`,
    );
  }

  const capability = flagValue(args, "--capability") ?? REFUND_APPROVAL_ACTION;

  if (capability !== REFUND_APPROVAL_ACTION) {
    throw new Error(
      `This command approves only ${REFUND_APPROVAL_ACTION}. --capability ${capability} is refused.`,
    );
  }

  const maxAmountText = flagValue(args, "--max-amount");
  const confirmText = flagValue(args, "--confirm-amount");

  if (maxAmountText === undefined) {
    throw new Error("A refund approval needs --max-amount.");
  }

  if (confirmText === undefined) {
    throw new Error(
      "Type the amount again as --confirm-amount, so an approval is not signed by accident.",
    );
  }

  if (Number(confirmText) !== Number(maxAmountText)) {
    throw new Error(
      `--confirm-amount (${confirmText}) does not match --max-amount (${maxAmountText}). Nothing was signed.`,
    );
  }

  // Remove the confirmation and policy flags and their values before the shared parser runs.
  const withoutConfirm = withoutFlags(args, [
    "--confirm-amount",
    "--policy-file",
  ]);

  const withCapability = withoutConfirm.includes("--capability")
    ? withoutConfirm
    : [...withoutConfirm, "--capability", REFUND_APPROVAL_ACTION];

  return parseSignApprovalArguments([
    ...withCapability,
    "--ttl-seconds",
    String(validitySeconds),
  ]);
}

function withoutFlags(args: string[], names: string[]): string[] {
  const result = [...args];
  for (const name of names) {
    const index = result.indexOf(name);
    if (index !== -1) {
      result.splice(index, 2);
    }
  }
  return result;
}

/**
 * The server checks a refund approval against the request's target (the
 * payment), so the reviewed request must name that payment and it must be the
 * one the approval is for. Otherwise the approval is signed and then refused.
 */
export function checkRefundRequestTarget(
  facts: { readonly intentTarget?: string },
  resourceId: string,
): void {
  if (facts.intentTarget === undefined) {
    throw new Error(
      'The request file must include "intentTarget": the payment being refunded. Without it the server refuses the approval.',
    );
  }

  if (facts.intentTarget !== resourceId) {
    throw new Error(
      `The request file's intentTarget (${facts.intentTarget}) does not match --resource-id (${resourceId}).`,
    );
  }
}

async function main(args = process.argv.slice(2)): Promise<void> {
  try {
    const policyFile = flagValue(args, "--policy-file");

    if (policyFile === undefined) {
      throw new Error(
        "A refund approval needs --policy-file: the payment-refund policy file, so the command uses its validity cap.",
      );
    }

    const validitySeconds = refundValiditySeconds(policyFile);
    const parsed = parseRefundApprovalArguments(args, validitySeconds);
    const facts = readRequestFacts(parsed.requestFile, parsed.capability);
    checkRefundRequestTarget(facts, parsed.resourceId);
    const approval = await signApproval(parsed);

    console.log();
    console.log(`Refund approval for ${facts.action}`);
    console.log(`  payment   ${parsed.resourceId}`);
    console.log(`  amount    up to ${parsed.maxAmount}`);
    console.log(
      `  expires   ${approval.payload.expiresAt} (${validitySeconds / 60} minutes)`,
    );
    console.log("  usable    once");

    if (parsed.out !== undefined) {
      writeFileSync(parsed.out, `${JSON.stringify(approval)}\n`);
      console.log(
        `Written to ${parsed.out}. Give this file to the person submitting the refund.`,
      );
    } else {
      console.log("--------------------------------");
      console.log(JSON.stringify(approval));
    }
    console.log();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (process.env.VITEST === undefined) {
  void main();
}

export { main };
