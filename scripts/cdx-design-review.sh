#!/usr/bin/env bash
# COMMENT-only Design review via GitHub Actions
set -euo pipefail
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
pr="${1:-}"
[[ "$pr" =~ ^[1-9][0-9]*$ ]] || { echo 'Usage: cdx-design-review.sh <PR> [--ref main] [--review-id ID] [BODY]' >&2; exit 64; }
shift
operation=review
review_id=''
workflow_ref=main
while (( $# > 0 )); do
  case "$1" in
    --ref|--review-id)
      (( $# >= 2 )) && [[ -n "$2" ]] || exit 64
      if [[ "$1" == '--ref' ]]; then
        workflow_ref="$2"
      else
        review_id="$2"
        [[ "$review_id" =~ ^[1-9][0-9]*$ ]] || exit 64
        operation=update-review
      fi
      shift 2
      ;;
    --) shift; break ;;
    --*) exit 64 ;;
    *) break ;;
  esac
done
# Local defense in depth: refuse before any upload or dispatch.
if [[ "$workflow_ref" != main ]]; then
  echo 'Privileged publication requires the main workflow ref.' >&2
  exit 64
fi
if ! git check-ref-format --branch "$workflow_ref" >/dev/null 2>&1; then
  echo 'Invalid branch ref.' >&2
  exit 64
fi
(( $# <= 1 )) || exit 64
if (( $# == 1 )); then
  body="$1"
else
  body="$(python3 "$script_dir/security/read-publication-text.py")"
  body="${body%.}"
fi
[[ -n "${body//[[:space:]]/}" ]] || exit 64
command -v gh >/dev/null || exit 69
if ! gh auth status >/dev/null 2>&1; then
  echo "GitHub CLI authentication check failed. Verify GitHub connectivity and existing authentication." >&2
  exit 69
fi
workflow_args=(
  workflow run cdx-design.yml --ref "$workflow_ref"
  -f "operation=$operation"
  -f "pull_request_number=$pr"
  -f "review_id=$review_id"
  -f "review_body=$body"
)
# Check the exact outbound fields before any workflow dispatch.
printf '%s\0' "${workflow_args[@]}" |
  python3 "$script_dir/security/dispatch-metadata.py"
