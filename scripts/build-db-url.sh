#!/usr/bin/env bash
#
# Builds the read-only connection string from its parts, so nobody assembles it by hand.
#
#   DB_PASSWORD=... scripts/build-db-url.sh [target-file]
#
# The role, project reference and pooler host come from the target file, which is not secret.
# The password comes from DB_PASSWORD, and is URL-encoded, so characters such as @ : / ? # % in
# it cannot change where the connection goes.
#
# In GitHub Actions (GITHUB_ENV set) it writes DATABASE_URL to the environment for later steps,
# and masks the value. Elsewhere it prints the string, for local use only.
#
# Fails, without showing the password, when DB_PASSWORD is empty, shorter than 16 characters,
# or contains whitespace.

set -euo pipefail

target="${1:-supabase/production-target.json}"

if [ -z "${DB_PASSWORD:-}" ]; then
  echo "::error::DB_PASSWORD is not set. It must hold the reader password."
  exit 1
fi
if [[ "$DB_PASSWORD" =~ [[:space:]] ]] || [ "${#DB_PASSWORD}" -lt 16 ]; then
  echo "::error::The reader password must be at least 16 characters and contain no spaces or line breaks."
  exit 1
fi
if [ ! -f "$target" ]; then
  echo "::error::$target is missing."
  exit 1
fi

role="$(jq -r '.readerRole // empty' "$target")"
ref="$(jq -r '.projectRef // empty' "$target")"
host="$(jq -r '.poolerHost // empty' "$target")"
if [ -z "$role" ] || [ -z "$ref" ] || [ -z "$host" ]; then
  echo "::error::$target needs readerRole, projectRef and poolerHost."
  exit 1
fi

encoded="$(python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$DB_PASSWORD")"
url="postgresql://${role}.${ref}:${encoded}@${host}:5432/postgres"

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "::add-mask::$url"
  echo "DATABASE_URL=$url" >> "$GITHUB_ENV"
  echo "Built the read-only connection string for $role (value not shown)."
else
  echo "$url"
fi
