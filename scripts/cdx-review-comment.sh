#!/usr/bin/env bash

set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  bash scripts/cdx-review-comment.sh <pull-request-number> [--ref <branch>] "<comment body>"
  bash scripts/cdx-review-comment.sh <pull-request-number> [--ref <branch>] --comment-id <comment-id> "<comment body>"
  bash scripts/cdx-review-comment.sh <pull-request-number> [--ref <branch>] --delete-comment-id <comment-id>
  printf '%s\n' "<comment body>" | bash scripts/cdx-review-comment.sh <pull-request-number> [--comment-id <comment-id>]

Without a comment ID option, posts a new pull request conversation comment as gachakra-cdx-review[bot].
With --comment-id, updates an existing conversation comment owned by gachakra-cdx-review[bot].
With --delete-comment-id, deletes an existing conversation comment owned by gachakra-cdx-review[bot].
The workflow ref defaults to main. Use --ref for an unmerged workflow change.
EOF
}

pull_request_number="${1:-}"

if [[ ! "$pull_request_number" =~ ^[1-9][0-9]*$ ]]; then
  usage >&2
  exit 64
fi

shift

workflow_ref='main'
comment_id=''
operation='create'

while (( $# > 0 )); do
  case "$1" in
    --ref)
      workflow_ref="${2:-}"
      if [[ -z "$workflow_ref" ]]; then
        echo "--ref requires a branch name." >&2
        exit 64
      fi
      shift 2
      ;;
    --comment-id)
      if [[ -n "$comment_id" || "$operation" == 'delete' ]]; then
        echo "Only one comment mutation option may be specified." >&2
        exit 64
      fi
      comment_id="${2:-}"
      if [[ ! "$comment_id" =~ ^[1-9][0-9]*$ ]]; then
        echo "--comment-id requires a positive integer." >&2
        exit 64
      fi
      operation='update'
      shift 2
      ;;
    --delete-comment-id)
      if [[ -n "$comment_id" || "$operation" == 'update' ]]; then
        echo "Only one comment mutation option may be specified." >&2
        exit 64
      fi
      comment_id="${2:-}"
      if [[ ! "$comment_id" =~ ^[1-9][0-9]*$ ]]; then
        echo "--delete-comment-id requires a positive integer." >&2
        exit 64
      fi
      operation='delete'
      shift 2
      ;;
    *)
      break
      ;;
  esac
done

git check-ref-format --branch "$workflow_ref" >/dev/null

comment_body=''

if [[ "$operation" == 'delete' ]]; then
  if (( $# != 0 )); then
    usage >&2
    exit 64
  fi
elif (( $# > 0 )); then
  comment_body="$*"
elif [[ ! -t 0 ]]; then
  comment_body="$(cat)"
else
  usage >&2
  exit 64
fi

if [[ "$operation" != 'delete' && -z "${comment_body//[[:space:]]/}" ]]; then
  echo "Comment body must not be empty." >&2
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
  --ref "$workflow_ref"
  -f 'surface=comment'
  -f "pull_request_number=$pull_request_number"
  -f "comment_operation=$operation"
)

if [[ "$operation" == 'create' || "$operation" == 'update' ]]; then
  workflow_args+=(-f "comment_body=$comment_body")
fi

if [[ -n "$comment_id" ]]; then
  workflow_args+=(-f "comment_id=$comment_id")
fi

gh "${workflow_args[@]}"

case "$operation" in
  create)
    echo "Dispatched CDX Review comment for PR #$pull_request_number."
    ;;
  update)
    echo "Dispatched CDX Review comment update for PR #$pull_request_number, comment #$comment_id."
    ;;
  delete)
    echo "Dispatched CDX Review comment deletion for PR #$pull_request_number, comment #$comment_id."
    ;;
esac
