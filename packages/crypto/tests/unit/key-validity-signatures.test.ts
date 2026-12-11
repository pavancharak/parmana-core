import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { KeyValidityStore } from "../../src/KeyValidityStore.js";

import {
  pinValidityKey,
  writeValidityFile,
  type PinnedValidityKey,
} from "./key-validity-fixture.js";

/**
 * D29 slice 2 prep: refusalForSignatures applies the D30 windows and the downgrade guard to any
 * signature entries, not only trust records. Windows used here are dated in 2026.
 */

const SIGNED_AT = Date.parse("2026-06-01T00:00:00.000Z");

const windows = {
  "key-ed": {
    algorithm: "ed25519",
    validFrom: "2026-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
  },
  "key-pq": {
    algorithm: "ml-dsa-65",
    validFrom: "2026-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
  },
  "key-old": {
    algorithm: "ed25519",
    validFrom: "2025-01-01T00:00:00.000Z",
    validUntil: "2025-12-31T00:00:00.000Z",
    compromised: false,
  },
  "key-bad": {
    algorithm: "ed25519",
    validFrom: "2026-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: true,
  },
  "key-future": {
    algorithm: "ed25519",
    validFrom: "2027-01-01T00:00:00.000Z",
    validUntil: null,
    compromised: false,
  },
};

describe("KeyValidityStore.refusalForSignatures (D29)", () => {
  let dir: string;
  let pinned: PinnedValidityKey;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "parmana-keyvalidity-sig-"));
    pinned = pinValidityKey();
  });

  afterEach(() => {
    pinned.restore();
    rmSync(dir, { recursive: true, force: true });
  });

  function load(entries: Record<string, unknown>): KeyValidityStore {
    writeValidityFile(dir, JSON.stringify(entries), pinned.privateKey);
    return KeyValidityStore.load(dir);
  }

  it("returns null when no windows file was loaded, leaving the caller's checks in charge", () => {
    const store = KeyValidityStore.load(dir);

    expect(store.enforced).toBe(false);
    expect(
      store.refusalForSignatures(
        [{ keyId: "key-ed", algorithm: "ed25519" }],
        SIGNED_AT,
      ),
    ).toBeNull();
  });

  it("accepts entries that are inside their window, with the algorithm the key is registered for", () => {
    const store = load(windows);

    expect(
      store.refusalForSignatures(
        [
          { keyId: "key-ed", algorithm: "ed25519" },
          { keyId: "key-pq", algorithm: "ml-dsa-65" },
        ],
        SIGNED_AT,
      ),
    ).toBeNull();
  });

  it("refuses an entry whose algorithm differs from its key's registered algorithm", () => {
    const store = load(windows);

    expect(
      store.refusalForSignatures(
        [{ keyId: "key-ed", algorithm: "ml-dsa-65" }],
        SIGNED_AT,
      ),
    ).toMatch(/listed for ed25519/);
  });

  it("refuses an entry signed by a compromised key", () => {
    const store = load(windows);

    expect(
      store.refusalForSignatures(
        [{ keyId: "key-bad", algorithm: "ed25519" }],
        SIGNED_AT,
      ),
    ).not.toBeNull();
  });

  it("refuses an entry signed outside its key's window, before or after", () => {
    const store = load(windows);

    expect(
      store.refusalForSignatures(
        [{ keyId: "key-future", algorithm: "ed25519" }],
        SIGNED_AT,
      ),
    ).not.toBeNull();
    expect(
      store.refusalForSignatures(
        [{ keyId: "key-old", algorithm: "ed25519" }],
        SIGNED_AT,
      ),
    ).not.toBeNull();
  });

  it("refuses an envelope that omits a key which was valid at signing time (downgrade guard)", () => {
    const store = load(windows);

    expect(
      store.refusalForSignatures(
        [{ keyId: "key-ed", algorithm: "ed25519" }],
        SIGNED_AT,
      ),
    ).toMatch(/missing the signature of keyId "key-pq"/);
  });

  it("refuses an empty entry list", () => {
    const store = load(windows);

    expect(store.refusalForSignatures([], SIGNED_AT)).toBe("no signatures.");
  });

  it("refuses a signing time that is not a timestamp", () => {
    const store = load(windows);

    expect(
      store.refusalForSignatures(
        [{ keyId: "key-ed", algorithm: "ed25519" }],
        Number.NaN,
      ),
    ).toBe("signedAt is not a timestamp.");
  });
});
