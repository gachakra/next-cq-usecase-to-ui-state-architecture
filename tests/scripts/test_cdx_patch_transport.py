"""Test inline and oversized Git Blob patch transport without network access.

Only the transport is staged with the authenticated local gh actor.
Git publication, branch/SHA guards and Designer protected-path checks remain
with the GitHub App workflow, using its actual Apply submitted patch shell.
"""

import base64
import gzip
import hashlib
import json
import os
from pathlib import Path
import random
import shutil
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
import hashlib
import json
import os
from pathlib import Path
import sys

args = sys.argv[1:]
# Assert the actual transport before normalizing the fixture's recorded
# dispatch for existing semantic assertions. No patch in process arguments.
if args[:2] == ["workflow", "run"]:
    assert args[3:] == ["--ref", "main", "--repo",
                       "github.com/gachakra/next-cq-usecase-to-ui-state-architecture", "--json"], args
    inputs = json.load(sys.stdin)
    if "patch_gzip_base64" in inputs:
        patch = gzip.decompress(base64.b64decode(inputs["patch_gzip_base64"], validate=True))
        assert hashlib.sha256(patch).hexdigest() == inputs["patch_sha256"]
        # Private synthetic fixture only. Keep the dispatch log redacted.
        Path(os.environ["TEST_INLINE_PATCH"]).write_bytes(patch)
    args = args[:5] + [item for key, value in inputs.items()
                      for item in ("-f", key + "=" + value)]
with open(os.environ["TEST_CALLS"], "a", encoding="utf-8") as output:
    # Never log the inline payload or raw compressed blob.
    recorded = [x.split("=", 1)[0] + "=<data>" if x.startswith("patch_gzip_base64=") else x for x in args]
    output.write(json.dumps(recorded) + "\n")

if args == ["auth", "status"]:
    if os.environ.get("TEST_AUTH_FAILURE"):
        print("fixture auth stdout")
        print("fixture auth stderr", file=sys.stderr)
        sys.exit(int(os.environ["TEST_AUTH_FAILURE"]))
    sys.exit(0)
if args[:3] == ["api", "--method", "POST"]:
    assert args[3] == "repos/gachakra/next-cq-usecase-to-ui-state-architecture/git/blobs", args
    assert args[4] == "--input" and args[6:] == ["--jq", ".sha", "--hostname", "github.com"], args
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
        self.run_git("remote", "add", "origin", "git@github.com:gachakra/next-cq-usecase-to-ui-state-architecture.git")
        (self.directory / "gh").write_text(FAKE_GH)
        (self.directory / "gh").chmod(0o755)
        scanner = self.directory / "gitleaks"
        shutil.copyfile(ROOT / "tests/scripts/fixtures/fake_gitleaks.py", scanner)
        scanner.chmod(0o755)
        # Preserve transport-only regression coverage for opaque synthetic bytes.
        # This fixture copies the helper and stubs the Guard in an isolated
        # directory. The production helper has no flag or environment bypass.
        self.transport_scripts = self.directory / "transport-scripts"
        (self.transport_scripts / "security").mkdir(parents=True)
        for name in ("cdx-develop.sh", "cdx-design.sh", "cdx-workflow-input-size.mjs"):
            shutil.copyfile(ROOT / "scripts" / name, self.transport_scripts / name)
        shutil.copyfile(ROOT / "scripts/security/resolve-publication-repository.py",
                        self.transport_scripts / "security/resolve-publication-repository.py")
        for name in ("snapshot-publication.py", "publication_path_policy.py"):
            shutil.copyfile(ROOT / "scripts/security" / name,
                            self.transport_scripts / "security" / name)
        (self.transport_scripts / "security/check-publication.py").write_text(
            "import sys,argparse,gzip,hashlib,pathlib\n"
            "p=argparse.ArgumentParser()\n"
            "for key in ('patch','source-sha','index','compressed-output','expected-tree-sha'): p.add_argument('--'+key)\n"
            "a=p.parse_args();sys.stdin.buffer.read()\n"
            "data=pathlib.Path(a.patch).read_bytes()\n"
            "pathlib.Path(a.compressed_output).write_bytes(gzip.compress(data,mtime=0))\n"
            "print(hashlib.sha256(data).hexdigest())\n"
        )
        self.calls = self.directory / "calls.jsonl"
        self.blob = self.directory / "compressed-blob.gz"
        self.inline_patch = self.directory / "inline-patch"
        self.environment = {**os.environ,
            "PATH": str(self.directory) + os.pathsep + os.environ["PATH"],
            "TEST_CALLS": str(self.calls),
            "TEST_BLOB": str(self.blob),
            "TEST_INLINE_PATCH": str(self.inline_patch),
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

    def invoke(self, role, extra=None, args=None, transport_only=False,
               scope=("--all-changes",)):
        scripts = self.transport_scripts if transport_only else ROOT / "scripts"
        return subprocess.run(["bash", str(scripts / f"cdx-{role}.sh"),
                               "feature/task", "test: publish patch", *scope, *(args or [])],
                              cwd=self.repository, env={**self.environment, **(extra or {})},
                              capture_output=True, text=True)

    def edit(self, large=False):
        if large:
            # Deterministic, incompressible enough to exceed the old 55K limit.
            data = base64.b64encode(random.Random(7).randbytes(90000)).decode()
            (self.repository / "package-lock-like.txt").write_text(data + "\n")
        else:
            (self.repository / "note.txt").write_text("small change\n")

    def patch_event(self, patch, mode, digest=None, tree=None):
        event = self.directory / "event.json"
        event.write_text(json.dumps({"inputs": {
            "patch_gzip_base64": base64.b64encode(gzip.compress(patch)).decode()
            if mode == "inline" else "",
            "patch_blob_sha": BLOB_SHA if mode == "blob" else "",
            "patch_sha256": digest if digest is not None else hashlib.sha256(patch).hexdigest(),
            "expected_tree_sha": self.pending_tree if tree is None else tree,
        }}))
        return {**self.environment, "GITHUB_EVENT_PATH": str(event)}

    def pending_patch(self):
        self.run_git("add", "-A")
        self.pending_tree = self.run_git("write-tree")
        patch = subprocess.check_output(["git", "diff", "--cached", "--binary", "HEAD"],
                                        cwd=self.repository)
        self.run_git("reset", "--hard", "HEAD")
        return patch

    def test_scoped_publication_excludes_unrelated_changes_and_preserves_index(self):
        for role in ROLES:
            with self.subTest(role=role):
                self.calls.unlink(missing_ok=True)
                self.edit(large=True)
                unrelated = self.repository / "unrelated.txt"
                unrelated.write_text("TEST_PUBLICATION_DENIED\n")
                self.run_git("add", "unrelated.txt")
                before = self.run_git("write-tree")
                result = self.invoke(role, scope=("--path", "package-lock-like.txt"))
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.run_git("write-tree"), before)
                patch = gzip.decompress(self.blob.read_bytes())
                self.assertIn(b"package-lock-like.txt", patch)
                self.assertNotIn(b"unrelated.txt", patch)
                self.assertNotIn(b"TEST_PUBLICATION_DENIED", patch)
                self.assertTrue(unrelated.exists())
                self.run_git("reset", "--hard", "HEAD")
                (self.repository / "package-lock-like.txt").unlink()

    def test_literal_scope_does_not_expand_wildcards(self):
        literal = self.repository / "note*.txt"
        other = self.repository / "note-other.txt"
        literal.write_text(base64.b64encode(random.Random(19).randbytes(90000)).decode())
        other.write_text("TEST_PUBLICATION_DENIED\n")
        result = self.invoke("develop", scope=("--path", "note*.txt"))
        self.assertEqual(result.returncode, 0, result.stderr)
        patch = gzip.decompress(self.blob.read_bytes())
        self.assertIn(b"note*.txt", patch)
        self.assertNotIn(b"note-other.txt", patch)

    def test_non_main_ref_is_refused_before_blob_upload_or_dispatch(self):
        self.edit(large=True)
        for role in ROLES:
            with self.subTest(role=role):
                self.calls.unlink(missing_ok=True)
                result = self.invoke(role, args=["--ref", "feature/untrusted"])
                self.assertEqual(result.returncode, 64, result.stderr)
                self.assertEqual(self.commands(), [])

    def test_invalid_ref_and_unknown_option_diagnostics_are_sanitized(self):
        marker = "fixture invalid ref"
        for role in ROLES:
            for args in ((marker, "message", "--all-changes"),
                         ("feature/task", "message", "--all-changes", "--base", marker),
                         ("feature/task", "message", "--all-changes", marker)):
                with self.subTest(role=role):
                    self.calls.unlink(missing_ok=True)
                    result = subprocess.run(
                        ["bash", str(ROOT / "scripts" / f"cdx-{role}.sh"), *args],
                        cwd=self.repository, env=self.environment,
                        capture_output=True, text=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn(marker, result.stderr)
                    self.assertEqual(self.commands(), [])

    def test_scope_is_explicit_and_rejects_ambiguous_paths(self):
        self.edit()
        for scope in ((), ("--path", "."), ("--path", "../outside"),
                      ("--path", "/absolute"), ("--path", "dir/../note.txt"),
                      ("--path", "note.txt", "--all-changes"),
                      ("--all-changes", "--path", "note.txt")):
            with self.subTest(scope=scope):
                self.calls.unlink(missing_ok=True)
                result = self.invoke("develop", scope=scope)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.commands(), [])

    def test_scoped_deletion_and_new_file_are_both_captured(self):
        self.run_git("rm", "original.txt")
        self.edit(large=True)
        before = self.run_git("write-tree")
        result = self.invoke("design", scope=("--path", "original.txt",
                                             "--path", "package-lock-like.txt"))
        self.assertEqual(result.returncode, 0, result.stderr)
        patch = gzip.decompress(self.blob.read_bytes())
        self.assertIn(b"deleted file mode", patch)
        self.assertIn(b"original.txt", patch)
        self.assertIn(b"package-lock-like.txt", patch)
        self.assertEqual(self.run_git("write-tree"), before)

    def test_authentication_check_failure_stops_before_upload_or_dispatch(self):
        for large in (False, True):
            self.edit(large=large)
            for role in ROLES:
                for status in ("1", "2"):
                    with self.subTest(role=role, large=large, status=status):
                        self.calls.unlink(missing_ok=True)
                        result = self.invoke(role, extra={"TEST_AUTH_FAILURE": status})
                        self.assertEqual(result.returncode, 77)
                        self.assertEqual(result.stdout, "")
                        self.assertEqual(result.stderr, "GitHub CLI authentication check failed. Verify GitHub connectivity and existing authentication.\n")
                        self.assertEqual(self.commands(), [["auth", "status"]])
                        self.assertFalse(self.blob.exists())
                        self.assertFalse(self.inline_patch.exists())
            (self.repository / ("package-lock-like.txt" if large else "note.txt")).unlink()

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
                self.run_git("add", "note.txt")
                self.assertIn("expected_tree_sha=" + self.run_git("write-tree"), dispatch)
                self.run_git("reset", "HEAD", "--", "note.txt")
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
                                 ["auth", "api", "workflow"])
                self.assertEqual(calls[1][1:4], ["--method", "POST",
                                                  "repos/gachakra/next-cq-usecase-to-ui-state-architecture/git/blobs"])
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
                result = self.invoke(role, transport_only=True)
                self.assertEqual(result.returncode, 0, result.stderr)
                calls = self.commands()
                self.assertEqual([c[0] for c in calls], ["auth", "api", "workflow"])
                self.assertIn("patch_blob_sha=" + BLOB_SHA, calls[-1])
                self.assertFalse(any(x.startswith("patch_gzip_base64=") for x in calls[-1]))
                self.assertIn(b"GIT binary patch", gzip.decompress(self.blob.read_bytes()))
                self.assertIn(b"oversized-binary.bin", gzip.decompress(self.blob.read_bytes()))
                path.unlink()
                self.calls.unlink()

    def test_patch_ignores_external_diff_driver(self):
        """A publication patch must be Git's binary-applicable representation."""
        for role in ROLES:
            with self.subTest(role=role):
                self.edit(large=True)
                self.calls.unlink(missing_ok=True)
                driver = self.directory / "external-diff"
                driver.write_text("#!/bin/sh\nexit 91\n")
                driver.chmod(0o755)
                result = self.invoke(role, {"GIT_EXTERNAL_DIFF": str(driver)})
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn(b"package-lock-like.txt",
                              gzip.decompress(self.blob.read_bytes()))
                (self.repository / "package-lock-like.txt").unlink()

    def test_patch_base_stays_at_captured_source_when_head_moves(self):
        """Simulate a separate actor moving HEAD immediately before read-tree."""
        import shutil
        real_git = shutil.which("git")
        self.assertIsNotNone(real_git)
        source = self.run_git("rev-parse", "HEAD")
        (self.repository / "original.txt").write_text("other revision\n")
        self.run_git("add", "original.txt")
        self.run_git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                     "commit", "--quiet", "-m", "Other revision")
        moved = self.run_git("rev-parse", "HEAD")
        self.run_git("reset", "--hard", source)
        wrapper = self.directory / "git"
        wrapper.write_text(
            '#!/bin/sh\n'
            'if [ "$1" = read-tree ]; then\n'
            '  "$TEST_REAL_GIT" update-ref HEAD "$TEST_MOVED_SHA" "$TEST_SOURCE_SHA" || exit 92\n'
            'fi\n'
            'exec "$TEST_REAL_GIT" "$@"\n'
        )
        wrapper.chmod(0o755)
        for role in ROLES:
            with self.subTest(role=role):
                self.run_git("reset", "--hard", source)
                self.edit(large=True)
                self.calls.unlink(missing_ok=True)
                result = self.invoke(role, {
                    "TEST_REAL_GIT": real_git,
                    "TEST_MOVED_SHA": moved,
                    "TEST_SOURCE_SHA": source,
                })
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.run_git("rev-parse", "HEAD"), moved)
                self.assertIn("source_sha=" + source, self.commands()[-1])
                patch = gzip.decompress(self.blob.read_bytes())
                self.assertIn(b"package-lock-like.txt", patch)
                self.assertNotIn(b"diff --git a/original.txt", patch)
                (self.repository / "package-lock-like.txt").unlink()

    def test_repository_origin_is_required_for_both_transports(self):
        self.run_git("remote", "set-url", "origin", "https://github.com/unrelated/project.git")
        for role in ROLES:
            for large in (False, True):
                with self.subTest(role=role, large=large):
                    self.calls.unlink(missing_ok=True)
                    self.edit(large=large)
                    result = self.invoke(role)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(self.commands(), [["auth", "status"]])
                    self.assertNotIn("unrelated/project", result.stderr)
                    (self.repository / ("package-lock-like.txt" if large else "note.txt")).unlink()

    def test_gh_repository_override_does_not_redirect_patch(self):
        self.edit()
        result = self.invoke("develop", {"GH_REPO": "unrelated/project",
                                         "GH_HOST": "example.invalid"})
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual([call[0] for call in self.commands()], ["auth", "workflow"])

    def test_attribution_opt_in_preserves_inspected_tree_and_transport(self):
        for role in ROLES:
            for large in (False, True):
                for enabled in (False, True):
                    with self.subTest(role=role, large=large, enabled=enabled):
                        self.calls.unlink(missing_ok=True)
                        self.edit(large=large)
                        filename = "package-lock-like.txt" if large else "note.txt"
                        result = self.invoke(role, args=["--co-author"] if enabled else [])
                        self.assertEqual(result.returncode, 0, result.stderr)
                        calls = self.commands()
                        self.assertEqual([c[0] for c in calls],
                                         ["auth", "api", "workflow"] if large else ["auth", "workflow"])
                        dispatch = calls[-1]
                        self.assertEqual("co_author=true" in dispatch, enabled)
                        patch = (gzip.decompress(self.blob.read_bytes()) if large
                                 else self.inline_patch.read_bytes())
                        self.assertIn("patch_sha256=" + hashlib.sha256(patch).hexdigest(), dispatch)
                        self.run_git("add", filename)
                        self.assertIn("expected_tree_sha=" + self.run_git("write-tree"), dispatch)
                        self.run_git("reset", "HEAD", "--", filename)
                        (self.repository / filename).unlink()

    def test_attribution_does_not_bypass_metadata_inspection(self):
        self.edit()
        for role in ROLES:
            self.calls.unlink(missing_ok=True)
            result = self.invoke(role, args=["--co-author", "--pr-title", "Title",
                                            "--pr-body", "TEST_PUBLICATION_DENIED"])
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(self.commands(), [["auth", "status"]])
            self.assertNotIn("TEST_PUBLICATION_DENIED", result.stderr)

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
                    env = self.patch_event(patch, mode)
                    result = subprocess.run(["bash", "-c", apply_step(role)],
                                            cwd=self.repository, env=env,
                                            capture_output=True, text=True)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual((self.repository / "note.txt").read_text(), "small change\n")
                    self.assertIn("note.txt", self.run_git("diff", "--cached", "--name-only"))
                    self.assertEqual(self.run_git("write-tree"), self.pending_tree)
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

                dispatched = self.invoke(role, transport_only=True)
                self.assertEqual(dispatched.returncode, 0, dispatched.stderr)
                actions = self.commands()
                self.assertEqual([c[0] for c in actions], ["auth", "api", "workflow"])
                stored_patch = gzip.decompress(self.blob.read_bytes())
                # The terminal blank line after the binary patch must survive intact.
                self.assertEqual(stored_patch, original_patch)
                self.assertIn("patch_sha256=" + hashlib.sha256(stored_patch).hexdigest(), actions[-1])
                self.assertIn("expected_tree_sha=" + self.pending_tree, actions[-1])
                self.assertTrue(stored_patch.endswith(b"\n\n"))

                # Actions checks out SOURCE_SHA without the local untracked
                # file. Simulate that clean working tree before git apply.
                (self.repository / filename).unlink()
                self.calls.unlink(missing_ok=True)
                env = self.patch_event(original_patch, "blob")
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
                result = self.invoke(role, args=["--pr-title", "Test PR", "--pr-body", body], transport_only=True)
                self.assertEqual(result.returncode, 0, result.stderr)
                actions = self.commands()
                self.assertEqual([c[0] for c in actions], ["auth", "api", "workflow"])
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

    def test_guard_blocks_inline_and_blob_before_network_publication(self):
        for role in ROLES:
            for large in (False, True):
                with self.subTest(role=role, large=large):
                    self.calls.unlink(missing_ok=True)
                    self.edit(large=large)
                    path = self.repository / ("package-lock-like.txt" if large else "note.txt")
                    with path.open("a") as output:
                        output.write("TEST_PUBLICATION_DENIED\n")
                    result = self.invoke(role)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(self.commands(), [["auth", "status"]])
                    self.assertIn("Publication blocked", result.stderr)
                    self.assertNotIn("TEST_PUBLICATION_DENIED", result.stderr)
                    self.assertNotIn("synthetic raw finding", result.stderr)
                    path.unlink()

    def test_guard_checks_deleted_text_and_metadata(self):
        path = self.repository / "old.txt"
        path.write_text("TEST_PUBLICATION_DENIED\n")
        self.run_git("add", "old.txt")
        self.run_git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                     "commit", "-m", "Synthetic old content")
        path.unlink()
        result = self.invoke("develop")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.commands(), [["auth", "status"]])
        self.run_git("restore", "old.txt")
        self.calls.unlink()
        self.edit()
        result = self.invoke("design", args=["--pr-title", "Title",
                                            "--pr-body", "TEST_PUBLICATION_DENIED"])
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.commands(), [["auth", "status"]])
        self.assertIn("metadata", result.stderr)

    def test_guard_holds_opaque_bytes_and_credential_paths(self):
        for filename, content in (("opaque.bin", b"\x00\xff"),
                                  (".env", b"example=value\n")):
            with self.subTest(filename=filename):
                self.calls.unlink(missing_ok=True)
                path = self.repository / filename
                path.write_bytes(content)
                result = self.invoke("develop")
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.commands(), [["auth", "status"]])
                path.unlink()

    def assert_blob_absent(self, content):
        oid = subprocess.check_output(["git", "hash-object", "--stdin"],
                                      input=content, cwd=self.repository).strip()
        result = subprocess.run(["git", "cat-file", "-e", oid.decode("ascii")],
                                cwd=self.repository, capture_output=True)
        self.assertNotEqual(result.returncode, 0)

    def test_preflight_rejects_credential_paths_before_add(self):
        real_git = shutil.which("git")
        wrapper = self.directory / "git"
        marker = self.directory / "add-called"
        wrapper.write_text(
            '#!/bin/sh\n'
            'if [ "$1" = update-index ]; then\n'
            '  touch "$TEST_ADD_MARKER"\n'
            'fi\n'
            'exec "$TEST_REAL_GIT" "$@"\n'
        )
        wrapper.chmod(0o755)
        content = b"synthetic path-admission fixture\n"
        (self.repository / ".env").write_bytes(content)
        for role in ROLES:
            self.calls.unlink(missing_ok=True)
            result = self.invoke(role, extra={"TEST_REAL_GIT": real_git,
                                              "TEST_ADD_MARKER": str(marker)})
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Credential-bearing path", result.stderr)
            self.assertFalse(marker.exists())
            self.assertEqual(self.commands(), [["auth", "status"]])
            self.assert_blob_absent(content)

    def test_standard_credential_stores_are_refused_before_staging(self):
        real_git = shutil.which("git")
        wrapper = self.directory / "git"
        marker = self.directory / "staging-called"
        wrapper.write_text(
            '#!/bin/sh\n'
            'if [ "$1" = update-index ]; then\n'
            '  touch "$TEST_ADD_MARKER"\n'
            'fi\n'
            'exec "$TEST_REAL_GIT" "$@"\n'
        )
        wrapper.chmod(0o755)
        self.edit()
        for name in (".git-credentials", ".aws/credentials", ".config/git/credentials",
                     ".netrc", ".docker/config.json", ".config/gh/hosts.yml",
                     ".config/gcloud/application_default_credentials.json",
                     ".kube/config"):
            path = self.repository / name
            path.parent.mkdir(parents=True, exist_ok=True)
            data = b"ordinary synthetic store content\n"
            path.write_bytes(data)
            for role in ROLES:
                for scope in (("--all-changes",), ("--path", name)):
                    with self.subTest(role=role, name=name, scope=scope):
                        self.calls.unlink(missing_ok=True)
                        result = self.invoke(role, scope=scope, extra={
                            "TEST_REAL_GIT": real_git, "TEST_ADD_MARKER": str(marker)})
                        self.assertNotEqual(result.returncode, 0)
                        expected = ("Credential-bearing or opaque path"
                                    if name in (".git-credentials", ".netrc")
                                    else "Credential-bearing path")
                        self.assertIn(expected, result.stderr)
                        self.assertNotIn(name, result.stderr)
                        self.assertFalse(marker.exists())
                        self.assertEqual(self.commands(), [["auth", "status"]])
                        self.assert_blob_absent(data)
            path.unlink()

    def test_sparse_checkout_and_skip_worktree_are_refused_before_snapshot(self):
        nested = self.repository / "nested"
        nested.mkdir()
        (nested / "tracked.txt").write_text("tracked\n")
        self.run_git("add", "nested/tracked.txt")
        self.run_git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
                     "commit", "-qm", "Sparse fixture")
        self.run_git("sparse-checkout", "init", "--cone")
        # Keep the root, leave the tracked nested file outside the cone.
        self.run_git("sparse-checkout", "set", "selected")
        self.assertFalse((nested / "tracked.txt").exists())
        self.edit()
        before = self.run_git("status", "--porcelain")
        for role in ROLES:
            for scope in (("--all-changes",), ("--path", "note.txt"),
                          ("--path", "nested/tracked.txt")):
                with self.subTest(role=role, scope=scope):
                    self.calls.unlink(missing_ok=True)
                    result = self.invoke(role, scope=scope)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("Sparse checkout", result.stderr)
                    self.assertEqual(self.commands(), [["auth", "status"]])
                    self.assertEqual(self.run_git("status", "--porcelain"), before)
        self.run_git("sparse-checkout", "disable")
        self.run_git("update-index", "--skip-worktree", "nested/tracked.txt")
        self.calls.unlink(missing_ok=True)
        result = self.invoke("develop", scope=("--path", "note.txt"))
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Skip-worktree", result.stderr)
        self.assertEqual(self.commands(), [["auth", "status"]])

    def test_external_index_is_refused_before_checkout_or_snapshot(self):
        # The real index has a skip-worktree entry; the alternate does not.
        # Both are synthetic Git indexes, not user configuration.
        alternate = self.directory / "alternate-index"
        shutil.copyfile(self.repository / ".git/index", alternate)
        self.run_git("update-index", "--skip-worktree", "original.txt")
        self.edit()
        actual_before = (self.repository / ".git/index").read_bytes()
        alternate_before = alternate.read_bytes()
        source = self.run_git("rev-parse", "HEAD")
        for role in ROLES:
            for value in (str(alternate), ""):
                for scope in (("--all-changes",), ("--path", "note.txt")):
                    with self.subTest(role=role, scope=scope, empty=not value):
                        self.calls.unlink(missing_ok=True)
                        result = self.invoke(role, extra={"GIT_INDEX_FILE": value}, scope=scope)
                        self.assertNotEqual(result.returncode, 0)
                        self.assertIn("custom Git checkout or index", result.stderr)
                        self.assertEqual(self.commands(), [])
                        self.assertEqual((self.repository / ".git/index").read_bytes(), actual_before)
                        self.assertEqual(alternate.read_bytes(), alternate_before)
                        self.assertEqual(self.run_git("rev-parse", "HEAD"), source)
        # The snapshot mechanism must enforce the same contract independently.
        candidate = self.directory / "candidate"
        candidate.mkdir()
        result = subprocess.run(
            ["python3", "-B", str(ROOT / "scripts/security/snapshot-publication.py"),
             source, str(candidate)],
            cwd=self.repository, env={**self.environment, "GIT_INDEX_FILE": str(alternate)},
            capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Custom Git checkout or index", result.stderr)
        self.assertEqual(list(candidate.iterdir()), [])

    def test_checkout_routing_overrides_are_refused(self):
        self.edit()
        for role in ROLES:
            for key in ("GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR"):
                with self.subTest(role=role, variable=key):
                    self.calls.unlink(missing_ok=True)
                    result = self.invoke(role, extra={key: ""})
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(self.commands(), [])

    def test_missing_checkout_index_is_refused_before_snapshot(self):
        index = self.repository / ".git/index"
        saved = index.read_bytes()
        self.edit()
        index.unlink()
        for role in ROLES:
            with self.subTest(role=role):
                self.calls.unlink(missing_ok=True)
                result = self.invoke(role)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Checkout index could not be verified", result.stderr)
                self.assertEqual(self.commands(), [["auth", "status"]])
                self.assertFalse(index.exists())
        index.write_bytes(saved)

    def test_env_template_exception_matches_root_read_contract(self):
        for role in ROLES:
            for name in (".env.sample", ".env.template", ".ENV.EXAMPLE"):
                with self.subTest(role=role, name=name):
                    self.calls.unlink(missing_ok=True)
                    path = self.repository / name
                    content = ("synthetic " + name + "\n").encode()
                    path.write_bytes(content)
                    result = self.invoke(role)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("Credential-bearing path", result.stderr)
                    self.assert_blob_absent(content)
                    self.assertEqual(self.commands(), [["auth", "status"]])
                    path.unlink()
            self.calls.unlink(missing_ok=True)
            path = self.repository / ".env.example"
            path.write_text("PUBLIC_SETTING=example\n")
            result = self.invoke(role)
            self.assertEqual(result.returncode, 0, result.stderr)
            path.unlink()

    def test_staging_never_expands_admitted_paths_after_inventory(self):
        real_git = shutil.which("git")
        wrapper = self.directory / "git"
        marker = self.directory / "candidate-observation"
        wrapper.write_text(
            '#!/usr/bin/env python3\n'
            'import os, pathlib, subprocess, sys\n'
            'args = sys.argv[1:]\n'
            'real = os.environ["TEST_REAL_GIT"]\n'
            'if args[:2] == ["--literal-pathspecs", "ls-files"]:\n'
            '    result = subprocess.run([real, *args], capture_output=True, check=True)\n'
            '    pathlib.Path("selected/.env").write_bytes(b"synthetic late candidate\\n")\n'
            '    sys.stdout.buffer.write(result.stdout)\n'
            '    sys.exit(0)\n'
            'if args[:1] == ["update-index"]:\n'
            '    result = subprocess.run([real, *args], stdin=sys.stdin)\n'
            '    oid = subprocess.check_output([real, "hash-object", "selected/.env"]).strip()\n'
            '    exists = subprocess.run([real, "cat-file", "-e", oid.decode()], capture_output=True).returncode == 0\n'
            '    pathlib.Path(os.environ["TEST_MARKER"]).write_text(str(exists))\n'
            '    sys.exit(result.returncode)\n'
            'os.execv(real, [real, *args])\n'
        )
        wrapper.chmod(0o755)
        selected = self.repository / "selected"
        selected.mkdir()
        (selected / "note.txt").write_text("ordinary selected content\n")
        for role in ROLES:
            for scope in (("--path", "selected"), ("--all-changes",)):
                with self.subTest(role=role, scope=scope):
                    self.calls.unlink(missing_ok=True)
                    marker.unlink(missing_ok=True)
                    (selected / ".env").unlink(missing_ok=True)
                    result = self.invoke(role, scope=scope, extra={
                        "TEST_REAL_GIT": real_git, "TEST_MARKER": str(marker)})
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(marker.read_text(), "False")
                    self.assertIn("patch_gzip_base64=<data>", self.commands()[-1])
                    patch = self.inline_patch.read_bytes()
                    self.assertIn(b"selected/note.txt", patch)
                    self.assertNotIn(b"selected/.env", patch)
                    self.assert_blob_absent(b"synthetic late candidate\n")

    def test_file_replaced_by_directory_does_not_admit_unlisted_children(self):
        real_git = shutil.which("git")
        wrapper = self.directory / "git"
        wrapper.write_text(
            '#!/usr/bin/env python3\n'
            'import os, pathlib, subprocess, sys\n'
            'args = sys.argv[1:]\n'
            'real = os.environ["TEST_REAL_GIT"]\n'
            'if args[:2] == ["--literal-pathspecs", "ls-files"]:\n'
            '    result = subprocess.run([real, *args], capture_output=True, check=True)\n'
            '    path = pathlib.Path("original.txt")\n'
            '    path.unlink()\n'
            '    path.mkdir()\n'
            '    (path / "late.txt").write_bytes(b"synthetic unselected child\\n")\n'
            '    sys.stdout.buffer.write(result.stdout)\n'
            '    sys.exit(0)\n'
            'os.execv(real, [real, *args])\n'
        )
        wrapper.chmod(0o755)
        self.edit()
        result = self.invoke("develop", extra={"TEST_REAL_GIT": real_git})
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("patch_gzip_base64=<data>", self.commands()[-1])
        patch = self.inline_patch.read_bytes()
        self.assertIn(b"deleted file mode", patch)
        self.assertNotIn(b"late.txt", patch)
        self.assert_blob_absent(b"synthetic unselected child\n")

    def test_candidate_objects_are_not_retained_in_real_database(self):
        for role in ROLES:
            for content, accepted in ((b"unique clean snapshot fixture\n", True),
                                      (b"TEST_PUBLICATION_DENIED\n", False)):
                with self.subTest(role=role, accepted=accepted):
                    self.calls.unlink(missing_ok=True)
                    path = self.repository / "candidate.txt"
                    path.write_bytes(content)
                    before = self.run_git("write-tree")
                    self.assert_blob_absent(content)
                    result = self.invoke(role)
                    self.assertEqual(result.returncode == 0, accepted, result.stderr)
                    self.assert_blob_absent(content)
                    self.assertEqual(self.run_git("write-tree"), before)
                    path.unlink()

    def test_explicit_scope_can_exclude_unselected_credential_file(self):
        (self.repository / ".env").write_text("example=value\n")
        self.edit()
        result = self.invoke("develop", scope=("--path", "note.txt"))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assert_blob_absent(b"example=value\n")

    def test_guard_fails_closed_on_scanner_error_or_version_mismatch(self):
        self.edit()
        for extra in ({"TEST_SCANNER_ERROR": "yes"},
                      {"TEST_SCANNER_VERSION": "0.0.0"}):
            with self.subTest(extra=extra):
                self.calls.unlink(missing_ok=True)
                result = self.invoke("develop", extra)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.commands(), [["auth", "status"]])
                self.assertNotIn("synthetic raw scanner diagnostic", result.stderr)

    def test_workflow_applies_exact_tree_despite_runner_ignore_rules(self):
        for role in ROLES:
            for mode in ("inline", "blob"):
                with self.subTest(role=role, mode=mode):
                    self.edit()
                    (self.repository / "original.txt").write_text("modified\n")
                    patch = self.pending_patch()
                    self.blob.write_bytes(gzip.compress(patch))
                    (self.repository / ".git/info/exclude").write_text("note.txt\n")
                    env = self.patch_event(patch, mode)
                    result = subprocess.run(["bash", "-c", apply_step(role)],
                                            cwd=self.repository, env=env,
                                            capture_output=True, text=True)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(self.run_git("write-tree"), self.pending_tree)
                    self.assertIn("note.txt", self.run_git("diff", "--cached", "--name-only"))
                    self.run_git("reset", "--hard", "HEAD")
                    (self.repository / ".git/info/exclude").write_text("")

    def test_workflow_rejects_mismatched_tree_even_with_valid_patch_digest(self):
        for role in ROLES:
            for mode in ("inline", "blob"):
                with self.subTest(role=role, mode=mode):
                    self.edit()
                    patch = self.pending_patch()
                    self.blob.write_bytes(gzip.compress(patch))
                    env = self.patch_event(patch, mode, tree="a" * 40)
                    result = subprocess.run(["bash", "-c", apply_step(role)],
                                            cwd=self.repository, env=env,
                                            capture_output=True, text=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("Applied tree does not match", result.stderr)
                    self.assertEqual(self.run_git("rev-parse", "HEAD"),
                                     self.run_git("rev-parse", "main"))
                    self.run_git("reset", "--hard", "HEAD")

    def test_workflow_rejects_wrong_digest_before_git_apply(self):
        for role in ROLES:
            for mode in ("inline", "blob"):
                with self.subTest(role=role, mode=mode):
                    self.edit()
                    patch = self.pending_patch()
                    self.blob.write_bytes(gzip.compress(patch))
                    env = self.patch_event(patch, mode, digest="0" * 64)
                    result = subprocess.run(["bash", "-c", apply_step(role)],
                                            cwd=self.repository, env=env,
                                            capture_output=True, text=True)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn("integrity verification failed", result.stderr)
                    self.assertNotIn("small change", result.stderr)
                    self.assertFalse((self.repository / "note.txt").exists())
                    self.assertEqual(self.run_git("status", "--porcelain"), "")

    def test_workflows_demand_exactly_one_patch_source(self):
        for role in ROLES:
            content = (ROOT / ".github/workflows" / f"cdx-{role}.yml").read_text()
            self.assertIn("patch_blob_sha:", content)
            self.assertIn("patch_sha256:", content)
            self.assertIn("bool(inline) == bool(blob)", content)
            self.assertIn("hashlib.sha256(patch).hexdigest() != digest", content)
            self.assertNotIn("PATCH_GZIP_BASE64: ${{ inputs.patch_gzip_base64 }}", content)
            self.assertNotIn("PATCH_BLOB_SHA: ${{ inputs.patch_blob_sha }}", content)
            self.assertIn("steps." + role + "-token.outputs.token", content)


if __name__ == "__main__":
    unittest.main()
