import { existsSync, readdirSync } from "node:fs";

import {
  KMS_ONLY_SIGNING_FLAG,
  isKmsOnlySigningRequired,
  kmsOnlySigningViolations,
} from "@parmana/shared";

/**
 * Refuses to start when PARMANA_REQUIRE_KMS_SIGNING=true and the classical
 * signing key is not KMS-only. Does nothing when the flag is off.
 *
 * Must run after loadKeyMaterialFromSecretsManager(), which writes key files
 * into PARMANA_KEY_DIR, and before assertSigningKeyMaterialConfigured(), which
 * writes the PARMANA_KEY_MATERIAL_JSON entries. Both sources are then checked.
 */
export function assertKmsOnlySigning(
  env: Readonly<Record<string, string | undefined>> = process.env,
): void {
  if (!isKmsOnlySigningRequired(env)) return;

  const keyDirectory = env.PARMANA_KEY_DIR;
  let files: string[] = [];
  if (
    keyDirectory !== undefined &&
    keyDirectory.trim() !== "" &&
    existsSync(keyDirectory)
  ) {
    try {
      files = readdirSync(keyDirectory);
    } catch {
      files = [];
    }
  }

  const violations = kmsOnlySigningViolations(env, files);
  if (violations.length > 0) {
    throw new Error(
      `${KMS_ONLY_SIGNING_FLAG}=true refuses to start:\n- ${violations.join("\n- ")}`,
    );
  }
}
