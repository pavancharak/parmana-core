#!/usr/bin/env bash
# Checks that the release files in release-dist/ have the SHA-256 values the
# build job recorded. The argument is the build job's `hashes` output (base64).
# Exits non-zero, and prints the differences, if any file is missing, extra or
# different. Only the packages are compared; SBOMs are not part of the record.
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "usage: check_hashes.sh <base64 hashes from the build job>" >&2
  exit 2
fi

expected="$(mktemp)"
actual="$(mktemp)"
trap 'rm -f "$expected" "$actual"' EXIT

printf '%s' "$1" | base64 -d | sort > "$expected"
(cd release-dist && sha256sum -- *.whl *.tar.gz *.tgz) | sort > "$actual"

if ! diff "$expected" "$actual"; then
  echo "The release files differ from the build job's record; not publishing." >&2
  exit 1
fi
echo "All $(wc -l < "$actual") release files match the build job's record."
