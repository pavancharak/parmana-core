import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { EXPECTED_MIGRATIONS } from "../../src/schema/migrationManifest.js";

/**
 * Fails when a migration was added without regenerating the manifest. Run:
 *   npx tsx scripts/write-migration-manifest.ts
 */
describe("migration manifest", () => {
  const repoRoot = new URL("../../../../", import.meta.url);

  it("lists exactly the files in supabase/migrations, oldest first", () => {
    const onDisk = readdirSync(new URL("supabase/migrations/", repoRoot))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    expect([...EXPECTED_MIGRATIONS]).toEqual(onDisk);
  });

  it("is the committed generator output", () => {
    const committed = readFileSync(
      new URL("packages/api/src/schema/migrationManifest.ts", repoRoot),
      "utf8",
    );
    for (const name of EXPECTED_MIGRATIONS) {
      expect(committed).toContain(`"${name}"`);
    }
  });
});
