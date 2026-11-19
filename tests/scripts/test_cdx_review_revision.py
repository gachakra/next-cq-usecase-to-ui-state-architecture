"""Regression tests for posting reviews against an explicit, non-moving commit.

Execute the exact GitHub Actions review-create shell step with a fake GitHub CLI.
No GitHub credentials, remote writes, or workflow dispatch are used.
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


def create_review_script():
    lines = WORKFLOW.read_text().splitlines()
    start = lines.index("      - name: Create review")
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
if "--method" in args:
    Path(os.environ["FAKE_CAPTURE"]).write_text(json.dumps(args))
elif "--paginate" in args:
    print(os.environ.get("FAKE_HISTORY", ""))
else:
    print(os.environ["FAKE_HEAD"])
"""


class ReviewRevisionTests(unittest.TestCase):
    def invoke(self, head, history):
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            gh = tmp / "gh"
            gh.write_text(FAKE_GH)
            gh.chmod(0o755)
            capture = tmp / "capture.json"
            environment = dict(
                os.environ,
                PATH=f"{directory}:{os.environ['PATH']}",
                GH_TOKEN="test-token-not-real",
                GH_REPO="test/project",
                PR_NUMBER="10",
                REVIEW_BODY="Independent review details",
                REVIEWED_SHA=REVIEWED,
                FAKE_HEAD=head,
                FAKE_HISTORY=history,
                FAKE_CAPTURE=str(capture),
            )
            result = subprocess.run(
                ["bash", "-euo", "pipefail", "-c", create_review_script()],
                cwd=ROOT,
                env=environment,
                capture_output=True,
                text=True,
                check=False,
            )
            args = json.loads(capture.read_text()) if capture.exists() else None
            return result, args

    def test_same_head_anchors_review(self):
        result, args = self.invoke(REVIEWED, REVIEWED)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("commit_id=" + REVIEWED, args)
        body = next(arg[5:] for arg in args if arg.startswith("body="))
        self.assertIn(REVIEWED, body)
        self.assertNotIn("subsequent changes are not covered", body)

    def test_newer_head_allows_old_review_with_explicit_scope(self):
        result, args = self.invoke(NEWER, REVIEWED + "\n" + NEWER)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("commit_id=" + REVIEWED, args)
        body = next(arg[5:] for arg in args if arg.startswith("body="))
        self.assertIn(REVIEWED, body)
        self.assertIn(NEWER, body)
        self.assertIn("subsequent changes are not covered", body)

    def test_removed_revision_rejects_publication(self):
        result, args = self.invoke(NEWER, OTHER + "\n" + NEWER)
        self.assertEqual(result.returncode, 65, result.stderr)
        self.assertIsNone(args)


if __name__ == "__main__":
    unittest.main()
