import { readFileSync, writeFileSync } from "node:fs";

import {
  parseSignApprovalArguments,
  readRequestFacts,
  signApproval,
  type SignApprovalArguments,
} from "./sign-approval.js";

/**
 * Approval command for any policy (Phase 3 of the manager approval plan).
 *
 * It replaces the refund-only wrapper for every action that needs approval.
 * It works for any capability the approver holds, and it applies these rules:
 *   - a maximum amount must be typed again as --confirm-amount, when given.
 *   - with --policy-file and --signal, the policy's maxValiditySeconds is the
 *     longest validity allowed. A request for longer is refused. Without a
 *     requested validity, the approval lasts the smaller of 900 seconds and the
 *     policy cap.
 *
 * The verifier enforces the policy cap independently, so this check only stops
 * an approver from signing something the server would refuse.
 *
 * Run by the approver on their own machine. It never talks to the API.
 */

export const DEFAULT_ACTION_TTL_SECONDS = 900;

function flagValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 || index + 1 >= args.length ? undefined : args[index + 1];
}

/** Removes a flag and its value from the argument list. */
function withoutFlag(args: string[], name: string): string[] {
  const index = args.indexOf(name);
  if (index === -1) {
    return args;
  }
  return [...args.slice(0, index), ...args.slice(index + 2)];
}

/**
 * Reads the policy's validity cap for one approval signal.
 */
export function readPolicyValidityCap(
  policyFile: string,
  signal: string,
): number | undefined {
  const policy = JSON.parse(readFileSync(policyFile, "utf8")) as {
    approvalSignals?: Record<string, { maxValiditySeconds?: unknown }>;
  };
  const declaration = policy.approvalSignals?.[signal];

  if (declaration === undefined) {
    throw new Error(
      `${policyFile} declares no approval signal named "${signal}".`,
    );
  }

  return typeof declaration.maxValiditySeconds === "number"
    ? declaration.maxValiditySeconds
    : undefined;
}

/**
 * Parses the arguments, applies the rules above, and returns the arguments for
 * the shared signer.
 */
export function parseApproveActionArguments(
  args: string[],
): SignApprovalArguments {
  const maxAmountText = flagValue(args, "--max-amount");
  const confirmText = flagValue(args, "--confirm-amount");

  if (maxAmountText !== undefined) {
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
  }

  const policyFile = flagValue(args, "--policy-file");
  const signal = flagValue(args, "--signal");

  if ((policyFile === undefined) !== (signal === undefined)) {
    throw new Error("--policy-file and --signal must be given together.");
  }

  const requestedText = flagValue(args, "--ttl-seconds");
  let ttlText = requestedText;

  if (policyFile !== undefined && signal !== undefined) {
    const cap = readPolicyValidityCap(policyFile, signal);

    if (cap !== undefined) {
      if (requestedText !== undefined && Number(requestedText) > cap) {
        throw new Error(
          `--ttl-seconds (${requestedText}) is longer than this policy allows (${cap}). Nothing was signed.`,
        );
      }
      ttlText =
        requestedText ?? String(Math.min(DEFAULT_ACTION_TTL_SECONDS, cap));
    }
  }

  let shared = withoutFlag(args, "--confirm-amount");
  shared = withoutFlag(shared, "--policy-file");
  shared = withoutFlag(shared, "--signal");
  shared = withoutFlag(shared, "--ttl-seconds");

  return parseSignApprovalArguments([
    ...shared,
    ...(ttlText !== undefined ? ["--ttl-seconds", ttlText] : []),
  ]);
}

async function main(args = process.argv.slice(2)): Promise<void> {
  try {
    const parsed = parseApproveActionArguments(args);
    const facts = readRequestFacts(parsed.requestFile, parsed.capability);
    const approval = await signApproval(parsed);

    console.log();
    console.log(`Approval for ${facts.action}`);
    console.log(`  resource  ${parsed.resourceId}`);
    if (parsed.maxAmount !== undefined) {
      console.log(`  amount    up to ${parsed.maxAmount}`);
    }
    console.log(`  expires   ${approval.payload.expiresAt}`);
    console.log("  usable    once");

    if (parsed.out !== undefined) {
      writeFileSync(parsed.out, `${JSON.stringify(approval)}\n`);
      console.log(
        `Written to ${parsed.out}. Give this file to the person submitting the request.`,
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
