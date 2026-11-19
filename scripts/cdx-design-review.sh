#!/usr/bin/env bash
# COMMENT-only Design review via GitHub Actions
set -euo pipefail
pr="${1:-}"
[[ "$pr" =~ ^[1-9][0-9]*$ ]] || { echo 'Usage: cdx-design-review.sh <PR> [--ref BRANCH] [--review-id ID] [BODY]' >&2; exit 64; }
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
git check-ref-format --branch "$workflow_ref" >/dev/null 2>&1 || exit 64
(( $# <= 1 )) || exit 64
if (( $# == 1 )); then body="$1"; else IFS= read -r -d '' body || true; fi
[[ -n "${body//[[:space:]]/}" ]] || exit 64
command -v gh >/dev/null || exit 69
gh auth status >/dev/null 2>&1 || exit 69
gh workflow run cdx-design.yml --ref "$workflow_ref" -f "operation=$operation" -f "pull_request_number=$pr" -f "review_id=$review_id" -f "review_body=$body"
