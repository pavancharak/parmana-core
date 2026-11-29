#!/usr/bin/env bash
#
# Compares the migration files in supabase/migrations/ with the migration history that a
# database has recorded (supabase_migrations.schema_migrations, which the Supabase CLI
# writes). Exits non-zero when they differ:
#
#   pending  a local migration the database has not recorded (not applied yet)
#   unknown  a recorded migration with no local file (the repo is behind the database)
#
# Usage:
#   DATABASE_URL='postgres://...' scripts/check-migration-drift.sh [migrations-dir]
#
# Use a read-only role here. It needs SELECT on supabase_migrations.schema_migrations
# and nothing else. The script never writes to the database and never prints the URL.

set -euo pipefail

dir="${1:-supabase/migrations}"
: "${DATABASE_URL:?set DATABASE_URL to a read-only connection string for the database}"

if [ ! -d "$dir" ]; then
  echo "migrations directory not found: $dir" >&2
  exit 2
fi

# Local versions: the 14-digit timestamp at the start of each file name. A file without
# one is a mistake the CLI would reject, so fail rather than skip it.
local_versions="$(
  for f in "$dir"/*.sql; do
    [ -e "$f" ] || continue
    base="$(basename "$f")"
    if [[ ! "$base" =~ ^([0-9]{14})_ ]]; then
      echo "migration file name has no 14-digit version prefix: $base" >&2
      exit 2
    fi
    echo "${BASH_REMATCH[1]}"
  done | sort -u
)"

# Recorded versions in the database. -X ignores any psqlrc on the runner.
remote_versions="$(
  psql "$DATABASE_URL" -X -At -v ON_ERROR_STOP=1 \
    -c "SELECT version FROM supabase_migrations.schema_migrations ORDER BY version" \
    | sort -u
)"

pending="$(comm -23 <(printf '%s\n' "$local_versions" | grep -v '^$' || true) \
                    <(printf '%s\n' "$remote_versions" | grep -v '^$' || true))"
unknown="$(comm -13 <(printf '%s\n' "$local_versions" | grep -v '^$' || true) \
                    <(printf '%s\n' "$remote_versions" | grep -v '^$' || true))"

count() { if [ -z "$1" ]; then echo 0; else printf '%s\n' "$1" | wc -l | tr -d ' '; fi; }

echo "local migrations:    $(count "$local_versions")"
echo "recorded migrations: $(count "$remote_versions")"
echo "pending:             $(count "$pending")"
echo "unknown:             $(count "$unknown")"

status=0
if [ -n "$pending" ]; then
  echo "::error::Not applied to the database yet:"
  printf '  %s\n' $pending
  status=1
fi
if [ -n "$unknown" ]; then
  echo "::error::Recorded in the database but missing from $dir:"
  printf '  %s\n' $unknown
  status=1
fi
if [ "$status" -eq 0 ]; then
  echo "No drift: the database has every migration in $dir."
fi
exit "$status"
