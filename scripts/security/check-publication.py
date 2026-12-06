#!/usr/bin/env python3
"""Fail-closed pre-publication check, not an authorization boundary.

Inspect the exact raw patch, outbound metadata, and changed blobs from the
temporary Git index, never a later worktree read. A removed secret may still
be present in the patch's deletion/context lines. Do not print payloads, paths,
scanner findings, scanner diagnostics, or subprocess arguments on failure.

Opaque image assets require prior Owner review of their exact path and
SHA-256. A reviewed image is not machine-certified to be free of sensitive
pixels or metadata. Other opaque content is held; no runtime bypass exists.
"""

import argparse
import base64
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import random
import string
import shutil
import subprocess
import sys
import tempfile

# Do not create bytecode files in a task checkout during publication.
sys.dont_write_bytecode = True
from publication_path_policy import (MAX_BYTES, PublicationBlocked, check_path,
                                     check_text, is_text)

SCANNER_VERSION = "8.30.1"
FINDING_EXIT = 23
REGULAR_MODES = {b"100644", b"100755"}
ZERO_OID = b"0" * 40
POLICY = Path(__file__).resolve().with_name("gitleaks.toml")
BINARY_POLICY = Path(__file__).resolve().with_name("reviewed-binary-assets.json")
IMAGE_SUFFIXES = (b".png", b".jpg", b".jpeg", b".webp", b".gif", b".ico", b".avif")
# Context is necessary: ordinary domain IDs and Git hashes are not private
# execution identifiers. Support labels in English and Japanese, and the
# structured filenames produced by local execution clients.
SESSION_UUID = r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?![0-9a-f-])"
SESSION_REFERENCE = re.compile(
    r"(?:(?<![A-Za-z0-9_])(?:(?:root|codex|agent|review|worker)[ _-]*)?"
    r"session(?:[ _-]*id)?(?![A-Za-z0-9_])"
    r"|(?:ルート[ \t]*)?セッション(?:[ \t]*(?:の[ \t]*)?ID)?"
    r"|(?<![A-Za-z0-9_])codex[ \t]+resume(?![A-Za-z0-9_]))"
    r"""[ \t]*["'\x60]?[ \t]*(?:[:=：＝]|は|が|を)?[ \t]*["'\x60「『（(<【]?[ \t]*"""
    + SESSION_UUID, re.IGNORECASE,
)
ROLLOUT_REFERENCE = re.compile(
    r"(?<![A-Za-z0-9_])rollout-[0-9TtZz._:+-]{0,80}" + SESSION_UUID + r"\.jsonl\b",
    re.IGNORECASE,
)
# Concrete temporary workspaces can lie outside a user's home directory.
# Treat generated workspace names and structured OS paths as private even
# when they are directly under a temporary root. A narrowly reserved example
# path is a documentation convention, not an arbitrary "example" bypass.
TEMPORARY_PATH = re.compile(
    r"(?<![A-Za-z0-9_./-])/(?:private/)?(?:"
    r"var/folders/[A-Za-z0-9_]{2}/[A-Za-z0-9_-]{8,}/T(?:/|(?=\s|$))"
    r"|(?:tmp|var/tmp)/"
    r"""(?P<relative>[A-Za-z0-9_.-]+(?:/[^/\s"'\x60<>()[\]{},;]+)*)"""
    r")",
    re.IGNORECASE,
)
GENERATED_WORKSPACE = re.compile(
    r"(?:"
    r"[A-Za-z0-9_.-]*(?:cdx|codex|audit|review|clone|worktree|verification)"
    r"[A-Za-z0-9_.-]*[-.][A-Za-z0-9_.-]{4,}"
    r"|(?:[A-Za-z0-9_.-]+-)?pr[0-9]+[-_][0-9]{8}(?:[-.][A-Za-z0-9_.-]+)?"
    r"|tmp\.[A-Za-z0-9_-]{6,})",
    re.IGNORECASE,
)
# Only the entire literal reserved example path is exempt from this heuristic.
# The original bytes still reach every other privacy and credential check.
DOCUMENTATION_TEMP_EXAMPLE = "/" + "tmp/" + "example/" + "output.txt"


def contains_temporary_path(text):
    for match in TEMPORARY_PATH.finditer(text):
        relative = match.group("relative")
        if relative is None:
            return True
        if match.group(0) == DOCUMENTATION_TEMP_EXAMPLE:
            continue
        if "/" in relative or GENERATED_WORKSPACE.fullmatch(relative):
            return True
    return False


def run_git(*args, index):
    env = {**os.environ, "GIT_INDEX_FILE": str(index)}
    result = subprocess.run(
        ["git", *args], env=env, stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL, check=True, timeout=120,
    )
    return result.stdout


def check_reviewed_image(path, data):
    """Permit only an exact, previously reviewed opaque image blob.

    The manifest is protected infrastructure, published by the Owner rather
    than the Bot. It is not a general secret-scanner allowlist. A path rename,
    content change, or new image needs its own reviewed entry. The local
    policy is trusted operator configuration, not an authorization boundary.
    """
    if not path.lower().endswith(IMAGE_SUFFIXES):
        raise PublicationBlocked("Opaque non-image content requires review.")
    if not path.startswith((b"app/", b"src/", b"public/")):
        raise PublicationBlocked("Opaque content outside application assets requires review.")
    try:
        policy = json.loads(BINARY_POLICY.read_text(encoding="utf-8"))
        if not isinstance(policy, dict) or set(policy) != {"reviewed_images"}:
            raise ValueError
        entries = policy["reviewed_images"]
        if not isinstance(entries, list):
            raise ValueError
        seen = set()
        for entry in entries:
            if not isinstance(entry, dict) or set(entry) != {"path", "sha256"}:
                raise ValueError
            name, digest = entry["path"], entry["sha256"]
            if (not isinstance(name, str) or not isinstance(digest, str)
                    or not re.fullmatch(r"[0-9a-f]{64}", digest)
                    or (name, digest) in seen):
                raise ValueError
            seen.add((name, digest))
        if (path.decode("utf-8"), hashlib.sha256(data).hexdigest()) not in seen:
            raise PublicationBlocked("Opaque image is not in the reviewed asset policy.")
    except (OSError, ValueError, TypeError):
        raise PublicationBlocked("Reviewed asset policy could not be read.") from None


class Scanner:
    """Use only the reviewed policy and a pinned scanner version.

    A task's inline allow comments, ignore file, baseline, or GITLEAKS_CONFIG
    must not change the publication decision. The local executable and policy
    still belong to the trusted operator/worktree; this is defense in depth.
    """

    def __init__(self, directory):
        executable = shutil.which("gitleaks")
        if not executable:
            raise PublicationBlocked("Required Gitleaks executable is unavailable.")
        self.executable = str(Path(executable).resolve())
        self.directory = directory
        self.env = {k: v for k, v in os.environ.items()
                    if not k.startswith("GITLEAKS_")}
        result = subprocess.run(
            [self.executable, "version"], cwd=directory, env=self.env,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            check=True, timeout=15,
        )
        if result.stdout.strip() != SCANNER_VERSION.encode("ascii"):
            raise PublicationBlocked("Unsupported Gitleaks version.")
        self.ignore = Path(directory) / ".gitleaksignore"
        self.ignore.write_bytes(b"")
        self.self_test()

    def self_test(self):
        # Version alone is not evidence that this binary and policy detect
        # credentials. Generate a deterministic, nonexistent credential-shaped
        # fixture in memory. Never store or print it, or contact its provider.
        rng = random.Random(173)
        def opaque_marker(kind):
            return ("gh" + kind + "_" + "".join(rng.choices(
                string.ascii_letters + string.digits, k=36))).encode("ascii")

        def segment(data):
            return base64.urlsafe_b64encode(data).rstrip(b"=")

        # This is only a credential-shaped fixture: dummy claims and random
        # bytes, never a signature, real App identity, or issued credential.
        jwt = b".".join((
            segment(b'{"alg":"RS256","typ":"JWT"}'),
            segment(b'{"iss":"fixture.invalid","sub":"synthetic","exp":0}'),
            segment(rng.randbytes(256)),
        ))
        stateless = b"gh" + b"s_" + b"0_" + jwt
        for marker in (opaque_marker("p"), opaque_marker("s"), stateless):
            if self.inspect(b"token = " + marker + b"\n") != FINDING_EXIT:
                raise PublicationBlocked("Scanner detection self-test failed.")
        if self.inspect(b"ordinary publication self-check\n") != 0:
            raise PublicationBlocked("Scanner clean-input self-test failed.")

    def inspect(self, data):
        result = subprocess.run(
            [self.executable, "stdin", "--config", str(POLICY),
             "--gitleaks-ignore-path", str(self.ignore),
             "--ignore-gitleaks-allow", "--redact=100", "--no-banner",
             "--no-color", "--exit-code", str(FINDING_EXIT),
             "--max-decode-depth", "5", "--max-target-megabytes", "64",
             "--timeout", "120"],
            input=data, cwd=self.directory, env=self.env,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            timeout=125,
        )
        return result.returncode

    def scan(self, data, category):
        check_text(data)
        if not data:
            return
        # Default scanner allowlists may intentionally ignore home paths.
        # This project's publication policy is independent of those defaults.
        if re.search(rb"/(?:Users|home)/[A-Za-z0-9._-]+/", data):
            raise PublicationBlocked("Local home path in " + category + ".")
        text = data.decode("utf-8")
        if SESSION_REFERENCE.search(text) or ROLLOUT_REFERENCE.search(text):
            raise PublicationBlocked("Session identifier in " + category + ".")
        if contains_temporary_path(text):
            raise PublicationBlocked("Local temporary path in " + category + ".")
        code = self.inspect(data)
        if code == FINDING_EXIT:
            raise PublicationBlocked("Potential sensitive content in " + category + ".")
        if code != 0:
            raise PublicationBlocked("Scanner failed while checking " + category + ".")


def read_blob(oid, index):
    if not re.fullmatch(rb"[0-9a-f]{40}", oid) or oid == ZERO_OID:
        raise PublicationBlocked("Invalid publication object identity.")
    object_id = oid.decode("ascii")
    size = int(run_git("cat-file", "-s", object_id, index=index))
    if size > MAX_BYTES:
        raise PublicationBlocked("Candidate exceeds the inspection size limit.")
    data = run_git("cat-file", "blob", object_id, index=index)
    if len(data) != size:
        raise PublicationBlocked("Publication object could not be read completely.")
    return data


def scan_patch(scanner, patch, source, index, expected_tree):
    if not re.fullmatch(r"[0-9a-f]{40}", source):
        raise PublicationBlocked("Invalid source commit identity.")
    if patch.stat().st_size > MAX_BYTES:
        raise PublicationBlocked("Candidate exceeds the inspection size limit.")
    patch_bytes = patch.read_bytes()
    if not patch_bytes:
        raise PublicationBlocked("Empty publication patch.")
    # Bind the patch and object inventory to the same immutable Git tree.
    # Merely scanning a text-encoded binary patch is not sufficient: the
    # inspected blobs must be the blobs represented by that exact patch.
    tree = run_git("write-tree", index=index).strip().decode("ascii")
    if not re.fullmatch(r"[0-9a-f]{40}", tree):
        raise PublicationBlocked("Invalid frozen publication tree.")
    expected_patch = run_git("diff", "--no-ext-diff", "--no-textconv",
                             "--binary", source, tree, "--", index=index)
    if expected_patch != patch_bytes:
        raise PublicationBlocked("Patch does not match the frozen publication tree.")
    if tree != expected_tree:
        raise PublicationBlocked("Inspected tree does not match expected publication tree.")
    scanner.scan(patch_bytes, "patch")
    raw = run_git("diff", "--raw", "-z", "--no-renames",
                  "--no-abbrev", "--no-ext-diff", "--no-textconv",
                  source, tree, "--", index=index)
    fields = raw.split(b"\0")
    if fields[-1] != b"" or len(fields) % 2 != 1 or len(fields) < 3:
        raise PublicationBlocked("Invalid changed-object inventory.")
    seen = set()
    for header, path in zip(fields[:-1:2], fields[1:-1:2]):
        parts = header.split()
        if len(parts) != 5 or not parts[0].startswith(b":"):
            raise PublicationBlocked("Invalid changed-object inventory.")
        old_mode, new_mode, old_oid, new_oid, status = parts
        old_mode = old_mode[1:]
        if status not in {b"A", b"M", b"D", b"T"}:
            raise PublicationBlocked("Unsupported changed-object status.")
        check_path(path)
        scanner.scan(path, "changed path")
        for mode, oid, old in ((old_mode, old_oid, True),
                               (new_mode, new_oid, False)):
            if mode == b"000000" and oid == ZERO_OID:
                continue
            if mode not in REGULAR_MODES:
                raise PublicationBlocked("Non-regular Git object requires review.")
            # Git binary deltas may contain both old and new bytes, so do not
            # infer text safety from the patch's printable encoding.
            data = read_blob(oid, index)
            if not is_text(data):
                # Both old and new opaque blobs may be encoded in the patch.
                # Path is part of the approval; do not deduplicate by OID.
                if mode != b"100644":
                    raise PublicationBlocked("Opaque executable content requires review.")
                check_reviewed_image(path, data)
                continue
            if old and b"GIT binary patch" not in patch_bytes:
                continue
            if oid not in seen:
                scanner.scan(data, "changed blob")
                seen.add(oid)
    return patch_bytes


def main():
    parser = argparse.ArgumentParser(description="Check a frozen publication candidate.")
    parser.add_argument("--patch", type=Path)
    parser.add_argument("--source-sha")
    parser.add_argument("--index", type=Path)
    parser.add_argument("--expected-tree-sha")
    parser.add_argument("--compressed-output", type=Path)
    parser.add_argument("--self-test", action="store_true", help="Check the local scanner only; never publish.")
    args = parser.parse_args()
    try:
        if args.self_test:
            if any((args.patch, args.source_sha, args.index, args.expected_tree_sha, args.compressed_output)):
                raise PublicationBlocked("Self-test is a separate operation.")
            with tempfile.TemporaryDirectory(prefix="cdx-publication-scan-") as directory:
                Scanner(directory)
            print("Publication scanner self-test passed.", file=sys.stderr)
            return 0
        if any((args.patch, args.source_sha, args.index, args.expected_tree_sha)) and not all(
                (args.patch, args.source_sha, args.index, args.expected_tree_sha)):
            raise PublicationBlocked("Incomplete patch inspection request.")
        if args.compressed_output and not args.patch:
            raise PublicationBlocked("Compressed output requires a patch.")
        metadata = sys.stdin.buffer.read(MAX_BYTES + 1)
        if len(metadata) > MAX_BYTES or not metadata.endswith(b"\0"):
            raise PublicationBlocked("Invalid publication metadata framing.")
        # NUL separates actual shell arguments, not a reinterpreted JSON string.
        # Inspect their exact contents, including refs, titles, and body text.
        with tempfile.TemporaryDirectory(prefix="cdx-publication-scan-") as directory:
            scanner = Scanner(directory)
            scanner.scan(b"\n".join(metadata[:-1].split(b"\0")), "metadata")
            if args.patch:
                patch_bytes = scan_patch(scanner, args.patch, args.source_sha, args.index,
                                         args.expected_tree_sha)
                if args.compressed_output:
                    # Seal the exact bytes held during inspection. The helper
                    # must never reopen the original patch to encode it.
                    with args.compressed_output.open("xb") as output:
                        output.write(gzip.compress(patch_bytes, compresslevel=9, mtime=0))
                    print(hashlib.sha256(patch_bytes).hexdigest())
    except PublicationBlocked as error:
        print("Publication blocked: " + str(error), file=sys.stderr)
        return 65
    except (OSError, ValueError, subprocess.SubprocessError):
        print("Publication blocked: inspection could not complete.", file=sys.stderr)
        return 65
    print("Publication inspection passed.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
