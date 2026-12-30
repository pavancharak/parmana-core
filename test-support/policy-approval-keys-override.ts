import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { POLICY_APPROVAL_KEYS_FILE_ENV } from "@parmana/crypto";

/**
 * Points this process's policy approval verification at a registry holding the test
 * signer's public keys, so the production composition (which verifies through the default
 * pins) can verify what the tests sign. The temporary registry is removed on exit.
 * Production never reads the variable: it is honoured only with NODE_ENV=test.
 *
 * Call before the composition that verifies is constructed (startServer, createApp, ...).
 */
export function installPolicyApprovalKeysOverride(
  pins: Readonly<Record<string, string>>,
): void {
  const dir = mkdtempSync(join(tmpdir(), "parmana-approval-keys-"));
  const file = join(dir, "policy-approval-keys.json");
  writeFileSync(
    file,
    JSON.stringify(
      Object.fromEntries(
        Object.entries(pins).map(([keyId, pem]) => [keyId, [pem]]),
      ),
    ),
  );
  process.env[POLICY_APPROVAL_KEYS_FILE_ENV] = file;
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
}

/** Installs the override from the default public key file a suite writes to its key directory. */
export function installPolicyApprovalKeysOverrideFromFile(
  defaultPublicKeyFile: string,
): void {
  installPolicyApprovalKeysOverride({
    default: readFileSync(defaultPublicKeyFile, "utf8"),
  });
}
