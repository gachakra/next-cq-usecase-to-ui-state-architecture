"""Regression tests for COMMENT reviews anchored to the exact evaluated commit.

Runs the real workflow's review-create shell through a fake gh CLI. It checks
ancestry (including more than 250 commits), casing and role-token boundaries
without GitHub credentials or remote writes.
"""

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github/workflows/cdx-review.yml"
REVIEWED = "a" * 40
NEWER = "b" * 40
OTHER = "c" * 40


def review_script(name="Create review"):
    lines = WORKFLOW.read_text().splitlines()
    start = lines.index("      - name: " + name)
    begin = lines.index("        run: |", start) + 1
    body = []
    for line in lines[begin:]:
        if line and not line.startswith("          "):
            break
        body.append(line[10:] if line else "")
    return "\n".join(body)


FAKE_GH = """#!/usr/bin/env python3
import json
import os
import sys
from pathlib import Path

args = sys.argv[1:]
endpoint = next((arg for arg in args if arg.startswith("repos/")), "")
logfile = Path(os.environ["FAKE_LOG"])
with logfile.open("a") as log:
    log.write(json.dumps({"args": args, "token": os.environ.get("GH_TOKEN")}) + "\\n")

if "--method" in args:
    Path(os.environ["FAKE_CAPTURE"]).write_text(json.dumps({
        "args": args,
        "token": os.environ.get("GH_TOKEN"),
    }))
elif "/compare/" in endpoint:
    if os.environ.get("GH_TOKEN") != os.environ["COMPARE_TOKEN"]:
        print("Compare must use the read-only contents token", file=sys.stderr)
        sys.exit(83)
    if os.environ.get("FAKE_COMPARE_FAILURE") == "1":
        print("Compare API not available", file=sys.stderr)
        sys.exit(1)
    print(os.environ["FAKE_MERGE_BASE"])
elif endpoint.endswith("/pulls/10/reviews/20"):
    print(os.environ["FAKE_OWNER"])
elif endpoint.endswith("/pulls/10"):
    if os.environ.get("GH_TOKEN") != os.environ["FAKE_APP_TOKEN"]:
        print("PR query must use the Reviewer App token", file=sys.stderr)
        sys.exit(84)
    print(os.environ["FAKE_HEAD"])
elif "/pulls/10/commits" in endpoint:
    # GitHub's pull-request commit listing omits older commits past 250.
    for index in range(250):
        print(format(index + 1, "040x"))
else:
    print("Unexpected gh api call: " + " ".join(args), file=sys.stderr)
    sys.exit(85)
"""


class ReviewRevisionTests(unittest.TestCase):
    def invoke(self, head, merge_base=REVIEWED, reviewed=REVIEWED,
               compare_failure=False, history_length=2,
               slug="gachakra-cdx-review", step="Create review",
               owner="gachakra-cdx-review[bot]"):
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            gh = tmp / "gh"
            gh.write_text(FAKE_GH)
            gh.chmod(0o755)
            capture = tmp / "capture.json"
            calls = tmp / "gh-calls.jsonl"
            event = tmp / "event.json"
            event.write_text(json.dumps({"inputs": {"review_body": "Independent review details",
                                                        "comment_body": "Independent comment"}}))
            environment = dict(
                os.environ,
                PATH=f"{directory}:{os.environ['PATH']}",
                GH_TOKEN="review-app-test-token",
                APP_SLUG=slug,
                EXPECTED_LOGIN="gachakra-cdx-review[bot]",
                FAKE_OWNER=owner,
                REVIEW_ID="20",
                COMMENT_OPERATION="create", COMMENT_ID="",
                REVIEW_OPERATION="update" if step == "Update review" else "create",
                COMPARE_TOKEN="read-only-contents-test-token",
                FAKE_APP_TOKEN="review-app-test-token",
                GH_REPO="test/project",
                GITHUB_EVENT_PATH=str(event),
                PR_NUMBER="10",
                REVIEW_BODY="Independent review details",
                REVIEWED_SHA=reviewed,
                FAKE_HEAD=head,
                FAKE_MERGE_BASE=merge_base,
                FAKE_COMPARE_FAILURE="1" if compare_failure else "0",
                FAKE_HISTORY_LENGTH=str(history_length),
                FAKE_CAPTURE=str(capture),
                FAKE_LOG=str(calls),
            )
            result = subprocess.run(
                ["bash", "-euo", "pipefail", "-c", review_script(step)],
                cwd=ROOT,
                env=environment,
                capture_output=True,
                text=True,
                check=False,
            )
            post = json.loads(capture.read_text()) if capture.exists() else None
            history = ([json.loads(line) for line in calls.read_text().splitlines()]
                       if calls.exists() else [])
            return result, post, history

    def assert_post(self, post, commit=REVIEWED):
        self.assertIsNotNone(post)
        self.assertEqual(post["token"], "review-app-test-token")
        self.assertIn("commit_id=" + commit, post["args"])
        body = next(arg[5:] for arg in post["args"] if arg.startswith("body="))
        self.assertTrue(body.endswith("\n\nIndependent review details"))
        self.assertIn("--silent", post["args"])
        return body

    def test_wrong_app_is_rejected_before_any_review_api_call(self):
        for step in ("Verify review bot can access pull request",
                     "Validate review operation", "Create review",
                     "Verify review ownership", "Update review",
                     "Create or update review Bot conversation comment"):
            for slug in ("unexpected-app", ""):
                with self.subTest(step=step, slug=slug):
                    result, post, calls = self.invoke(REVIEWED, slug=slug, step=step)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIsNone(post)
                    self.assertEqual(calls, [])
                    self.assertNotIn("unexpected-app", result.stderr)

    def test_identity_check_uses_expected_app_token(self):
        result, post, calls = self.invoke(REVIEWED,
                                          step="Verify review bot can access pull request")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIsNone(post)
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0]["token"], "review-app-test-token")

    def test_update_preserves_separate_ownership_check(self):
        for owner, accepted in (("gachakra-cdx-review[bot]", True),
                                ("another-bot[bot]", False)):
            result, post, calls = self.invoke(REVIEWED,
                                              step="Verify review ownership", owner=owner)
            self.assertEqual(result.returncode == 0, accepted, result.stderr)
            self.assertIsNone(post)
            self.assertEqual(len(calls), 1)
        result, post, calls = self.invoke(REVIEWED, step="Update review")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("PUT", post["args"])
        self.assertEqual(post["token"], "review-app-test-token")

    def test_same_head_anchors_review(self):
        result, post, calls = self.invoke(REVIEWED)
        self.assertEqual(result.returncode, 0, result.stderr)
        body = self.assert_post(post)
        self.assertIn(REVIEWED, body)
        self.assertNotIn("subsequent changes are not covered", body)
        self.assertFalse(any("/compare/" in str(call["args"]) for call in calls))

    def test_newer_head_allows_old_review_and_notes_scope(self):
        result, post, calls = self.invoke(NEWER)
        self.assertEqual(result.returncode, 0, result.stderr)
        body = self.assert_post(post)
        self.assertIn(REVIEWED, body)
        self.assertIn(NEWER, body)
        self.assertIn("subsequent changes are not covered", body)
        self.assertTrue(any("/compare/" in str(call["args"]) for call in calls))

    def test_more_than_250_commits_does_not_block_old_review(self):
        # The fake PR commits endpoint intentionally returns only 250 hashes,
        # none equal to REVIEWED. Compare still verifies ancestry directly.
        result, post, calls = self.invoke(NEWER, history_length=252)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assert_post(post)
        self.assertTrue(any("/compare/" in str(call["args"]) for call in calls))
        self.assertFalse(any("/pulls/10/commits" in str(call["args"]) for call in calls))

    def test_non_ancestor_revision_rejects_publication(self):
        result, post, _ = self.invoke(NEWER, merge_base=OTHER)
        self.assertEqual(result.returncode, 65, result.stderr)
        self.assertIsNone(post)

    def test_compare_failure_rejects_without_fallback(self):
        result, post, _ = self.invoke(NEWER, compare_failure=True)
        self.assertEqual(result.returncode, 65, result.stderr)
        self.assertIsNone(post)

    def test_uppercase_sha_on_same_head_is_normalized(self):
        result, post, _ = self.invoke(REVIEWED, reviewed=REVIEWED.upper())
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assert_post(post)

    def test_uppercase_sha_with_new_head_is_normalized(self):
        result, post, _ = self.invoke(NEWER, reviewed=REVIEWED.upper())
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assert_post(post)


if __name__ == "__main__":
    unittest.main()
