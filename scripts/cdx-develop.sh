#!/usr/bin/env bash

set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  bash scripts/cdx-develop.sh <branch-name> "<commit message>" [options]

Options:
  --base <branch>
      Pull request base branch. Default: main.

  --ref main
      Trusted workflow revision; only main is accepted.

  --path <repo-relative-path>
      Include only this literal file or subtree. Repeat for additional paths.
      For renames, include both the deleted source and the destination.

  --all-changes
      Explicitly include all changes in a task-only worktree.
      Mutually exclusive with --path.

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
    "feat: add travel plan edit flow" --all-changes

  bash scripts/cdx-develop.sh \
    feature/travel-plan-edit \
    "feat: add travel plan edit flow" --all-changes \
    --pr-title "feat: add travel plan edit flow" \
    --pr-body "Implements the first travel plan edit vertical slice."

Ordinary publication requires an explicit --path or --all-changes scope.
Use --path in a shared worktree. Use --all-changes only when all changes
belong to the authorized task. A resolved --merge-main-sha operation
inherently publishes the complete resolved tree and does not accept --path.
The temporary Git index is seeded from the captured source commit; the
real staging area is never modified.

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
scope_mode=''
scope_paths=()

while (( $# > 0 )); do
  case "$1" in
    --co-author)
      include_co_author=true
      shift
      ;;
    --path)
      if (( $# < 2 )) || [[ -z "$2" || "$scope_mode" == all ]]; then
        echo 'A nonempty --path is required and cannot be combined with --all-changes.' >&2
        exit 64
      fi
      # Explicit root-relative literal path: no traversal, pathspec magic,
      # root selection, or control characters. A directory selects its subtree.
      if [[ "$2" == /* || "$2" == */ || "$2" == *//* || "$2" == *[[:cntrl:]]* ]]; then
        echo 'Publication scope must be a normalized repository-relative path.' >&2
        exit 64
      fi
      case "/$2/" in
        */./*|*/../*)
          echo 'Publication scope must not contain dot or parent components.' >&2
          exit 64
          ;;
      esac
      scope_mode=paths
      scope_paths+=("$2")
      shift 2
      ;;
    --all-changes)
      if [[ "$scope_mode" == paths ]]; then
        echo '--all-changes cannot be combined with --path.' >&2
        exit 64
      fi
      scope_mode=all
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
      echo "Unsupported argument." >&2
      usage >&2
      exit 64
      ;;
  esac
done

if [[ -n "$merge_main_sha" ]]; then
  if [[ "$scope_mode" == paths ]]; then
    echo 'A resolved main merge requires the complete tree, not a path scope.' >&2
    exit 64
  fi
  scope_mode=all
elif [[ -z "$scope_mode" ]]; then
  echo 'Publication requires --path or --all-changes.' >&2
  exit 64
fi

if [[ -n "$pull_request_body" && -z "$pull_request_title" ]]; then
  echo "--pr-body requires --pr-title." >&2
  exit 64
fi

if [[ "$branch_name" == 'main' || "$branch_name" == 'master' ]]; then
  echo "Direct development commits to $branch_name are not allowed." >&2
  exit 64
fi

if ! git check-ref-format --branch "$branch_name" >/dev/null 2>&1; then
  echo 'Invalid branch ref.' >&2
  exit 64
fi
if ! git check-ref-format --branch "$base_branch" >/dev/null 2>&1; then
  echo 'Invalid branch ref.' >&2
  exit 64
fi
# Local defense in depth: refuse before any upload or dispatch.
if [[ "$workflow_ref" != main ]]; then
  echo 'Privileged publication requires the main workflow ref.' >&2
  exit 64
fi
if ! git check-ref-format --branch "$workflow_ref" >/dev/null 2>&1; then
  echo 'Invalid branch ref.' >&2
  exit 64
fi

if [[ -n "$merge_main_sha" && ( "$base_branch" != 'main' || ! "$merge_main_sha" =~ ^[0-9a-f]{40}$ ) ]]; then
  echo '--merge-main-sha requires --base main and a full commit SHA.' >&2
  exit 64
fi

# The source and merge-state checks must use the real task checkout.
# An externally selected index (even an empty override) is unsupported.
if [[ -n "${GIT_INDEX_FILE+x}" || -n "${GIT_DIR+x}" || -n "${GIT_WORK_TREE+x}" || -n "${GIT_COMMON_DIR+x}" ]]; then
  echo 'Publication blocked: custom Git checkout or index is not supported.' >&2
  exit 65
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "GitHub CLI (gh) is required." >&2
  exit 127
fi

if ! gh auth status >/dev/null 2>&1; then
  echo "GitHub CLI authentication check failed. Verify GitHub connectivity and existing authentication." >&2
  exit 77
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

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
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
# The snapshot and inspection inputs stay private until publication.
umask 077
publication_dir="$(mktemp -d)"
temporary_index="$publication_dir/index"
temporary_patch_file="$publication_dir/patch"
trap 'rm -rf -- "$publication_dir"' EXIT

# Freeze the selected paths into a private object store as well as a private
# index. The original object database is used only as a read alternate.
if [[ "$scope_mode" == paths ]]; then
  frozen_tree="$(python3 -B "$script_dir/security/snapshot-publication.py" "$source_sha" "$publication_dir" "${scope_paths[@]}")"
else
  frozen_tree="$(python3 -B "$script_dir/security/snapshot-publication.py" "$source_sha" "$publication_dir")"
fi
if [[ ! "$frozen_tree" =~ ^[0-9a-f]{40}$ || ! -s "$temporary_patch_file" ]]; then
  echo 'Publication blocked: invalid snapshot result.' >&2
  exit 65
fi
# Guard reads the same isolated candidate objects. No new candidate object
# is copied into the real object database, even when publication succeeds.
export GIT_OBJECT_DIRECTORY="$publication_dir/objects"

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
  -f "expected_tree_sha=${frozen_tree}"
  -f "commit_message=${commit_message}"
  -f "create_pull_request=${create_pull_request}"
)

if [[ "$include_co_author" == true ]]; then
  workflow_args+=(-f 'co_author=true')
fi

if [[ -n "$merge_main_sha" ]]; then
  workflow_args+=(
    -f "merge_main_sha=${merge_main_sha}"
  )
fi

if [[ "$create_pull_request" == 'true' ]]; then
  workflow_args+=(
    -f "pull_request_title=${pull_request_title}"
    -f "pull_request_body=${pull_request_body}"
  )
fi

# The Guard must complete before either outbound transport can receive bytes.
# Pass the same metadata arguments that will be dispatched, not a reconstructed
# worktree or a second user-provided message.
compressed_patch="$publication_dir/patch.gz"
patch_sha256="$(
  printf '%s\0' "${workflow_args[@]}" |
    python3 "$script_dir/security/check-publication.py" \
      --patch "$temporary_patch_file" --source-sha "$source_sha" --index "$temporary_index" --expected-tree-sha "$frozen_tree" \
      --compressed-output "$compressed_patch"
)"
if [[ ! "$patch_sha256" =~ ^[0-9a-f]{64}$ || ! -s "$compressed_patch" ]]; then
  echo 'Publication blocked: invalid inspected patch artifact.' >&2
  exit 65
fi
workflow_args+=(-f "patch_sha256=$patch_sha256")

patch_gzip_base64="$(
  base64 < "$compressed_patch" | tr -d '\r\n'
)"

# GitHub's total workflow_dispatch payload limit is 65,535 characters.
# Check the *complete serialized input*, including metadata/PR body and
# JSON escaping. UTF-8 bytes and a 60,000-byte ceiling are conservative.
input_size_script="$script_dir/cdx-workflow-input-size.mjs"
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

# Bind both transports to the same canonical origin. gh's default repo,
# GH_REPO, remote ordering, and GH_HOST must not choose the destination.
repository_name="$(python3 "$script_dir/security/resolve-publication-repository.py")"
dispatch_json="$publication_dir/dispatch.json"
if (( ${#patch_gzip_base64} > 55000 || inline_size > 60000 )); then
  temporary_blob_request="$publication_dir/blob-request.json"
  printf '{"content":"%s","encoding":"base64"}' "$patch_gzip_base64" > "$temporary_blob_request"
  if ! patch_blob_sha="$(
    gh api --method POST "repos/${repository_name}/git/blobs" --input "$temporary_blob_request" --jq '.sha' --hostname github.com 2>/dev/null
  )"; then
    echo 'Patch blob upload failed.' >&2
    exit 65
  fi
  if [[ ! "$patch_blob_sha" =~ ^[0-9a-f]{40}$ ]]; then
    echo "GitHub did not return a valid patch blob SHA." >&2
    exit 65
  fi
  node "$input_size_script" "${workflow_args[@]}" -f "patch_blob_sha=${patch_blob_sha}" --json-output > "$dispatch_json"
else
  printf '%s' "$patch_gzip_base64" |
    node "$input_size_script" "${workflow_args[@]}" --stdin-field patch_gzip_base64 --json-output > "$dispatch_json"
fi

# The final request carries no free-text fields or patch data in gh's argv.
if ! gh workflow run cdx-develop.yml --ref "$workflow_ref" --repo "github.com/$repository_name" --json < "$dispatch_json" >/dev/null 2>&1; then
  echo 'Workflow dispatch failed.' >&2
  exit 65
fi

echo "Dispatched CDX Develop for branch ${branch_name}."

if [[ "$create_pull_request" == 'true' ]]; then
  echo "The workflow will create or reuse a pull request into ${base_branch}."
fi
