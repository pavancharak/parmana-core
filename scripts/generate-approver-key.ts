import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import {
  approverKeyFileStem,
  generateApproverKeyPair,
  type ApproverKeyAlgorithm,
} from "@parmana/crypto";
import { join } from "node:path";

/**
 * Generates an approver's Ed25519 key pair for signing Approval
 * Artifacts (scripts/sign-approval.ts).
 *
 * Run by the approver, on their own machine. The private key never
 * leaves it. The public key is then trusted through maker checker
 * (POST /approval-issuers/changes, docs/site/guides/manage-approvers.mdx),
 * with no deploy. Listing it in TRUSTED_APPROVAL_ISSUERS in
 * packages/api/src/bootstrap/codeApprovalIssuers.ts still works, with a
 * pull request and a deploy. The file
 * is also named the way the server loads it from
 * $PARMANA_KEY_DIR/approval-issuers/, for deployments that use files.
 *
 * Usage:
 *   npx tsx scripts/generate-approver-key.ts \
 *     --approver-id manager-priya \
 *     --key-id manager-priya-key-1 \
 *     --out-dir ~/.parmana
 *
 * --algorithm ed25519 (default) or ml-dsa-65 (FIPS 204) chooses the key type.
 */

export interface ApproverKeyFiles {
  readonly privateKeyPath: string;
  readonly publicKeyPath: string;
}

export function approverKeyFileNames(
  outDir: string,
  approverId: string,
  keyId: string,
): ApproverKeyFiles {
  const base = approverKeyFileStem(approverId, keyId);

  return {
    privateKeyPath: join(outDir, `${base}.private.pem`),
    publicKeyPath: join(outDir, `${base}.public.pem`),
  };
}

export function generateApproverKey(
  outDir: string,
  approverId: string,
  keyId: string,
  algorithm: ApproverKeyAlgorithm = "ed25519",
): ApproverKeyFiles {
  const files = approverKeyFileNames(outDir, approverId, keyId);

  // Create the folder when it is missing. Writing into a missing folder
  // failed with ENOENT, which the quickstart's `--out-dir ~/.parmana` hit.
  mkdirSync(outDir, { recursive: true, mode: 0o700 });

  for (const path of [files.privateKeyPath, files.publicKeyPath]) {
    if (existsSync(path)) {
      throw new Error(`Refusing to overwrite an existing key file: ${path}`);
    }
  }

  const pair = generateApproverKeyPair(algorithm);

  writeFileSync(files.privateKeyPath, pair.privateKeyPem, { mode: 0o600 });
  writeFileSync(files.publicKeyPath, pair.publicKeyPem);

  return files;
}

function argument(args: string[], name: string): string {
  const index = args.indexOf(name);

  if (index === -1 || index + 1 >= args.length) {
    throw new Error(`Missing argument: ${name}`);
  }

  return args[index + 1];
}

function main(args = process.argv.slice(2)): void {
  try {
    const approverId = argument(args, "--approver-id");
    const keyId = argument(args, "--key-id");
    const outDir = argument(args, "--out-dir");

    const algorithm = args.includes("--algorithm")
      ? argument(args, "--algorithm")
      : "ed25519";

    if (algorithm !== "ed25519" && algorithm !== "ml-dsa-65") {
      throw new Error("--algorithm must be ed25519 or ml-dsa-65.");
    }

    const files = generateApproverKey(outDir, approverId, keyId, algorithm);

    console.log();
    console.log(
      `Private key (keep it on this machine): ${files.privateKeyPath}`,
    );
    console.log(
      `Public key (give it to your operator): ${files.publicKeyPath}`,
    );
    console.log();
    console.log(
      `To trust it, one person proposes adding approver "${approverId}", key "${keyId}", with this public key`,
    );
    console.log(
      "(POST /approval-issuers/changes) and a different person approves it. See docs/site/guides/manage-approvers.mdx.",
    );
    console.log();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (process.env.VITEST === undefined) {
  main();
}

export { main };
