import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  KEY_VALIDITY_FILE,
  KEY_VALIDITY_SIGNATURE_SUFFIX,
  KEY_VALIDITY_TRUST_ANCHOR_ENV,
} from "../../src/KeyValidityStore.js";

/**
 * Test helper for the signed key validity file (decision D30). Pins a fresh Ed25519 key outside the
 * key directory, as an operator would, and writes windows files signed by it.
 */
export interface PinnedValidityKey {
  readonly privateKey: KeyObject;
  restore(): void;
}

export function pinValidityKey(): PinnedValidityKey {
  const dir = mkdtempSync(join(tmpdir(), "parmana-validity-anchor-"));
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const anchorFile = join(dir, "key-validity.public.pem");
  const previous = process.env[KEY_VALIDITY_TRUST_ANCHOR_ENV];

  writeFileSync(anchorFile, publicKey.export({ format: "pem", type: "spki" }));
  process.env[KEY_VALIDITY_TRUST_ANCHOR_ENV] = anchorFile;

  return {
    privateKey,
    restore(): void {
      if (previous === undefined) {
        delete process.env[KEY_VALIDITY_TRUST_ANCHOR_ENV];
      } else {
        process.env[KEY_VALIDITY_TRUST_ANCHOR_ENV] = previous;
      }

      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/**
 * Writes the windows file. With a key, also writes its detached signature over the same bytes; with
 * `null`, writes the file unsigned.
 */
export function writeValidityFile(
  keyDir: string,
  body: string,
  signer: KeyObject | null,
): void {
  const file = join(keyDir, KEY_VALIDITY_FILE);

  writeFileSync(file, body);

  if (signer !== null) {
    writeFileSync(
      `${file}${KEY_VALIDITY_SIGNATURE_SUFFIX}`,
      sign(null, Buffer.from(body), signer),
    );
  }
}
