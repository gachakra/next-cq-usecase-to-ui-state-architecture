#!/usr/bin/env bash

set -euo pipefail
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"

usage() {
  cat <<'USAGE'
Usage:
  bash scripts/cdx-design-pr.sh create --title "<TITLE>" [--body-file <FILE>] [--draft] [--base <BRANCH>] [options]
  bash scripts/cdx-design-pr.sh update-title <PR_NUMBER> --title "<TITLE>" [options]
  bash scripts/cdx-design-pr.sh update-body <PR_NUMBER> --body-file <FILE> [options]
  bash scripts/cdx-design-pr.sh <ready-for-review|convert-to-draft|update-branch|close|reopen> <PR_NUMBER> [options]

Options:
  --ref main                 Trusted workflow ref; only main is accepted.
  --expected-head-ref <BRANCH>   Task branch; defaults to the current branch.
  --expected-head-sha <SHA>      Task commit; defaults to HEAD.

update-body accepts stdin when --body-file is omitted. For update-branch,
update the remote PR before merging main locally. The operation does not push
local merge commits; after successful remote update, fetch and safely synchronize
the local branch while preserving uncommitted changes. Only named operations
are dispatched; credentials and GitHub API execution stay in Actions.
USAGE
}

operation="${1:-}"
case "$operation" in
  create|update-title|update-body|ready-for-review|convert-to-draft|update-branch|close|reopen) ;;
  *) usage >&2; exit 64 ;;
esac
shift

pull_request_number=''
if [[ "$operation" != 'create' ]]; then
  pull_request_number="${1:-}"
  if [[ ! "$pull_request_number" =~ ^[1-9][0-9]*$ ]]; then
    echo 'An explicit positive PR number is required.' >&2
    exit 64
  fi
  shift
fi

workflow_ref='main'
expected_head_ref=''
expected_head_sha=''
title=''
body_file=''
base_branch='main'
base_provided='false'
draft='false'

while (( $# > 0 )); do
  case "$1" in
    --ref|--expected-head-ref|--expected-head-sha|--title|--body-file|--base)
      if (( $# < 2 )) || [[ -z "$2" ]]; then
        echo "$1 requires a value." >&2
        exit 64
      fi
      case "$1" in
        --ref) workflow_ref="$2" ;;
        --expected-head-ref) expected_head_ref="$2" ;;
        --expected-head-sha) expected_head_sha="$2" ;;
        --title) title="$2" ;;
        --body-file) body_file="$2" ;;
        --base) base_branch="$2"; base_provided='true' ;;
      esac
      shift 2
      ;;
    --draft) draft='true'; shift ;;
    *) echo "Unsupported argument." >&2; usage >&2; exit 64 ;;
  esac
done

if [[ "$operation" == 'create' || "$operation" == 'update-title' ]]; then
  if [[ -z "${title//[[:space:]]/}" ]]; then
    echo "$operation requires a non-empty --title." >&2
    exit 64
  fi
elif [[ -n "$title" ]]; then
  echo '--title is only accepted for create or update-title.' >&2
  exit 64
fi

if [[ "$operation" != 'create' && ( "$base_provided" == 'true' || "$draft" != 'false' ) ]]; then
  echo '--base and --draft are only accepted for create.' >&2
  exit 64
fi

body=''
if [[ "$operation" == 'create' || "$operation" == 'update-body' ]]; then
  if [[ -n "$body_file" ]]; then
    if [[ ! -f "$body_file" || ! -r "$body_file" ]]; then
      echo '--body-file must identify a readable file.' >&2
      exit 64
    fi
    body="$(python3 "$script_dir/security/read-publication-text.py" "$body_file")"
    body="${body%.}"
  elif [[ "$operation" == 'update-body' && ! -t 0 ]]; then
    body="$(python3 "$script_dir/security/read-publication-text.py")"
    body="${body%.}"
  elif [[ "$operation" == 'update-body' ]]; then
    echo 'update-body requires --body-file or stdin.' >&2
    exit 64
  fi
elif [[ -n "$body_file" ]]; then
  echo '--body-file is only accepted for create or update-body.' >&2
  exit 64
fi

# task association を helper で具体化する。別 PR を扱う場合も、その task の ref / SHA を明示する。
expected_head_ref="${expected_head_ref:-$(git symbolic-ref --quiet --short HEAD)}"
expected_head_sha="${expected_head_sha:-$(git rev-parse HEAD)}"
# Local defense in depth: refuse before any upload or dispatch.
if [[ "$workflow_ref" != main ]]; then
  echo 'Privileged publication requires the main workflow ref.' >&2
  exit 64
fi
if ! git check-ref-format --branch "$workflow_ref" >/dev/null 2>&1; then
  echo 'Invalid branch ref.' >&2
  exit 64
fi
if ! git check-ref-format --branch "$expected_head_ref" >/dev/null 2>&1; then
  echo 'Invalid branch ref.' >&2
  exit 64
fi
if ! git check-ref-format --branch "$base_branch" >/dev/null 2>&1; then
  echo 'Invalid branch ref.' >&2
  exit 64
fi
if [[ ! "$expected_head_sha" =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo 'expected head SHA must be a full commit SHA.' >&2
  exit 64
fi

if ! command -v gh >/dev/null 2>&1; then
  echo 'GitHub CLI (gh) is required.' >&2
  exit 127
fi
if ! gh auth status >/dev/null 2>&1; then
  echo 'GitHub CLI authentication check failed. Verify GitHub connectivity and existing authentication.' >&2
  exit 77
fi

workflow_args=(
  workflow run cdx-design.yml --ref "$workflow_ref"
  -f "operation=$operation"
  -f "expected_head_ref=$expected_head_ref"
  -f "expected_head_sha=$expected_head_sha"
)
if [[ "$operation" == 'create' ]]; then
  workflow_args+=(-f "base_branch=$base_branch" -f "pull_request_draft=$draft")
else
  workflow_args+=(-f "pull_request_number=$pull_request_number")
fi
if [[ "$operation" == 'create' || "$operation" == 'update-title' ]]; then
  workflow_args+=(-f "pull_request_title=$title")
fi
if [[ "$operation" == 'create' || "$operation" == 'update-body' ]]; then
  workflow_args+=(-f "pull_request_body=$body")
fi

# Check the exact outbound fields before any workflow dispatch.
printf '%s\0' "${workflow_args[@]}" |
  python3 "$script_dir/security/dispatch-metadata.py"
echo "Dispatched CDX Design $operation."
