"""Shared fail-closed content and path admission rules for publication."""
MAX_BYTES = 16 * 1024 * 1024


class PublicationBlocked(Exception):
    """Only fixed, non-sensitive diagnostics may enter this exception."""


def is_text(data):
    try:
        text = data.decode("utf-8", errors="strict")
    except UnicodeError:
        return False
    return not any(ord(c) < 32 and c not in "\t\r\n" for c in text)


def check_text(data):
    if len(data) > MAX_BYTES:
        raise PublicationBlocked("Candidate exceeds the inspection size limit.")
    if not is_text(data):
        raise PublicationBlocked("Opaque or non-UTF-8 content requires review.")
    return data


def check_path(path):
    """Check selected path components without opening the candidate files."""
    check_text(path)
    if any(byte < 32 or byte == 127 for byte in path):
        raise PublicationBlocked("Control character in publication path.")
    components = path.lower().split(b"/")
    if any(part in (b"", b".", b"..") for part in components):
        raise PublicationBlocked("Noncanonical publication path.")
    for name in components:
        env_example = name in {b".env.example", b".env.sample", b".env.template"}
        if ((name == b".env" or name.startswith(b".env.") or name == b".envrc")
                and not env_example):
            raise PublicationBlocked("Credential-bearing path requires review.")
        if (name in {b"id_rsa", b"id_ed25519", b"id_ecdsa", b"id_dsa"}
                or name.endswith((b".pem", b".key", b".p12", b".pfx",
                                  b".zip", b".tar", b".gz", b".tgz",
                                  b".7z", b".rar", b".xz", b".bz2"))):
            raise PublicationBlocked("Credential-bearing or opaque path requires review.")
