"""Every metadata-only helper must inspect its exact dispatch arguments."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SHA = "a" * 40
CASES = (
    ("cdx-review-comment.sh", ("42", "{body}")),
    ("cdx-review.sh", ("42", "--reviewed-sha", SHA, "{body}")),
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
        for helper, values in CASES:
            args = [value for value in values if value != "{body}"]
            with self.subTest(helper=helper):
                result, calls = self.invoke_raw(helper, args, body.encode("utf-8"))
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(len(calls), 2)
                self.assertTrue(any(value.endswith("=" + body) for value in calls[-1]))

    def test_invalid_input_bytes_never_authenticate_or_dispatch(self):
        for helper, values in CASES:
            args = [value for value in values if value != "{body}"]
            for data in (b"valid prefix\0unread suffix", b"invalid \xff"):
                with self.subTest(helper=helper, data_type=type(data).__name__):
                    result, calls = self.invoke_raw(helper, args, data)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(calls, [])
                    self.assertNotIn(data, result.stderr)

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
        result, calls = self.invoke("cdx-review.sh", CASES[1][1], "x" * 62000)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [["auth", "status"]])

    def test_inline_review_metadata_is_dispatched_and_decoded_for_inspection(self):
        path = self.directory / "inline.json"
        comment = {"path": "src/fixture.ts", "body": "日本語 literal $(unchanged)",
                   "line": 3, "side": "RIGHT"}
        args = ["42", "--reviewed-sha", SHA, "--event", "REQUEST_CHANGES",
                "--comments-file", str(path), "summary"]
        path.write_text(json.dumps([comment]))
        result, calls = self.invoke_raw("cdx-review.sh", args)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("review_event=REQUEST_CHANGES", calls[-1])
        self.assertIn("review_comments=" + path.read_text(), calls[-1])
        # JSON Unicode escapes must not hide a finding from the publication guard.
        path.write_text(json.dumps([dict(comment, body="TEST_PUBLICATION_DENIED")])
                        .replace("TEST_PUBLICATION_DENIED", r"\u0054EST_PUBLICATION_DENIED"))
        result, calls = self.invoke_raw("cdx-review.sh", args)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [["auth", "status"]])
        self.assertNotIn(b"TEST_PUBLICATION_DENIED", result.stderr)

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
