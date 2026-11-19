"""Test inline and oversized Git Blob patch transport without network access.

Only the transport is staged with the authenticated local gh actor.
Git publication, branch/SHA guards and Designer protected-path checks remain
with the GitHub App workflow, using its actual Apply submitted patch shell.
"""

import base64
import gzip
import json
import os
from pathlib import Path
import random
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[2]
ROLES = ("develop", "design")
BLOB_SHA = "a" * 40

FAKE_GH = r'''#!/usr/bin/env python3
import base64
import gzip
import json
import os
from pathlib import Path
import sys

args = sys.argv[1:]
with open(os.environ["TEST_CALLS"], "a", encoding="utf-8") as output:
    # Never log the inline payload or raw compressed blob.
    recorded = [x.split("=", 1)[0] + "=<data>" if x.startswith("patch_gzip_base64=") else x for x in args]
    output.write(json.dumps(recorded) + "\n")

if args == ["auth", "status"]:
    sys.exit(0)
if args == ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]:
    print("acme/demo")
    sys.exit(0)
if args[:3] == ["api", "--method", "POST"]:
    assert args[3] == "repos/acme/demo/git/blobs", args
    assert args[4] == "--input" and args[6:] == ["--jq", ".sha"], args
    body = json.loads(Path(args[5]).read_text())
    assert body["encoding"] == "base64"
    compressed = base64.b64decode(body["content"], validate=True)
    assert gzip.decompress(compressed).startswith(b"diff --git ")
    if os.getenv("TEST_FAIL_UPLOAD") == "yes":
        sys.exit(1)
    if os.getenv("TEST_BAD_BLOB_SHA") == "yes":
        print("not-a-sha")
        sys.exit(0)
    Path(os.environ["TEST_BLOB"]).write_bytes(compressed)
    print("a" * 40)
    sys.exit(0)
if args[:3] == ["api", "--method", "GET"]:
    assert args[3] == "repos/acme/demo/git/blobs/" + "a" * 40
    assert args[4:] == ["--jq", ".content"]
    print(base64.b64encode(Path(os.environ["TEST_BLOB"]).read_bytes()).decode())
    sys.exit(0)
if args[:2] == ["workflow", "run"] and args[2] in ("cdx-develop.yml", "cdx-design.yml"):
    sys.exit(0)
sys.exit("Unexpected gh command: " + repr(args))
'''


def apply_step(role):
    """Read the real Actions shell instead of recreating its behavior."""
    content = (ROOT / ".github/workflows" / f"cdx-{role}.yml").read_text()
    suffix = content.split("      - name: Apply submitted patch\n", 1)[1]
    script = suffix.split("        run: |\n", 1)[1].split("\n      - name:", 1)[0]
    return textwrap.dedent(script)


class PatchTransportTest(unittest.TestCase):

    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="cdx-patch-transport-")
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.repository = self.directory / "task"
        self.repository.mkdir()
        self.run_git("init", "--quiet", "--initial-branch=main")
        (self.repository / "original.txt").write_text("original\n")
        self.run_git("add", "original.txt")
        self.run_git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                     "commit", "--quiet", "-m", "Original")
        self.run_git("switch", "-q", "-c", "feature/task")
        (self.directory / "gh").write_text(FAKE_GH)
        (self.directory / "gh").chmod(0o755)
        self.calls = self.directory / "calls.jsonl"
        self.blob = self.directory / "compressed-blob.gz"
        self.environment = {**os.environ,
            "PATH": str(self.directory) + os.pathsep + os.environ["PATH"],
            "TEST_CALLS": str(self.calls),
            "TEST_BLOB": str(self.blob),
            "GH_REPO": "acme/demo",
            "GH_TOKEN": "fixture-app-token",
            "RUNNER_TEMP": str(self.directory),
        }

    def run_git(self, *args):
        result = subprocess.run(["git", *args], cwd=self.repository,
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout.strip()

    def commands(self):
        if not self.calls.exists():
            return []
        return [json.loads(line) for line in self.calls.read_text().splitlines()]

    def invoke(self, role, extra=None, args=None):
        return subprocess.run(["bash", str(ROOT / "scripts" / f"cdx-{role}.sh"),
                               "feature/task", "test: publish patch", *(args or [])],
                              cwd=self.repository, env={**self.environment, **(extra or {})},
                              capture_output=True, text=True)

    def edit(self, large=False):
        if large:
            # Deterministic, incompressible enough to exceed the old 55K limit.
            data = base64.b64encode(random.Random(7).randbytes(90000)).decode()
            (self.repository / "package-lock-like.txt").write_text(data + "\n")
        else:
            (self.repository / "note.txt").write_text("small change\n")

    def pending_patch(self):
        self.run_git("add", "-A")
        patch = subprocess.check_output(["git", "diff", "--cached", "--binary", "HEAD"],
                                        cwd=self.repository)
        self.run_git("reset", "--hard", "HEAD")
        return patch

    def test_small_patch_keeps_existing_inline_workflow_input(self):
        for role in ROLES:
            with self.subTest(role=role):
                self.edit()
                result = self.invoke(role)
                self.assertEqual(result.returncode, 0, result.stderr)
                calls = self.commands()
                self.assertEqual(len(calls), 2)
                self.assertEqual(calls[0], ["auth", "status"])
                dispatch = calls[-1]
                self.assertIn("patch_gzip_base64=<data>", dispatch)
                self.assertFalse(any(x.startswith("patch_blob_sha=") for x in dispatch))
                self.assertNotIn("api", dispatch)
                (self.repository / "note.txt").unlink()
                self.calls.unlink()

    def test_large_patch_stages_one_blob_then_dispatches_sha_once(self):
        for role in ROLES:
            with self.subTest(role=role):
                self.edit(large=True)
                result = self.invoke(role)
                self.assertEqual(result.returncode, 0, result.stderr)
                calls = self.commands()
                self.assertEqual([c[0] for c in calls],
                                 ["auth", "repo", "api", "workflow"])
                self.assertEqual(calls[2][1:4], ["--method", "POST",
                                                  "repos/acme/demo/git/blobs"])
                self.assertIn("patch_blob_sha=" + BLOB_SHA, calls[-1])
                self.assertFalse(any(x.startswith("patch_gzip_base64=")
                                     for x in calls[-1]))
                self.assertIn(b"package-lock-like.txt",
                              gzip.decompress(self.blob.read_bytes()))
                self.assertIn("Dispatched CDX", result.stdout)
                (self.repository / "package-lock-like.txt").unlink()
                self.calls.unlink()

    def test_megabyte_binary_patch_avoids_process_argv_limit(self):
        """A real 900KB binary must take Blob route before argv-size failure.

        The reviewer's reproduction failed before Fake gh saw a Blob upload.
        This test exercises both original helpers and retains the raw patch.
        """
        for role in ROLES:
            with self.subTest(role=role):
                binary = random.Random(173).randbytes(900_000)
                path = self.repository / "oversized-binary.bin"
                path.write_bytes(binary)
                self.calls.unlink(missing_ok=True)
                result = self.invoke(role)
                self.assertEqual(result.returncode, 0, result.stderr)
                calls = self.commands()
                self.assertEqual([c[0] for c in calls], ["auth", "repo", "api", "workflow"])
                self.assertIn("patch_blob_sha=" + BLOB_SHA, calls[-1])
                self.assertFalse(any(x.startswith("patch_gzip_base64=") for x in calls[-1]))
                self.assertIn(b"GIT binary patch", gzip.decompress(self.blob.read_bytes()))
                self.assertIn(b"oversized-binary.bin", gzip.decompress(self.blob.read_bytes()))
                path.unlink()
                self.calls.unlink()

    def test_blob_upload_failure_does_not_dispatch(self):
        self.edit(large=True)
        for setting in ({"TEST_FAIL_UPLOAD": "yes"}, {"TEST_BAD_BLOB_SHA": "yes"}):
            with self.subTest(setting=setting):
                self.calls.unlink(missing_ok=True)
                result = self.invoke("develop", setting)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(any(c[0] == "workflow" for c in self.commands()))

    def test_workflow_restores_blob_and_inline_data_and_preserves_git_patch(self):
        for role in ROLES:
            for mode in ("inline", "blob"):
                with self.subTest(role=role, mode=mode):
                    self.edit()
                    patch = self.pending_patch()
                    compressed = gzip.compress(patch)
                    self.blob.write_bytes(compressed)
                    self.calls.unlink(missing_ok=True)
                    env = {**self.environment,
                           "PATCH_GZIP_BASE64": base64.b64encode(compressed).decode()
                           if mode == "inline" else "",
                           "PATCH_BLOB_SHA": BLOB_SHA if mode == "blob" else ""}
                    result = subprocess.run(["bash", "-c", apply_step(role)],
                                            cwd=self.repository, env=env,
                                            capture_output=True, text=True)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual((self.repository / "note.txt").read_text(), "small change\n")
                    self.assertIn("note.txt", self.run_git("diff", "--cached", "--name-only"))
                    reads = [c for c in self.commands() if c[:3] == ["api", "--method", "GET"]]
                    self.assertEqual(len(reads), 1 if mode == "blob" else 0)
                    self.run_git("reset", "--hard", "HEAD")
                    self.calls.unlink(missing_ok=True)

    def test_real_helper_preserves_large_binary_patch_through_blob_and_workflow_apply(self):
        """Reproduce Reviewer P2 using real binary diff bytes, not synthesized text."""
        for role in ROLES:
            with self.subTest(role=role):
                binary = random.Random(27).randbytes(90000)
                filename = "fixture-image.bin"
                (self.repository / filename).write_bytes(binary)
                original_patch = self.pending_patch()
                self.assertIn(b"GIT binary patch", original_patch)
                # reset --hard removes a staged new binary fixture; recreate
                # identical untracked bytes before invoking the real helper.
                (self.repository / filename).write_bytes(binary)
                self.calls.unlink(missing_ok=True)

                dispatched = self.invoke(role)
                self.assertEqual(dispatched.returncode, 0, dispatched.stderr)
                actions = self.commands()
                self.assertEqual([c[0] for c in actions], ["auth", "repo", "api", "workflow"])
                stored_patch = gzip.decompress(self.blob.read_bytes())
                # The terminal blank line after the binary patch must survive intact.
                self.assertEqual(stored_patch, original_patch)
                self.assertTrue(stored_patch.endswith(b"\n\n"))

                # Actions checks out SOURCE_SHA without the local untracked
                # file. Simulate that clean working tree before git apply.
                (self.repository / filename).unlink()
                self.calls.unlink(missing_ok=True)
                env = {**self.environment, "PATCH_GZIP_BASE64": "",
                       "PATCH_BLOB_SHA": BLOB_SHA}
                applied = subprocess.run(["bash", "-c", apply_step(role)],
                                         cwd=self.repository, env=env,
                                         capture_output=True, text=True)
                self.assertEqual(applied.returncode, 0, applied.stderr)
                self.assertEqual((self.repository / filename).read_bytes(), binary)
                self.assertIn(filename, self.run_git("diff", "--cached", "--name-only"))
                self.run_git("reset", "--hard", "HEAD")
                (self.repository / filename).unlink(missing_ok=True)
                self.calls.unlink(missing_ok=True)

    def test_inline_threshold_also_respects_total_payload_with_pr_body(self):
        """Reviewer P3: a medium patch plus a large PR body requires Blob."""
        for role in ROLES:
            with self.subTest(role=role):
                (self.repository / "fixture.bin").write_bytes(random.Random(21).randbytes(36000))
                self.calls.unlink(missing_ok=True)
                body = "b" * 20000
                result = self.invoke(role, args=["--pr-title", "Test PR", "--pr-body", body])
                self.assertEqual(result.returncode, 0, result.stderr)
                actions = self.commands()
                self.assertEqual([c[0] for c in actions], ["auth", "repo", "api", "workflow"])
                self.assertIn("patch_blob_sha=" + BLOB_SHA, actions[-1])
                self.assertIn("pull_request_body=" + body, actions[-1])
                (self.repository / "fixture.bin").unlink()
                self.calls.unlink()

    def test_oversized_metadata_rejected_before_blob_upload(self):
        for role in ROLES:
            with self.subTest(role=role):
                self.edit()
                self.calls.unlink(missing_ok=True)
                result = self.invoke(role, args=["--pr-title", "Title",
                                                  "--pr-body", "x" * 62000])
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("metadata exceeds", result.stderr)
                self.assertEqual([c[0] for c in self.commands()], ["auth"])
                (self.repository / "note.txt").unlink()
                self.calls.unlink()

    def test_workflows_demand_exactly_one_patch_source(self):
        for role in ROLES:
            content = (ROOT / ".github/workflows" / f"cdx-{role}.yml").read_text()
            self.assertIn("patch_blob_sha:", content)
            self.assertIn('if [[ -n "$PATCH_BLOB_SHA" ]]; then', content)
            self.assertIn('! "$PATCH_BLOB_SHA" =~ ^[0-9a-f]{40}$', content)
            self.assertIn('-n "$PATCH_GZIP_BASE64"', content)
            self.assertIn("A patch input is required.", content)
            self.assertIn("steps." + role + "-token.outputs.token", content)


if __name__ == "__main__":
    unittest.main()
