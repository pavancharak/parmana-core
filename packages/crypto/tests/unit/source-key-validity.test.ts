import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  KEY_VALIDITY_SIGNATURE_SUFFIX,
  KeyValidityStore,
  SOURCE_KEY_VALIDITY_FILE,
} from "../../src/KeyValidityStore.js";

/**
 * D29 step 10: business signal source keys have their own signed windows
 * file, with its own pinned trust anchor. Each source is checked on its own
 * key; no other source's key has to be signed alongside it.
 */

const T = Date.parse("2026-06-15T12:00:00.000Z");

const BODY = JSON.stringify({
  "erp-2026": {
    algorithm: "ed25519",
    validFrom: "2026-01-01T00:00:00.000Z",
    validUntil: "2026-12-31T00:00:00.000Z",
    compromised: false,
  },
  "crm-old": {
    algorithm: "ed25519",
    validFrom: "2025-01-01T00:00:00.000Z",
    validUntil: "2026-01-01T00:00:00.000Z",
    compromised: false,
  },
  "crm-bad": {
    algorithm: "ed25519",
    validFrom: "2026-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: true,
  },
  "pq-source": {
    algorithm: "ml-dsa-65",
    validFrom: "2026-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
  },
});

describe("source key validity windows (D29 step 10)", () => {
  let dir: string;
  let anchor: string;
  const source = generateKeyPairSync("ed25519");
  const parmana = generateKeyPairSync("ed25519");

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "parmana-source-validity-"));
    anchor = join(dir, "source-anchor.pem");
    writeFileSync(
      anchor,
      source.publicKey.export({ format: "pem", type: "spki" }),
    );
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function writeSigned(body: string, key = source.privateKey): void {
    const file = join(dir, SOURCE_KEY_VALIDITY_FILE);
    writeFileSync(file, body);
    writeFileSync(
      `${file}${KEY_VALIDITY_SIGNATURE_SUFFIX}`,
      sign(null, Buffer.from(body), key),
    );
  }

  it("loads a file signed by the source trust anchor and checks each source on its own key", () => {
    writeSigned(BODY);
    const store = KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE);

    expect(store.enforced).toBe(true);
    expect(store.refusalForKey("erp-2026", "ed25519", T)).toBeNull();
    expect(store.refusalForKey("pq-source", "ml-dsa-65", T)).toBeNull();
  });

  it("refuses a source key outside its window", () => {
    writeSigned(BODY);
    const store = KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE);

    expect(store.refusalForKey("crm-old", "ed25519", T)).toMatch(
      /validity window/,
    );
  });

  it("refuses a compromised source key", () => {
    writeSigned(BODY);
    const store = KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE);

    expect(store.refusalForKey("crm-bad", "ed25519", T)).toMatch(/compromised/);
  });

  it("refuses a source key that is not listed", () => {
    writeSigned(BODY);
    const store = KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE);

    expect(store.refusalForKey("unlisted", "ed25519", T)).toMatch(/not listed/);
  });

  it("refuses a key whose listed algorithm is not the one it signed with", () => {
    writeSigned(BODY);
    const store = KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE);

    expect(store.refusalForKey("erp-2026", "ml-dsa-65", T)).toMatch(
      /not ml-dsa-65/,
    );
  });

  it("does not require other source keys to sign alongside one source (no downgrade guard across sources)", () => {
    writeSigned(BODY);
    const store = KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE);

    // Three keys are valid at T, yet one source's key alone is enough.
    expect(store.requiredKeyIds(T).length).toBeGreaterThan(1);
    expect(store.refusalForKey("erp-2026", "ed25519", T)).toBeNull();
  });

  it("refuses a source file that is not signed", () => {
    writeFileSync(join(dir, SOURCE_KEY_VALIDITY_FILE), BODY);

    expect(() =>
      KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE),
    ).toThrow(/source-key-validity\.json.*refusing/);
  });

  it("refuses a source file signed under Parmana's anchor, not the source anchor", () => {
    writeSigned(BODY, parmana.privateKey);

    expect(() =>
      KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE),
    ).toThrow(/does not verify/);
  });

  it("enforces nothing when the source file is absent", () => {
    const store = KeyValidityStore.load(dir, anchor, SOURCE_KEY_VALIDITY_FILE);

    expect(store.enforced).toBe(false);
    expect(store.refusalForKey("anything", "ed25519", T)).toBeNull();
  });
});
