# Release lessons: what went wrong, and the check that stops it

This page records each mistake made while releasing the SDK packages, with the check that prevents it. Read it before you create a release, and add to it when something goes wrong. The steps themselves are in [RELEASE-ALL-PACKAGES.md](RELEASE-ALL-PACKAGES.md).

## Before you create a GitHub release

Each item below was learned the hard way. Do not skip one because it looks obvious.

1. **Run the publish path against a dry run first.** Pack one package, then run `npm publish ./<file>.tgz --dry-run --access public`. Use a leading `./` on the path. Without it, npm reads the path as a GitHub shorthand and fails. _(6.0.1)_
2. **Check every package's `repository` field.** Run `node -p "require('./<dir>/package.json').repository"` for each npm package. Each must name `https://github.com/pavancharak/parmana-core` and its own folder. npm's provenance check refuses a publish without it. _(6.0.2)_
3. **Check that the registry check covers every npm package in the manifest.** The package list in `check-registry-matches-release.py` must match the `npm` list in `.github/release/release-manifest.json`. A missing entry makes the check report a published file as `NOT ON REGISTRY`. _(6.0.3 release, fixed in PR #892)_
4. **Do not reuse a version whose tag or release is public.** Once a tag exists, a re-run of the workflow uses the code at that tag, so the same version cannot be fixed in place. Bump to the next patch version and publish that instead. The failed release stays on GitHub, with no files attached. _(6.0.1 and 6.0.2 both failed; 6.0.3 is the first published version.)_
5. **Confirm that the claims in the release notes are true.** Check the registries before you write "first published" or "is on npm". _(The 6.0.2 changelog entry said it was the first published version, when it was not.)_
6. **Write the release notes in the repository's format, and check the rendered preview.** Use headings and bullet lists. Line breaks in plain paragraphs collapse in the GitHub preview.
7. **Mark the PyPI packages as pending in the notes until they are uploaded.** The release notes must not claim a PyPI upload that has not happened.

## Before you publish to npm or PyPI

8. **Publish only the files the release workflow built and checked.** Do not publish from a local build. A local build of the envelope verifier differed from CI because its build cache was packed into the tarball. The workflow now refuses a package that contains a build cache. _(6.0.0 plan, 6.0.1 fix)_
9. **Do not publish outside the runbook.** Before 6.0.0, publish commands were written without reading section 5 of the runbook, and they contradicted it. Read the section for the step, then run it.
10. **Confirm each download before you verify it.** Run `gh release download` and wait for it to finish. Then run `dir`, and check that `multiple.intoto.jsonl` is in the folder. A verifier run before the download finishes reports `open multiple.intoto.jsonl: The system cannot find the file specified`, which looks like a failure but is not. _(6.0.3)_
11. **Use the platform's own shell syntax.** On Windows PowerShell, `for f in ...; do ...; done` does not run. Use `foreach ($f in $files) { ... }`. Give Windows steps in PowerShell, and do not paste bash.
12. **Name the files, not a wildcard, for Twine.** `(Get-ChildItem parmana-6.0.3*).FullName` also matches the `.cdx.json` SBOM files, and twine reports them as errors. List the four package files by name. _(6.0.3)_
13. **Use an API token, with `-u __token__`.** PyPI no longer accepts a username and password, and returns `403 Forbidden`. Without `-u __token__`, twine can send the token as the username, which exposes it in the log. _(6.0.3)_
14. **Revoke any token that has appeared in a log or in chat.** A verbose twine log printed the start of a token. Revoke it on pypi.org at once, and make a new one. Do not paste a new token anywhere except the password prompt.

## Working in the repository

15. **Check the branch against `origin/main` before you open a PR.** A branch that was merged by squash still contains its earlier commits. A PR from it re-adds that history and conflicts with `main`. Run `git log --oneline origin/main..HEAD` and `git diff --stat origin/main...HEAD`, and check that the file list is only your change. _(PR #888 and #889)_
16. **Do not force-push a branch that has been merged.** If the branch's pull request is merged, start a new branch from `origin/main`, cherry-pick your commits, and push that branch. Do not overwrite the assigned branch without the owner's approval. _(The stop hook kept asking for a push that needed a force push.)_
17. **Run the architecture tests on Node 24.22.2.** Under Node 22, all 27 test files fail, because the crypto layer does not support ML-DSA keys. This is an environment failure, not a code failure. _(6.0.1 checks)_
18. **When you move a check's target, update the check.** The release-manifest test looked for the pack commands in `release.yml`. When they moved to `.github/actions/build-release/action.yml`, the test failed. Update the test in the same commit as the move. _(6.0.1)_
19. **Remove build caches from packages.** `dist/.tsbuildinfo` made the envelope verifier's tarball depend on the machine that built it. The cache now lives outside `dist/`, and the build refuses a tarball that contains one. _(6.0.1)_

## Open follow-ups

- Add an architecture test that the registry check's package list equals the manifest's `npm` list (item 3).
- Add an architecture test that every npm package in the manifest declares `repository` matching the repository (item 2).
- Add the dry-run publish from item 1 to the release workflow, before the real publish, so a publish-path error fails in CI rather than on the first real release.
- PyPI publishing is automated (`publish-pypi`, pinned to v1.14.3). Before the next release, add the trusted publisher on pypi.org for both projects (REL-3 in `docs/assurance/OPEN_ITEMS.md`).
