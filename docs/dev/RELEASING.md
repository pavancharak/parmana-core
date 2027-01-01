# Releasing the packages

[Back to the README](https://github.com/pavancharak/parmana-core/blob/main/README.md) · [Developer docs index](README.md)

This page is the procedure for releasing the SDKs, the command-line tool and the connector SDK. It separates the version numbers that must change together in the repository from the references that may change only after a release is published. Following the order below keeps the repository from pointing at a version that no registry has.

## Two kinds of version reference

**Source of truth.** These describe the version in this repository. They are bumped together, in the same pull request, and they must always match `.github/release/release-manifest.json`:

- the `version` in the release manifest;
- the `version` in every package under `packages/` and in `typescript/package.json`;
- the internal `@parmana/*` dependency pins between those packages. The only exceptions are the external pins listed under `externalPins` in the release manifest, each with a reason;
- `version` in `python/pyproject.toml` and `python-connector-sdk/pyproject.toml`;
- `__version__` in `python-connector-sdk/parmana_connector_sdk/version.py`;
- the `PARMANA_CLI_VERSION` argument in `Dockerfile.cli`, which the release-manifest test checks.

**Published reference.** These describe what is on npm and PyPI. They may change only after the new version is visible on the registry:

- `@parmana/cli` in `docker/cli/package.json`, and its lockfile. The CLI image installs this package from npm, so the pin cannot name a version that is not published;
- the version tables in `docs/site/choose-your-path.mdx`, `docs/site/llms.txt` and `docs/site/llms-full.txt`;
- `scripts/llms/publishedSdkVersions.json`;
- the conformance vectors. See [Conformance vectors](#conformance-vectors).

## Release order

1. **Write the changelog entry.** Add a `## [X.Y.Z]` heading to `CHANGELOG.md`. Describe user-visible changes, and mark any breaking change as one.
2. **Bump the source of truth.** Run `node scripts/release/bump.mjs prepare X.Y.Z`. It sets every reference in the first list, skips the external pins listed in the release manifest, and regenerates `package-lock.json`. Add `--dry-run` to list the files without changing them. Commit the result as one change. Do not edit these versions by hand.
3. **Open a pull request.** The change is complete when CI passes on the pull request, including the release-manifest test and the production readiness gate.
4. **Merge, then tag.** Create a GitHub release with the tag `sdk-vX.Y.Z` on the merged commit. The release workflow builds the packages, publishes the seven npm packages to npm (`@parmana/shared`, `@parmana/crypto`, `@parmana/execution-system`, `@parmana/cli`, `@parmana/connector-sdk`, `@parmana/sdk`, `@parmana/envelope-verifier`) from the files it checked, attaches a CycloneDX SBOM to each package, and attaches SLSA build provenance.
5. **Confirm the registries.** Both npm and PyPI are published by the **Release artifacts** workflow in step 4 (`publish-npm` and `publish-pypi`). Confirm each new version is visible on its registry, then run the **Registry check**. The full order, and the manual fallback, are in operator runbook RELEASE-ALL-PACKAGES (private repository).
6. **Bump the published references.** Only after step 5, run `node scripts/release/bump.mjs publish-refs X.Y.Z` in a follow-up pull request. Do not combine this with step 2. The command first checks that every package in the manifest is on npm and PyPI at `X.Y.Z`, and it stops if any is missing. It then updates the CLI image's pin and lockfile, the docs' version tables and `publishedSdkVersions.json`.

## What is checked, and what is not yet

The release-manifest test in `tests/architecture/` runs on every pull request. It checks that the manifest, the packages, the internal `@parmana/*` pins, the Python packages and the CLI image argument all agree. A pin that differs from the manifest fails it, unless the manifest lists that pin as an external pin with a reason. The test also fails when a listed external pin no longer exists, so an exception cannot outlive its reason.

`publish-refs` checks the registries before it changes anything. It cannot run until the new version is published.

The **Published references** workflow runs `node scripts/release/bump.mjs check` on every pull request that touches a published reference or the release scripts. It fails if a published reference names a version that npm or PyPI does not have. So a pin cannot merge ahead of its publish. It can also be run by hand.

The **Release artifacts** workflow publishes npm through its `publish-npm` job, after it has checked that the files it will publish match the build job's SHA-256 record. The npm packages carry npm provenance from the same run. Its `publish-pypi` job publishes the Python packages from the same files, with trusted publishing.

The `publish-pypi` job publishes the Python packages with trusted publishing. Its first run was release 6.0.4.

The **Registry check** workflow is separate. It runs by hand after a release is published, and it confirms that the registry files are byte for byte the files the release's provenance covers.

## Conformance vectors

The conformance vectors file is named for the core version it was built for, for example `tests/conformance/vectors/parmana-core-5.0.0.json`. Its contents are signed. Changing the version text, or the name, would make the file disagree with its own signatures, so it must not be edited to a new version.

For a new core version, generate a new vectors file with the build script and keep the old one, so that earlier evidence stays verifiable. The conformance test then checks the new file against the version it was built for.

## Examples

- Release 6.0.0: steps 1 to 4, then step 5 (publish to npm and PyPI), then step 6 for the CLI pin and the docs.
- A release that does not change the CLI: step 6 still applies to the docs and the llms files.
- Release 6.0.8 (30 December 2026): the shared key-ID list in `@parmana/shared` needed a published release before the executor could import it. Steps 1 to 4 were #1139, the owner created the `sdk-v6.0.8` release, and step 6 was #1140. The release published npm and PyPI together, so the Python packages went out with the npm ones.

## Packages outside this repository

`@parmana/verifier` and `parmana-verifier` are versioned with the SDKs in the release manifest, but their source is in the `parmana-verifier` repository. Bump them there, in its own pull request, following its `RELEASING.md`, and create its `verifier-vX.Y.Z` release. Creating a release in `parmana-core` does not publish them.

## Checks before a release

- The production install must build. Vercel installs production dependencies only. Any type package or compiler the build needs must be a runtime dependency. Otherwise the build fails on Vercel even when CI passes with devDependencies.
- The release workflow waits for approval in the `release` environment. Check that the npm and PyPI jobs have finished before saying a release is live.
