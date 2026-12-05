#!/usr/bin/env python3
"""Create a private candidate index, object store, and exact patch.

Read existing source objects through a Git alternate. All newly written
candidate objects belong to the temporary directory, never the task's normal
object database. The shell owns cleanup and later inspection of this store.
The path preflight is conservative: selected tracked entries (even unchanged
ones) and unignored untracked entries must all pass before staging.
Only the admitted file-name set is passed to the index writer; directory
scopes are never re-expanded after admission.
This is not isolation from other processes with the same OS permissions.
"""
import os
from pathlib import Path
import re
import subprocess
import sys

sys.dont_write_bytecode = True
from publication_path_policy import MAX_BYTES, PublicationBlocked, check_path


def git(*args, env, input=None):
    return subprocess.run(["git", *args], env=env, input=input, check=True,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          timeout=120).stdout


def require_full_checkout(env):
    """A missing sparse entry is not evidence of an intentional deletion.

    Only the current checkout's real index can establish its completeness.
    Never inherit a caller-selected alternate index or checkout location.
    """
    if any(key in env for key in (
            "GIT_INDEX_FILE", "GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR")):
        raise PublicationBlocked("Custom Git checkout or index is not supported.")
    index = git("rev-parse", "--path-format=absolute", "--git-path", "index",
                env=env)
    if not index.endswith(b"\n"):
        raise PublicationBlocked("Checkout index could not be verified.")
    index = index[:-1]
    if (not os.path.isabs(index) or b"\n" in index or b"\r" in index
            or os.path.islink(index) or not os.path.isfile(index)):
        raise PublicationBlocked("Checkout index could not be verified.")
    config = subprocess.run(
        ["git", "config", "--bool", "--get", "core.sparseCheckout"],
        env=env, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=30)
    if config.returncode == 0 and config.stdout == b"true\n":
        raise PublicationBlocked("Sparse checkout is not supported for publication.")
    if not (config.returncode == 1 and not config.stdout
            or config.returncode == 0 and config.stdout == b"false\n"):
        raise PublicationBlocked("Checkout configuration could not be verified.")
    # Reject manually marked skip-worktree entries too. Read the real index,
    # before installing the isolated candidate index and object directory.
    entries = git("ls-files", "-t", "-z", env=env)
    if entries and not entries.endswith(b"\0"):
        raise PublicationBlocked("Checkout inventory could not be verified.")
    if any(entry.startswith(b"S ") for entry in entries.split(b"\0")):
        raise PublicationBlocked("Skip-worktree entries are not supported for publication.")


def snapshot(source, directory, scopes):
    if not re.fullmatch(r"[0-9a-f]{40}", source):
        raise PublicationBlocked("Invalid source commit identity.")
    if any(os.environ.get(key) for key in (
            "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES",
            "GIT_QUARANTINE_PATH")):
        raise PublicationBlocked("Custom Git object storage is not supported.")
    for scope in scopes:
        check_path(os.fsencode(scope))
    env = os.environ.copy()
    require_full_checkout(env)
    original = git("rev-parse", "--path-format=absolute", "--git-path", "objects",
                   env=env)
    if not original.endswith(b"\n"):
        raise PublicationBlocked("Git object storage could not be resolved.")
    original = original[:-1]
    if (not os.path.isabs(original) or b"\n" in original or b"\r" in original
            or not os.path.isdir(original)):
        raise PublicationBlocked("Git object storage could not be resolved.")

    directory = directory.resolve(strict=True)
    objects = directory / "objects"
    (objects / "info").mkdir(parents=True, mode=0o700)
    (objects / "pack").mkdir(mode=0o700)
    (objects / "info" / "alternates").write_bytes(original + b"\n")
    env["GIT_OBJECT_DIRECTORY"] = str(objects)
    env["GIT_INDEX_FILE"] = str(directory / "index")
    # Empty values are not an additional alternate.
    env.pop("GIT_ALTERNATE_OBJECT_DIRECTORIES", None)
    env.pop("GIT_QUARANTINE_PATH", None)
    git("read-tree", source, env=env)
    paths = git("--literal-pathspecs", "ls-files", "--cached", "--others",
                "--exclude-standard", "-z", "--", *scopes, env=env)
    if not paths:
        raise PublicationBlocked("No paths in requested publication scope.")
    if not paths.endswith(b"\0"):
        raise PublicationBlocked("Invalid candidate path inventory.")
    admitted = set(paths[:-1].split(b"\0"))
    for path in admitted:
        check_path(path)
    for scope in scopes:
        literal = os.fsencode(scope)
        if not any(path == literal or path.startswith(literal + b"/")
                   for path in admitted):
            raise PublicationBlocked("Requested publication path was not found.")

    # update-index consumes exact file names, unlike git add pathspecs which
    # can expand directories again. Preserve removals and file/directory
    # replacements without selecting newly appearing descendants. NUL framing
    # avoids option injection and argv size limits. Ignore rules were applied
    # during inventory; unchanged tracked entries remain in the candidate.
    inventory = b"\0".join(sorted(admitted)) + b"\0"
    git("update-index", "--add", "--remove", "--replace", "-z", "--stdin",
        env=env, input=inventory)
    tree = git("write-tree", env=env).strip().decode("ascii")
    if not re.fullmatch(r"[0-9a-f]{40}", tree):
        raise PublicationBlocked("Invalid frozen publication tree.")
    # A replacement can remove conflicting index entries. Verify that even
    # those effects remain within the admitted set before generating a patch.
    changed = git("diff", "--name-only", "--no-renames", "-z",
                  "--no-ext-diff", "--no-textconv", "--no-relative",
                  "--ignore-submodules=none", source, tree, "--", env=env)
    if changed and (not changed.endswith(b"\0")
                    or not set(changed[:-1].split(b"\0")) <= admitted):
        raise PublicationBlocked("Snapshot contains paths outside admitted inventory.")
    patch = git("diff", "--no-ext-diff", "--no-textconv", "--binary",
                source, tree, "--", env=env)
    if not patch:
        raise PublicationBlocked("No local changes to dispatch.")
    if len(patch) > MAX_BYTES:
        raise PublicationBlocked("Candidate exceeds the inspection size limit.")
    (directory / "patch").write_bytes(patch)
    return tree


def main():
    try:
        if len(sys.argv) < 3:
            raise PublicationBlocked("Incomplete publication snapshot request.")
        print(snapshot(sys.argv[1], Path(sys.argv[2]), sys.argv[3:]))
        return 0
    except PublicationBlocked as error:
        print("Publication blocked: " + str(error), file=sys.stderr)
        return 65
    except (OSError, ValueError, subprocess.SubprocessError):
        print("Publication blocked: snapshot could not complete.", file=sys.stderr)
        return 65


if __name__ == "__main__":
    sys.exit(main())
