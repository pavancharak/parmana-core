import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { POLICY_APPROVAL_KEYS_FILE_ENV } from "@parmana/crypto";

/**
 * Points this worker's tests at a registry holding the test signer's public key, so the
 * production composition (which verifies through the default pins) can verify what the
 * tests sign. The public key is read from the key file the suite writes, not through a
 * signer, so no signer state is created here. The temporary registry is removed on exit.
 * Production never reads the variable (NODE_ENV=test only).
 */
export function installPolicyApprovalKeysOverride(
  defaultPublicKeyFile: string,
): void {
  const pem = readFileSync(defaultPublicKeyFile, "utf8");
  const dir = mkdtempSync(join(tmpdir(), "parmana-approval-keys-"));
  const file = join(dir, "policy-approval-keys.json");
  writeFileSync(file, JSON.stringify({ default: [pem] }));
  process.env[POLICY_APPROVAL_KEYS_FILE_ENV] = file;
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
}
