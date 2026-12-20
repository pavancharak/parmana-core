import { KeyProviders } from "./KeyProviders.js";

/**
 * KMS-only signing, the production boot guard.
 *
 * With PARMANA_REQUIRE_KMS_SIGNING=true the server refuses to start unless the
 * classical ("default") signing key lives only in KMS. The flag is off by
 * default, so local and self-hosted deployments are unchanged.
 *
 * The gateway attestation key ("gateway") is not affected. It stays local under
 * KEY_PROVIDER=aws-kms (ADR-0009), so PARMANA_KEY_MATERIAL_JSON must keep its
 * "gateway" entry. Only the "default" entry is refused.
 *
 * Messages never include key material, key values or the JSON text.
 */

export const KMS_ONLY_SIGNING_FLAG = "PARMANA_REQUIRE_KMS_SIGNING";

const CLASSICAL_KEY_ID = "default";
const CLASSICAL_PRIVATE_KEY_FILE = `${CLASSICAL_KEY_ID}.private.pem`;
const ALIAS_PREFIX = "alias/";

type EnvLike = Readonly<Record<string, string | undefined>>;

export function isKmsOnlySigningRequired(env: EnvLike): boolean {
  return (env[KMS_ONLY_SIGNING_FLAG] ?? "").trim().toLowerCase() === "true";
}

/**
 * The reasons the configuration is not KMS-only. Empty when the flag is off,
 * or when every rule holds.
 *
 * @param keyDirectoryFiles names of the entries in PARMANA_KEY_DIR, read after
 * the Secrets Manager key material has been written there.
 */
export function kmsOnlySigningViolations(
  env: EnvLike,
  keyDirectoryFiles: readonly string[],
): string[] {
  if (!isKmsOnlySigningRequired(env)) return [];

  const violations: string[] = [];

  if ((env.KEY_PROVIDER ?? "").trim() !== KeyProviders.AWS_KMS) {
    violations.push(
      `KEY_PROVIDER must be ${KeyProviders.AWS_KMS}. The classical signing key must be signed through KMS.`,
    );
  }

  const alias = (env.PARMANA_SIGNING_KEY_ID ?? "").trim();
  if (!alias.startsWith(ALIAS_PREFIX) || alias.length === ALIAS_PREFIX.length) {
    violations.push(
      `PARMANA_SIGNING_KEY_ID must be a KMS alias, such as ${ALIAS_PREFIX}parmana-prod.`,
    );
  }

  const material = env.PARMANA_KEY_MATERIAL_JSON;
  if (material !== undefined && material.trim() !== "") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(material);
    } catch {
      violations.push("PARMANA_KEY_MATERIAL_JSON is not valid JSON.");
    }
    if (
      parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      Object.prototype.hasOwnProperty.call(parsed, CLASSICAL_KEY_ID)
    ) {
      violations.push(
        `PARMANA_KEY_MATERIAL_JSON holds a "${CLASSICAL_KEY_ID}" entry. Remove it, so the classical key exists only in KMS. Keep the "gateway" entry.`,
      );
    }
  }

  if (keyDirectoryFiles.includes(CLASSICAL_PRIVATE_KEY_FILE)) {
    violations.push(
      `The key directory holds ${CLASSICAL_PRIVATE_KEY_FILE}. Remove it, so the classical key exists only in KMS.`,
    );
  }

  return violations;
}
