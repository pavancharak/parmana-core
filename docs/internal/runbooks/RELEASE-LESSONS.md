# Release lessons: what went wrong, and the check that stops it

This page records each mistake made while releasing the SDK packages, with the check that prevents it. Read it before you create a release, and add to it when something goes wrong. The steps themselves are in [RELEASE-ALL-PACKAGES.md](RELEASE-ALL-PACKAGES.md). Each item gives the release where it was learned.

## Before you create a GitHub release

1. **Run the publish path against a dry run first.** Pack one package, then run `npm publish ./<file>.tgz --dry-run --access public`. Use a leading `./` on the path. Without it, npm reads the path as a GitHub shorthand and fails. The **Release artifacts** workflow now does this dry run for every npm package before it publishes. _(6.0.1; dry run added in PR #895)_
2. **Check every package's `repository` field.** Each npm package must name `git+https://github.com/pavancharak/parmana-core.git` and its own folder in `directory`. npm's provenance check refuses a publish without it. The architecture test `declares the repository and its folder` checks this. _(6.0.2)_
3. **Check that the registry check covers every npm package in the manifest.** The `NPM_PACKAGES` list in `check-registry-matches-release.py` must match the `npm` list in `.github/release/release-manifest.json`. A missing entry makes the check report a published file as `NOT ON REGISTRY`. The architecture test `the registry check queries every npm package in the manifest` checks this. _(6.0.3, fixed in PR #892)_
4. **Do not reuse a version whose tag or release is public.** Once a tag exists, a re-run of the workflow uses the code at that tag, so the same version cannot be fixed in place. Bump to the next patch version and publish that instead. The failed release stays on GitHub, with no files attached. _(6.0.1 and 6.0.2 both failed; 6.0.3 is the first published version.)_
5. **Confirm that the claims in the release notes are true.** Check the registries before you write "first published" or "is on npm". _(The 6.0.2 changelog entry said it was the first published version, when it was not.)_
6. **Write the release notes in the repository's format, and check the rendered preview.** Use headings and bullet lists. Line breaks in plain paragraphs collapse in the GitHub preview.
7. **State a registry as published only after its job is green.** Until the **Release artifacts** job for that registry has finished, the notes say "published by the release workflow" and nothing more. _(Found in review of the 6.0.4 notes; the PyPI job had not yet run when they were drafted.)_
8. **Keep the release title in the runbook's format.** The runbook says `Parmana X.Y.Z`. The 6.0.4 release ended up titled `sdk-v6.0.4`, not `Parmana 6.0.4`. Set the title to the runbook format when you create the release. Check it on the release page before you publish. _(6.0.4)_

## Before you publish to npm or PyPI

9. **Publish only the files the release workflow built and checked.** Do not publish from a local build. A local build of the envelope verifier differed from CI because its build cache was packed into the tarball. The workflow now refuses a package that contains a build cache. _(6.0.0 plan, 6.0.1 fix)_
10. **Do not publish outside the runbook.** Before 6.0.0, publish commands were written without reading the runbook, and they contradicted it. Read the section for the step, then run it.
11. **Confirm each download before you verify it.** Run `gh release download` and wait for it to finish. Then check that `multiple.intoto.jsonl` is in the folder. A verifier run before the download finishes reports `open multiple.intoto.jsonl: The system cannot find the file specified`, which looks like a failure but is not. _(6.0.3)_
12. **Use the platform's own shell syntax.** On Windows PowerShell, `for f in ...; do ...; done` does not run. Use `foreach ($f in $files) { ... }`. Give Windows steps in PowerShell, and do not paste bash.
13. **Name the files, not a wildcard, for Twine.** `(Get-ChildItem parmana-6.0.3*).FullName` also matches the `.cdx.json` SBOM files, and twine reports them as errors. List the package files by name. _(6.0.3)_
14. **Use an API token, with `-u __token__`.** PyPI no longer accepts a username and password, and returns `403 Forbidden`. Without `-u __token__`, twine can send the token as the username, which exposes it in the log. _(6.0.3)_
15. **Revoke any token that has appeared in a log or in chat.** A verbose twine log printed the start of a token. Revoke it on pypi.org at once, and make a new one. Do not paste a new token anywhere except the password prompt. _(6.0.3)_

## Working in the repository

16. **Check the branch against `origin/main` before you open a PR.** A branch that was merged by squash still contains its earlier commits. A PR from it re-adds that history and conflicts with `main`. Run `git log --oneline origin/main..HEAD` and `git diff --stat origin/main...HEAD`, and check that the file list is only your change. _(PR #888 and #889)_
17. **Do not force-push a branch that has been merged.** If the branch's pull request is merged, start a new branch from `origin/main`, cherry-pick your commits, and push that branch. Do not overwrite the assigned branch without the owner's approval. _(The stop hook kept asking for a push that needed a force push.)_
18. **Run the architecture tests on Node 24.22.2.** Under Node 22, all 27 test files fail, because the crypto layer does not support ML-DSA keys. This is an environment failure, not a code failure. _(6.0.1 checks)_
19. **When you move a check's target, update the check.** The release-manifest test looked for the pack commands in `release.yml`. When they moved to `.github/actions/build-release/action.yml`, the test failed. Update the test in the same commit as the move. _(6.0.1)_
20. **Remove build caches from packages.** `dist/.tsbuildinfo` made the envelope verifier's tarball depend on the machine that built it. The cache now lives outside `dist/`, and the build refuses a tarball that contains one. _(6.0.1)_
21. **Merge the version bump before you create the release.** The release tag must name a commit whose `release-manifest.json` has the same version. The **build** job refuses any other tag. Check `main` for the new version before you publish the release. _(6.0.4: PR #897 was merged first, and `main` showed 6.0.4 before the release was created.)_
22. **Create the release from the GitHub web interface.** A session that has no write access to releases cannot create one. The call returned `HTTP 403: Creating, editing, or deleting releases is not permitted for this session type`. Do not try another route to create it. Ask the owner, or create it yourself in the browser. _(6.0.4)_
23. **Keep every section of a runbook in step when a step is automated.** When npm moved to the workflow, the runbook kept a manual `npm publish` in its fallback section and in a section about the command-line tool chain, for version 2.0.0. Those sections were rewritten in this release, and the old tool-chain section was removed. When you automate a step, search the runbooks and per-package notes for every mention of the old step. _(6.0.1 to 6.0.4 docs)_
24. **Wait for npm to show every package before you judge the job.** In 6.0.4 the `publish-npm` step waited more than 12 minutes on `@parmana/envelope-verifier` after the other five packages had published. The package then appeared, and the job went on. Read the step log before you decide it failed, and check `npm view` for each package before any re-run. _(6.0.4)_

## Open follow-ups

- Done: the dry-run publish is in the release workflow (item 1, PR #895).
- Done: an architecture test checks the registry list against the manifest (item 3, PR #895).
- Done: an architecture test checks each npm package's `repository` field (item 2, PR #895).
- Done: PyPI publishing is automated through the `publish-pypi` job, pinned to v1.14.3, with trusted publishing. Its first run was the 6.0.4 release (PR #896, PR #897).
- Done: the `publish-npm` wait loop allows 30 minutes per package, up from 10 (item 24, branch `claude/release-wait-loop`). It still checks the registry before each wait.
- Open: an architecture test that the runbook lists every package in the release manifest. Item 23 shows that the runbook drifted without anything failing.
