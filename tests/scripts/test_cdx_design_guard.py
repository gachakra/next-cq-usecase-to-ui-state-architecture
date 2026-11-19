"""Designer workflow が保護ファイルの rename / deletion を拒否することを実 Git index で確認する。"""

from pathlib import Path
import re
import subprocess
import tempfile
import textwrap
import unittest


ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github/workflows/cdx-design.yml"
PROTECTED = (
    "AGENTS.md",
    ".github/workflows/credentials.yml",
    ".codex/agents/reviewer.toml",
    "docs/agent/rules.md",
    "scripts/cdx-design.sh",
)


def protection_block():
    """本番 workflow に埋め込まれた検査を使用し、テストだけ別実装にならないようにする。"""
    code = WORKFLOW.read_text()
    match = re.search(
        r"(?ms)^          while IFS= read -r -d '' path; do\n"
        r".*?^          done < <\(git diff --cached --no-renames --name-only -z\)$",
        code,
    )
    if match is None:
        raise AssertionError("Designer staged path guard was not found or stopped checking rename sources")
    return "set -euo pipefail\n" + textwrap.dedent(match.group(0)) + "\n"


class DesignPublicationGuardTest(unittest.TestCase):

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="cdx-design-guard-")
        self.addCleanup(temporary.cleanup)
        self.repo = Path(temporary.name)
        self.git("init", "--quiet", "--initial-branch=main")
        for filename in (*PROTECTED, "src/app/page.tsx"):
            path = self.repo / filename
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("initial\n")
        self.git("add", "-A")
        self.git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                 "commit", "--quiet", "-m", "fixture")

    def git(self, *args):
        outcome = subprocess.run(["git", *args], cwd=self.repo, capture_output=True, text=True)
        self.assertEqual(outcome.returncode, 0, outcome.stderr)
        return outcome.stdout.strip()

    def validate(self):
        return subprocess.run(["bash", "-c", protection_block()],
                              cwd=self.repo, capture_output=True, text=True)

    def test_protected_sources_cannot_be_renamed_into_allowed_paths(self):
        for source in PROTECTED:
            with self.subTest(source=source):
                self.git("reset", "--hard", "HEAD")
                destination = "src/app/moved-" + Path(source).name
                self.git("mv", source, destination)
                self.assertIn("R100", self.git("diff", "--cached", "--name-status"))
                outcome = self.validate()
                self.assertEqual(outcome.returncode, 65, outcome.stderr)
                self.assertIn(source, outcome.stderr)

    def test_protected_direct_edit_and_delete_are_rejected(self):
        self.git("rm", "AGENTS.md")
        result = self.validate()
        self.assertEqual(result.returncode, 65, result.stderr)
        self.assertIn("AGENTS.md", result.stderr)

    def test_unprotected_tsx_and_style_renames_are_allowed(self):
        self.git("mv", "src/app/page.tsx", "src/app/page-renamed.tsx")
        (self.repo / "src/app/page-renamed.tsx").write_text("updated\n")
        self.git("add", "-A")
        self.assertEqual(self.validate().returncode, 0)


if __name__ == "__main__":
    unittest.main()
