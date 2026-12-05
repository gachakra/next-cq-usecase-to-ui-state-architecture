#!/usr/bin/env bash

# Workflow 内部の実行経路。同じ validation を token 発行前と実操作の両方で適用する。
set -euo pipefail

PR_TITLE="${PR_TITLE:-}"
PR_BODY="${PR_BODY:-}"
EXPECTED_HEAD_REF="${EXPECTED_HEAD_REF:-}"
EXPECTED_HEAD_SHA="${EXPECTED_HEAD_SHA:-}"
PR_DRAFT="${PR_DRAFT:-false}"
BASE_BRANCH="${BASE_BRANCH:-main}"

if (( $# > 1 )) || { (( $# == 1 )) && [[ "$1" != '--validate-only' ]]; }; then
  echo 'Only --validate-only is accepted.' >&2
  exit 64
fi

case "${PR_OPERATION:-}" in
  create|update-title)
    if [[ -z "${PR_TITLE//[[:space:]]/}" ]]; then
      echo "$PR_OPERATION requires a non-empty title." >&2
      exit 64
    fi
    ;;
  update-body|ready-for-review|convert-to-draft|update-branch|close|reopen)
    if [[ -n "$PR_TITLE" ]]; then
      echo 'A title is only accepted for create or update-title.' >&2
      exit 64
    fi
    ;;
  *) echo "Unsupported PR operation: ${PR_OPERATION:-}" >&2; exit 64 ;;
esac

if [[ ! "${GH_REPO:-}" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  echo 'GH_REPO must identify the workflow repository.' >&2
  exit 64
fi
if [[ -n "$EXPECTED_HEAD_REF" ]]; then
  if ! git check-ref-format --branch "$EXPECTED_HEAD_REF" >/dev/null 2>&1; then
    echo 'Invalid branch ref.' >&2
    exit 64
  fi
fi
if [[ -n "$EXPECTED_HEAD_SHA" && ! "$EXPECTED_HEAD_SHA" =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo 'expected head SHA must be a full commit SHA.' >&2
  exit 64
fi
EXPECTED_HEAD_SHA="$(printf '%s' "$EXPECTED_HEAD_SHA" | tr 'A-F' 'a-f')"

if [[ "$PR_OPERATION" == 'create' ]]; then
  if [[ -n "${PR_NUMBER:-}" || -z "$EXPECTED_HEAD_REF" ]]; then
    echo 'create requires a task head ref and no existing PR number.' >&2
    exit 64
  fi
  if ! git check-ref-format --branch "$BASE_BRANCH" >/dev/null 2>&1; then
    echo 'Invalid branch ref.' >&2
    exit 64
  fi
  if [[ "$BASE_BRANCH" == "$EXPECTED_HEAD_REF" || ! "$PR_DRAFT" =~ ^(true|false)$ ]]; then
    echo 'create requires different head/base refs and a boolean draft flag.' >&2
    exit 64
  fi
else
  if [[ ! "${PR_NUMBER:-}" =~ ^[1-9][0-9]*$ ]]; then
    echo 'An explicit positive PR number is required.' >&2
    exit 64
  fi
  if [[ -z "$EXPECTED_HEAD_REF" && -z "$EXPECTED_HEAD_SHA" ]]; then
    echo 'At least one expected task head selector is required.' >&2
    exit 64
  fi
  if [[ "$BASE_BRANCH" != 'main' || "$PR_DRAFT" != 'false' ]]; then
    echo 'Base selection and draft creation fields are only accepted for create.' >&2
    exit 64
  fi
fi

if [[ "$PR_OPERATION" != 'create' && "$PR_OPERATION" != 'update-body' && -n "$PR_BODY" ]]; then
  echo 'A body is only accepted for create or update-body.' >&2
  exit 64
fi
for field in BRANCH_NAME SOURCE_SHA MERGE_MAIN_SHA EXPECTED_TREE_SHA COMMIT_MESSAGE PATCH_GZIP_BASE64 COMMENT_PR_NUMBER COMMENT_BODY; do
  if [[ -n "${!field:-}" ]]; then
    echo "$field is not accepted for PR lifecycle operations." >&2
    exit 64
  fi
done
# update-branch は新規 Commit を作る書き込みであるため、事前に両 Selector を固定する。
# 既存の他 PR lifecycle operation（少なくとも一方で anchoring）とは区別する。
if [[ "$PR_OPERATION" == 'update-branch' && ( -z "$EXPECTED_HEAD_REF" || -z "$EXPECTED_HEAD_SHA" ) ]]; then
  echo 'update-branch requires both the expected task head ref and exact current head SHA.' >&2
  exit 64
fi
if [[ "${CREATE_PULL_REQUEST:-false}" != 'false' ]]; then
  echo 'Use the named create operation for PR lifecycle creation.' >&2
  exit 64
fi
if [[ "${1:-}" == '--validate-only' ]]; then
  exit 0
fi
if [[ "${APP_SLUG:-}" != 'gachakra-cdx-design' ]]; then
  echo "Unexpected GitHub App slug: ${APP_SLUG:-}" >&2
  exit 65
fi
: "${GH_TOKEN:?Actions GitHub App token is required.}"

# Never emit PR title/body or raw API errors into public Actions logs.
gh() {
  local response
  if ! response="$(command gh "$@" 2>/dev/null)"; then
    echo 'GitHub pull request operation failed.' >&2
    return 65
  fi
  printf '%s\n' "$response"
}
summary='{url: .html_url, state: .state, draft: .draft, author: .user.login}'
if [[ "$PR_OPERATION" == 'create' ]]; then
  encoded_ref="$(jq -rn --arg ref "$EXPECTED_HEAD_REF" '$ref | @uri')"
  # branch SHA の検証には checkout と同じ job token をこの GET にだけ使う。
  # 後続の PR 作成は、refs 参照用の Contents read を持つ create 専用 App token が所有する。
  head_sha="$(GH_TOKEN="${BRANCH_READ_TOKEN:?Actions branch read token is required.}" \
    gh api --method GET "repos/${GH_REPO}/branches/${encoded_ref}" --jq '.commit.sha')"
  if [[ -n "$EXPECTED_HEAD_SHA" && "$head_sha" != "$EXPECTED_HEAD_SHA" ]]; then
    echo 'Refusing to create PR: expected head SHA mismatch.' >&2
    exit 65
  fi
  # same-repository branch からのみ作成する。追加の write permission は要求しない。
  gh api --method POST "repos/${GH_REPO}/pulls" \
    --raw-field "head=$EXPECTED_HEAD_REF" --raw-field "base=$BASE_BRANCH" \
    --raw-field "title=$PR_TITLE" --raw-field "body=$PR_BODY" \
    --field "draft=$PR_DRAFT" --jq "$summary"
  exit 0
fi

endpoint="repos/${GH_REPO}/pulls/${PR_NUMBER}"
snapshot="$(gh api --method GET "$endpoint")"
if [[ "$(jq -r '.base.repo.full_name' <<< "$snapshot")" != "$GH_REPO" \
   || "$(jq -r '.head.repo.full_name' <<< "$snapshot")" != "$GH_REPO" ]]; then
  echo "Refusing to manage PR #${PR_NUMBER}: repository mismatch." >&2
  exit 65
fi
if [[ -n "$EXPECTED_HEAD_REF" && "$(jq -r '.head.ref' <<< "$snapshot")" != "$EXPECTED_HEAD_REF" ]]; then
  echo "Refusing to manage PR #${PR_NUMBER}: expected head ref mismatch." >&2
  exit 65
fi
if [[ -n "$EXPECTED_HEAD_SHA" && "$(jq -r '.head.sha' <<< "$snapshot")" != "$EXPECTED_HEAD_SHA" ]]; then
  echo "Refusing to manage PR #${PR_NUMBER}: expected head SHA mismatch." >&2
  exit 65
fi

case "$PR_OPERATION" in
  close|reopen|ready-for-review|convert-to-draft|update-branch)
    if [[ "$(jq -r '.merged' <<< "$snapshot")" != 'false' ]]; then
      echo "Refusing to change the state of merged PR #${PR_NUMBER}." >&2
      exit 65
    fi
    ;;
esac

# author は操作条件にしない。mutation は named operation ごとに field / CLI を固定する。
case "$PR_OPERATION" in
  update-title) gh api --method PATCH "$endpoint" --raw-field "title=$PR_TITLE" --jq "$summary" ;;
  update-body) gh api --method PATCH "$endpoint" --raw-field "body=$PR_BODY" --jq "$summary" ;;
  close) gh api --method PATCH "$endpoint" --raw-field 'state=closed' --jq "$summary" ;;
  reopen) gh api --method PATCH "$endpoint" --raw-field 'state=open' --jq "$summary" ;;
  update-branch)
    # Base 取り込みは patch publication とは異なる専用 Operation。
    # 実際の更新先 head.ref が予約 Branch の場合は、認証された SHA と一致しても拒否する。
    # Designer の通常 Publication にある main/master 禁止を API 経路にも適用する。
    actual_head_ref="$(jq -r '.head.ref' <<< "$snapshot")"
    if [[ "$(jq -r '.state' <<< "$snapshot")" != 'open' \
       || "$(jq -r '.base.ref' <<< "$snapshot")" != 'main' \
       || "$actual_head_ref" == 'main' || "$actual_head_ref" == 'master' ]]; then
      echo 'update-branch requires an open PR targeting main with a non-reserved head ref.' >&2
      exit 65
    fi
    gh api --method PUT "$endpoint/update-branch" \
      --raw-field "expected_head_sha=$EXPECTED_HEAD_SHA" \
      --jq '{message: .message, url: .url}'
    ;;
  ready-for-review|convert-to-draft)
    if [[ "$(jq -r '.state' <<< "$snapshot")" != 'open' ]]; then
      echo 'Ready / Draft changes require an open PR.' >&2
      exit 65
    fi
    desired_draft='false'
    ready_args=(pr ready "$PR_NUMBER" --repo "$GH_REPO")
    if [[ "$PR_OPERATION" == 'convert-to-draft' ]]; then
      desired_draft='true'
      ready_args+=(--undo)
    fi
    if [[ "$(jq -r '.draft' <<< "$snapshot")" != "$desired_draft" ]]; then
      gh "${ready_args[@]}"
    fi
    gh api --method GET "$endpoint" --jq "$summary"
    ;;
esac
