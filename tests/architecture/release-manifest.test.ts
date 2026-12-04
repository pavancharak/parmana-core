import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Every release publishes every package in .github/release/release-manifest.json,
 * at the manifest's version. This test fails when the manifest, the package
 * versions, the release workflow or the release runbook disagree, so a release
 * cannot quietly leave an SDK out.
 */

const repoRoot = join(import.meta.dirname, "..", "..");

interface Manifest {
  readonly version: string;
  readonly npm: readonly string[];
  readonly pypi: readonly string[];
  readonly verifier: readonly string[];
  readonly externalPins?: readonly {
    package: string;
    name: string;
    version: string;
    reason: string;
  }[];
}

const manifest = JSON.parse(
  readFileSync(
    join(repoRoot, ".github", "release", "release-manifest.json"),
    "utf8",
  ),
) as Manifest;
// The pack commands live in the shared build action, which the workflow calls.
const workflow = [
  join(repoRoot, ".github", "workflows", "release.yml"),
  join(repoRoot, ".github", "actions", "build-release", "action.yml"),
]
  .map((file) => readFileSync(file, "utf8"))
  .join("\n");
const runbook = readFileSync(
  join(repoRoot, "docs", "internal", "runbooks", "RELEASE-ALL-PACKAGES.md"),
  "utf8",
);

/** npm package name -> the directory, relative to the repo root, holding its package.json. */
function npmDirectories(): Map<string, string> {
  const found = new Map<string, string>();
  const candidates = [
    "typescript",
    ...readdirSync(join(repoRoot, "packages")).map((d) => join("packages", d)),
  ];
  for (const dir of candidates) {
    const file = join(repoRoot, dir, "package.json");
    if (!existsSync(file)) continue;
    const json = JSON.parse(readFileSync(file, "utf8")) as { name: string };
    // Workflows use forward slashes on every platform; join() gives backslashes on Windows.
    found.set(json.name, dir.replace(/\\/g, "/"));
  }
  return found;
}

/** The Python directory for each PyPI package in the manifest. */
const PYTHON_DIRECTORIES: Readonly<Record<string, string>> = {
  parmana: "python",
  "parmana-connector-sdk": "python-connector-sdk",
};

function pythonVersion(dir: string): string | undefined {
  const text = readFileSync(join(repoRoot, dir, "pyproject.toml"), "utf8");
  return /^version = "([^"]+)"/m.exec(text)?.[1];
}

describe("release manifest", () => {
  const directories = npmDirectories();

  it.each(manifest.npm)(
    "%s is in the workspace at the manifest version",
    (name) => {
      const dir = directories.get(name);
      expect(dir, `no workspace package named ${name}`).toBeDefined();
      const json = JSON.parse(
        readFileSync(join(repoRoot, dir as string, "package.json"), "utf8"),
      ) as {
        version: string;
      };
      expect(json.version).toBe(manifest.version);
    },
  );

  it.each(manifest.npm)("%s is packed by the release workflow", (name) => {
    const dir = directories.get(name) as string;
    expect(workflow).toContain(`--workspace=${dir}`);
  });

  it.each([...manifest.npm, ...manifest.pypi, ...manifest.verifier])(
    "%s is named in the release runbook",
    (name) => {
      expect(runbook).toContain(`\`${name}\``);
    },
  );

  it.each(manifest.pypi)("%s (Python) is at the manifest version", (name) => {
    const dir = PYTHON_DIRECTORIES[name];
    expect(dir, `no Python directory mapped for ${name}`).toBeDefined();
    expect(pythonVersion(dir as string)).toBe(manifest.version);
  });

  it.each([...directories.entries()])(
    "%s pins every internal @parmana/* dependency to the manifest version",
    (_name, dir) => {
      const json = JSON.parse(
        readFileSync(join(repoRoot, dir, "package.json"), "utf8"),
      ) as Record<string, Record<string, string> | undefined>;
      const offenders: string[] = [];
      for (const field of [
        "dependencies",
        "devDependencies",
        "peerDependencies",
      ]) {
        for (const [dep, range] of Object.entries(json[field] ?? {})) {
          if (!dep.startsWith("@parmana/")) continue;
          const excepted = manifest.externalPins?.some(
            (p) => p.package === dir && p.name === dep,
          );
          if (!excepted && range !== manifest.version)
            offenders.push(`${field}: ${dep} ${range}`);
        }
      }
      expect(offenders).toEqual([]);
    },
  );

  it("lists only external pins that still exist, so exceptions do not go stale", () => {
    for (const pin of manifest.externalPins ?? []) {
      const json = JSON.parse(
        readFileSync(join(repoRoot, pin.package, "package.json"), "utf8"),
      ) as Record<string, Record<string, string> | undefined>;
      const range =
        json.devDependencies?.[pin.name] ?? json.dependencies?.[pin.name];
      expect(range, `${pin.package} no longer pins ${pin.name}`).toBe(
        pin.version,
      );
    }
  });

  it("pins the CLI container to the manifest version", () => {
    const dockerfile = readFileSync(join(repoRoot, "Dockerfile.cli"), "utf8");
    expect(dockerfile).toContain(
      `ARG PARMANA_CLI_VERSION=${manifest.version}\n`,
    );
  });
});

describe("release checks cover the manifest", () => {
  const directories = npmDirectories();

  it("the registry check queries every npm package in the manifest", () => {
    const script = readFileSync(
      join(repoRoot, ".github", "release", "check-registry-matches-release.py"),
      "utf8",
    );
    const block = /^NPM_PACKAGES = \[([\s\S]*?)\]/m.exec(script)?.[1];
    expect(block, "NPM_PACKAGES not found in the registry check").toBeDefined();
    const queried = [...(block as string).matchAll(/"([^"]+)"/g)].map(
      (m) => m[1],
    );
    expect([...queried].sort()).toEqual([...manifest.npm].sort());
  });

  it.each(manifest.npm)(
    "%s declares the repository and its folder in package.json",
    (name) => {
      const dir = directories.get(name) as string;
      const json = JSON.parse(
        readFileSync(join(repoRoot, dir, "package.json"), "utf8"),
      ) as { repository?: { url?: string; directory?: string } };
      // npm's provenance check refuses a publish whose repository does not match.
      expect(json.repository?.url).toBe(
        "git+https://github.com/pavancharak/parmana-core.git",
      );
      expect(json.repository?.directory).toBe(dir);
    },
  );
});

describe("PyPI publishing", () => {
  const workflowText = readFileSync(
    join(repoRoot, ".github", "workflows", "release.yml"),
    "utf8",
  );

  it("publishes PyPI from the release workflow with the pinned action and trusted publishing", () => {
    // The action must be pinned to a full commit SHA, like every other action here.
    expect(workflowText).toMatch(
      /uses: pypa\/gh-action-pypi-publish@[0-9a-f]{40} # v\d+\.\d+\.\d+/,
    );
    const job = /^ {2}publish-pypi:\n([\s\S]*?)^ {2}\S/m.exec(
      workflowText,
    )?.[1];
    expect(job, "publish-pypi job not found").toBeDefined();
    expect(job).toContain("id-token: write");
    expect(job).toContain("environment: release");
  });
});
