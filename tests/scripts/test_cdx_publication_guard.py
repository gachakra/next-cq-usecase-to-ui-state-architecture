"""Contract tests with a synthetic scanner and actual Git objects.

These tests exercise fail-closed orchestration, not Gitleaks detection quality.
No network, real credentials, or production scanner bypass is involved.
"""
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
GUARD = ROOT / "scripts/security/check-publication.py"


class PublicationGuardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.repo = self.directory / "repo"
        self.repo.mkdir()
        self.bin = self.directory / "bin"
        self.bin.mkdir()
        scanner = self.bin / "gitleaks"
        shutil.copyfile(ROOT / "tests/scripts/fixtures/fake_gitleaks.py", scanner)
        scanner.chmod(0o755)
        self.env = dict(os.environ, PATH=str(self.bin) + os.pathsep + os.environ["PATH"])
        self.git("init", "-q")
        self.git("config", "user.email", "fixture@example.invalid")
        self.git("config", "user.name", "Fixture")
        (self.repo / "initial.txt").write_text("initial\n")
        self.git("add", ".")
        self.git("commit", "-qm", "Initial")
        self.source = self.git("rev-parse", "HEAD").decode().strip()
        self.index = self.directory / "index"
        self.patch = self.directory / "patch"
        self.guard = GUARD

    def git(self, *args, index=False):
        env = dict(self.env)
        if index:
            env["GIT_INDEX_FILE"] = str(self.index)
        return subprocess.check_output(["git", *args], cwd=self.repo, env=env)

    def freeze(self):
        self.git("read-tree", self.source, index=True)
        self.git("add", "-A", index=True)
        self.expected_tree = self.git("write-tree", index=True).decode().strip()
        self.patch.write_bytes(self.git("diff", "--cached", "--binary",
                                       self.source, "--", index=True))

    def run_guard(self, patch=True, metadata=b"commit message\0", compressed=None, expected_tree=None, **extra):
        args = [sys.executable, str(self.guard)]
        if patch:
            args += ["--patch", str(self.patch), "--source-sha", self.source,
                     "--index", str(self.index), "--expected-tree-sha",
                     self.expected_tree if expected_tree is None else expected_tree]
        if compressed is not None:
            args += ["--compressed-output", str(compressed)]
        return subprocess.run(args, cwd=self.repo, env=dict(self.env, **extra),
                              input=metadata, capture_output=True)

    def test_clean_frozen_text_and_metadata(self):
        (self.repo / "note.txt").write_text("clean content\n")
        self.freeze()
        result = self.run_guard()
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_sealed_artifact_contains_exact_scanned_bytes(self):
        (self.repo / "note.txt").write_text("clean content\n")
        self.freeze()
        before = self.patch.read_bytes()
        output = self.directory / "sealed.gz"
        result = self.run_guard(compressed=output)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(gzip.decompress(output.read_bytes()), before)
        self.assertEqual(result.stdout.strip(), hashlib.sha256(before).hexdigest().encode())

    def test_inspects_frozen_index_not_later_worktree(self):
        path = self.repo / "note.txt"
        path.write_text("TEST_PUBLICATION_DENIED\n")
        self.freeze()
        path.write_text("clean later content\n")
        result = self.run_guard()
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn(b"TEST_PUBLICATION_DENIED", result.stderr)
        self.assertNotIn(b"synthetic raw finding", result.stderr)

    def test_patch_and_index_mismatch_cannot_be_sealed(self):
        path = self.repo / "note.txt"
        path.write_text("original patch content\n")
        self.freeze()
        # Change the frozen index after patch generation. Both versions are
        # otherwise clean, so the failure must be the tree binding itself.
        path.write_text("different inspected content\n")
        self.git("add", "-A", index=True)
        output = self.directory / "sealed.gz"
        result = self.run_guard(compressed=output)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"Patch does not match the frozen publication tree", result.stderr)
        self.assertFalse(output.exists())
        self.assertNotIn(b"original patch content", result.stderr)

    def test_expected_tree_must_match_guard_inspected_tree(self):
        (self.repo / "note.txt").write_text("clean content\n")
        self.freeze()
        output = self.directory / "sealed.gz"
        result = self.run_guard(compressed=output, expected_tree="a" * 40)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"Inspected tree does not match", result.stderr)
        self.assertFalse(output.exists())

    def test_deleted_context_is_still_inspected(self):
        path = self.repo / "old.txt"
        path.write_text("TEST_PUBLICATION_DENIED\n")
        self.git("add", ".")
        self.git("commit", "-qm", "Synthetic old content")
        self.source = self.git("rev-parse", "HEAD").decode().strip()
        path.unlink()
        self.freeze()
        self.assertNotEqual(self.run_guard().returncode, 0)

    def test_metadata_only_is_also_guarded(self):
        result = self.run_guard(patch=False, metadata=b"title\0TEST_PUBLICATION_DENIED\0")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"metadata", result.stderr)

    def test_opaque_and_credential_paths_are_held(self):
        for filename, data in (("opaque.bin", b"\x00\xff"),
                               (".env", b"example=value\n"),
                               (".git-credentials", b"synthetic store\n"),
                               (".aws/credentials", b"synthetic store\n"),
                               (".config/git/credentials", b"synthetic store\n")):
            with self.subTest(filename=filename):
                path = self.repo / filename
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
                self.freeze()
                self.assertNotEqual(self.run_guard().returncode, 0)
                path.unlink()

    def reviewed_image_fixture(self, path, data):
        # Isolated test policy. The production CLI has no policy override.
        directory = self.directory / "reviewed-policy"
        directory.mkdir()
        shutil.copyfile(GUARD, directory / GUARD.name)
        shutil.copyfile(GUARD.with_name("publication_path_policy.py"),
                        directory / "publication_path_policy.py")
        shutil.copyfile(GUARD.with_name("gitleaks.toml"), directory / "gitleaks.toml")
        self.guard = directory / GUARD.name
        self.binary_policy = directory / "reviewed-binary-assets.json"
        self.binary_policy.write_text(json.dumps({"reviewed_images": [{
            "path": path, "sha256": hashlib.sha256(data).hexdigest(),
        }]}))
        asset = self.repo / path
        asset.parent.mkdir(parents=True, exist_ok=True)
        asset.write_bytes(data)
        return asset

    def test_exact_reviewed_opaque_image_preserves_binary_patch(self):
        path = "app/ui/assets/fixture.png"
        data = b"\x89PNG\r\n\x1a\n\x00synthetic binary fixture"
        self.reviewed_image_fixture(path, data)
        self.freeze()
        output = self.directory / "sealed.gz"
        result = self.run_guard(compressed=output)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(b"GIT binary patch", self.patch.read_bytes())
        self.assertEqual(gzip.decompress(output.read_bytes()), self.patch.read_bytes())
        self.assertEqual(result.stdout.strip(), hashlib.sha256(self.patch.read_bytes()).hexdigest().encode())

    def test_reviewed_image_approval_is_not_transferable_to_new_bytes_or_path(self):
        path = "app/ui/assets/fixture.png"
        data = b"\x89PNG\x00synthetic fixture"
        asset = self.reviewed_image_fixture(path, data)
        asset.write_bytes(data + b"changed")
        self.freeze()
        self.assertNotEqual(self.run_guard().returncode, 0)
        asset.write_bytes(data)
        asset.rename(asset.with_name("other.png"))
        self.freeze()
        self.assertNotEqual(self.run_guard().returncode, 0)

    def test_deleted_old_opaque_blob_must_also_be_reviewed(self):
        path = "app/ui/assets/fixture.png"
        data = b"\x89PNG\x00synthetic fixture"
        asset = self.reviewed_image_fixture(path, data)
        self.git("add", ".")
        self.git("commit", "-qm", "Synthetic old asset")
        self.source = self.git("rev-parse", "HEAD").decode().strip()
        asset.unlink()
        self.freeze()
        self.assertEqual(self.run_guard().returncode, 0)
        self.binary_policy.write_text('{"reviewed_images": []}')
        self.assertNotEqual(self.run_guard().returncode, 0)

    def test_reviewed_asset_policy_does_not_bypass_text_or_credential_paths(self):
        asset = self.reviewed_image_fixture("app/ui/assets/fixture.png",
                                           b"TEST_PUBLICATION_DENIED")
        self.freeze()
        self.assertNotEqual(self.run_guard().returncode, 0)
        asset.unlink()
        data = b"\x00synthetic binary fixture"
        name = "app/ui/assets/private.pem"
        self.binary_policy.write_text(json.dumps({"reviewed_images": [{
            "path": name, "sha256": hashlib.sha256(data).hexdigest(),
        }]}))
        (self.repo / name).write_bytes(data)
        self.freeze()
        self.assertNotEqual(self.run_guard().returncode, 0)

    def test_malformed_reviewed_policy_fails_closed(self):
        asset = self.reviewed_image_fixture("app/ui/assets/fixture.png",
                                           b"\x89PNG\x00synthetic fixture")
        self.freeze()
        self.binary_policy.write_text('{"reviewed_images": "all"}')
        self.assertNotEqual(self.run_guard().returncode, 0)

    def test_scanner_failure_and_version_mismatch_are_closed(self):
        for extra in ({"TEST_SCANNER_ERROR": "yes"},
                      {"TEST_SCANNER_VERSION": "0.0.0"},
                      {"TEST_SCANNER_SILENT": "yes"},
                      {"PATH": str(self.directory / "absent")}):
            with self.subTest(extra=extra):
                result = self.run_guard(patch=False, **extra)
                self.assertNotEqual(result.returncode, 0)
                self.assertNotIn(b"synthetic raw scanner diagnostic", result.stderr)

    def test_project_home_path_is_blocked_independently_of_scanner(self):
        # Construct the synthetic path at runtime so the fixture source is safe.
        path = b"/" + b"Users/" + b"fixture-owner/" + b"private.txt"
        result = self.run_guard(patch=False, metadata=path + b"\0")
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn(path, result.stderr)
        self.assertIn(b"Local home path", result.stderr)

    def test_contextual_session_identifiers_are_rejected_without_echo(self):
        # Assemble the synthetic ID only at runtime, not in tracked fixtures.
        identifier = b"-".join((b"01234567", b"89ab", b"cdef", b"0123",
                                b"456789abcdef"))
        for prefix in (b"Session ID: ", b'"session_id": "',
                       b"CODEX_SESSION_ID=", b"sessionId: ",
                       b"codex resume "):
            with self.subTest(prefix=prefix):
                result = self.run_guard(patch=False,
                                        metadata=prefix + identifier + b"\0")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(b"Session identifier", result.stderr)
                self.assertNotIn(identifier, result.stderr)

    def test_contextual_execution_references_are_checked_in_metadata_and_patch(self):
        identifier = "-".join(("01234567", "89ab", "cdef", "0123",
                               "456789abcdef"))
        candidates = (
            ("Root Session: ", identifier),
            ("検証Session：", identifier),
            ("セッションIDは「", identifier),
            ("Session（", identifier),
            ("rollout-" + "2026-01-01T00-00-00-", identifier + ".jsonl"),
        )
        path = self.repo / "note.txt"
        for prefix, suffix in candidates:
            with self.subTest(kind=prefix):
                data = (prefix + suffix).encode("utf-8")
                result = self.run_guard(patch=False, metadata=data + b"\0")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(b"Session identifier", result.stderr)
                self.assertNotIn(data, result.stderr)
                path.write_bytes(data + b"\n")
                self.freeze()
                self.assertNotEqual(self.run_guard().returncode, 0)

    def test_concrete_temporary_workspace_paths_are_rejected(self):
        # Assemble synthetic values at runtime, never use a real local path.
        candidates = (
            b"/" + b"private/var/folders/" + b"ab/synthetic123/T/workspace/file.txt",
            b"/" + b"tmp/" + b"fixture-clone.abc123/repository/file.txt",
            b"/" + b"private/tmp/" + b"cdx-review-abc123",
            b"/" + b"var/tmp/" + b"tmp.abc123",
            b"/" + b"private/tmp/" + b"fixture-project-pr17-" + b"20000101",
            b"/" + b"tmp/" + b"fixture-project-pr18-" + b"20000102/file.txt",
            b"/" + b"tmp/example/" + b"output.txt.private",
            b"/" + b"tmp/example/" + b"private/file.txt",
            b"/" + b"private/tmp/example/" + b"output.txt",
        )
        path = self.repo / "note.txt"
        for data in candidates:
            with self.subTest(kind=data.split(b"/")[1]):
                result = self.run_guard(patch=False, metadata=data + b"\0")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(b"Local temporary path", result.stderr)
                self.assertNotIn(data, result.stderr)
                path.write_bytes(data + b"\n")
                self.freeze()
                self.assertNotEqual(self.run_guard().returncode, 0)

    def test_generic_temp_root_and_anonymous_labels_are_allowed(self):
        metadata = b"temporary root: /tmp; evidence: <verification-clone>\0"
        self.assertEqual(self.run_guard(patch=False, metadata=metadata).returncode, 0)

    def test_reserved_example_is_allowed_without_exempting_other_content(self):
        example = b"/" + b"tmp/example/" + b"output.txt"
        data = b"Example output: " + example + b"\n"
        result = self.run_guard(patch=False, metadata=data + b"\0")
        self.assertEqual(result.returncode, 0, result.stderr)
        (self.repo / "note.txt").write_bytes(data)
        self.freeze()
        self.assertEqual(self.run_guard().returncode, 0)
        result = self.run_guard(
            patch=False, metadata=data + b"TEST_PUBLICATION_DENIED\0")
        self.assertNotEqual(result.returncode, 0)

    def test_ordinary_domain_uuid_is_not_a_session_identifier(self):
        identifier = b"-".join((b"01234567", b"89ab", b"cdef", b"0123",
                                b"456789abcdef"))
        result = self.run_guard(patch=False,
                                metadata=b"travelPlanId: " + identifier + b"\0")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_silent_scanner_fails_even_for_clean_candidate(self):
        result = self.run_guard(patch=False, TEST_SCANNER_SILENT="yes")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"self-test failed", result.stderr)

    def test_missing_app_token_detection_fails_self_test(self):
        for mode in ("TEST_SCANNER_SKIP_LEGACY_APP", "TEST_SCANNER_SKIP_STATELESS_APP"):
            with self.subTest(mode=mode):
                result = self.run_guard(patch=False, **{mode: "yes"})
                self.assertEqual(result.returncode, 65)
                self.assertEqual(result.stdout, b"")
                self.assertIn(b"Scanner detection self-test failed", result.stderr)
                self.assertNotIn(b"synthetic raw finding", result.stderr)

    def test_bad_framing_is_closed(self):
        self.assertNotEqual(self.run_guard(patch=False, metadata=b"unframed").returncode, 0)


if __name__ == "__main__":
    unittest.main()
