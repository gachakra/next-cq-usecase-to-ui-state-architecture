"""Designer 専用 update-branch が固定 SHA / Repository / main Base に限定されることを検証。"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
HELPER = ROOT / "scripts/cdx-design-pr.sh"
APPLY = ROOT / "scripts/cdx-design-pr-apply.sh"
SHA = "a" * 40
FAKE_GH = '''#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
args = sys.argv[1:]
if args[:2] == ["workflow", "run"]:
    assert args[3:] == ["--ref", "main", "--repo", "github.com/gachakra/next-cq-usecase-to-ui-state-architecture", "--json"], args
    fields = json.load(sys.stdin)
    args = args[:5] + [item for key, value in fields.items() for item in ("-f", key + "=" + value)]
with open(os.environ["TEST_CALLS"], "a") as output:
    output.write(json.dumps(args) + "\\n")
if args == ["auth", "status"]:
    sys.exit(int(os.environ.get("TEST_AUTH_STATUS", "0")))
if args[:3] == ["workflow", "run", "cdx-design.yml"]:
    sys.exit(int(os.environ.get("TEST_DISPATCH_STATUS", "0")))
if args == ["api", "--method", "GET", "repos/acme/demo/pulls/72"]:
    print(Path(os.environ["TEST_SNAPSHOT"]).read_text())
    sys.exit(0)
if args[:4] == ["api", "--method", "PUT", "repos/acme/demo/pulls/72/update-branch"]:
    if args[4:] != ["--raw-field", "expected_head_sha=" + ("a" * 40),
                    "--jq", "{message: .message, url: .url}"]:
        sys.exit("Unexpected mutation payload")
    print(json.dumps({"message": "Updating pull request branch", "url": "test"}))
    sys.exit(0)
sys.exit("Unexpected gh invocation: " + str(args))
'''


class DesignUpdateBranchTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="cdx-design-update-branch-")
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.task = self.directory / "task"
        subprocess.run(["git", "init", "--quiet", "--initial-branch=feature/design-task", str(self.task)], check=True)
        subprocess.run(["git", "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                        "commit", "--quiet", "--allow-empty", "-m", "fixture"], cwd=self.task, check=True)
        subprocess.run(["git", "remote", "add", "origin", "https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture.git"], cwd=self.task, check=True)
        fake = self.directory / "gh"
        fake.write_text(FAKE_GH)
        fake.chmod(0o755)
        scanner = self.directory / "gitleaks"
        shutil.copyfile(ROOT / "tests/scripts/fixtures/fake_gitleaks.py", scanner)
        scanner.chmod(0o755)
        self.calls_file = self.directory / "calls.jsonl"
        self.snapshot_file = self.directory / "snapshot.json"
        self.snapshot = {
            "head": {"sha": SHA, "ref": "feature/design-task", "repo": {"full_name": "acme/demo"}},
            "base": {"ref": "main", "repo": {"full_name": "acme/demo"}},
            "merged": False, "state": "open", "draft": True,
        }
        self.env = {**os.environ, "PATH": str(self.directory) + os.pathsep + os.environ["PATH"],
                    "TEST_CALLS": str(self.calls_file), "TEST_SNAPSHOT": str(self.snapshot_file),
                    "GH_REPO": "acme/demo", "PR_OPERATION": "update-branch", "PR_NUMBER": "72",
                    "EXPECTED_HEAD_REF": "feature/design-task", "EXPECTED_HEAD_SHA": SHA,
                    "APP_SLUG": "gachakra-cdx-design", "GH_TOKEN": "fake-installation-token"}
        for key in ("BRANCH_NAME", "SOURCE_SHA", "MERGE_MAIN_SHA", "EXPECTED_TREE_SHA",
                    "COMMIT_MESSAGE", "PATCH_GZIP_BASE64", "CREATE_PULL_REQUEST", "COMMENT_BODY",
                    "COMMENT_PR_NUMBER", "PR_TITLE", "PR_BODY", "PR_DRAFT", "BASE_BRANCH"):
            self.env.pop(key, None)

    def run_script(self, script, *args, **overrides):
        self.snapshot_file.write_text(json.dumps(self.snapshot))
        self.calls_file.unlink(missing_ok=True)
        env = {**self.env, **overrides}
        return subprocess.run(["bash", str(script), *args], cwd=self.task, env=env,
                              text=True, capture_output=True)

    def calls(self):
        if not self.calls_file.exists():
            return []
        return [json.loads(line) for line in self.calls_file.read_text().splitlines()]

    def test_helper_dispatches_explicit_branch_update_without_patch(self):
        result = self.run_script(HELPER, "update-branch", "72", "--ref", "main")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls(), [
            ["auth", "status"],
            ["workflow", "run", "cdx-design.yml", "--ref", "main",
             "-f", "operation=update-branch",
             "-f", "expected_head_ref=feature/design-task",
             "-f", "expected_head_sha=" + subprocess.check_output(
                 ["git", "rev-parse", "HEAD"], cwd=self.task, text=True).strip(),
             "-f", "pull_request_number=72"],
        ])

    def test_fixed_api_operation_requires_exact_sha_and_main(self):
        result = self.run_script(APPLY)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.calls(), [
            ["api", "--method", "GET", "repos/acme/demo/pulls/72"],
            ["api", "--method", "PUT", "repos/acme/demo/pulls/72/update-branch",
             "--raw-field", "expected_head_sha=" + SHA,
             "--jq", "{message: .message, url: .url}"],
        ])

    def test_invalid_pr_or_scope_does_not_mutate(self):
        for case in ("sha", "ref", "head-repo", "base-repo", "base-branch", "closed", "merged"):
            self.snapshot = {
                "head": {"sha": SHA, "ref": "feature/design-task", "repo": {"full_name": "acme/demo"}},
                "base": {"ref": "main", "repo": {"full_name": "acme/demo"}},
                "merged": False, "state": "open", "draft": True,
            }
            if case == "sha": self.snapshot["head"]["sha"] = "b" * 40
            if case == "ref": self.snapshot["head"]["ref"] = "other-branch"
            if case == "head-repo": self.snapshot["head"]["repo"]["full_name"] = "acme/fork"
            if case == "base-repo": self.snapshot["base"]["repo"]["full_name"] = "acme/fork"
            if case == "base-branch": self.snapshot["base"]["ref"] = "develop"
            if case == "closed": self.snapshot["state"] = "closed"
            if case == "merged": self.snapshot["merged"] = True
            with self.subTest(case=case):
                result = self.run_script(APPLY)
                self.assertEqual(result.returncode, 65, result.stderr)
                self.assertEqual(len(self.calls()), 1)

    def test_validation_refuses_missing_sha_and_unrelated_inputs(self):
        for override in (
            {"EXPECTED_HEAD_SHA": ""},
            {"EXPECTED_HEAD_SHA": "bad"},
            {"EXPECTED_HEAD_REF": ""},
            {"EXPECTED_HEAD_REF": "", "EXPECTED_HEAD_SHA": ""},
            {"BASE_BRANCH": "develop"},
            {"PATCH_GZIP_BASE64": "payload"},
            {"PR_TITLE": "not allowed"},
            {"COMMIT_MESSAGE": "not allowed"},
        ):
            with self.subTest(override=override):
                result = self.run_script(APPLY, "--validate-only", **override)
                self.assertEqual(result.returncode, 64, result.stderr)
                self.assertEqual(self.calls(), [])

    def test_reserved_head_branch_rejected_even_with_matching_expected_ref_and_sha(self):
        # 実際に PR が示す更新先を照合する。期待 Selector 自体が正しくても
        # main/master を Designer の新経路から更新してはならない。
        for reserved in ("main", "master"):
            with self.subTest(head=reserved):
                self.snapshot["head"]["ref"] = reserved
                result = self.run_script(APPLY, EXPECTED_HEAD_REF=reserved)
                self.assertEqual(result.returncode, 65, result.stderr)
                self.assertEqual(self.calls(), [
                    ["api", "--method", "GET", "repos/acme/demo/pulls/72"]
                ])

    def test_direct_dispatch_without_ref_is_rejected_before_token(self):
        # Worktree Helper を使わずに operation を直接 Dispatch しても、
        # Ref が欠けることを許さない。SHA だけは Task 認可の代替ではない。
        result = self.run_script(APPLY, "--validate-only", EXPECTED_HEAD_REF="")
        self.assertEqual(result.returncode, 64, result.stderr)
        self.assertEqual(self.calls(), [])

    def test_wrong_identity_or_auth_failure_never_mutates(self):
        for slug in ("gachakra-cdx-develop", "other"):
            result = self.run_script(APPLY, APP_SLUG=slug)
            self.assertEqual(result.returncode, 65, result.stderr)
            self.assertEqual(self.calls(), [])
        result = self.run_script(HELPER, "update-branch", "72", TEST_AUTH_STATUS="1")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.calls(), [["auth", "status"]])


if __name__ == "__main__":
    unittest.main()
