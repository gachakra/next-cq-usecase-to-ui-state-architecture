"""Free-text inputs must not appear in the Actions environment log."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ("cdx-develop.yml", "cdx-design.yml", "cdx-review.yml")


class PublicationLogTests(unittest.TestCase):
    def test_workflow_does_not_export_raw_publication_text(self):
        for name in WORKFLOWS:
            content = (ROOT / ".github/workflows" / name).read_text()
            self.assertNotRegex(content, r"(?m)^\s+\w+: \$\{\{ inputs\.(?:commit_message|pull_request_title|pull_request_body|comment_body|review_body|review_comments|review_event|reviewed_base_ref|reviewed_base_sha|patch_gzip_base64|patch_blob_sha) \}\}$")
            self.assertIn("GITHUB_EVENT_PATH", content)

    def test_workflow_has_no_unindented_shell_fragments(self):
        for name in WORKFLOWS:
            content = (ROOT / ".github/workflows" / name).read_text()
            for line in content.splitlines():
                if line and not line.startswith((" ", "#")):
                    self.assertRegex(line, r"^(name|on|permissions|jobs):(?:\s.*)?$",
                                     name)

    def test_event_reader_preserves_literal_text_and_trailing_newlines(self):
        for name in WORKFLOWS:
            content = (ROOT / ".github/workflows" / name).read_text()
            match = re.search(r"(?ms)^          read_publication_input\(\) \{\n.*?^          \}\n", content)
            self.assertIsNotNone(match)
            function = textwrap.dedent(match.group(0))
            with tempfile.TemporaryDirectory() as directory:
                event = Path(directory) / "event.json"
                value = "日本語 $(not evaluated)\nline 2\n\n"
                event.write_text(json.dumps({"inputs": {"review_body": value}}))
                result = subprocess.run(
                    ["bash", "-eu", "-c", function + '\nread_publication_input review_body'],
                    env=dict(os.environ, GITHUB_EVENT_PATH=str(event)),
                    capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(result.stdout, value + ".")


if __name__ == "__main__":
    unittest.main()
