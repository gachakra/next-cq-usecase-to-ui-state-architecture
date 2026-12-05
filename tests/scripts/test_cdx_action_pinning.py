"""All external workflow actions must be pinned to a full commit SHA.

This checks the repository's current unquoted uses syntax, including step
and job calls. It is a regression check, not a replacement for GitHub's
repository-level SHA pinning policy or upstream provenance review.
"""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[2]


class ActionPinningTests(unittest.TestCase):
    def test_external_workflow_references_use_full_sha(self):
        checked = 0
        for path in sorted((ROOT / ".github/workflows").glob("*.y*ml")):
            for line in path.read_text().splitlines():
                match = re.match(r"^\s*(?:-\s+)?uses:\s*(.*)$", line)
                if not match:
                    continue
                reference = match.group(1).split(" #", 1)[0].strip().strip("'\"")
                if reference.startswith("./"):
                    continue
                with self.subTest(workflow=path.name, reference=reference):
                    self.assertRegex(reference, r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.\-/]+)?@[0-9a-f]{40}$")
                checked += 1
        self.assertGreater(checked, 0)


if __name__ == "__main__":
    unittest.main()
