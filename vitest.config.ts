import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { defineConfig } from "vitest/config";

const here = dirname(fileURLToPath(import.meta.url));

// Tests import workspace packages by name. Without this alias those imports
// resolve through each package's package.json exports to dist/, so tests run
// whatever was last built. Point them at source instead, so a stale or missing
// build cannot change what a test runs. Exact-match only, so subpaths are not
// captured. Packages with no src/index.ts (api, governance-ui) stay on dist/.
const workspacePackages = [
  "approval",
  "capability-registry",
  "cli",
  "connector-sdk",
  "crypto",
  "envelope-verifier",
  "execution-control",
  "execution-gateway",
  "execution-system",
  "policy",
  "replay",
  "runtime",
  "shared",
  "storage",
];

const workspaceAliases = workspacePackages.map((name) => ({
  find: new RegExp(`^@parmana/${name}$`),
  replacement: join(here, "packages", name, "src", "index.ts"),
}));

export default defineConfig({
  resolve: {
    alias: workspaceAliases,
  },
  test: {
    include: ["**/test/**/*.test.ts", "**/tests/**/*.test.ts"],
    // .stryker-tmp: the repository copy npm run mutation works in.
    exclude: ["**/node_modules/**", "**/dist/**", ".stryker-tmp/**"],
    environment: "node",
    passWithNoTests: true,

    // Integration tests can take longer
    testTimeout: 30000,
    hookTimeout: 30000,

    setupFiles: [join(here, "vitest.setup.ts")],
    globalSetup: [join(here, "vitest.global-setup.ts")],
  },
});
