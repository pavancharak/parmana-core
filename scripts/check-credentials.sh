#!/usr/bin/env bash
#
# Checks the credentials that the repository relies on.
#
#   scripts/check-credentials.sh expiry [register] [today]
#       Reads config/credential-expiry.json (names and dates only). Warns when a credential
#       expires within 30 days. Fails once it has expired.
#
#   scripts/check-credentials.sh password NAME
#       Fails if the named variable is empty, has whitespace, or is shorter than 16 characters.
#       It never prints the value.
#
#   scripts/check-credentials.sh secrets NAME [NAME ...]
#       Fails if any named environment variable is empty. Run it in a job that maps each
#       secret into the environment. It prints the names of missing secrets, never a value.
#
# Expiry dates are kept by hand, so the check is only as current as the file. Update the file
# when a credential is rotated.

set -euo pipefail

mode="${1:-}"
case "$mode" in
  expiry)
    register="${2:-config/credential-expiry.json}"
    today="${3:-$(date -u +%Y-%m-%d)}"
    if ! command -v jq >/dev/null 2>&1; then echo "::error::jq is required." >&2; exit 2; fi
    if [ ! -f "$register" ]; then echo "::error::$register is missing." >&2; exit 1; fi
    failed=0
    while IFS=$'\t' read -r name expires where; do
      if [[ ! "$expires" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
        echo "::error::$name has no valid expiresOn date in $register."
        failed=1
        continue
      fi
      days=$(( ( $(date -u -d "$expires" +%s) - $(date -u -d "$today" +%s) ) / 86400 ))
      if [ "$days" -lt 0 ]; then
        echo "::error::$name expired on $expires ($where). Rotate it, then update $register."
        failed=1
      elif [ "$days" -le 30 ]; then
        echo "::warning::$name expires on $expires, in $days days ($where). Rotate it before then."
      else
        echo "$name expires on $expires, in $days days."
      fi
    done < <(jq -r '.credentials[] | [.name, .expiresOn, .where] | @tsv' "$register")
    exit "$failed"
    ;;
  secrets)
    shift
    if [ "$#" -eq 0 ]; then echo "usage: $0 secrets NAME [NAME ...]" >&2; exit 2; fi
    missing=()
    for name in "$@"; do
      if [ -z "${!name:-}" ]; then missing+=("$name"); fi
    done
    if [ "${#missing[@]}" -gt 0 ]; then
      echo "::error::Missing or empty secrets: ${missing[*]}. Add them, then run this check again."
      exit 1
    fi
    echo "All ${#} required secrets are set."
    ;;
  password)
    shift
    name="${1:-}"
    if [ -z "$name" ]; then echo "usage: $0 password NAME" >&2; exit 2; fi
    value="${!name:-}"
    if [ -z "$value" ]; then
      echo "::error::$name is not set."
      exit 1
    fi
    if [[ "$value" =~ [[:space:]] ]] || [ "${#value}" -lt 16 ]; then
      echo "::error::$name must be at least 16 characters and contain no spaces or line breaks. Its value is not shown."
      exit 1
    fi
    echo "$name has a valid format. Its value is not shown."
    ;;
  *)
    echo "usage: $0 expiry [register] [today] | secrets NAME [NAME ...] | password NAME" >&2
    exit 2
    ;;
esac
