import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Crypto agility, phase 1 (docs/CRYPTO_AGILITY_PLAN.md) and
 * docs/internal/crypto/CRYPTO-INVENTORY.md section 8.1.
 *
 * Signing and verification should go through a SignatureProvider or
 * SignatureVerifier, so the algorithm is named and checked in one place.
 * Some call sites still call node:crypto's sign() and verify() directly.
 * This test fixes that set. A new direct call fails the build until it is
 * reviewed and added here with a reason. A removed call also fails, so the
 * list cannot go stale.
 *
 * This test does not decide whether a site should move behind a provider.
 * That is an owner decision (CRYPTO-INVENTORY.md section 8.8).
 */

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const packagesDir = join(repoRoot, "packages");

/** Pre-approved direct call sites, with the reason each one exists. */
const ALLOWED_DIRECT_CALL_SITES: Readonly<Record<string, string>> = {
  "crypto/src/providers/signature/Ed25519SignatureProvider.ts":
    "Provider class: the place where Ed25519 sign() and verify() live.",
  "crypto/src/providers/signature/Dilithium3SignatureProvider.ts":
    "Provider class: the place where ML-DSA-65 sign() and verify() live.",
  "crypto/src/KeyValidityStore.ts":
    "Verifies the signed key-validity file directly. The provider's verify() would also accept large-message commitments, so it needs a decision first.",
  "execution-control/src/GatewayAttestation.ts":
    "Signs and verifies attestations synchronously. The provider's sign() is async by interface, which needs the frozen provider file to change (D8).",
  "policy/src/v2/approvals.ts":
    "Signs and verifies approval payloads. @parmana/policy does not depend on @parmana/crypto, so the provider cannot be imported without a package-graph decision.",
  "policy/src/v2/sourceAnswer.ts":
    "Verifies business-source answers. Same blocker as approvals.ts. The provider's verify() would also change which encodings are accepted.",
  "api/src/auth/GitHubOidcAuthenticator.ts":
    "Verifies GitHub OIDC JWT signatures directly. The algorithm is fixed to RS256 by the authenticator.",
};

/** Recursively lists .ts source files under `dir`, skipping node_modules/dist. */
function listTsFiles(dir: string): string[] {
  const results: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;

    const full = join(dir, entry.name);

    if (entry.isDirectory()) {
      results.push(...listTsFiles(full));
    } else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) {
      results.push(full);
    }
  }

  return results;
}

/** Matches an import from node:crypto that brings in sign or verify. */
const IMPORTS_SIGN_OR_VERIFY =
  /import\s*\{[^}]*\b(sign|verify)\b[^}]*\}\s*from\s*["']node:crypto["']/;

function directCallSitesFound(): string[] {
  const found: string[] = [];

  for (const pkg of readdirSync(packagesDir)) {
    const src = join(packagesDir, pkg, "src");
    if (!statSync(src, { throwIfNoEntry: false })?.isDirectory()) continue;

    for (const file of listTsFiles(src)) {
      if (IMPORTS_SIGN_OR_VERIFY.test(readFileSync(file, "utf8"))) {
        found.push(relative(packagesDir, file));
      }
    }
  }

  return found.sort();
}

describe("raw signing call sites are a closed, reviewed set", () => {
  it("matches the allowlist exactly", () => {
    const found = directCallSitesFound();
    const allowed = Object.keys(ALLOWED_DIRECT_CALL_SITES).sort();

    const added = found.filter((file) => !allowed.includes(file));
    const removed = allowed.filter((file) => !found.includes(file));

    expect(
      added,
      "New direct sign()/verify() call site. Route it through a provider, or add it to ALLOWED_DIRECT_CALL_SITES with a reason and a CRYPTO-INVENTORY.md entry.",
    ).toEqual([]);
    expect(
      removed,
      "Allowlisted call site no longer imports sign()/verify(). Remove it from ALLOWED_DIRECT_CALL_SITES.",
    ).toEqual([]);
  });

  it("gives every allowlisted site a reason", () => {
    for (const [file, reason] of Object.entries(ALLOWED_DIRECT_CALL_SITES)) {
      expect(reason.trim(), file).not.toBe("");
    }
  });
});
