"""Task-associated PR lifecycle の dispatch / credential boundary / mutation 制限。"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

REPOSITORY = Path(__file__).resolve().parents[2]
HELPER = REPOSITORY / "scripts/cdx-develop-pr.sh"
APPLY = REPOSITORY / "scripts/cdx-develop-pr-apply.sh"
OPERATIONS = ("create", "update-title", "update-body", "ready-for-review", "convert-to-draft", "close", "reopen")
SHA = "a" * 40
SUMMARY = "{url: .html_url, state: .state, draft: .draft, author: .user.login}"
FAKE_GH = '''#!/usr/bin/env python3
import json
import os
from pathlib import Path
import sys
args = sys.argv[1:]
if args[:2] == ["workflow", "run"]:
    assert args[3:] == ["--ref", "main", "--repo", "github.com/gachakra/next-cq-usecase-to-ui-state-architecture", "--json"], args
    fields = json.load(sys.stdin)
    args = args[:5] + [item for key, value in fields.items() for item in ("-f", key + "=" + value)]
with open(os.environ["TEST_CALLS"], "a") as output:
    output.write(json.dumps(args) + "\\n")
if args == ["auth", "status"]:
    sys.exit(int(os.environ.get("TEST_AUTH_STATUS", "0")))
if args[:3] == ["workflow", "run", "cdx-develop.yml"]:
    sys.exit(int(os.environ.get("TEST_DISPATCH_STATUS", "0")))
path = Path(os.environ["TEST_SNAPSHOT"])
snapshot = json.loads(path.read_text())
if args[:2] == ["pr", "ready"]:
    snapshot["draft"] = "--undo" in args
    path.write_text(json.dumps(snapshot))
    sys.exit(0)
if args[:3] not in (["api", "--method", "GET"], ["api", "--method", "PATCH"], ["api", "--method", "POST"]):
    sys.exit("Unexpected gh invocation")
if "/branches/" in args[3]:
    assert os.environ.get("GH_TOKEN") == "fixture-read-token"
    print(snapshot["head"]["sha"])
    sys.exit(0)
if args[2] in ("PATCH", "POST"):
    assert os.environ.get("GH_TOKEN") == "fixture-app-token"
    for index, value in enumerate(args):
        if value in ("--raw-field", "--field"):
            key, content = args[index + 1].split("=", 1)
            snapshot[key] = content
print(json.dumps(snapshot))
'''


class DevelopPullRequestOperationsTest(unittest.TestCase):

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="cdx-develop-pr-tests-")
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name)
        # Actions の PR checkout は detached HEAD になるため、helper の既定値は
        # 独立した task branch の fixture で検証する。実 repository の Git state は触らない。
        self.task_repository = self.directory / "task"
        subprocess.run(["git", "init", "--quiet", "--initial-branch=feature/task", str(self.task_repository)], check=True)
        subprocess.run(
            ["git", "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
             "commit", "--quiet", "--allow-empty", "-m", "Task fixture"],
            cwd=self.task_repository, check=True,
        )
        subprocess.run(["git", "remote", "add", "origin", "https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture.git"], cwd=self.task_repository, check=True)
        self.calls_file = self.directory / "calls.jsonl"
        self.snapshot_file = self.directory / "snapshot.json"
        self.body_file = self.directory / "body.md"
        self.body_file.write_text('Unicode 日本語 "body"\n`literal` $(unchanged)\n\n')
        fake_gh = self.directory / "gh"
        fake_gh.write_text(FAKE_GH)
        fake_gh.chmod(0o755)
        scanner = self.directory / "gitleaks"
        shutil.copyfile(REPOSITORY / "tests/scripts/fixtures/fake_gitleaks.py", scanner)
        scanner.chmod(0o755)
        self.snapshot = {
            "user": {"login": "gachakra"}, "merged": False, "state": "open", "draft": True,
            "title": "original", "base": {"repo": {"full_name": "acme/demo"}},
            "head": {"ref": "feature/task", "sha": SHA, "repo": {"full_name": "acme/demo"}},
            "html_url": "https://github.com/acme/demo/pull/20",
        }
        self.environment = os.environ.copy()
        for name in (
            "PR_OPERATION", "PR_NUMBER", "PR_TITLE", "PR_BODY", "PR_DRAFT", "APP_SLUG", "BRANCH_NAME",
            "BASE_BRANCH", "SOURCE_SHA", "MERGE_MAIN_SHA", "EXPECTED_TREE_SHA", "COMMIT_MESSAGE", "PATCH_GZIP_BASE64", "CREATE_PULL_REQUEST",
            "COMMENT_PR_NUMBER", "COMMENT_BODY", "EXPECTED_HEAD_REF", "EXPECTED_HEAD_SHA", "GH_TOKEN", "GITHUB_TOKEN",
            "BRANCH_READ_TOKEN", "TEST_AUTH_STATUS", "TEST_DISPATCH_STATUS",
        ):
            self.environment.pop(name, None)
        self.environment.update({
            "PATH": str(self.directory) + os.pathsep + self.environment["PATH"],
            "TEST_CALLS": str(self.calls_file), "TEST_SNAPSHOT": str(self.snapshot_file),
            "GH_REPO": "acme/demo", "APP_SLUG": "gachakra-cdx-develop", "PR_NUMBER": "20",
            "EXPECTED_HEAD_REF": "feature/task", "EXPECTED_HEAD_SHA": SHA,
            "GH_TOKEN": "fixture-app-token", "BRANCH_READ_TOKEN": "fixture-read-token",
        })

    def invoke(self, script, *args, env=None, stdin=""):
        self.snapshot_file.write_text(json.dumps(self.snapshot))
        self.calls_file.unlink(missing_ok=True)
        return subprocess.run(
            ["bash", str(script), *args], cwd=self.task_repository,
            env={**self.environment, **(env or {})}, input=stdin, text=True, capture_output=True,
        )

    def calls(self):
        return [json.loads(line) for line in self.calls_file.read_text().splitlines()] if self.calls_file.exists() else []

    def test_each_named_operation_dispatches_only_its_explicit_fields(self):
        for operation in OPERATIONS:
            with self.subTest(operation=operation):
                args = [operation] + ([] if operation == "create" else ["20"])
                args += ["--ref", "main", "--expected-head-ref", "feature/task", "--expected-head-sha", SHA]
                fields = ["operation=" + operation, "expected_head_ref=feature/task", "expected_head_sha=" + SHA]
                if operation == "create":
                    args += ["--draft", "--base", "develop"]
                    fields += ["base_branch=develop", "pull_request_draft=true"]
                else:
                    fields += ["pull_request_number=20"]
                if operation in ("create", "update-title"):
                    args += ["--title", 'literal "title" $(unchanged)']
                    fields += ['pull_request_title=literal "title" $(unchanged)']
                if operation in ("create", "update-body"):
                    args += ["--body-file", str(self.body_file)]
                    fields += ["pull_request_body=" + self.body_file.read_text()]
                result = self.invoke(HELPER, *args)
                self.assertEqual(result.returncode, 0, result.stderr)
                expected = ["workflow", "run", "cdx-develop.yml", "--ref", "main"]
                for field in fields:
                    expected += ["-f", field]
                self.assertEqual(self.calls(), [["auth", "status"], expected])

    def test_helper_defaults_task_selectors_to_current_branch_and_commit(self):
        result = self.invoke(HELPER, "close", "20")
        self.assertEqual(result.returncode, 0, result.stderr)
        ref = subprocess.check_output(["git", "symbolic-ref", "--short", "HEAD"], cwd=self.task_repository, text=True).strip()
        sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=self.task_repository, text=True).strip()
        self.assertIn("expected_head_ref=" + ref, self.calls()[-1])
        self.assertIn("expected_head_sha=" + sha, self.calls()[-1])

    def test_body_stdin_preserves_newlines_and_allows_explicit_empty_body(self):
        for body in ("line 1\nline 2\n\n", ""):
            with self.subTest(body=body):
                result = self.invoke(HELPER, "update-body", "20", stdin=body)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.calls()[-1][-1], "pull_request_body=" + body)

    def test_authentication_and_dispatch_failures_never_fall_back_to_api_writes(self):
        for env, expected_calls in (({"TEST_AUTH_STATUS": "1"}, 1), ({"TEST_DISPATCH_STATUS": "1"}, 2)):
            with self.subTest(env=env):
                result = self.invoke(HELPER, "close", "20", env=env)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(len(self.calls()), expected_calls)
                self.assertTrue(all(call[0] in ("auth", "workflow") for call in self.calls()))

    def test_invalid_operations_and_numbers_never_dispatch_or_access_api(self):
        for operation in ("merge", "approve", "request-changes", "update-base", "review", "api", ""):
            with self.subTest(operation=operation):
                for script, args, env in ((HELPER, [operation, "20"], {}), (APPLY, [], {"PR_OPERATION": operation})):
                    result = self.invoke(script, *args, env=env)
                    self.assertEqual(result.returncode, 64, result.stderr)
                    self.assertEqual(self.calls(), [])
        for number in ("", "0", "-1", "20/merge", "abc"):
            with self.subTest(number=number):
                self.assertEqual(self.invoke(HELPER, "close", number).returncode, 64)
                self.assertEqual(self.calls(), [])
                self.assertEqual(self.invoke(APPLY, env={"PR_OPERATION": "close", "PR_NUMBER": number}).returncode, 64)
                self.assertEqual(self.calls(), [])

    def test_helper_rejects_arbitrary_fields_and_wrong_operation_options(self):
        for args in (
            ["close", "20", "--api", "anything"], ["close", "20", "--base", "develop"],
            ["close", "20", "--base", "main"], ["close", "20", "--draft"], ["close", "20", "--body-file", str(self.body_file)],
            ["close", "20", "--title", "title"], ["close", "20", "--expected-head-sha", "bad"],
            ["update-title", "20", "--title", "   "], ["close", "20", "--ref"],
        ):
            with self.subTest(args=args):
                self.assertNotEqual(self.invoke(HELPER, *args).returncode, 0)
                self.assertEqual(self.calls(), [])

    def test_human_and_bot_authors_can_be_managed_with_fixed_patch_fields(self):
        for author in ("gachakra", "gachakra-cdx-develop[bot]", "gachakra-cdx-dev[bot]"):
            self.snapshot["user"]["login"] = author
            for operation, field in (("update-title", "title=new"), ("update-body", "body=new"), ("close", "state=closed"), ("reopen", "state=open")):
                with self.subTest(author=author, operation=operation):
                    result = self.invoke(APPLY, env={
                        "PR_OPERATION": operation, "PR_TITLE": "new" if operation == "update-title" else "",
                        "PR_BODY": "new" if operation == "update-body" else "",
                    })
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(self.calls(), [
                        ["api", "--method", "GET", "repos/acme/demo/pulls/20"],
                        ["api", "--method", "PATCH", "repos/acme/demo/pulls/20", "--raw-field", field, "--jq", SUMMARY],
                    ])

    def test_ready_and_draft_use_only_the_fixed_cli_for_the_verified_pr(self):
        for operation, initial_draft, undo in (("ready-for-review", True, []), ("convert-to-draft", False, ["--undo"])):
            with self.subTest(operation=operation):
                self.snapshot["draft"] = initial_draft
                result = self.invoke(APPLY, env={"PR_OPERATION": operation})
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.calls(), [
                    ["api", "--method", "GET", "repos/acme/demo/pulls/20"],
                    ["pr", "ready", "20", "--repo", "acme/demo"] + undo,
                    ["api", "--method", "GET", "repos/acme/demo/pulls/20", "--jq", SUMMARY],
                ])

    def test_create_checks_same_repository_branch_before_draft_post(self):
        result = self.invoke(APPLY, env={"PR_OPERATION": "create", "PR_NUMBER": "", "PR_TITLE": "new", "PR_BODY": "body", "PR_DRAFT": "true"})
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls(), [
            ["api", "--method", "GET", "repos/acme/demo/branches/feature%2Ftask", "--jq", ".commit.sha"],
            ["api", "--method", "POST", "repos/acme/demo/pulls", "--raw-field", "head=feature/task", "--raw-field", "base=main",
             "--raw-field", "title=new", "--raw-field", "body=body", "--field", "draft=true", "--jq", SUMMARY],
        ])

    def test_all_existing_operations_reject_ref_sha_and_repository_mismatches(self):
        for operation in OPERATIONS[1:]:
            for mismatch in ("ref", "sha", "head-repo", "base-repo"):
                with self.subTest(operation=operation, mismatch=mismatch):
                    self.snapshot["head"] = {"ref": "feature/task", "sha": SHA, "repo": {"full_name": "acme/demo"}}
                    self.snapshot["base"]["repo"]["full_name"] = "acme/demo"
                    if mismatch == "ref": self.snapshot["head"]["ref"] = "feature/other"
                    if mismatch == "sha": self.snapshot["head"]["sha"] = "b" * 40
                    if mismatch == "head-repo": self.snapshot["head"]["repo"]["full_name"] = "fork/demo"
                    if mismatch == "base-repo": self.snapshot["base"]["repo"]["full_name"] = "other/demo"
                    result = self.invoke(APPLY, env={"PR_OPERATION": operation, "PR_TITLE": "new" if operation == "update-title" else ""})
                    self.assertEqual(result.returncode, 65, result.stderr)
                    self.assertEqual(len(self.calls()), 1)

    def test_create_sha_mismatch_stops_before_post(self):
        self.snapshot["head"]["sha"] = "b" * 40
        result = self.invoke(APPLY, env={"PR_OPERATION": "create", "PR_NUMBER": "", "PR_TITLE": "new"})
        self.assertEqual(result.returncode, 65, result.stderr)
        self.assertEqual(len(self.calls()), 1)

    def test_single_expected_selector_is_sufficient_but_is_checked(self):
        for selectors in ({"EXPECTED_HEAD_REF": ""}, {"EXPECTED_HEAD_SHA": ""}):
            with self.subTest(selectors=selectors):
                result = self.invoke(APPLY, env={"PR_OPERATION": "close", **selectors})
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.calls()[1][2], "PATCH")

    def test_ready_and_draft_are_idempotent_for_the_requested_state(self):
        for operation, draft in (("ready-for-review", False), ("convert-to-draft", True)):
            with self.subTest(operation=operation):
                self.snapshot["draft"] = draft
                result = self.invoke(APPLY, env={"PR_OPERATION": operation})
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(len(self.calls()), 2)
                self.assertTrue(all(call[:3] == ["api", "--method", "GET"] for call in self.calls()))

    def test_state_changes_reject_merged_and_ready_draft_reject_closed(self):
        self.snapshot["merged"] = True
        for operation in ("ready-for-review", "convert-to-draft", "close", "reopen"):
            with self.subTest(operation=operation):
                self.assertEqual(self.invoke(APPLY, env={"PR_OPERATION": operation}).returncode, 65)
                self.assertEqual(len(self.calls()), 1)
        self.snapshot["merged"] = False
        self.snapshot["state"] = "closed"
        for operation in ("ready-for-review", "convert-to-draft"):
            self.assertEqual(self.invoke(APPLY, env={"PR_OPERATION": operation}).returncode, 65)
            self.assertEqual(len(self.calls()), 1)


    def test_develop_helper_dispatches_canonical_workflow(self):
        """現在の helper が専用 Develop workflow を使用する。"""
        result = self.invoke(HELPER, "close", "20")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls()[0], ["auth", "status"])
        self.assertEqual(self.calls()[1][:3], ["workflow", "run", "cdx-develop.yml"])

    def test_develop_apply_accepts_only_current_slug_and_rejects_legacy_and_other_apps(self):
        """--validate-only と実操作の差分を含めて slug guard を回帰検証する。"""
        for slug in ("gachakra-cdx-develop",):
            with self.subTest(slug=slug):
                payload = {"APP_SLUG": slug, "PR_OPERATION": "update-title", "PR_TITLE": "updated"}
                validation = self.invoke(APPLY, "--validate-only", env=payload)
                self.assertEqual(validation.returncode, 0, validation.stderr)
                self.assertEqual(self.calls(), [])
                result = self.invoke(APPLY, env=payload)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(len(self.calls()), 2)
                self.assertEqual(self.calls()[0][:3], ["api", "--method", "GET"])
                self.assertEqual(self.calls()[1][:3], ["api", "--method", "PATCH"])
        for slug in ("gachakra-cdx-dev", "other-app"):
            with self.subTest(slug=slug):
                refused = self.invoke(APPLY, env={
                    "APP_SLUG": slug, "PR_OPERATION": "update-title", "PR_TITLE": "updated",
                })
                self.assertEqual(refused.returncode, 65, refused.stderr)
                self.assertIn("Unexpected GitHub App slug", refused.stderr)
                self.assertEqual(self.calls(), [])

    def test_workflow_validation_refuses_generic_payloads_and_unanchored_tasks(self):
        for env in (
            {"BRANCH_NAME": "other"}, {"SOURCE_SHA": "sha"}, {"MERGE_MAIN_SHA": SHA}, {"EXPECTED_TREE_SHA": SHA}, {"COMMIT_MESSAGE": "message"},
            {"PATCH_GZIP_BASE64": "patch"}, {"COMMENT_PR_NUMBER": "19"}, {"COMMENT_BODY": "comment"},
            {"CREATE_PULL_REQUEST": "true"}, {"PR_TITLE": "title"}, {"PR_BODY": "body"},
            {"BASE_BRANCH": "develop"}, {"PR_DRAFT": "true"}, {"GH_REPO": "acme/demo/extra"},
            {"EXPECTED_HEAD_SHA": "bad"}, {"EXPECTED_HEAD_REF": "", "EXPECTED_HEAD_SHA": ""},
        ):
            with self.subTest(env=env):
                self.assertEqual(self.invoke(APPLY, env={"PR_OPERATION": "close", **env}).returncode, 64)
                self.assertEqual(self.calls(), [])
        result = self.invoke(APPLY, "--validate-only", env={"PR_OPERATION": "close", "APP_SLUG": ""})
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls(), [])
        result = self.invoke(APPLY, env={"PR_OPERATION": "close", "APP_SLUG": "other-app"})
        self.assertEqual(result.returncode, 65)
        self.assertEqual(self.calls(), [])
        result = self.invoke(APPLY, env={"PR_OPERATION": "close", "GH_TOKEN": ""})
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.calls(), [])


if __name__ == "__main__":
    unittest.main()
