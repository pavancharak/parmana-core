# Runbook: releasing every Parmana SDK package

This runbook is the procedure for a release of the SDK packages in `parmana-core`. Each release uses one version number for every package in `.github/release/release-manifest.json`. The 6.0.4 release is the worked example.

Before you create a release, read [RELEASE-LESSONS.md](RELEASE-LESSONS.md). It lists each mistake made so far and the check that prevents it. Add to it when something goes wrong.

Per-package notes are in `typescript/RELEASING.md` and `python/RELEASING.md`. The developer summary is `docs/dev/RELEASING.md`. This runbook is the single source for the order of steps.

## What is published, and where

| Package                      | Registry | Source                        | Published by                                |
| ---------------------------- | -------- | ----------------------------- | ------------------------------------------- |
| `@parmana/sdk`               | npm      | `typescript/`                 | `publish-npm` job of **Release artifacts**  |
| `@parmana/shared`            | npm      | `packages/shared/`            | `publish-npm`                               |
| `@parmana/crypto`            | npm      | `packages/crypto/`            | `publish-npm`                               |
| `@parmana/cli`               | npm      | `packages/cli/`               | `publish-npm`                               |
| `@parmana/connector-sdk`     | npm      | `packages/connector-sdk/`     | `publish-npm`                               |
| `@parmana/envelope-verifier` | npm      | `packages/envelope-verifier/` | `publish-npm`                               |
| `parmana`                    | PyPI     | `python/`                     | `publish-pypi` job of **Release artifacts** |
| `parmana-connector-sdk`      | PyPI     | `python-connector-sdk/`       | `publish-pypi`                              |

Both registries are published from the same run, from the files its build job checked. Nothing is published by hand unless the fallback in section 7 is used with the owner's agreement.

The verifier packages (`@parmana/verifier`, `parmana-verifier`) live in `pavancharak/parmana-verifier` and use their own tag, `verifier-v<version>`, and their own runbook steps. They are not covered here.

## 0. Checklist, in order

Replace `X.Y.Z` with the new version. Do not start a step until the one before it has passed.

**Before you start**

1. Read [RELEASE-LESSONS.md](RELEASE-LESSONS.md).
2. Read the release notes of the last release, so you know what changed.
3. Check that `main` is green, and that no open PR is needed for this release. Anything not merged is not in the release.

**Version bump (sections 1 and 2)**

4. From an up-to-date `main`, create a `claude/` branch, for example `claude/release-X-Y-Z`.
5. Run `node scripts/release/bump.mjs prepare X.Y.Z`. Then run `node scripts/release/bump.mjs check`.
6. Add a `## [X.Y.Z]` entry to `CHANGELOG.md`. Describe only what changed. If a sentence says a version is "first published" or "on npm", check the registries first (lesson 5).
7. Run `npm run generate:llms-txt` if any docs page changed.
8. Run `npm run build:packages`, then `npx vitest run tests/architecture`. Use Node 24.22.2 (lesson 17). Both must pass.
9. Commit with a sign-off (`git commit -s`), and push the branch. Open the bump PR only when the owner asks.
10. Merge the PR into `main`, and confirm on `main` that `.github/release/release-manifest.json` shows `X.Y.Z` (lesson 20).

**Create the release (section 3)**

11. Create the GitHub release: a new tag `sdk-vX.Y.Z`, created on `main`, title `Parmana X.Y.Z`, with the notes from section 3. Publish it from the GitHub web interface. A session that has no write access to releases cannot do this (lesson 21).

**The workflow (section 4)**

12. Watch **Release artifacts** for the new tag. Check each job, in this order: `build`, `publish-npm`, `publish-pypi`, `sbom`, `provenance`.
13. If `publish-npm` is still waiting on a package, wait. Do not re-run the job until `npm view` shows which packages are live (section 5).

**Verify (section 6)**

14. Download the release files into one new, empty folder. Check that every file is there (section 4 lists the expected files).
15. Run `slsa-verifier verify-artifact` on each package file and each Python file, with the tag. Each must print `PASSED`.
16. Run the **Registry check** workflow with the version, or run `python -I .github/release/check-registry-matches-release.py X.Y.Z` locally. It must end with `All 10 registry files match`. Any `DIFFERS`, `NOT IN PROVENANCE` or `NOT ON REGISTRY` means the release is not complete. Stop and report it.

**Docs (section 8)**

17. Update the published-version statements listed in section 8. Run `npm run generate:llms-txt`. Commit with a sign-off on a new `claude/` branch. Open the PR only when the owner asks.

**Never**

- Create a release from a tag or commit where the release manifest does not show the same version as the tag.
- Publish a file that differs from the build job's SHA-256 record.
- Publish a version that a registry already has. PyPI and npm do not allow a version to be re-uploaded.
- Publish by hand for an `sdk-v` release unless the fallback in section 7 has been agreed with the owner.
- Re-run **Release artifacts** after `publish-npm` stopped partway, without checking `npm view` for every package first.
- Use `--no-verify` on a commit or a push. Fix the cause: `gitleaks` on `PATH`, or a running test database.
- Push to `main` directly, or to a branch that is not your own `claude/` branch.
- Paste a token into chat, a file, or a command line. A token that appears in a log must be revoked at once.

## 1. Version bump

Use the same version for every package. `scripts/release/bump.mjs prepare X.Y.Z` changes:

- the release manifest (`version`);
- every workspace `package.json` and the internal `@parmana/*` pins, except the external pins listed in the manifest's `externalPins`;
- `typescript/package.json` and `packages/*/package.json`;
- `python/pyproject.toml`, `python-connector-sdk/pyproject.toml`, and `python-connector-sdk/parmana_connector_sdk/version.py`;
- the `PARMANA_CLI_VERSION` argument in `Dockerfile.cli`;
- the lock file.

Do not edit these by hand. `tests/architecture/release-manifest.test.ts` fails if they disagree.

## 2. Release candidate checks

Run these from the repository root, on the bump branch:

```bash
node -v          # must print v24.22.2 for the architecture tests
npm ci
npm run build:packages
npx vitest run tests/architecture
npm run format:check
node scripts/release/bump.mjs check
```

Node 22 fails all the architecture tests, because the crypto layer does not support ML-DSA keys. That is an environment failure, not a code failure. Use Node 24.22.2 (for example `npx -y -p node@24.22.2 node ...`).

## 3. Create the GitHub release

On GitHub, open **Releases → Draft a new release** and:

- choose **Create new tag**, type `sdk-vX.Y.Z`, and set the target to `main`;
- title it `Parmana X.Y.Z`;
- write the notes in the format below. Use headings and bullet lists, because line breaks inside plain paragraphs collapse in the preview. Check the preview before you publish;
- publish the release.

Notes format:

```markdown
## SDK packages X.Y.Z

### Changes

- <one bullet per user-visible change, from the changelog entry>

### Registries

- npm: `@parmana/sdk`, `@parmana/shared`, `@parmana/crypto`, `@parmana/cli`, `@parmana/connector-sdk`, `@parmana/envelope-verifier`, all at X.Y.Z, published by the release workflow.
- PyPI: `parmana`, `parmana-connector-sdk`, all at X.Y.Z, published by the release workflow (`publish-pypi`).
```

Only state "published" for a registry after the workflow job for it is green (lesson 7).

## 4. What the workflow does

Publishing the release starts **Release artifacts** (`.github/workflows/release.yml`). It runs only for tags beginning `sdk-v`.

1. **build** checks that the tag equals `sdk-v` followed by the manifest version. It then builds and packs the packages with the composite action `.github/actions/build-release`, and records the SHA-256 of every file.
2. **publish-npm** (environment `release`) checks its files against the build record, dry-runs each npm publish, then publishes in dependency order: `shared`, `crypto`, `cli`, `connector-sdk`, `sdk`, `envelope-verifier`. After each publish it waits, up to 60 times 30 seconds (30 minutes), for the version to appear on npm.
3. **publish-pypi** (environment `release`) checks its files against the build record, then publishes the four Python files with `pypa/gh-action-pypi-publish`, pinned to v1.14.3, using trusted publishing. No PyPI token is stored.
4. **sbom** writes a CycloneDX SBOM for each npm package and each wheel, and attaches the packages and SBOMs to the release.
5. **provenance** attaches SLSA build provenance (`multiple.intoto.jsonl`) covering every file.

**Expected release files for an SDK release: 18 files, then the provenance file.** For 6.0.4 these were:

- 6 npm packages (`parmana-sdk-X.Y.Z.tgz`, `parmana-shared-…`, `parmana-crypto-…`, `parmana-cli-…`, `parmana-connector-sdk-…`, `parmana-envelope-verifier-…`);
- 2 wheels and 2 source distributions (`parmana-X.Y.Z-py3-none-any.whl`, `parmana-X.Y.Z.tar.gz`, `parmana_connector_sdk-X.Y.Z-py3-none-any.whl`, `parmana_connector_sdk-X.Y.Z.tar.gz`);
- 8 SBOMs (one `.cdx.json` per npm package and per wheel);
- `multiple.intoto.jsonl`.

If the count differs, stop and find out why before you verify anything.

## 5. Watching the run, and resuming it

- Check each job's status on the run page. A job that is still running is not a failure.
- In 6.0.4 the `publish-npm` step waited more than 12 minutes on `@parmana/envelope-verifier` after the others had published. It then appeared on npm and the job went on. Wait, and read the step's log before you decide it has failed.
- If `publish-npm` fails, or stops partway, run `npm view @parmana/<name>@X.Y.Z version` for each of the six packages. Note which are live. Do not publish a live package again.
- A re-run is safe only for packages that are not yet live. If the workflow re-publishes a live package, npm returns `You cannot publish over the previously published versions`. That is the expected response; it is not a reason to change the version.
- If npm returns `409 Cannot publish over previously staged version`, run `npm stage list` and `npm view` first. Do not retry blindly.
- A failed release tag stays public on GitHub. The version it named cannot be re-released once a registry has any of its files. Bump to the next patch version and release that (lesson 4).

## 6. Verify the release files

Download the release files into one new, empty folder. Check that the folder has the expected files (section 4) before you run any verifier. A verifier run before a download finishes reports `open multiple.intoto.jsonl: The system cannot find the file specified`, which is not a verification failure (lesson 10).

Verify the provenance for each package and Python file:

```bash
slsa-verifier verify-artifact <file> --provenance-path multiple.intoto.jsonl \
  --source-uri github.com/pavancharak/parmana-core --source-tag sdk-vX.Y.Z
```

Each must print `PASSED: SLSA verification passed`. On Windows, use the `windows-amd64.exe` build of `slsa-verifier` from its latest release. The Linux build does not run there.

Then run the registry check:

```bash
python -I .github/release/check-registry-matches-release.py X.Y.Z
```

It downloads each file the npm and PyPI registries serve for the version, and compares its SHA-256 with the release provenance. It must end with `All 10 registry files match`. The **Registry check** workflow runs the same check.

A release is complete only when both steps pass.

## 7. Manual fallback (npm or PyPI)

Use this only when a workflow job failed for a reason the workflow cannot fix, and the owner has agreed how to finish. Run `npm view` or the PyPI JSON API for each package first, and publish nothing that is already live.

**npm.** Download the package file from the release, then:

```powershell
npm login
npm publish ./parmana-sdk-X.Y.Z.tgz --access public
```

The path must start with `./`. Without it, npm reads the path as a GitHub shorthand and fails (lesson 1). Add `--otp <code>` if the account asks for a one-time code. Paste each command on its own line after `npm login` finishes.

**PyPI.** Upload the four Python files downloaded from the release, after their SHA-256 values match the provenance. Do not upload a local build. Name the files; do not use a wildcard that also matches the SBOM files (lesson 12):

```powershell
python -m twine upload -u __token__ parmana-X.Y.Z-py3-none-any.whl parmana-X.Y.Z.tar.gz
```

`-u __token__` is required. PyPI refuses username and password logins, and without it twine can send the token as the username (lesson 13). Paste the API token at the password prompt only (lesson 14).

## 8. Update the docs

Change the published-version statements, and nothing historical:

- `docs/site/sdks/typescript.mdx` and `docs/site/sdks/python.mdx`: the current version line.
- `docs/site/choose-your-path.mdx` and `docs/site/build-book/overview.mdx`: the version table.
- `docs/site/security/overview.mdx`: the `slsa-verifier` example and the file list.
- `docs/internal/project/CURRENT-STATE.md` and `docs/internal/REMAINING-WORK.md`: the current release status.
- `README.md` (the Packages section).

Do not rewrite `docs/internal/CLAIMS.md`, older changelog entries, or older dated sections. Add a dated note if a historical statement needs correcting.

Run `npm run generate:llms-txt` after any docs change. Prettier must pass first (`npx prettier --write <files>`). The architecture test checks that `llms-full.txt` is current.

## 9. Failed releases on record

- **`sdk-v6.0.1` and `sdk-v6.0.2`** failed in the workflow and have no files attached. Both tags stay on GitHub. The versions were not published to npm or PyPI, and they are not reused. Decide with the owner whether to delete or mark the two releases; until then, leave them.
- **`sdk-v4.0.0` and `sdk-v4.0.1` on PyPI** were built on a local machine, before the release build was reproducible. Their Python files do not match the release provenance. PyPI does not allow re-upload, so they cannot be replaced. The first release built with the reproducible build was the next one.
- **`@parmana/*` 4.1.0 on npm** was built from the commit of PR #722, while the release files came from the later commit of PR #723. Contents and modes match; timestamps differ, so the registry check reports `DIFFERS`. The npm copies cannot be replaced. Section 0, step 4 prevents this now: pack from the commit that the manifest version was set in.

## 10. Known gaps

- The Python verifier has no SBOM in its release. The SDK's Python SBOM script is in `parmana-core` and has not been copied to the verifier repository.
- `parmana-api` (the server image) is published to GHCR as `ghcr.io/pavancharak/parmana-api`. Check that it is Public after each server release. An anonymous pull of its manifest should return 200 for both the token request and the manifest request.
- The full npm test suite has not been run with a live Postgres (REL-4 in `docs/assurance/OPEN_ITEMS.md`).
- The release environment's protection rules (required reviewers) are not decided (REL-2).
- In Windows PowerShell, `git` and `npm` can print text that looks like an error. Check the exit state or the registry, not the colour of the output.
