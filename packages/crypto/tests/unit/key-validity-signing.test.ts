import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  KEY_VALIDITY_FILE,
  KEY_VALIDITY_SIGNATURE_SUFFIX,
  KEY_VALIDITY_TRUST_ANCHOR_ENV,
  KeyValidityStore,
} from "../../src/KeyValidityStore.js";
import {
  pinValidityKey,
  writeValidityFile,
  type PinnedValidityKey,
} from "./key-validity-fixture.js";

/**
 * Decision D30, trust file signing: the windows file is trusted only when its detached signature
 * verifies against the key pinned in PARMANA_KEY_VALIDITY_PUBLIC_KEY_FILE.
 */

const BODY = JSON.stringify({
  default: {
    algorithm: "ed25519",
    validFrom: "2025-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
  },
});

describe("key validity file signing (D30)", () => {
  let keyDir: string;
  let pinned: PinnedValidityKey;

  beforeEach(() => {
    keyDir = mkdtempSync(join(tmpdir(), "parmana-validity-signing-"));
    pinned = pinValidityKey();
  });

  afterEach(() => {
    rmSync(keyDir, { recursive: true, force: true });
    pinned.restore();
  });

  it("loads a file signed by the pinned key", () => {
    writeValidityFile(keyDir, BODY, pinned.privateKey);

    expect(KeyValidityStore.load(keyDir).enforced).toBe(true);
  });

  it("refuses a file with no signature", () => {
    writeValidityFile(keyDir, BODY, null);

    expect(() => KeyValidityStore.load(keyDir)).toThrow(
      /without key-validity\.json\.sig/,
    );
  });

  it("refuses a file signed by a different key", () => {
    const other = generateKeyPairSync("ed25519").privateKey;

    writeValidityFile(keyDir, BODY, other);

    expect(() => KeyValidityStore.load(keyDir)).toThrow(/does not verify/);
  });

  it("refuses a file edited after it was signed", () => {
    writeValidityFile(keyDir, BODY, pinned.privateKey);
    // Change the content after signing, so it no longer matches the signed bytes.
    writeFileSync(
      join(keyDir, KEY_VALIDITY_FILE),
      BODY.replace("2025-01-01", "2020-01-01"),
    );

    expect(() => KeyValidityStore.load(keyDir)).toThrow(/does not verify/);
  });

  it("refuses to load when no pinned key is configured", () => {
    writeValidityFile(keyDir, BODY, pinned.privateKey);
    delete process.env[KEY_VALIDITY_TRUST_ANCHOR_ENV];

    expect(() => KeyValidityStore.load(keyDir)).toThrow(
      new RegExp(KEY_VALIDITY_TRUST_ANCHOR_ENV),
    );
  });

  it("refuses a signature file that is not the signature of this content", () => {
    writeValidityFile(keyDir, BODY, pinned.privateKey);
    writeFileSync(
      join(keyDir, `${KEY_VALIDITY_FILE}${KEY_VALIDITY_SIGNATURE_SUFFIX}`),
      Buffer.alloc(64, 1),
    );

    expect(() => KeyValidityStore.load(keyDir)).toThrow(/does not verify/);
  });

  it("does not require a signature when the windows file is absent", () => {
    expect(KeyValidityStore.load(keyDir).enforced).toBe(false);
  });
});
