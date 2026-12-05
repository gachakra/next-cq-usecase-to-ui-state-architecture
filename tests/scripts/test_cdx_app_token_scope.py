"""Regression checks for explicit App installation and operation scope."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[2]


class AppTokenScopeTests(unittest.TestCase):
    def test_tokens_are_repository_bound_and_never_request_issues_or_workflows(self):
        for role in ("develop", "design", "review"):
            text = (ROOT / ".github/workflows" / f"cdx-{role}.yml").read_text()
            tokens = re.findall(
                r"(?m)^        uses: actions/create-github-app-token@[0-9a-f]{40}[^\n]*\n"
                r"        with:\n((?:          [^\n]*\n)+)", text)
            self.assertTrue(tokens, role)
            self.assertEqual(len(tokens), text.count("uses: actions/create-github-app-token@"))
            for token in tokens:
                with self.subTest(role=role):
                    self.assertIn("owner: ${{ github.repository_owner }}", token)
                    self.assertIn("repositories: ${{ github.event.repository.name }}", token)
                    self.assertNotRegex(token, r"(?m)^\s+permission-(?:issues|workflows):")
                    self.assertRegex(token, r"(?m)^\s+permission-(?:contents|pull-requests): (?:read|write)$")

    def test_patch_token_requests_pr_write_only_when_needed(self):
        for role in ("develop", "design"):
            text = (ROOT / ".github/workflows" / f"cdx-{role}.yml").read_text()
            job = text.split("  apply-development:\n", 1)[1].split("\n  manage-pull-request:", 1)[0]
            self.assertIn("permission-contents: write", job)
            self.assertIn("permission-pull-requests: ${{ inputs.create_pull_request && 'write' || '' }}", job)

    def test_identity_checks_have_no_write_permissions(self):
        for role in ("develop", "design", "review"):
            text = (ROOT / ".github/workflows" / f"cdx-{role}.yml").read_text()
            job = text.split(f"  verify-{role}-bot:\n", 1)[1].split("\n  verify-dispatch-helper:", 1)[0]
            self.assertNotRegex(job, r"(?m)^\s+permission-[\w-]+: write$")
            self.assertIn("permission-pull-requests: read" if role == "review"
                          else "permission-contents: read", job)


if __name__ == "__main__":
    unittest.main()
