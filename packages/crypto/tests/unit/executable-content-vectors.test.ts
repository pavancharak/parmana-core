import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { buildVectors } from "../../../../scripts/generate-executable-content-vectors.js";

/**
 * The Python parity tests read python/tests/fixtures/executable-content-vectors.json.
 * This test regenerates the vectors from the current code and fails if the file differs,
 * so the recorded hashes cannot drift from the hasher without a failing test.
 */
describe("executable content vectors", () => {
  it("match the recorded file that the Python parity tests read", async () => {
    const recorded = JSON.parse(
      readFileSync(
        resolve(
          import.meta.dirname,
          "../../../../python/tests/fixtures/executable-content-vectors.json",
        ),
        "utf8",
      ),
    );
    expect(recorded).toEqual({ hash: "sha256", vectors: await buildVectors() });
  });
});
