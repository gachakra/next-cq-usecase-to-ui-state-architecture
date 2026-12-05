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
                 invalid=False, duplicate=False, divider=False, override=False,
                 suffix="", other_trailer=False, suffix_after_trailers=False,
                 tree_mismatch=False):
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
            if divider:
                message += "\n\n---\n\nBody after divider"
            suffix_block = "\n\n" + suffix if suffix else ""
            original_body = message + suffix_block
            expected_trailer = f"Co-authored-by: {name} <{email}>"
            input_trailers = []
            if other_trailer:
                input_trailers.append("Signed-off-by: Fixture <other@example.invalid>")
            if duplicate:
                input_trailers.append(expected_trailer)
            input_block = "\n\n" + "\n".join(input_trailers) if input_trailers else ""
            if suffix_after_trailers:
                message += input_block + suffix_block
            else:
                message = original_body + input_block
            expected_trailers = list(input_trailers)
            if enabled and name and email and expected_trailer not in expected_trailers:
                expected_trailers.append(expected_trailer)
            (root / "event.json").write_text(json.dumps({"inputs": {"commit_message": message}}))
            expected_tree = git("write-tree")
            env.update(COMMIT_MESSAGE=message, SOURCE_SHA=source,
                       MERGE_MAIN_SHA=main if merge else "",
                       EXPECTED_TREE_SHA="0" * 40 if tree_mismatch else expected_tree)

            if override:
                env["GIT_AUTHOR_NAME"] = "Unexpected identity"
            configured = step(f"Configure {role.capitalize()} Bot Git identity")
            if configured.returncode:
                self.assertTrue(invalid, configured.stderr)
                self.assertEqual(git("rev-parse", "HEAD"), source)
                self.assertEqual(git("ls-remote", "origin", "refs/heads/feature/task").split()[0], source)
                return
            result = step("Commit and push")
            if invalid:
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(git("rev-parse", "HEAD"), source)
                if email:
                    self.assertNotIn(email, result.stderr)
                self.assertEqual(git("ls-remote", "origin", "refs/heads/feature/task").split()[0], source)
                return
            self.assertEqual(result.returncode, 0, result.stderr)
            bot_name = custom or f"fixture-{role}[bot]"
            bot_email = f"12345+fixture-{role}[bot]@users.noreply.github.com"
            self.assertEqual(git("show", "-s", "--format=%an%n%ae%n%cn%n%ce"),
                             "\n".join((bot_name, bot_email, bot_name, bot_email)))
            self.assertEqual(git("rev-parse", "HEAD^{tree}"), expected_tree)
            parents = git("show", "-s", "--format=%P").split()
            self.assertEqual(parents, [source, main] if merge else [source])
            body = git("show", "-s", "--format=%B")
            expected_body = original_body
            if expected_trailers:
                expected_body += "\n\n" + "\n".join(expected_trailers)
            self.assertEqual(body, expected_body)
            # --no-divider is required for literal body lines containing "---".
            parsed = subprocess.run(
                ["git", "interpret-trailers", "--no-divider", "--parse"],
                cwd=repo, env=env, input=body + "\n", text=True,
                capture_output=True, check=True,
            ).stdout.splitlines()
            self.assertEqual(parsed, expected_trailers)
            self.assertEqual(body.count("Co-authored-by:"), int(enabled and bool(name and email)))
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

    def test_attribution_never_overrides_tree_integrity(self):
        for role in ROLES:
            for merge in (False, True):
                with self.subTest(role=role, merge=merge):
                    self.exercise(role, enabled=True, name=NAME, email=EMAIL,
                                  merge=merge, tree_mismatch=True, invalid=True)

    def test_divider_and_existing_trailer_preserve_entire_body(self):
        for role in ROLES:
            for merge in (False, True):
                for duplicate in (False, True):
                    with self.subTest(role=role, merge=merge, duplicate=duplicate):
                        self.exercise(role, enabled=True, name=NAME, email=EMAIL,
                                      merge=merge, divider=True, duplicate=duplicate)

    def test_literal_suffix_and_existing_trailer_block(self):
        for role in ROLES:
            for merge in (False, True):
                for suffix in ("#123", "# heading\n#123", "Conflicts:\n\tfile.txt",
                               "Conflicts:\n\tfirst\n\tsecond"):
                    for duplicate in (False, True):
                        with self.subTest(role=role, merge=merge, suffix=suffix, duplicate=duplicate):
                            self.exercise(role, enabled=True, name=NAME, email=EMAIL,
                                          merge=merge, divider=True, suffix=suffix,
                                          duplicate=duplicate)
                for duplicate in (False, True):
                    self.exercise(role, enabled=True, name=NAME, email=EMAIL, merge=merge,
                                  suffix="#123", other_trailer=True, duplicate=duplicate)

    def test_existing_trailers_before_literal_suffix(self):
        for role in ROLES:
            for merge in (False, True):
                for suffix in ("Conflicts:\n\tfile.txt", "Conflicts:\n\tfirst\n\tsecond",
                               "#123", "Conflicts:\n\tfile.txt\n\n#123"):
                    for other_trailer, duplicate in ((True, False), (False, True), (True, True)):
                        with self.subTest(role=role, merge=merge, suffix=suffix,
                                          other_trailer=other_trailer, duplicate=duplicate):
                            self.exercise(role, enabled=True, name=NAME, email=EMAIL,
                                          merge=merge, suffix=suffix, other_trailer=other_trailer,
                                          duplicate=duplicate, suffix_after_trailers=True)

    def test_email_component_boundaries(self):
        for role in ROLES:
            for email in ("a" * 64 + "@example.invalid", "a@" + "b" * 63 + ".invalid"):
                self.exercise(role, enabled=True, name=NAME, email=email)
            for email in ("a" * 65 + "@example.invalid", "a@" + "b" * 64 + ".invalid",
                          "12345+fixture[bot]@users.noreply.github.com"):
                self.exercise(role, enabled=True, name=NAME, email=email, invalid=True)
            self.exercise(role, enabled=True, name=NAME, email=EMAIL,
                          suffix="reserved\x1fcharacter", invalid=True)

    def test_github_noreply_and_git_name_normalization(self):
        # Git versions differ in how they normalize punctuation at the edge of an ident.
        # Either preserve the requested name exactly or reject before commit.
        custom = "Fixture Bot Jr."
        resolved = subprocess.check_output(
            ["git", "-c", f"user.name={custom}", "-c", "user.email=fixture@example.invalid",
             "var", "GIT_AUTHOR_IDENT"],
            env={k: v for k, v in os.environ.items() if not k.startswith("GIT_")},
            text=True,
        ).rsplit(" ", 2)[0]
        invalid = resolved != f"{custom} <fixture@example.invalid>"
        for role in ROLES:
            for merge in (False, True):
                self.exercise(role, custom=custom, merge=merge, invalid=invalid)
            self.exercise(role, enabled=True, name=NAME,
                          email="12345+fixture@users.noreply.github.com")
            self.exercise(role, override=True, invalid=True)

    def test_invalid_identity_fails_without_commit(self):
        for role in ROLES:
            self.exercise(role, custom="Bad\nName", invalid=True)
            self.exercise(role, enabled=True, name=NAME, invalid=True)
            self.exercise(role, enabled=True, name=NAME, email="bad\n@example.invalid", invalid=True)
            self.exercise(role, enabled=True, name="Bad <Name>", email=EMAIL, invalid=True)
            for email in ("fixture@.", "fixture@-example.invalid", "fixture@example-.invalid",
                          "fixture@example..invalid", "fixture..role@example.invalid",
                          "fixture@example", "fixture@@example.invalid"):
                with self.subTest(role=role, email=email):
                    self.exercise(role, enabled=True, name=NAME, email=email, invalid=True)


if __name__ == "__main__":
    unittest.main()
