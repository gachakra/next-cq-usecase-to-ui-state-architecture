#!/usr/bin/env python3
"""Inspect and dispatch one metadata-only publication request.

The shell supplies NUL-framed canonical arguments through stdin. Validate and
scan that same frame, then send the corresponding JSON through gh stdin to
the single allowed Git origin. Never log raw fields or CLI diagnostics.
This local helper is defense in depth, not the remote authorization boundary.
"""
import json
from pathlib import Path
import re
import subprocess
import sys

DIRECTORY = Path(__file__).resolve().parent
MAX_FRAME = 16 * 1024 * 1024
MAX_REQUEST = 60000


def main():
    try:
        frame = sys.stdin.buffer.read(MAX_FRAME + 1)
        if len(frame) > MAX_FRAME or not frame.endswith(b"\0"):
            raise ValueError
        args = frame[:-1].decode("utf-8").split("\0")
        if (len(args) < 7 or args[:2] != ["workflow", "run"]
                or args[2] not in ("cdx-develop.yml", "cdx-design.yml", "cdx-review.yml")
                or args[3:5] != ["--ref", "main"] or len(args[5:]) % 2):
            raise ValueError
        fields = {}
        for option, field in zip(args[5::2], args[6::2]):
            key, separator, value = field.partition("=")
            if (option != "-f" or not separator
                    or not re.fullmatch(r"[a-z][a-z0-9_]*", key)
                    or key in fields or key.startswith("patch_")):
                raise ValueError
            fields[key] = value
        # Check the complete serialized envelope before any remote mutation.
        payload = json.dumps(fields, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        envelope = json.dumps({"ref": "main", "inputs": fields},
                              ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if len(envelope) > MAX_REQUEST:
            raise ValueError
        scan_frame = frame
        # Inline comments are nested JSON. Scan decoded text as well as the
        # exact serialized dispatch fields; escaping must not hide a finding.
        if args[2] == "cdx-review.yml" and fields.get("review_comments"):
            comments = json.loads(fields["review_comments"])
            if not isinstance(comments, list) or len(comments) > 50:
                raise ValueError
            for comment in comments:
                if not isinstance(comment, dict):
                    raise ValueError
                for key in ("path", "body"):
                    value = comment.get(key)
                    if not isinstance(value, str) or "\0" in value:
                        raise ValueError
                    scan_frame += value.encode("utf-8") + b"\0"
        subprocess.run([sys.executable, str(DIRECTORY / "check-publication.py")],
                       input=scan_frame, stdout=subprocess.DEVNULL, check=True)
        resolved = subprocess.run(
            [sys.executable, str(DIRECTORY / "resolve-publication-repository.py")],
            stdout=subprocess.PIPE, check=True, timeout=20,
        )
        repository = resolved.stdout.decode("ascii").strip()
        if not re.fullmatch(r"gachakra/(?:nuxt|next)-cq-usecase-to-ui-state-architecture", repository):
            raise ValueError
        dispatch = subprocess.run(
            ["gh", "workflow", "run", args[2], "--ref", "main",
             "--repo", "github.com/" + repository, "--json"],
            input=payload, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            timeout=120,
        )
        if dispatch.returncode:
            print("Workflow dispatch failed.", file=sys.stderr)
            return dispatch.returncode if dispatch.returncode > 0 else 65
        return 0
    except (OSError, ValueError, subprocess.SubprocessError):
        print("Publication blocked: metadata dispatch could not complete.", file=sys.stderr)
        return 65


if __name__ == "__main__":
    sys.exit(main())
