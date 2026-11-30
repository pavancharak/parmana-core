#!/usr/bin/env bash
#
# Checks the decision register (config/decision-register.json) against the files a change touches.
#
#   git diff --name-only origin/main...HEAD | scripts/check-decision-register.sh [register-file] [today]
#
# Fails (exit 1) when:
#   - a decision has a status outside the allowed list, or an id appears twice;
#   - a changed file matches a decision's gatesPaths and that decision is not accepted or applied.
# Warns (exit 0) when an undecided decision is past its reviewBy date. The warning says the
# default applies only if the register is updated to say so; the check does not apply defaults.
#
# Reads the changed file list from stdin, one path per line.

set -euo pipefail

register="${1:-config/decision-register.json}"
today="${2:-$(date -u +%Y-%m-%d)}"

if ! command -v jq >/dev/null 2>&1; then
  echo "::error::jq is required." >&2
  exit 2
fi
if [ ! -f "$register" ]; then
  echo "::error::$register is missing." >&2
  exit 2
fi

allowed='["proposed","open","accepted","applied","recorded"]'
errors=0

bad_status=$(jq -r --argjson ok "$allowed" '.decisions[] | select((.status as $s | $ok | index($s)) == null) | .id' "$register")
if [ -n "$bad_status" ]; then
  while read -r id; do echo "::error::$id has a status that is not allowed."; done <<< "$bad_status"
  errors=$((errors + 1))
fi

dupes=$(jq -r '.decisions | group_by(.id) | map(select(length > 1)) | .[][0].id' "$register")
if [ -n "$dupes" ]; then
  while read -r id; do echo "::error::Decision id $id appears more than once."; done <<< "$dupes"
  errors=$((errors + 1))
fi

changed=()
while IFS= read -r line; do
  [ -n "$line" ] && changed+=("$line")
done

# Decisions that gate a changed path, and are not yet accepted.
blocked=""
while IFS=$'\t' read -r id status patterns; do
  IFS=',' read -r -a pats <<< "$patterns"
  for pat in "${pats[@]}"; do
    for file in "${changed[@]+"${changed[@]}"}"; do
      # shellcheck disable=SC2254
      case "$file" in
        $pat)
          if [ "$status" != "accepted" ] && [ "$status" != "applied" ]; then
            blocked+="$id ($status) gates $file via $pat"$'\n'
          fi
          ;;
      esac
    done
  done
done < <(jq -r '.decisions[] | select((.gatesPaths | length) > 0) | [.id, .status, (.gatesPaths | join(","))] | @tsv' "$register")

if [ -n "$blocked" ]; then
  printf '%s' "$blocked" | while IFS= read -r line; do [ -n "$line" ] && echo "::error::Blocked by an undecided decision: $line"; done
  errors=$((errors + 1))
fi

# Overdue undecided decisions: a warning only.
overdue=$(jq -r --arg today "$today" '.decisions[] | select((.status=="open" or .status=="proposed") and .reviewBy != null and .reviewBy < $today) | "\(.id) (review by \(.reviewBy))"' "$register")
if [ -n "$overdue" ]; then
  while read -r line; do echo "::warning::Overdue: $line. Its default applies only once the register says so."; done <<< "$overdue"
fi

if [ "$errors" -gt 0 ]; then
  echo "Decision register check failed: $errors problem(s)."
  exit 1
fi
echo "Decision register check passed. Changed files checked: ${#changed[@]}."
