# Releasing the Python SDK

Run these from the repository root. The package version is `version` in `python/pyproject.toml`, and `parmana.__version__` reads it from the installed package metadata, so there is one place to change.

## 1. Prepare

1. Bump `version` in `python/pyproject.toml`, and the `SDK v...` line in `python/examples/quickstart/README.md`.
2. Add a `## [X.Y.Z]` entry to `CHANGELOG.md` (the SDK changelog) describing what changed. The order of the whole release is in operator runbook RELEASE-ALL-PACKAGES (private repository).
3. Make sure CI is green on the `Python SDK` workflow (ruff, black, mypy, pytest on 3.11, 3.12 and 3.13).

## 2. Build and check

Build the way the release workflow does, so the output is the same bytes. The build tools are the
hash-pinned ones in `.github/release/build-requirements.txt`, and the timestamp is the commit's:

```bash
python -m venv /tmp/parmana-build
/tmp/parmana-build/bin/pip install --require-hashes -r .github/release/build-requirements.txt
export PATH=/tmp/parmana-build/bin:$PATH
export SOURCE_DATE_EPOCH="$(git log -1 --format=%ct -- .github/release/release-manifest.json)"
mkdir -p /tmp/parmana-dist
python -m build --no-isolation --outdir /tmp/parmana-dist python
for sdist in /tmp/parmana-dist/*.tar.gz; do python .github/release/normalize_sdist.py "$sdist"; done
python -m twine check /tmp/parmana-dist/*
```

Install `twine` separately for the check step if it is not already installed. Both the wheel and the
source distribution must report `PASSED`. The release workflow runs the same build twice and fails if
the bytes differ, so a local build of the same commit should match the files on the release page.

## 3. Test the built artifact in a clean environment

```bash
python -m venv /tmp/parmana-venv
/tmp/parmana-venv/bin/pip install /tmp/parmana-dist/parmana-<version>-py3-none-any.whl
/tmp/parmana-venv/bin/python -c "import parmana; print(parmana.__version__)"
/tmp/parmana-venv/bin/pip install "/tmp/parmana-dist/parmana-<version>-py3-none-any.whl[verify]"
/tmp/parmana-venv/bin/python -c "from parmana.crypto import verify_execution_trust_record_offline"
```

A plain install must import `parmana`, and `parmana.crypto` must only work after the `verify` extra installs `cryptography`.

## 4. Publish a GitHub release

Merge the version bump to `main` first, then publish a GitHub release on a new tag `sdk-v<version>`
targeting `main`, as in `typescript/RELEASING.md` step 4 (one release covers all four SDKs).
`.github/workflows/release.yml` attaches the wheel and source distribution for `parmana` and
`parmana-connector-sdk`, an SBOM for each wheel, and signed SLSA provenance. Wait for the run to be
green and the release to show the files listed in `RELEASE-ALL-PACKAGES.md` section 4.

## 5. PyPI is published by the release workflow

The `publish-pypi` job publishes `parmana` and `parmana-connector-sdk` from the same build the
provenance covers, after it checks their SHA-256 values. It uses trusted publishing in the `release`
environment, so no PyPI token is stored. Confirm each version on PyPI once the job is green.

Fallback only, with the owner's agreement: download the four Python files from the release, check
them against the provenance, then upload them by name with the API token at the password prompt:

```powershell
python -m twine upload -u __token__ parmana-<version>-py3-none-any.whl parmana-<version>.tar.gz
```

`-u __token__` is required; without it PyPI returns `403 Forbidden`. Never commit the token or paste
it anywhere except the prompt. The `parmana_connector_sdk-<version>*` files are uploaded the same way.

## 6. After publishing

1. Confirm the new version at `https://pypi.org/project/parmana/<version>/` and that `pip install "parmana==<version>"` works in a clean environment.
2. Check that the SHA-256 PyPI shows for each file equals `sha256sum` of the release's file.
3. Update the published version statements in `docs/site/sdks/python.mdx`.
