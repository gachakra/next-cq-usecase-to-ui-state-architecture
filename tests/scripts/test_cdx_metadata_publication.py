"""Every metadata-only helper must inspect its exact dispatch arguments."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SHA = "a" * 40
CASES = (
    ("cdx-develop-comment.sh", ("42", "{body}")),
    ("cdx-design-comment.sh", ("42", "{body}")),
    ("cdx-review-comment.sh", ("42", "{body}")),
    ("cdx-review.sh", ("42", "--reviewed-sha", SHA, "{body}")),
    ("cdx-design-review.sh", ("42", "{body}")),
    ("cdx-develop-pr.sh", ("update-title", "42", "--title", "{body}",
                          "--expected-head-ref", "feature/task",
                          "--expected-head-sha", SHA)),
    ("cdx-design-pr.sh", ("update-title", "42", "--title", "{body}",
                         "--expected-head-ref", "feature/task",
                         "--expected-head-sha", SHA)),
)


class MetadataPublicationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        scanner = self.directory / "gitleaks"
        shutil.copyfile(ROOT / "tests/scripts/fixtures/fake_gitleaks.py", scanner)
        scanner.chmod(0o755)
        self.calls = self.directory / "calls.jsonl"
        subprocess.run(["git", "init", "-q", str(self.directory)], check=True)
        subprocess.run(["git", "remote", "add", "origin", "https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture.git"], cwd=self.directory, check=True)
        gh = self.directory / "gh"
        gh.write_text(
            '#!/usr/bin/env python3\nimport os,sys,json\n'
            'args = sys.argv[1:]\n'
            "if args[:2] == [\"workflow\", \"run\"]:\n"
            "    assert args[3:] == [\"--ref\", \"main\", \"--repo\", \"github.com/gachakra/next-cq-usecase-to-ui-state-architecture\", \"--json\"], args\n"
            "    fields = json.load(sys.stdin)\n"
            "    args = args[:5] + [item for key, value in fields.items() for item in (\"-f\", key + \"=\" + value)]\n"
            'with open(os.environ["TEST_CALLS"], "a") as f:\n'
            '    f.write(json.dumps(args)+"\\n")\n'
            'if args == ["auth", "status"] and os.environ.get("TEST_AUTH_FAILURE"):\n'
            '    print("fixture auth stdout")\n'
            '    print("fixture auth stderr", file=sys.stderr)\n'
            '    sys.exit(int(os.environ["TEST_AUTH_FAILURE"]))\n'
        )
        gh.chmod(0o755)
        self.env = dict(os.environ,
                        PATH=str(self.directory) + os.pathsep + os.environ["PATH"],
                        TEST_CALLS=str(self.calls))

    def invoke(self, helper, arguments, body, **extra):
        self.calls.unlink(missing_ok=True)
        args = [body if value == "{body}" else value for value in arguments]
        result = subprocess.run(
            ["bash", str(ROOT / "scripts" / helper), *args],
            cwd=self.directory, env=dict(self.env, **extra),
            capture_output=True, text=True, input="",
        )
        calls = [json.loads(line) for line in self.calls.read_text().splitlines()]
        return result, calls

    def test_non_main_refs_are_refused_before_authentication(self):
        cases = (
            ("cdx-develop-comment.sh", ["42", "--ref", "feature/untrusted", "body"]),
            ("cdx-design-comment.sh", ["42", "--ref", "feature/untrusted", "body"]),
            ("cdx-review-comment.sh", ["42", "--ref", "feature/untrusted", "body"]),
            ("cdx-design-review.sh", ["42", "--ref", "feature/untrusted", "body"]),
            ("cdx-develop-pr.sh", ["update-title", "42", "--title", "body",
                                   "--expected-head-ref", "feature/task",
                                   "--expected-head-sha", SHA, "--ref", "feature/untrusted"]),
            ("cdx-design-pr.sh", ["update-title", "42", "--title", "body",
                                  "--expected-head-ref", "feature/task",
                                  "--expected-head-sha", SHA, "--ref", "feature/untrusted"]),
        )
        for helper, args in cases:
            with self.subTest(helper=helper):
                self.calls.unlink(missing_ok=True)
                result = subprocess.run(
                    ["bash", str(ROOT / "scripts" / helper), *args],
                    cwd=self.directory, env=self.env,
                    capture_output=True, text=True, input="",
                )
                self.assertEqual(result.returncode, 64, result.stderr)
                self.assertFalse(self.calls.exists())

    def test_clean_body_reaches_existing_dispatch_contract(self):
        body = "日本語 literal $(unchanged)\nline 2"
        for helper, arguments in CASES:
            with self.subTest(helper=helper):
                result, calls = self.invoke(helper, arguments, body)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(calls[0], ["auth", "status"])
                self.assertEqual(calls[1][:2], ["workflow", "run"])
                self.assertEqual(len(calls), 2)
                self.assertTrue(any(arg.endswith("=" + body) for arg in calls[1]))

    def test_authentication_check_failure_is_sanitized_and_stops_all_metadata_helpers(self):
        for helper, arguments in CASES:
            for status in ("1", "2"):
                with self.subTest(helper=helper, status=status):
                    result, calls = self.invoke(helper, arguments, "body",
                                                TEST_AUTH_FAILURE=status)
                    expected = 69 if helper == "cdx-design-review.sh" else 77
                    self.assertEqual(result.returncode, expected)
                    self.assertEqual(result.stdout, "")
                    self.assertEqual(result.stderr, "GitHub CLI authentication check failed. Verify GitHub connectivity and existing authentication.\n")
                    self.assertEqual(calls, [["auth", "status"]])

    def stdin_cases(self):
        for helper, arguments in CASES[:5]:
            yield helper, [value for value in arguments if value != "{body}"]
        for helper in ("cdx-develop-pr.sh", "cdx-design-pr.sh"):
            yield helper, ["update-body", "42", "--expected-head-ref", "feature/task",
                           "--expected-head-sha", SHA]

    def invoke_raw(self, helper, args, data=b""):
        self.calls.unlink(missing_ok=True)
        result = subprocess.run(
            ["bash", str(ROOT / "scripts" / helper), *args],
            cwd=self.directory, env=self.env, input=data, capture_output=True)
        calls = ([json.loads(line) for line in self.calls.read_text().splitlines()]
                 if self.calls.exists() else [])
        return result, calls

    def test_stdin_preserves_exact_body_for_all_metadata_surfaces(self):
        body = "日本語 literal $(unchanged)\nline 2.\n\n"
        for helper, args in self.stdin_cases():
            with self.subTest(helper=helper):
                result, calls = self.invoke_raw(helper, args, body.encode("utf-8"))
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(len(calls), 2)
                self.assertTrue(any(value.endswith("=" + body) for value in calls[-1]))

    def test_invalid_input_bytes_never_authenticate_or_dispatch(self):
        for helper, args in self.stdin_cases():
            for data in (b"valid prefix\0unread suffix", b"invalid \xff"):
                with self.subTest(helper=helper, data_type=type(data).__name__):
                    result, calls = self.invoke_raw(helper, args, data)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(calls, [])
                    self.assertNotIn(data, result.stderr)

    def test_pr_body_file_preserves_trailing_newlines_and_rejects_nul(self):
        body_file = self.directory / "body.txt"
        for helper in ("cdx-develop-pr.sh", "cdx-design-pr.sh"):
            args = ["update-body", "42", "--expected-head-ref", "feature/task",
                    "--expected-head-sha", SHA, "--body-file", str(body_file)]
            body_file.write_bytes(b"line.\n\n")
            result, calls = self.invoke_raw(helper, args)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("pull_request_body=line.\n\n", calls[-1])
            body_file.write_bytes(b"clean prefix\0unread suffix")
            result, calls = self.invoke_raw(helper, args)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(calls, [])

    def test_pr_body_file_path_policy_is_checked_before_content(self):
        # Only synthetic, non-secret files. A benign body in a prohibited
        # file must still be refused, including through an innocent alias.
        for helper in ("cdx-develop-pr.sh", "cdx-design-pr.sh"):
            for name in (".env", ".env.sample", ".env.template", "fixture.pem",
                         ".git-credentials", ".aws/credentials",
                         ".config/git/credentials", ".netrc", ".docker/config.json",
                         ".config/gh/hosts.yml", ".kube/config"):
                with self.subTest(helper=helper, name=name):
                    target = self.directory / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_text("ordinary synthetic body\n")
                    alias = self.directory / "alias.txt"
                    alias.symlink_to(target)
                    for source in (target, alias):
                        result, calls = self.invoke_raw(helper, [
                            "update-body", "42", "--expected-head-ref", "feature/task",
                            "--expected-head-sha", SHA, "--body-file", str(source)])
                        self.assertNotEqual(result.returncode, 0)
                        self.assertEqual(calls, [])
                        self.assertNotIn(os.fsencode(str(target)), result.stderr)
                        self.assertNotIn(b"ordinary synthetic body", result.stderr)
                    alias.unlink()
                    target.unlink()
            target = self.directory / ".env.example"
            target.write_text("PUBLIC_SETTING=example\n")
            result, calls = self.invoke_raw(helper, [
                "update-body", "42", "--expected-head-ref", "feature/task",
                "--expected-head-sha", SHA, "--body-file", str(target)])
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("pull_request_body=PUBLIC_SETTING=example\n", calls[-1])
            target.unlink()

    def test_body_reader_rejects_standard_stores_before_open(self):
        # Verify the real reader does not invoke os.open at all for these
        # synthetic paths. No actual credential stores are accessed.
        security = ROOT / "scripts/security"
        spec = importlib.util.spec_from_file_location(
            "publication_text_fixture", security / "read-publication-text.py")
        reader = importlib.util.module_from_spec(spec)
        with patch.object(sys, "path", [str(security), *sys.path]):
            spec.loader.exec_module(reader)
        for name in (".git-credentials", ".aws/credentials",
                     ".config/git/credentials", ".netrc", ".pypirc",
                     ".docker/config.json", ".config/gh/hosts.yml",
                     ".config/gcloud/application_default_credentials.json",
                     ".config/gcloud/credentials.db",
                     ".config/gcloud/access_tokens.db", ".kube/config"):
            target = self.directory / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("synthetic body\n")
            alias = self.directory / "fixture-alias.txt"
            alias.symlink_to(target)
            for source in (target, alias):
                with self.subTest(name=name, alias=source == alias):
                    with patch.object(reader.os, "open") as opened:
                        with self.assertRaises(reader.PublicationBlocked):
                            reader.read_body_file(str(source))
                        opened.assert_not_called()
            alias.unlink()
            target.unlink()
        ordinary = self.directory / "credentials.ts"
        ordinary.write_text("export const publicSetting = true\n")
        self.assertEqual(reader.read_body_file(str(ordinary)), ordinary.read_bytes())

    def test_invalid_ref_diagnostic_does_not_repeat_input(self):
        marker = "fixture invalid ref"
        for helper in ("cdx-develop-pr.sh", "cdx-design-pr.sh"):
            result, calls = self.invoke_raw(helper, [
                "update-title", "42", "--title", "title", "--expected-head-ref", marker,
                "--expected-head-sha", SHA])
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(marker.encode(), result.stderr)
            self.assertEqual(calls, [])

    def test_unapproved_origin_never_dispatches(self):
        subprocess.run(["git", "remote", "set-url", "origin",
                        "https://github.com/other/project"], cwd=self.directory, check=True)
        for helper, arguments in CASES:
            with self.subTest(helper=helper):
                result, calls = self.invoke(helper, arguments, "clean")
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(calls, [["auth", "status"]])
                self.assertNotIn("other/project", result.stderr)

    def test_oversized_metadata_never_dispatches(self):
        result, calls = self.invoke("cdx-review.sh", CASES[3][1], "x" * 62000)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [["auth", "status"]])

    def test_inline_review_metadata_is_dispatched_and_decoded_for_inspection(self):
        path = self.directory / "inline.json"
        comment = {"path": "src/fixture.ts", "body": "日本語 literal $(unchanged)",
                   "line": 3, "side": "RIGHT"}
        args = ["42", "--reviewed-sha", SHA, "--reviewed-base-ref", "main",
                "--reviewed-base-sha", SHA.upper(), "--event", "REQUEST_CHANGES",
                "--comments-file", str(path), "summary"]
        path.write_text(json.dumps([comment]))
        result, calls = self.invoke_raw("cdx-review.sh", args)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("review_event=REQUEST_CHANGES", calls[-1])
        self.assertIn("reviewed_base_ref=main", calls[-1])
        self.assertIn("reviewed_base_sha=" + SHA, calls[-1])
        self.assertIn("review_comments=" + path.read_text(), calls[-1])
        # JSON Unicode escapes must not hide a finding from the publication guard.
        path.write_text(json.dumps([dict(comment, body="TEST_PUBLICATION_DENIED")])
                        .replace("TEST_PUBLICATION_DENIED", r"\u0054EST_PUBLICATION_DENIED"))
        result, calls = self.invoke_raw("cdx-review.sh", args)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [["auth", "status"]])
        self.assertNotIn(b"TEST_PUBLICATION_DENIED", result.stderr)

    def test_inline_json_validation_and_file_policy_before_dispatch(self):
        target = self.directory / "inline.json"
        args = ["42", "--reviewed-sha", SHA, "--reviewed-base-ref", "main",
                "--reviewed-base-sha", SHA, "--comments-file", str(target), "summary"]
        comment = {"path": "src/example.ts", "body": "Finding", "line": 7, "side": "RIGHT"}
        for value in ("{}", json.dumps([dict(comment, extra="fixture")]),
                      '[{"path":"src/example.ts","body":"a","body":"b","line":7,"side":"RIGHT"}]'):
            target.write_text(value)
            result, calls = self.invoke_raw("cdx-review.sh", args)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(calls, [["auth", "status"]])
        target.write_text(json.dumps([comment]))
        prohibited = self.directory / ".netrc"
        target.rename(prohibited)
        target.symlink_to(prohibited)
        result, calls = self.invoke_raw("cdx-review.sh", args)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [])

    def test_formal_review_without_complete_base_never_dispatches(self):
        for flags in ([], ["--reviewed-base-ref", "main"], ["--reviewed-base-sha", SHA]):
            result, calls = self.invoke_raw("cdx-review.sh",
                ["42", "--reviewed-sha", SHA, "--event", "APPROVE", *flags, "summary"])
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(calls, [["auth", "status"]])

    def test_potential_finding_and_scanner_failure_never_dispatch(self):
        for helper, arguments in CASES:
            for body, extra in (("TEST_PUBLICATION_DENIED", {}),
                                ("clean", {"TEST_SCANNER_ERROR": "yes"})):
                with self.subTest(helper=helper, extra=extra):
                    result, calls = self.invoke(helper, arguments, body, **extra)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(calls, [["auth", "status"]])
                    self.assertNotIn("TEST_PUBLICATION_DENIED", result.stderr)
                    self.assertNotIn("synthetic raw", result.stderr)


if __name__ == "__main__":
    unittest.main()
