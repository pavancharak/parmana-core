#!/usr/bin/env bash
#
# Preflight for the production migration workflow. It runs before any production step,
# so a setup mistake stops the run before a reviewer is asked to approve it, and with a
# message that names the problem instead of an error from the CLI.
#
#   scripts/check-production-config.sh plan    (before the dry run and backup)
#   scripts/check-production-config.sh apply   (before db push)
#
# It checks that the environment secrets are set, and that the project reference in
# supabase/production-target.json is a Supabase project reference. It prints the names of
# any missing secret, never a value. When run in GitHub Actions, it writes the project
# reference to GITHUB_ENV so later steps can use $SUPABASE_PROJECT_ID.

set -euo pipefail

mode="${1:-}"
case "$mode" in
  plan) required=(SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_DB_URL) ;;
  apply) required=(SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD) ;;
  *)
    echo "usage: $0 plan|apply [target-file]" >&2
    exit 2
    ;;
esac

target="${2:-supabase/production-target.json}"

missing=()
for name in "${required[@]}"; do
  if [ -z "${!name:-}" ]; then
    missing+=("$name")
  fi
done
if [ "${#missing[@]}" -gt 0 ]; then
  echo "::error::Missing environment secrets for the $mode job: ${missing[*]}. Add them under Settings > Environments > production."
  exit 1
fi

if [ ! -f "$target" ]; then
  echo "::error::$target is missing. It names the production project. See PRG-D7 and the migration workflow."
  exit 1
fi

ref="$(jq -r '.projectRef // empty' "$target")"
if [[ ! "$ref" =~ ^[a-z]{20}$ ]]; then
  echo "::error::projectRef in $target is not a Supabase project reference (20 lowercase letters)."
  exit 1
fi

echo "Production preflight ($mode) passed. Target project: $ref"
if [ -n "${GITHUB_ENV:-}" ]; then
  echo "SUPABASE_PROJECT_ID=$ref" >> "$GITHUB_ENV"
fi
