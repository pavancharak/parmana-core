import { writeFileSync } from "node:fs";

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
 *   - validity is always REFUND_APPROVAL_TTL_SECONDS (60 minutes). The
 *     --ttl-seconds option is refused.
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
 * Checks the refund rules, then parses the arguments with the fixed validity.
 */
export function parseRefundApprovalArguments(
  args: string[],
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

  // Remove the confirmation flag and its value before the shared parser runs.
  const confirmIndex = args.indexOf("--confirm-amount");
  const withoutConfirm = [
    ...args.slice(0, confirmIndex),
    ...args.slice(confirmIndex + 2),
  ];

  const withCapability = withoutConfirm.includes("--capability")
    ? withoutConfirm
    : [...withoutConfirm, "--capability", REFUND_APPROVAL_ACTION];

  return parseSignApprovalArguments([
    ...withCapability,
    "--ttl-seconds",
    String(REFUND_APPROVAL_TTL_SECONDS),
  ]);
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
    const parsed = parseRefundApprovalArguments(args);
    const facts = readRequestFacts(parsed.requestFile, parsed.capability);
    checkRefundRequestTarget(facts, parsed.resourceId);
    const approval = await signApproval(parsed);

    console.log();
    console.log(`Refund approval for ${facts.action}`);
    console.log(`  payment   ${parsed.resourceId}`);
    console.log(`  amount    up to ${parsed.maxAmount}`);
    console.log(`  expires   ${approval.payload.expiresAt} (60 minutes)`);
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
