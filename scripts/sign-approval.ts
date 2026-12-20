import { readFileSync, writeFileSync } from "node:fs";
import { createPrivateKey } from "node:crypto";

import { ApprovalArtifactSigner } from "@parmana/crypto";
import type { ApprovalScope, SignedApproval } from "@parmana/shared";

/**
 * Signs an Approval Artifact: one approver approving one action on one
 * resource, optionally up to an amount, for a limited time, once. Works
 * for any action whose policy declares approvalSignals.
 *
 * Run by the approver on their own machine, against the private key
 * from scripts/generate-approver-key.ts. It never talks to the API. It
 * prints the approval as JSON, or with --out writes only the JSON to a
 * file; the agent sends it in the signal the policy names (by default
 * signals.approvalArtifact) on a new request, with the approval signal
 * set to true.
 *
 * Usage, approving a refund of up to 75000 on order ORD-1042:
 *   npx tsx scripts/sign-approval.ts \
 *     --private-key-file ~/.parmana/manager-priya__manager-priya-key-1.private.pem \
 *     --approver-id manager-priya \
 *     --key-id manager-priya-key-1 \
 *     --capability erp:invoice-pay \
 *     --resource-id ORD-1042 \
 *     --max-amount 75000 \
 *     --out approval.json
 *
 * --request-file is the request the approver reviewed, as JSON:
 *   { "action": "erp:invoice-pay", "intentTarget": "...", "intentParameters": { ... } }
 * The approval is bound to a digest of that request, so changing any field after signing invalidates it.
 * Its "action" must equal --capability.
 *
 * --resource-id is the value at the policy's approvalSignals resourceId
 * path: an order id, or for "target" the Intent's target, such as
 * acme/api#42 for a pull request. --max-amount is needed when
 * the policy declares a value path (an amount), and must be left out
 * when it does not: the approval then names exactly this resource.
 */

export const DEFAULT_TTL_SECONDS = 900;
export const MAX_TTL_SECONDS = 86_400;

const CAPABILITY = /^[A-Za-z0-9_-]+:[A-Za-z0-9_.-]+$/;

export interface SignApprovalArguments {
  readonly privateKeyFile: string;
  readonly approverId: string;
  readonly keyId: string;
  readonly capability: string;
  readonly resourceId: string;
  /** The reviewed request, as JSON: { action, intentTarget?, intentParameters? }. Its digest is signed. */
  readonly requestFile: string;
  readonly maxAmount?: number;
  readonly ttlSeconds: number;
  readonly out?: string;
}

function argument(args: string[], name: string): string {
  const index = args.indexOf(name);

  if (index === -1 || index + 1 >= args.length) {
    throw new Error(`Missing argument: ${name}`);
  }

  return args[index + 1];
}

export function parseSignApprovalArguments(
  args: string[],
): SignApprovalArguments {
  const capability = argument(args, "--capability");

  if (!CAPABILITY.test(capability)) {
    throw new Error(
      `--capability must be an action such as erp:invoice-pay or erp:record-update: ${capability}`,
    );
  }

  let maxAmount: number | undefined;

  if (args.includes("--max-amount")) {
    maxAmount = Number(argument(args, "--max-amount"));

    if (!Number.isFinite(maxAmount) || maxAmount <= 0) {
      throw new Error("--max-amount must be a positive number.");
    }
  }

  const ttlSeconds = args.includes("--ttl-seconds")
    ? Number(argument(args, "--ttl-seconds"))
    : DEFAULT_TTL_SECONDS;

  if (
    !Number.isInteger(ttlSeconds) ||
    ttlSeconds <= 0 ||
    ttlSeconds > MAX_TTL_SECONDS
  ) {
    throw new Error(
      `--ttl-seconds must be a whole number from 1 to ${MAX_TTL_SECONDS}.`,
    );
  }

  const resourceId = argument(args, "--resource-id");
  const requestFile = argument(args, "--request-file");

  if (resourceId.length === 0) {
    throw new Error("--resource-id must not be empty.");
  }

  return {
    privateKeyFile: argument(args, "--private-key-file"),
    approverId: argument(args, "--approver-id"),
    keyId: argument(args, "--key-id"),
    capability,
    resourceId,
    requestFile,
    ...(maxAmount !== undefined ? { maxAmount } : {}),
    ttlSeconds,
    ...(args.includes("--out") ? { out: argument(args, "--out") } : {}),
  };
}

/**
 * The scope ApprovalSignalVerifier checks: an amount limit when the
 * policy declares a value, otherwise exactly this resource.
 */
export function approvalScope(parsed: SignApprovalArguments): ApprovalScope {
  return parsed.maxAmount !== undefined
    ? { field: "value", comparator: "lte", value: parsed.maxAmount }
    : { field: "resourceId", comparator: "eq", value: parsed.resourceId };
}

/**
 * Reads the request the approver reviewed. Its action must be the capability being approved, so an approval
 * for one action can never be signed over a request for another.
 */
export function readRequestFacts(file: string, capability: string) {
  const facts = JSON.parse(readFileSync(file, "utf8")) as {
    action?: unknown;
    intentTarget?: unknown;
    intentParameters?: unknown;
  };

  if (typeof facts.action !== "string" || facts.action !== capability) {
    throw new Error(
      `--request-file must name the action being approved: "action" must equal "${capability}".`,
    );
  }

  return {
    action: facts.action,
    ...(typeof facts.intentTarget === "string"
      ? { intentTarget: facts.intentTarget }
      : {}),
    ...(typeof facts.intentParameters === "object" &&
    facts.intentParameters !== null &&
    !Array.isArray(facts.intentParameters)
      ? { intentParameters: facts.intentParameters as Record<string, unknown> }
      : {}),
  };
}

export async function signApproval(
  parsed: SignApprovalArguments,
): Promise<SignedApproval> {
  const privateKey = createPrivateKey(
    readFileSync(parsed.privateKeyFile, "utf8"),
  );

  const requestFacts = readRequestFacts(parsed.requestFile, parsed.capability);

  return new ApprovalArtifactSigner().sign(
    {
      requestFacts,
      approverId: parsed.approverId,
      keyId: parsed.keyId,
      capability: parsed.capability,
      resourceId: parsed.resourceId,
      scope: approvalScope(parsed),
      ttlSeconds: parsed.ttlSeconds,
    },
    privateKey,
  );
}

async function main(args = process.argv.slice(2)): Promise<void> {
  try {
    const parsed = parseSignApprovalArguments(args);
    const approval = await signApproval(parsed);

    console.log();
    console.log(
      `Signed approval for ${parsed.capability} on ${parsed.resourceId}` +
        (parsed.maxAmount !== undefined ? `, up to ${parsed.maxAmount}` : "") +
        ", " +
        `expires ${approval.payload.expiresAt}, usable once.`,
    );
    if (parsed.out !== undefined) {
      writeFileSync(
        parsed.out,
        `${JSON.stringify(approval)}
`,
      );
      console.log(`Written to ${parsed.out}.`);
    } else {
      console.log("--------------------------------");
      console.log('Send this as "approvalArtifact" in the request signals:');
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
