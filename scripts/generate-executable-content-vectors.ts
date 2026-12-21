/**
 * Generates the cross-language vectors for ExecutableContent hashing.
 *
 * Each case is a proposal in the shape the gateway hashes (businessTransactionId,
 * action, target, parameters). The expected hash is computed by the TypeScript
 * ExecutableContentHasher with the SHA-256 provider, so a non-JavaScript client
 * that reproduces it proves the same bytes are hashed.
 *
 * Run: npx tsx scripts/generate-executable-content-vectors.ts
 * The vectors file is checked by packages/crypto/tests/unit/executable-content-vectors.test.ts,
 * so it cannot drift from the code without a failing test.
 */

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { APPROVAL_ARTIFACT_CRYPTO_PROVIDER } from "../packages/crypto/src/ApprovalArtifactCrypto.js";
import { ExecutableContentHasher } from "../packages/crypto/src/ExecutableContentHasher.js";
import type { ExecutableContent } from "../packages/shared/src/domain/executable-content.js";
import { toExecutableContent } from "../packages/shared/src/domain/executable-content.js";
import { vectorCases } from "../packages/crypto/tests/fixtures/executable-content-cases.js";

export interface ExecutableContentVector {
  readonly name: string;
  readonly content: ExecutableContent;
  readonly sha256: string;
}

export async function buildVectors(): Promise<ExecutableContentVector[]> {
  // Only the hash provider is used here: the SHA-256 hash that the gateway checks.
  const hasher = new ExecutableContentHasher(APPROVAL_ARTIFACT_CRYPTO_PROVIDER);
  const out: ExecutableContentVector[] = [];
  for (const { name, content } of vectorCases) {
    const normalised = toExecutableContent(content);
    out.push({
      name,
      content: normalised,
      sha256: await hasher.hash(normalised),
    });
  }
  return out;
}

// Write the file only when run as a script, never when the test imports buildVectors().
if (process.argv[1]?.endsWith("generate-executable-content-vectors.ts")) {
  const vectors = await buildVectors();
  const target = resolve(
    import.meta.dirname,
    "../python/tests/fixtures/executable-content-vectors.json",
  );
  writeFileSync(
    target,
    JSON.stringify({ hash: "sha256", vectors }, null, 2) + "\n",
  );
  console.log(`wrote ${vectors.length} vectors to ${target}`);
}
