#!/usr/bin/env python3
"""Read a complete UTF-8 publication body, without lossy shell substitution.

A terminal sentinel preserves trailing newlines when Bash captures stdout.
Callers remove exactly that sentinel. Reject NUL before converting to a
shell variable, and bound the raw bytes by the publication envelope limit.
Do not print file names, contents or raw I/O diagnostics on failure.
"""
import sys

MAX_BODY_BYTES = 60000


def main():
    try:
        if len(sys.argv) == 1:
            data = sys.stdin.buffer.read(MAX_BODY_BYTES + 1)
        elif len(sys.argv) == 2:
            with open(sys.argv[1], "rb") as body:
                data = body.read(MAX_BODY_BYTES + 1)
        else:
            raise ValueError
        if len(data) > MAX_BODY_BYTES or b"\0" in data:
            raise ValueError
        data.decode("utf-8", errors="strict")
        sys.stdout.buffer.write(data + b".")
        return 0
    except (OSError, ValueError):
        print("Publication blocked: invalid or unreadable text input.", file=sys.stderr)
        return 65


if __name__ == "__main__":
    sys.exit(main())
