#!/usr/bin/env node
// Release version bumps. See docs/dev/RELEASING.md for the procedure.
//
//   node scripts/release/bump.mjs prepare <X.Y.Z> [--dry-run]
//       Sets the source-of-truth versions (manifest, packages, SDKs, the CLI
//       image argument, internal @parmana/* pins) and regenerates the root
//       lockfile. Does not touch anything that describes published packages.
//
//   node scripts/release/bump.mjs check
//       Confirms that each published reference names a version that is on
//       npm or PyPI. Makes no changes. Runs in CI on pull requests that touch
//       the published references.
//
//   node scripts/release/bump.mjs publish-refs <X.Y.Z> [--dry-run]
//       Refuses unless every manifest package is on npm or PyPI at <X.Y.Z>.
//       Then sets the published references: the CLI image's npm pin and its
//       lockfile, the version tables in the docs, and publishedSdkVersions.json.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const path = (p) => join(root, p);
const read = (p) => readFileSync(path(p), "utf8");
const manifest = JSON.parse(read(".github/release/release-manifest.json"));
const SEMVER = /^\d+\.\d+\.\d+$/;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const [command, version] = args.filter((a) => a !== "--dry-run");

const changes = [];

function edit(file, transform) {
  const before = read(file);
  const after = transform(before);
  if (after === before) return;
  changes.push(file);
  if (!dryRun) writeFileSync(path(file), after);
}

function setJsonVersion(file, pins) {
  edit(file, (text) => {
    const json = JSON.parse(text);
    if (json.version !== undefined) json.version = version;
    for (const field of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
    ]) {
      for (const name of Object.keys(json[field] ?? {})) {
        if (name.startsWith("@parmana/") && pins(name, json[field][name])) {
          json[field][name] = version;
        }
      }
    }
    return JSON.stringify(json, null, 2) + "\n";
  });
}

// Pins that are not part of this release, listed in the manifest with a reason.
function isExternalPin(file, name) {
  return manifest.externalPins?.some(
    (p) =>
      p.package === file.replace(/\/package\.json$/, "") && p.name === name,
  );
}

function workspacePackageFiles() {
  const dirs = [
    "typescript",
    ...readdirSync(path("packages")).map((d) => `packages/${d}`),
  ];
  return dirs
    .map((d) => `${d}/package.json`)
    .filter((f) => existsSync(path(f)));
}

function sourceOfTruth() {
  // Replace only the top-level version, so the file keeps its formatting.
  edit(".github/release/release-manifest.json", (t) =>
    t.replace(/^ {2}"version": "[^"]+"/m, `  "version": "${version}"`),
  );
  for (const file of workspacePackageFiles()) {
    setJsonVersion(
      file,
      (name, current) => !isExternalPin(file, name) && current !== undefined,
    );
  }
  for (const file of [
    "python/pyproject.toml",
    "python-connector-sdk/pyproject.toml",
  ]) {
    edit(file, (t) =>
      t.replace(/^version = "[^"]+"/m, `version = "${version}"`),
    );
  }
  edit("python-connector-sdk/parmana_connector_sdk/version.py", (t) =>
    t.replace(/__version__ = "[^"]+"/, `__version__ = "${version}"`),
  );
  edit("Dockerfile.cli", (t) =>
    t.replace(
      /^ARG PARMANA_CLI_VERSION=.*$/m,
      `ARG PARMANA_CLI_VERSION=${version}`,
    ),
  );
  if (!dryRun && changes.length) {
    execFileSync(
      "npm",
      ["install", "--package-lock-only", "--ignore-scripts"],
      { cwd: root, stdio: "inherit" },
    );
    changes.push("package-lock.json");
  }
}

async function onRegistry(name, kind, v = version) {
  if (kind === "npm") {
    const res = await fetch(`https://registry.npmjs.org/${name}/${v}`);
    return res.ok;
  }
  const res = await fetch(`https://pypi.org/pypi/${name}/${v}/json`);
  return res.ok;
}

async function checkRegistries() {
  const missing = [];
  for (const name of manifest.npm)
    if (!(await onRegistry(name, "npm"))) missing.push(`npm ${name}`);
  for (const name of manifest.pypi)
    if (!(await onRegistry(name, "pypi"))) missing.push(`PyPI ${name}`);
  if (missing.length) {
    throw new Error(
      `Not published at ${version} yet: ${missing.join(", ")}. Publish first, then run publish-refs.`,
    );
  }
}

// Each published reference, with the registry it must exist on.
function publishedReferenceVersions() {
  const cli = JSON.parse(read("docker/cli/package.json")).dependencies?.[
    "@parmana/cli"
  ];
  const sdk = JSON.parse(read("scripts/llms/publishedSdkVersions.json"));
  return [
    {
      name: "@parmana/cli",
      kind: "npm",
      version: cli,
      file: "docker/cli/package.json",
    },
    {
      name: "@parmana/sdk",
      kind: "npm",
      version: sdk.typescript,
      file: "scripts/llms/publishedSdkVersions.json",
    },
    {
      name: "parmana",
      kind: "pypi",
      version: sdk.python,
      file: "scripts/llms/publishedSdkVersions.json",
    },
  ];
}

async function checkPublishedReferences() {
  const unpublished = [];
  for (const ref of publishedReferenceVersions()) {
    if (!(await onRegistry(ref.name, ref.kind, ref.version))) {
      unpublished.push(
        `${ref.file} names ${ref.name} ${ref.version}, which is not on ${ref.kind === "npm" ? "npm" : "PyPI"}`,
      );
    }
  }
  if (unpublished.length) throw new Error(unpublished.join("\n"));
  console.log("Every published reference names a version on its registry.");
}

function publishedReferences() {
  const old = JSON.parse(read("scripts/llms/publishedSdkVersions.json"));
  const oldVersion = old.typescript;
  edit("docker/cli/package.json", (t) =>
    t.replace(/("@parmana\/cli": )"[^"]+"/, `$1"${version}"`),
  );
  if (!dryRun && changes.includes("docker/cli/package.json")) {
    execFileSync(
      "npm",
      ["install", "--package-lock-only", "--ignore-scripts"],
      { cwd: path("docker/cli"), stdio: "inherit" },
    );
    changes.push("docker/cli/package-lock.json");
  }
  edit(
    "scripts/llms/publishedSdkVersions.json",
    () =>
      JSON.stringify({ typescript: version, python: version }, null, 2) + "\n",
  );
  // Only lines that name a published package change, so an unrelated 5.0.0 in the docs is left alone.
  for (const file of [
    "docs/site/choose-your-path.mdx",
    "docs/site/llms-full.txt",
    "docs/site/llms.txt",
  ]) {
    edit(file, (t) =>
      t
        .split("\n")
        .map((line) =>
          /`@parmana\/sdk`|`parmana`/.test(line)
            ? line.split(oldVersion).join(version)
            : line,
        )
        .join("\n"),
    );
  }
}

async function main() {
  if (command === "check") {
    await checkPublishedReferences();
    return;
  }
  if (!SEMVER.test(version ?? ""))
    throw new Error(
      "Usage: bump.mjs prepare|publish-refs <X.Y.Z> [--dry-run], or bump.mjs check",
    );
  if (command === "prepare") {
    sourceOfTruth();
  } else if (command === "publish-refs") {
    await checkRegistries();
    publishedReferences();
  } else {
    throw new Error("Usage: bump.mjs prepare|publish-refs <X.Y.Z> [--dry-run]");
  }
  console.log(
    `${dryRun ? "Would change" : "Changed"} ${changes.length} file(s):`,
  );
  for (const f of changes) console.log(`  ${f}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
