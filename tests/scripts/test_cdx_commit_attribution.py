"""Execute the actual publication steps with disposable local Git repositories."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[2]
ROLES = ("develop", "design")
EMAIL = "fixture+role.&&!@example.invalid"
NAME = "Fixture Collaborator"


def workflow_step(role, name):
    workflow = (ROOT / f".github/workflows/cdx-{role}.yml").read_text()
    step = workflow.split("      - name: " + name + "\n", 1)[1]
    return textwrap.dedent(step.split("        run: |\n", 1)[1].split("\n      - name:", 1)[0])


class CommitAttributionTest(unittest.TestCase):
    def exercise(self, role, *, custom="", enabled=False, name="", email="", merge=False,
                 invalid=False, duplicate=False):
        with tempfile.TemporaryDirectory(prefix="cdx-attribution-") as directory:
            root = Path(directory)
            repo = root / "task"
            origin = root / "origin.git"
            env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
            env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL="/dev/null",
                       APP_SLUG=f"fixture-{role}", BOT_AUTHOR_NAME=custom,
                       CO_AUTHOR_ENABLED=str(enabled).lower(), CO_AUTHOR_NAME=name,
                       CO_AUTHOR_EMAIL=email, BRANCH_NAME="feature/task", GH_TOKEN="fixture",
                       GITHUB_OUTPUT=str(root / "output"), GITHUB_EVENT_PATH=str(root / "event.json"))
            gh = root / "gh"
            gh.write_text("#!/bin/sh\ncase \"$1\" in api) echo 12345;; auth) exit 0;; *) exit 1;; esac\n")
            gh.chmod(0o755)
            env["PATH"] = str(root) + os.pathsep + env["PATH"]
            repo.mkdir()

            def git(*args):
                result = subprocess.run(["git", *args], cwd=repo, env=env,
                                        text=True, capture_output=True, check=True)
                return result.stdout.strip()

            def step(name):
                return subprocess.run(["bash", "-c", workflow_step(role, name)],
                                      cwd=repo, env=env, text=True, capture_output=True)

            git("init", "-q", "--bare", str(origin))
            git("init", "-q", "-b", "main")
            git("config", "user.name", "Initial")
            git("config", "user.email", "initial@example.invalid")
            git("commit", "--allow-empty", "-qm", "initial")
            source = git("rev-parse", "HEAD")
            git("branch", "feature/task")
            if merge:
                git("commit", "--allow-empty", "-qm", "main advancement")
            main = git("rev-parse", "HEAD")
            git("remote", "add", "origin", str(origin))
            git("push", "origin", "main", "feature/task")
            git("switch", "feature/task")
            (repo / "change.txt").write_text("fixture\n")
            git("add", "change.txt")
            message = "test: publish fixture\n\nMultiline body"
            expected_trailer = f"Co-authored-by: {NAME} <{EMAIL}>"
            if duplicate:
                message += "\n\n" + expected_trailer
            (root / "event.json").write_text(json.dumps({"inputs": {"commit_message": message}}))
            env.update(COMMIT_MESSAGE=message, SOURCE_SHA=source,
                       MERGE_MAIN_SHA=main if merge else "",
                       EXPECTED_TREE_SHA=git("write-tree") if merge else "")

            configured = step(f"Configure {role.capitalize()} Bot Git identity")
            if configured.returncode:
                self.assertTrue(invalid, configured.stderr)
                self.assertEqual(git("rev-parse", "HEAD"), source)
                return
            result = step("Commit and push")
            if invalid:
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(git("rev-parse", "HEAD"), source)
                self.assertNotIn(email, result.stderr) if email else None
                return
            self.assertEqual(result.returncode, 0, result.stderr)
            bot_name = custom or f"fixture-{role}[bot]"
            bot_email = f"12345+fixture-{role}[bot]@users.noreply.github.com"
            self.assertEqual(git("show", "-s", "--format=%an%n%ae%n%cn%n%ce"),
                             "\n".join((bot_name, bot_email, bot_name, bot_email)))
            parents = git("show", "-s", "--format=%P").split()
            self.assertEqual(parents, [source, main] if merge else [source])
            body = git("show", "-s", "--format=%B")
            self.assertIn("Multiline body", body)
            self.assertEqual(body.count("Co-authored-by:"), int(enabled and bool(name and email)))
            if enabled and name and email:
                self.assertIn(expected_trailer, body)
            self.assertEqual(git("ls-remote", "origin", "refs/heads/feature/task").split()[0],
                             git("rev-parse", "HEAD"))

    def test_optional_attribution_and_both_commit_paths(self):
        for role in ROLES:
            for merge in (False, True):
                with self.subTest(role=role, merge=merge):
                    self.exercise(role, custom="Fixture Bot", enabled=True, name=NAME,
                                  email=EMAIL, merge=merge)
            self.exercise(role, enabled=False, name=NAME, email=EMAIL)
            self.exercise(role, enabled=True)
            self.exercise(role, custom="Fixture Bot", enabled=True, name=NAME,
                          email=EMAIL, duplicate=True)

    def test_invalid_identity_fails_without_commit(self):
        for role in ROLES:
            self.exercise(role, custom="Bad\nName", invalid=True)
            self.exercise(role, enabled=True, name=NAME, invalid=True)
            self.exercise(role, enabled=True, name=NAME, email="bad\n@example.invalid", invalid=True)
            self.exercise(role, enabled=True, name="Bad <Name>", email=EMAIL, invalid=True)


if __name__ == "__main__":
    unittest.main()
