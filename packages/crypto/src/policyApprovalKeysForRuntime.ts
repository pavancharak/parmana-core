import { readFileSync } from "node:fs";
import { createPublicKey } from "node:crypto";

import { SignatureAlgorithms } from "@parmana/shared";

import { PINNED_POLICY_APPROVAL_KEYS } from "./pinnedPolicyApprovalKeys.js";

/**
 * Environment variable that points at a registry file (same shape as
 * governance/policy-approval-keys.json) to verify policy approvals against
 * instead of the reviewed registry.
 *
 * Honoured in two cases only:
 *   - NODE_ENV=test, for the test suites and the examples runner;
 *   - PARMANA_DEPLOYMENT_MODE=self-hosted, where the operator's own approval key
 *     is the trust root. Only the self-hosted compose file sets this mode.
 * Anything else, hosted production included, refuses to start with the variable set.
 * Hosted production verifies against the reviewed registry and nothing else.
 */
export const POLICY_APPROVAL_KEYS_FILE_ENV =
  "PARMANA_POLICY_APPROVAL_KEYS_FILE";

type PinnedKeys = Readonly<Record<string, string>>;

const SELF_HOSTED_MODE = "self-hosted";

/**
 * The public keys that policy approval records are verified against, keyed by
 * the keyId each record carries.
 *
 * Returns the reviewed registry unless POLICY_APPROVAL_KEYS_FILE_ENV is set.
 * Throws, without echoing key material, if the override is set outside tests or
 * the file is not a valid registry.
 */
export function resolvePolicyApprovalKeys(
  env: NodeJS.ProcessEnv = process.env,
): PinnedKeys {
  const file = env[POLICY_APPROVAL_KEYS_FILE_ENV];
  if (file === undefined || file === "") {
    return PINNED_POLICY_APPROVAL_KEYS;
  }

  const testMode = env.NODE_ENV === "test";
  const selfHosted = env.PARMANA_DEPLOYMENT_MODE === SELF_HOSTED_MODE;
  if (!testMode && !selfHosted) {
    throw new Error(
      `${POLICY_APPROVAL_KEYS_FILE_ENV} is honoured only with NODE_ENV=test or ` +
        `PARMANA_DEPLOYMENT_MODE=${SELF_HOSTED_MODE}. Policy approvals verify against ` +
        "the reviewed registry otherwise; unset it.",
    );
  }

  const registry = parseRegistry(file);
  console.warn({
    event: "policy_approval_keys_override_in_use",
    keyIds: Object.keys(registry),
  });
  return registry;
}

function parseRegistry(file: string): PinnedKeys {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error(
      `${POLICY_APPROVAL_KEYS_FILE_ENV} does not name a readable JSON file.`,
    );
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(
      `${POLICY_APPROVAL_KEYS_FILE_ENV} must hold a JSON object.`,
    );
  }

  const pins: Record<string, string> = {};
  for (const [keyId, pems] of Object.entries(parsed)) {
    if (
      !Array.isArray(pems) ||
      pems.length !== 1 ||
      typeof pems[0] !== "string"
    ) {
      throw new Error(
        `${POLICY_APPROVAL_KEYS_FILE_ENV}: key "${keyId}" must have exactly one PEM public key.`,
      );
    }
    const pem = pems[0];
    let keyType: string | undefined;
    try {
      keyType = createPublicKey(pem).asymmetricKeyType;
    } catch {
      throw new Error(
        `${POLICY_APPROVAL_KEYS_FILE_ENV}: key "${keyId}" is not a valid PEM public key.`,
      );
    }
    if (keyType !== SignatureAlgorithms.ED25519) {
      throw new Error(
        `${POLICY_APPROVAL_KEYS_FILE_ENV}: key "${keyId}" is not an Ed25519 key.`,
      );
    }
    pins[keyId] = pem;
  }
  return pins;
}
