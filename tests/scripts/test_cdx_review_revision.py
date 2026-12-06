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
BASE = "d" * 40
INLINE = [{"path": "src/example.ts", "body": "Finding", "line": 7, "side": "RIGHT"}]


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
        "payload": json.load(sys.stdin) if "--input" in args else None,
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
    if "commit_id" in args[-1]:
        print(json.dumps({"user": os.environ["FAKE_OWNER"], "state": os.environ["FAKE_REVIEW_STATE"],
                          "commit_id": os.environ["FAKE_REVIEW_COMMIT"], "body": os.environ["FAKE_REVIEW_BODY"]}))
    else:
        print(os.environ["FAKE_OWNER"] + "\\t" + os.environ["FAKE_REVIEW_STATE"])
elif endpoint.endswith("/pulls/10"):
    if os.environ.get("GH_TOKEN") != os.environ["FAKE_APP_TOKEN"]:
        print("PR query must use the Reviewer App token", file=sys.stderr)
        sys.exit(84)
    if "--jq" in args:
        if args[-1] != ".head.sha":
            print("Unexpected PR projection", file=sys.stderr)
            sys.exit(86)
        print(os.environ["FAKE_HEAD"])
    elif "--silent" not in args:
        # Preserve exact bytes, including invalid UTF-8 and NUL.
        sys.stdout.buffer.write(Path(os.environ["FAKE_PR_RESPONSE_FILE"]).read_bytes())
        sys.stdout.buffer.flush()
        if os.environ.get("FAKE_PR_FAILURE") == "1":
            print("FIXTURE_RAW_API_DIAGNOSTIC", file=sys.stderr)
            sys.exit(1)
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
               owner="gachakra-cdx-review[bot]", review_state="COMMENTED",
               review_event="COMMENT", comments="", state="open", draft=False, auto_merge=False,
               base_ref="main", base_sha=BASE, reviewed_base_ref=None, reviewed_base_sha=None,
               old_body=None, old_commit=REVIEWED, pr_response=None, pr_failure=False):
        if pr_response is None:
            pr_response = json.dumps({
                "head": {"sha": head},
                "base": {"ref": base_ref, "sha": base_sha},
                "state": state,
                "draft": draft,
                "auto_merge": {"enabled_by": {"login": "fixture"}} if auto_merge else None,
            })
        bound = review_event != "COMMENT" or comments not in ("", "[]")
        if reviewed_base_ref is None:
            reviewed_base_ref = "main" if bound else ""
        if reviewed_base_sha is None:
            reviewed_base_sha = BASE if bound else ""
        if old_body is None:
            old_body = f"**Reviewed commit:** `{REVIEWED}`\n\nOriginal body"
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            gh = tmp / "gh"
            gh.write_text(FAKE_GH)
            gh.chmod(0o755)
            capture = tmp / "capture.json"
            calls = tmp / "gh-calls.jsonl"
            event = tmp / "event.json"
            response_file = tmp / "pr-response.bin"
            response_file.write_bytes(pr_response.encode("utf-8") if isinstance(pr_response, str) else pr_response)
            event.write_text(json.dumps({"inputs": {"review_body": "Independent review details",
                                                        "comment_body": "Independent comment",
                                                        "review_event": review_event,
                                                        "review_comments": comments,
                                                        "reviewed_base_ref": reviewed_base_ref,
                                                        "reviewed_base_sha": reviewed_base_sha}}))
            environment = dict(
                os.environ,
                PATH=f"{directory}:{os.environ['PATH']}",
                GH_TOKEN="review-app-test-token",
                APP_SLUG=slug,
                EXPECTED_LOGIN="gachakra-cdx-review[bot]",
                FAKE_OWNER=owner,
                FAKE_REVIEW_STATE=review_state,
                FAKE_PR_RESPONSE_FILE=str(response_file),
                FAKE_PR_FAILURE="1" if pr_failure else "0",
                FAKE_REVIEW_COMMIT=old_commit,
                FAKE_REVIEW_BODY=old_body,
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


    def test_formal_verdicts_for_current_ready_head(self):
        for verdict in ("APPROVE", "REQUEST_CHANGES"):
            with self.subTest(verdict=verdict):
                result, post, calls = self.invoke(REVIEWED, review_event=verdict)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assert_post(post)
                self.assertIn("event=" + verdict, post["args"])
                self.assertEqual(len(calls), 2)

    def test_formal_verdict_rejects_stale_closed_and_draft_targets(self):
        for verdict in ("APPROVE", "REQUEST_CHANGES"):
            for head, options in ((NEWER, {}), (REVIEWED, {"state": "closed"}),
                                  (REVIEWED, {"draft": True})):
                with self.subTest(verdict=verdict, head=head, options=options):
                    result, post, _ = self.invoke(head, review_event=verdict, **options)
                    self.assertEqual(result.returncode, 65, result.stderr)
                    self.assertIsNone(post)

    def test_approval_rejects_active_auto_merge(self):
        result, post, _ = self.invoke(REVIEWED, review_event="APPROVE", auto_merge=True)
        self.assertEqual(result.returncode, 65, result.stderr)
        self.assertIsNone(post)

    def test_bound_reviews_reject_missing_and_malformed_raw_pr_facts(self):
        valid = {"head": {"sha": REVIEWED}, "base": {"ref": "main", "sha": BASE},
                 "state": "open", "draft": False, "auto_merge": None}
        invalid = [json.dumps({k: v for k, v in valid.items() if k != field})
                   for field in valid]
        for field, values in (
            ("draft", ("false", "true", None, 0, [], {})),
            ("auto_merge", ("null", "false", False, 0, [])),
            ("head", (None, [], {}, {"sha": [REVIEWED]})),
            ("base", (None, [], {}, {"ref": "main"}, {"ref": ["main"], "sha": BASE})),
            ("state", (None, False, ["open"])),
        ):
            invalid.extend(json.dumps(dict(valid, **{field: value})) for value in values)
        invalid.extend(("not JSON", "[]", "null",
                        json.dumps(valid) + "\n{}",
                        json.dumps(valid)[:-1] + ', "draft": false}'))
        for verdict, comments in (("APPROVE", ""), ("REQUEST_CHANGES", ""),
                                  ("COMMENT", json.dumps(INLINE))):
            for response in invalid:
                with self.subTest(verdict=verdict, response=response):
                    result, post, calls = self.invoke(REVIEWED, review_event=verdict,
                                                      comments=comments, pr_response=response)
                    self.assertEqual(result.returncode, 65, result.stderr)
                    self.assertIsNone(post)
                    self.assertEqual(len(calls), 1)
                    self.assertNotIn("--method", calls[0]["args"])
                    self.assertNotIn("--jq", calls[0]["args"])

    def test_bound_reviews_reject_invalid_response_bytes(self):
        valid = json.dumps({
            "head": {"sha": REVIEWED}, "base": {"ref": "main", "sha": BASE},
            "state": "open", "draft": False, "auto_merge": None,
            "title": "FIXTURE_PRIVATE_RESPONSE",
        }).encode("utf-8")
        marker = b"FIXTURE_PRIVATE_RESPONSE"
        invalid = (
            valid.replace(b'"draft": false', b'"draft": fal\x00se'),
            valid.replace(marker, marker + b"\x00"),
            valid + b"\x00",
            valid.replace(marker, marker + b"\xff"),
            valid.replace(marker, marker + b"\xc3"),
            valid.replace(marker, marker + b"\xed\xa0\x80"),
            valid.decode("utf-8").encode("utf-16"),
        )
        for verdict, comments in (("APPROVE", ""), ("REQUEST_CHANGES", ""),
                                  ("COMMENT", json.dumps(INLINE))):
            for response in invalid:
                with self.subTest(verdict=verdict, response=response):
                    result, post, calls = self.invoke(REVIEWED, review_event=verdict,
                                                      comments=comments, pr_response=response)
                    self.assertEqual(result.returncode, 65, result.stderr)
                    self.assertIsNone(post)
                    self.assertEqual(len(calls), 1)
                    self.assertNotIn("--method", calls[0]["args"])
                    self.assertNotIn("FIXTURE_PRIVATE_RESPONSE", result.stdout + result.stderr)
                    self.assertNotIn("ignored null byte", result.stderr)

    def test_bound_reviews_accept_valid_utf8_response(self):
        valid = json.dumps({
            "head": {"sha": REVIEWED}, "base": {"ref": "main", "sha": BASE},
            "state": "open", "draft": False, "auto_merge": None,
            "title": "日本語のタイトル",
        }, ensure_ascii=False).encode("utf-8")
        result, post, _ = self.invoke(REVIEWED, review_event="APPROVE", pr_response=valid)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assert_post(post)
        self.assertNotIn("日本語のタイトル", result.stdout + result.stderr)

    def test_bound_reviews_reject_failed_api_with_valid_stdout(self):
        for verdict, comments in (("APPROVE", ""), ("REQUEST_CHANGES", ""),
                                  ("COMMENT", json.dumps(INLINE))):
            with self.subTest(verdict=verdict):
                result, post, calls = self.invoke(REVIEWED, review_event=verdict,
                                                  comments=comments, pr_failure=True)
                self.assertEqual(result.returncode, 65, result.stderr)
                self.assertIsNone(post)
                self.assertEqual(len(calls), 1)
                self.assertNotIn("FIXTURE_RAW_API_DIAGNOSTIC", result.stdout + result.stderr)

    def test_known_active_auto_merge_does_not_block_nonapproval(self):
        for verdict, comments in (("REQUEST_CHANGES", ""),
                                  ("COMMENT", json.dumps(INLINE))):
            result, post, _ = self.invoke(REVIEWED, review_event=verdict,
                                          comments=comments, auto_merge=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIsNotNone(post)

    def test_inline_comments_are_batched_with_verdict_and_revision(self):
        comments = [
            {"path": "src/example.ts", "body": "日本語 $(literal)\n\n", "line": 7, "side": "RIGHT"},
            {"path": "src/example.ts", "body": "Removed lines", "line": 12, "side": "LEFT",
             "start_line": 10, "start_side": "LEFT"},
        ]
        for verdict in ("COMMENT", "APPROVE", "REQUEST_CHANGES"):
            with self.subTest(verdict=verdict):
                result, post, calls = self.invoke(REVIEWED, review_event=verdict,
                                                  comments=json.dumps(comments))
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(post["token"], "review-app-test-token")
                self.assertEqual(post["payload"]["event"], verdict)
                self.assertEqual(post["payload"]["commit_id"], REVIEWED)
                self.assertEqual(post["payload"]["comments"], comments)
                self.assertTrue(post["payload"]["body"].endswith("Independent review details"))
                self.assertEqual(len(calls), 2)
                self.assertNotIn("日本語", result.stdout + result.stderr)

    def test_inline_comments_reject_stale_head(self):
        comments = [{"path": "src/example.ts", "body": "Finding", "line": 7, "side": "RIGHT"}]
        result, post, _ = self.invoke(NEWER, comments=json.dumps(comments))
        self.assertEqual(result.returncode, 65, result.stderr)
        self.assertIsNone(post)

    def test_malformed_inline_comments_and_verdict_never_call_github(self):
        comment = {"path": "src/example.ts", "body": "Finding", "line": 7, "side": "RIGHT"}
        for value in ("bad JSON", "{}", json.dumps([dict(comment, line=True)]),
                      json.dumps([dict(comment, side="UNKNOWN")]),
                      json.dumps([dict(comment, path="../private")]),
                      json.dumps([dict(comment, body=" ")]),
                      json.dumps([dict(comment, body="prefix\0suffix")]),
                      json.dumps([dict(comment, start_line=2)]),
                      json.dumps([dict(comment, start_line=8, start_side="RIGHT")]),
                      json.dumps([dict(comment, commit_id=OTHER)])):
            with self.subTest(value=value):
                result, post, calls = self.invoke(REVIEWED, comments=value)
                self.assertNotEqual(result.returncode, 0)
                self.assertIsNone(post)
                self.assertEqual(calls, [])
        result, post, calls = self.invoke(REVIEWED, review_event="DISMISS")
        self.assertNotEqual(result.returncode, 0)
        self.assertIsNone(post)
        self.assertEqual(calls, [])

    def test_verdict_review_cannot_be_edited(self):
        for state in ("APPROVED", "CHANGES_REQUESTED"):
            result, post, calls = self.invoke(REVIEWED, step="Verify review ownership",
                                              review_state=state)
            self.assertEqual(result.returncode, 65, result.stderr)
            self.assertIsNone(post)
            self.assertEqual(len(calls), 1)

    def test_bound_review_rejects_base_drift_and_missing_or_invalid_scope(self):
        for verdict, comments in (("APPROVE", ""), ("REQUEST_CHANGES", ""),
                                  ("COMMENT", json.dumps(INLINE))):
            for options in ({"base_sha": OTHER}, {"base_ref": "release"},
                            {"reviewed_base_ref": ""}, {"reviewed_base_sha": ""},
                            {"reviewed_base_ref": "../main"}, {"reviewed_base_sha": "short"}):
                with self.subTest(verdict=verdict, options=options):
                    result, post, _ = self.invoke(REVIEWED, review_event=verdict,
                                                  comments=comments, **options)
                    self.assertNotEqual(result.returncode, 0, result.stderr)
                    self.assertIsNone(post)

    def test_bound_review_records_base_and_normalizes_sha(self):
        result, post, _ = self.invoke(REVIEWED, review_event="APPROVE",
                                      reviewed_base_sha=BASE.upper())
        self.assertEqual(result.returncode, 0, result.stderr)
        body = self.assert_post(post)
        self.assertIn(f"**Reviewed base commit:** `{BASE}`", body)
        self.assertIn("**Reviewed base ref:** `main`", body)

    def test_plain_comment_remains_independent_of_base(self):
        result, post, _ = self.invoke(NEWER, base_ref="release", base_sha=OTHER)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("subsequent changes are not covered", self.assert_post(post))

    def test_update_preserves_generated_scope_without_republishing_old_body(self):
        prefix = (f"**Reviewed commit:** `{REVIEWED}`\n"
                  f"**PR HEAD before posting:** `{NEWER}` — subsequent changes are not covered by this review.")
        bound = (f"**Reviewed commit:** `{REVIEWED}`\n"
                 f"**Reviewed base ref:** `main`\n**Reviewed base commit:** `{BASE}`")
        for scope in (prefix, bound):
            result, post, calls = self.invoke(NEWER, step="Update review",
                                              old_body=scope + "\n\nOld text")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("body=" + scope + "\n\nIndependent review details", post["args"])
            self.assertEqual(len(calls), 2)

    def test_update_legacy_scope_is_not_invented_and_update_rechecks_ownership(self):
        result, post, _ = self.invoke(NEWER, step="Update review", old_body="Legacy body")
        self.assertEqual(result.returncode, 0, result.stderr)
        body = next(arg[5:] for arg in post["args"] if arg.startswith("body="))
        self.assertIn(REVIEWED, body)
        self.assertIn("Original scope details unavailable", body)
        self.assertNotIn(NEWER, body)
        for options in ({"owner": "another-bot[bot]"}, {"review_state": "APPROVED"},
                        {"old_commit": "invalid"}):
            result, post, _ = self.invoke(REVIEWED, step="Update review", **options)
            self.assertNotEqual(result.returncode, 0)
            self.assertIsNone(post)

    def test_duplicate_comment_fields_rejected_before_api(self):
        value = '[{"path":"src/example.ts","body":"first","body":"second","line":7,"side":"RIGHT"}]'
        result, post, calls = self.invoke(REVIEWED, comments=value)
        self.assertNotEqual(result.returncode, 0)
        self.assertIsNone(post)
        self.assertEqual(calls, [])


if __name__ == "__main__":
    unittest.main()
