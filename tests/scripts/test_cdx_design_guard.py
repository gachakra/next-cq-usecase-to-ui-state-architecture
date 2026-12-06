"""Exercise both trusted workflow path guards with real Git trees.

The fixture executes the exact production policy block; no duplicated
implementation or GitHub credentials are needed.
"""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[2]
ROLES = ("develop", "design")
PROTECTED = (
    "AGENTS.md",
    ".github/workflows/credentials.yml",
    ".codex/agents/reviewer.toml",
    "docs/agent/rules.md",
    "scripts/cdx-design.sh",
    "scripts/security/policy.py",
    "scripts/security/tests/publication_scanner_real.py",
    "tests/scripts/fixtures/fake_gitleaks.py",
    "tests/scripts/test_cdx_example.py",
)


def protection_block(role):
    workflow = ROOT / ".github/workflows" / f"cdx-{role}.yml"
    match = re.search(
        rf"(?ms)^          python3 - {role} <<'PY'\n"
        r".*?^          PY$",
        workflow.read_text(),
    )
    if match is None:
        raise AssertionError("Trusted workflow path guard not found")
    return "set -euo pipefail\n" + textwrap.dedent(match.group(0)) + "\n"


class DesignPublicationGuardTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="cdx-protected-guard-")
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        self.repo = self.directory / "repo"
        self.repo.mkdir()
        self.event = self.directory / "event.json"
        self.git("init", "--quiet", "--initial-branch=main")
        self.git("config", "user.name", "Fixture")
        self.git("config", "user.email", "fixture@example.invalid")
        for filename in (*PROTECTED, "src/app/page.tsx", "scripts/fixture-tool.mjs"):
            self.write(filename, "initial\n")
        self.git("add", "-A")
        self.git("commit", "--quiet", "-m", "fixture")
        self.initial = self.git("rev-parse", "HEAD")
        self.git("switch", "--quiet", "-c", "feature/task")

    def write(self, name, content):
        path = self.repo / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content)

    def git(self, *args):
        outcome = subprocess.run(["git", *args], cwd=self.repo,
                                 capture_output=True, text=True)
        self.assertEqual(outcome.returncode, 0, outcome.stderr)
        return outcome.stdout.strip()

    def validate(self, role, merge="", **env):
        self.event.write_text(json.dumps({"inputs": {"merge_main_sha": merge}}))
        return subprocess.run(["bash", "-c", protection_block(role)],
                              cwd=self.repo, capture_output=True, text=True,
                              env=dict(os.environ, GITHUB_EVENT_PATH=str(self.event), **env))

    def assert_blocked(self, role, merge="", **env):
        outcome = self.validate(role, merge, **env)
        self.assertEqual(outcome.returncode, 65, outcome.stderr)
        self.assertIn("Protected infrastructure publication blocked.", outcome.stderr)

    def test_protected_sources_cannot_be_renamed_into_allowed_paths(self):
        for source in PROTECTED:
            for role in ROLES:
                with self.subTest(source=source, role=role):
                    self.git("reset", "--hard", "HEAD")
                    self.git("mv", source, "src/app/moved-" + Path(source).name)
                    self.assert_blocked(role)

    def test_real_scanner_suite_is_protected_for_both_roles(self):
        path = "scripts/security/tests/publication_scanner_real.py"
        self.assertTrue((ROOT / path).is_file())
        for role in ROLES:
            with self.subTest(role=role):
                self.git("reset", "--hard", "HEAD")
                self.write(path, "changed\n")
                self.git("add", "-A")
                self.assert_blocked(role)
                self.git("reset", "--hard", "HEAD")
                self.git("rm", path)
                self.assert_blocked(role)

    def test_protected_direct_edit_delete_and_add_are_rejected(self):
        for role in ROLES:
            with self.subTest(role=role):
                self.git("reset", "--hard", "HEAD")
                self.write("AGENTS.md", "changed\n")
                self.git("add", "-A")
                self.assert_blocked(role)
                self.git("reset", "--hard", "HEAD")
                self.git("rm", "AGENTS.md")
                self.assert_blocked(role)
                self.git("reset", "--hard", "HEAD")
                self.write(".github/workflows/new.yml", "new\n")
                self.git("add", "-A")
                self.assert_blocked(role)

    def test_unprotected_tsx_and_style_renames_are_allowed(self):
        self.git("mv", "src/app/page.tsx", "src/app/page-renamed.tsx")
        self.write("src/app/page-renamed.tsx", "updated\n")
        self.git("add", "-A")
        for role in ROLES:
            self.assertEqual(self.validate(role).returncode, 0)

    def test_designer_existing_scripts_boundary_is_preserved(self):
        self.write("scripts/fixture-tool.mjs", "updated\n")
        self.git("add", "-A")
        self.assert_blocked("design")
        self.assertEqual(self.validate("develop").returncode, 0)

    def prepare_main_merge(self):
        self.write("src/app/page.tsx", "branch work\n")
        self.git("add", "-A")
        self.git("commit", "--quiet", "-m", "branch work")
        self.git("switch", "--quiet", "main")
        self.write("AGENTS.md", "trusted main change\n")
        self.git("rm", "scripts/cdx-design.sh")
        self.write(".github/workflows/new.yml", "trusted workflow\n")
        self.git("add", "-A")
        self.git("commit", "--quiet", "-m", "owner infrastructure update")
        main = self.git("rev-parse", "HEAD")
        self.git("update-ref", "refs/remotes/origin/main", main)
        self.git("switch", "--quiet", "feature/task")
        self.git("merge", "--no-commit", "--no-ff", main)
        return main

    def test_exact_main_inheritance_including_deletion_is_allowed(self):
        main = self.prepare_main_merge()
        for role in ROLES:
            with self.subTest(role=role):
                result = self.validate(role, main)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assert_blocked(role)  # not an ordinary patch

    def test_merge_cannot_invent_or_modify_protected_content(self):
        main = self.prepare_main_merge()
        self.write("AGENTS.md", "not the trusted main version\n")
        self.git("add", "-A")
        for role in ROLES:
            self.assert_blocked(role, main)

    def test_merge_cannot_modify_unchanged_protected_file(self):
        main = self.prepare_main_merge()
        self.write(".codex/agents/reviewer.toml", "new task changes\n")
        self.git("add", "-A")
        for role in ROLES:
            self.assert_blocked(role, main)

    def test_stale_main_and_invalid_inventory_fail_closed(self):
        main = self.prepare_main_merge()
        self.git("update-ref", "refs/remotes/origin/main", self.initial)
        for role in ROLES:
            self.assert_blocked(role, main)
        # Force Git to reject the index. No empty-inventory success.
        for role in ROLES:
            self.assert_blocked(role, GIT_INDEX_FILE=str(self.repo))


if __name__ == "__main__":
    unittest.main()
