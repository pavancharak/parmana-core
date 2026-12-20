/**
 * Regenerates packages/crypto/tests/vectors/signature-algorithms.json.
 *
 * For every declared signature algorithm, a fresh key pair signs the same
 * canonical payload. The file keeps the public key and the signature, never
 * the private key. The test in packages/crypto/tests/unit/signature-algorithm-vectors.test.ts
 * checks that each algorithm has a vector and that it verifies, so CI
 * catches an algorithm that is declared but not wired.
 *
 * ML-DSA signatures are randomised, so a regeneration changes the file. Only
 * regenerate when an algorithm is added or a vector must be rotated.
 *
 *   npx tsx scripts/generate-algorithm-vectors.ts
 */
import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  CanonicalSerializer,
  SIGNATURE_ALGORITHMS,
  signatureProviderFor,
} from "@parmana/crypto";

export const VECTOR_PAYLOAD = {
  purpose: "parmana-signature-algorithm-vector",
  version: 1,
  transactionId: "tx-vector-0001",
  decision: "approve",
  value: 9000,
};

async function main(): Promise<void> {
  const bytes = new CanonicalSerializer().serialize(VECTOR_PAYLOAD);
  const vectors = [];

  for (const algorithm of SIGNATURE_ALGORITHMS) {
    const provider = signatureProviderFor(algorithm);
    if (provider === undefined) {
      throw new Error(`No provider for declared algorithm ${algorithm}.`);
    }
    const pair = generateKeyPairSync(algorithm as "ed25519");
    const signature = await provider.sign(bytes, pair.privateKey);
    vectors.push({
      algorithm,
      publicKeyPem: pair.publicKey
        .export({ type: "spki", format: "pem" })
        .toString(),
      signature,
    });
  }

  const out = resolve(
    import.meta.dirname,
    "../packages/crypto/tests/vectors/signature-algorithms.json",
  );
  writeFileSync(
    out,
    `${JSON.stringify({ version: 1, payload: VECTOR_PAYLOAD, vectors }, null, 2)}\n`,
  );
  console.log(`wrote ${vectors.length} vectors to ${out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
