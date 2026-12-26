# Publishing `@parmana/envelope-verifier` and `@parmana/execution-system`

[Portal home](../README.md) · [SDK index](../sdk/README.md) · [FINDINGS F5](../FINDINGS.md#f5-two-packages-are-on-npm-at-010-while-the-repository-is-411)

This page sets out what publishing these two packages would mean, what is already true, and what to check first. It is for the owner, who decides and publishes. It does not publish anything.

## The decision

Two packages are marked public in the repository but have a different state on npm:

- The repository has both at **4.1.1**.
- npm has both at **0.1.0** (and a `0.0.0-stage` tag). The `0.1.0` versions are older code.

The question is whether they should be published as public packages at all, and if so, at what version.

## What is verified

These facts were checked on 2026-11-20 against the repository and the registry:

| Fact                                                 | Result                                                                                                                |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Repository version                                   | 4.1.1 for both (`packages/envelope-verifier/package.json`, `packages/execution-system/package.json`)                  |
| Marked private                                       | No. Neither manifest sets `private`.                                                                                  |
| Registry versions                                    | `0.1.0` and `0.0.0-stage`, for both                                                                                   |
| Packs cleanly                                        | Yes. `npm pack --dry-run` lists only the built `dist` files (`index.js`, `index.d.ts` and maps).                      |
| Who depends on them                                  | Only the server packages: `api`, `runtime`, `storage`, `approval` and `execution-gateway`.                            |
| Public SDKs, CLI or verifiers that depend on them    | None. `@parmana/sdk`, `@parmana/cli`, `@parmana/verifier` and `parmana-verifier` do not.                              |
| In the release process                               | No. operator runbook RELEASE-ALL-PACKAGES (private repository) lists nine packages, and these two are not among them. |
| Documented as an API in this portal                  | No. The portal lists both as "building blocks", not integration points ([SDK index](../sdk/README.md)).               |
| npm access from the environment used to prepare this | None. `npm whoami` returns `ENEEDAUTH`. Publishing needs the owner's npm account.                                     |

## Why publish

- **The registry is out of step.** Anyone who installs `0.1.0` gets older code than the repository has. That can mislead someone who relies on the package.
- **The manifests already say public.** Leaving them public and unpublished is an inconsistency that the repository itself carries.
- **Third parties may want the verifier.** `@parmana/envelope-verifier` verifies that an execution request was authorized. If someone outside the project needs that check alone, a published package is the simplest way to give it to them.

## Why not publish

- **They are not integration points.** The portal says they are building blocks, and that people should not install them. Publishing them invites use that the portal does not support.
- **Publishing creates a version promise.** Once `4.1.1` is on npm, consumers can depend on it, and a later breaking change needs a major version bump. The current `execution-system` is a protocol, and its public surface is not documented.
- **They are outside the release process.** A release outside the runbook has no SLSA provenance, no registry check against the release files, and no version-bump review. The runbook exists to prevent that.
- **Nothing in the published SDKs needs them.** Publishing them does not change what SDK users install.

## If you publish

Do this through the release runbook, not by hand, unless you decide otherwise.

1. **Decide the audience.** Confirm that an outside user needs these packages. If not, mark them `private` and stop here.
2. **Document the public surface.** `execution-system` has no documented API. Write one before publishing, or do not publish it.
3. **Add both to the release process.** Update the package table in `RELEASE-ALL-PACKAGES.md` and the release manifest, so provenance and the registry checks cover them.
4. **Version.** Publish at `4.1.1`, the repository's version, so the registry and the repository agree. Do not reuse `0.1.0`, and do not publish `0.0.0-stage` over anything.
5. **Check the tarball.** Run `npm pack --dry-run` and confirm the contents. Confirm the SHA-256 matches the release record.
6. **Publish with the owner account,** then confirm with `npm view <name> version` that the registry shows `4.1.1`.
7. **Update this page and the SDK index.** Replace "registry version differs" with the published version.

## Decision (2026-11-20): public, in two steps

The owner decided both packages are public. The owner has agreed to publish in two steps, to limit the version promise:

1. **`@parmana/envelope-verifier` first.** It verifies that an execution request was authorized, and a third party may need that check alone. Before its first publish, write a short API page for it in this portal.
2. **`@parmana/execution-system` held.** It is a protocol, with no documented public surface. Publish it only after its API is written down, in a later release.

### Done on the branch (not published)

- `.github/release/release-manifest.json`: `@parmana/envelope-verifier` added to the `npm` list.
- `.github/workflows/release.yml`: both `npm pack` command lists include `--workspace=packages/envelope-verifier`.
- operator runbook RELEASE-ALL-PACKAGES (private repository): the package table names it, and the counts are ten files.
- `tests/architecture/release-manifest.test.ts` passes (25 tests).

### API pages (written 2026-11-20)

- [`@parmana/envelope-verifier` API](envelope-verifier-api.md): ready for the publish.
- [`@parmana/execution-system` API](execution-system-api.md): the three defects recorded on 2026-11-20 are fixed, and the placeholder is renamed to `SimulatedExecutionSystem`. The package stays held until its receiving-system obligations are documented and the owner decides on the placeholder.

### Still needed before the owner publishes

1. Confirm the envelope verifier API page matches the source at the release commit.
2. Release through the runbook, from the owner's npm account, at `4.1.1`. The runbook's other steps (the version bump PR, provenance, registry checks) apply.
3. Leave `@parmana/execution-system` out of the release until its API is documented.

### Update, 4 December 2026

The first publish of `@parmana/envelope-verifier` was made in release `6.0.3`, through the release workflow's `publish-npm` job, not at `4.1.1` from the owner's account as the plan above says. Releases `6.0.1` and `6.0.2` failed before anything was published. The package is published at the same version as the other SDK packages, so the registry and the repository agree. Its build cache no longer ships in the tarball (6.0.1). The owner's confirmation of this change of plan is still pending (REL-1 in `OPEN_ITEMS.md`). The API page must still match the source at the release commit.

## Recommendation

Do not publish until the audience question in step 1 has an answer. If nobody outside the project needs these packages, mark them `private`. That removes the registry mismatch, and it removes the version promise.
