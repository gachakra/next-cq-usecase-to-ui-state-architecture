#!/usr/bin/env bash

set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  bash scripts/cdx-develop.sh <branch-name> "<commit message>" [options]

Options:
  --base <branch>
      Pull request base branch. Default: main.

  --ref <branch>
      Workflow revision. Default: main.

  --merge-main-sha <sha>
      Publish a resolved, in-progress merge of this exact latest main commit.
      Requires --base main and an existing target branch.

  --co-author
      Add configured human co-author for substantive collaboration.

  --pr-title <title>
      Create a pull request after pushing, using this title.

  --pr-body <body>
      Pull request body. Valid only with --pr-title.

Examples:
  bash scripts/cdx-develop.sh \
    feature/travel-plan-edit \
    "feat: add travel plan edit flow"

  bash scripts/cdx-develop.sh \
    feature/travel-plan-edit \
    "feat: add travel plan edit flow" \
    --pr-title "feat: add travel plan edit flow" \
    --pr-body "Implements the first travel plan edit vertical slice."

The helper snapshots all current tracked, staged, unstaged, deleted, and
untracked changes into a temporary Git index. It does not modify the real
staging area.

For large patches, the helper uploads only the compressed patch as an
unreferenced Git blob with the authenticated gh user's Contents:write
permission. This does not commit or push code; the develop Bot still owns
all final Git publication. A stale unreferenced blob may remain on GitHub.

The generated patch is dispatched to .github/workflows/cdx-develop.yml on --ref.
The workflow, not this script, owns the GitHub App credential boundary.
Commits and optional pull requests are created as gachakra-cdx-develop[bot].
EOF
}

branch_name="${1:-}"
commit_message="${2:-}"

if [[ -z "$branch_name" || -z "$commit_message" ]]; then
  usage >&2
  exit 64
fi

shift 2

base_branch='main'
workflow_ref='main'
merge_main_sha=''
include_co_author=false
pull_request_title=''
pull_request_body=''

while (( $# > 0 )); do
  case "$1" in
    --co-author)
      include_co_author=true
      shift
      ;;
    --ref|--merge-main-sha)
      option="$1"
      value="${2:-}"
      if [[ -z "$value" ]]; then
        echo "$option requires a value." >&2
        exit 64
      fi
      if [[ "$option" == '--ref' ]]; then
        workflow_ref="$value"
      else
        merge_main_sha="$(printf '%s' "$value" | tr 'A-F' 'a-f')"
      fi
      shift 2
      ;;
    --base)
      base_branch="${2:-}"
      if [[ -z "$base_branch" ]]; then
        echo "--base requires a branch name." >&2
        exit 64
      fi
      shift 2
      ;;
    --pr-title)
      pull_request_title="${2:-}"
      if [[ -z "${pull_request_title//[[:space:]]/}" ]]; then
        echo "--pr-title requires a non-empty title." >&2
        exit 64
      fi
      shift 2
      ;;
    --pr-body)
      pull_request_body="${2:-}"
      shift 2
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 64
      ;;
  esac
done

if [[ -n "$pull_request_body" && -z "$pull_request_title" ]]; then
  echo "--pr-body requires --pr-title." >&2
  exit 64
fi

if [[ "$branch_name" == 'main' || "$branch_name" == 'master' ]]; then
  echo "Direct development commits to $branch_name are not allowed." >&2
  exit 64
fi

git check-ref-format --branch "$branch_name" >/dev/null
git check-ref-format --branch "$base_branch" >/dev/null
git check-ref-format --branch "$workflow_ref" >/dev/null

if [[ -n "$merge_main_sha" && ( "$base_branch" != 'main' || ! "$merge_main_sha" =~ ^[0-9a-f]{40}$ ) ]]; then
  echo '--merge-main-sha requires --base main and a full commit SHA.' >&2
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

if ! command -v gzip >/dev/null 2>&1; then
  echo "gzip is required." >&2
  exit 127
fi

if ! command -v base64 >/dev/null 2>&1; then
  echo "base64 is required." >&2
  exit 127
fi

repository_root="$(git rev-parse --show-toplevel 2>/dev/null || true)"

if [[ -z "$repository_root" ]]; then
  echo "Run this helper inside a Git repository." >&2
  exit 69
fi

cd "$repository_root"

source_sha="$(git rev-parse HEAD)"
merge_head="$(git rev-parse -q --verify MERGE_HEAD 2>/dev/null || true)"
if [[ -n "$merge_main_sha" ]]; then
  # 通常の patch publication で merge ancestry を失わないよう、実際の merge 解決を要求する。
  if [[ "$merge_head" != "$merge_main_sha" || -n "$(git ls-files -u)" ]]; then
    echo '--merge-main-sha requires the matching, fully resolved in-progress merge.' >&2
    exit 65
  fi
elif [[ -n "$merge_head" ]]; then
  echo 'An in-progress merge requires --merge-main-sha; refusing to flatten its ancestry.' >&2
  exit 65
fi
temporary_index="$(mktemp)"
rm -f "$temporary_index"
temporary_patch_file="$(mktemp)"
temporary_blob_request=''
trap 'rm -f "$temporary_index" "$temporary_patch_file" ${temporary_blob_request:+"$temporary_blob_request"}' EXIT

GIT_INDEX_FILE="$temporary_index" git read-tree HEAD
GIT_INDEX_FILE="$temporary_index" git add -A

# Preserve the exact Git patch bytes. Command substitution strips trailing
# newlines and can silently corrupt a binary patch's mandatory end marker.
GIT_INDEX_FILE="$temporary_index" \
  git diff --cached --binary HEAD -- > "$temporary_patch_file"
if [[ ! -s "$temporary_patch_file" ]]; then
  echo "No local changes to dispatch." >&2
  exit 65
fi

patch_gzip_base64="$(
  gzip -9 < "$temporary_patch_file" | base64 | tr -d '\r\n'
)"

create_pull_request='false'
if [[ -n "$pull_request_title" ]]; then
  create_pull_request='true'
fi

workflow_args=(
  workflow run cdx-develop.yml
  --ref "$workflow_ref"
  -f "branch_name=${branch_name}"
  -f "base_branch=${base_branch}"
  -f "source_sha=${source_sha}"
  -f "commit_message=${commit_message}"
  -f "create_pull_request=${create_pull_request}"
)

if [[ "$include_co_author" == true ]]; then
  workflow_args+=(-f 'co_author=true')
fi

if [[ -n "$merge_main_sha" ]]; then
  workflow_args+=(
    -f "merge_main_sha=${merge_main_sha}"
    -f "expected_tree_sha=$(GIT_INDEX_FILE="$temporary_index" git write-tree)"
  )
fi

if [[ "$create_pull_request" == 'true' ]]; then
  workflow_args+=(
    -f "pull_request_title=${pull_request_title}"
    -f "pull_request_body=${pull_request_body}"
  )
fi

# GitHub's total workflow_dispatch payload limit is 65,535 characters.
# Check the *complete serialized input*, including metadata/PR body and
# JSON escaping. UTF-8 bytes and a 60,000-byte ceiling are conservative.
input_size_script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)/cdx-workflow-input-size.mjs"
# First check metadata alone; no patch bytes should reach an argv.
# The large-patch route is known without constructing an inline payload.
sha_placeholder='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
blob_size="$(node "$input_size_script" "${workflow_args[@]}" -f "patch_blob_sha=${sha_placeholder}")"
inline_size=60001
if (( ${#patch_gzip_base64} <= 55000 )); then
  # Bash printf is a builtin. Stream patch data via stdin, never via exec argv.
  inline_size="$(
    printf '%s' "$patch_gzip_base64" |
      node "$input_size_script" "${workflow_args[@]}" --stdin-field patch_gzip_base64
  )"
fi
if (( blob_size > 60000 )); then
  echo "Workflow metadata exceeds the safe input limit, even with Blob transport." >&2
  exit 65
fi

if (( ${#patch_gzip_base64} > 55000 || inline_size > 60000 )); then
  repository_name="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
  if [[ ! "$repository_name" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
    echo "Unable to resolve the target GitHub repository." >&2
    exit 65
  fi

  temporary_blob_request="$(mktemp)"
  printf '{"content":"%s","encoding":"base64"}' "$patch_gzip_base64" > "$temporary_blob_request"
  patch_blob_sha="$(
    gh api --method POST "repos/${repository_name}/git/blobs" --input "$temporary_blob_request" --jq '.sha'
  )"
  if [[ ! "$patch_blob_sha" =~ ^[0-9a-f]{40}$ ]]; then
    echo "GitHub did not return a valid patch blob SHA." >&2
    exit 65
  fi
  workflow_args+=(-f "patch_blob_sha=${patch_blob_sha}")
else
  workflow_args+=(-f "patch_gzip_base64=${patch_gzip_base64}")
fi

gh "${workflow_args[@]}"

echo "Dispatched CDX Develop for branch ${branch_name}."

if [[ "$create_pull_request" == 'true' ]]; then
  echo "The workflow will create or reuse a pull request into ${base_branch}."
fi
