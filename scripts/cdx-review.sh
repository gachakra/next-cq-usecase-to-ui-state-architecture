#!/usr/bin/env bash

set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  bash scripts/cdx-review.sh <pull-request-number> "<review body>"
  printf '%s\n' "<review body>" | bash scripts/cdx-review.sh <pull-request-number>

  bash scripts/cdx-review.sh <pull-request-number> --review-id <review-id> "<review body>"
  printf '%s\n' "<review body>" | bash scripts/cdx-review.sh <pull-request-number> --review-id <review-id>

Without --review-id, creates a COMMENT review.
With --review-id, updates an existing review owned by gachakra-cdx-review[bot].

Dispatches .github/workflows/cdx-review.yml on main.
The workflow, not this script, owns the GitHub App credential boundary.
EOF
}

pull_request_number="${1:-}"

if [[ -z "${pull_request_number}" || ! "${pull_request_number}" =~ ^[1-9][0-9]*$ ]]; then
  usage >&2
  exit 64
fi

shift

review_operation='create'
review_id=''

if [[ "${1:-}" == '--review-id' ]]; then
  review_operation='update'
  review_id="${2:-}"

  if [[ -z "${review_id}" || ! "${review_id}" =~ ^[1-9][0-9]*$ ]]; then
    echo "Review ID must be a positive integer." >&2
    exit 64
  fi

  shift 2
fi

if (( $# > 0 )); then
  review_body="$*"
elif [[ ! -t 0 ]]; then
  review_body="$(cat)"
else
  usage >&2
  exit 64
fi

if [[ -z "${review_body//[[:space:]]/}" ]]; then
  echo "Review body must not be empty." >&2
  exit 64
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "GitHub CLI (gh) is required." >&2
  exit 127
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "GitHub CLI is not authenticated." >&2
  exit 77
fi

workflow_args=(
  workflow run cdx-review.yml
  --ref main
  -f "review_operation=${review_operation}"
  -f "pull_request_number=${pull_request_number}"
  -f "review_body=${review_body}"
)

if [[ "${review_operation}" == 'update' ]]; then
  workflow_args+=(-f "review_id=${review_id}")
fi

gh "${workflow_args[@]}"

if [[ "${review_operation}" == 'update' ]]; then
  echo "Dispatched CDX Review update for PR #${pull_request_number}, review #${review_id}."
else
  echo "Dispatched CDX Review create for PR #${pull_request_number}."
fi
