"""Redaction-safe diagnostics for a failed database connection.

Everything here returns *fixed vocabulary only*: a category phrase for the error and
booleans/categories about the URL's shape. The exception text and the URL are inspected in
memory and never copied into a result, so a connection string, password, host, user or
project ref cannot reach CI logs through this module.
"""

from __future__ import annotations

import re
from urllib.parse import urlsplit

_AUTH = "authentication failed (wrong password or user)"
_SATURATED = "too many connections / pooler saturated"

# sqlstate -> phrase. Checked before message text.
_BY_SQLSTATE = {
    "28P01": _AUTH,
    "28000": _AUTH,
    "3D000": "database does not exist",
    "53300": _SATURATED,
    "53400": _SATURATED,
    "08001": "could not establish the connection",
    "08006": "connection failed",
    "57P03": "server is not accepting connections yet",
}

# (lowercase substrings, phrase). First rule with any matching substring wins, so the
# specific ones come first.
_BY_TEXT: tuple[tuple[tuple[str, ...], str], ...] = (
    (
        ("tenant or user not found",),
        "tenant or user not found (pooler username must be postgres.<project-ref>)",
    ),
    (
        (
            "password authentication failed",
            "authentication failed",
            "no password supplied",
        ),
        _AUTH,
    ),
    (
        (
            "could not translate host name",
            "name or service not known",
            "nodename nor servname",
            "temporary failure in name resolution",
            "failed to resolve",
            "getaddrinfo",
        ),
        "host name could not be resolved",
    ),
    (
        (
            "network is unreachable",
            "no route to host",
            "cannot assign requested address",
        ),
        "network unreachable (IPv6-only host from an IPv4 runner?)",
    ),
    (("timeout expired", "timed out", "connection timeout"), "connection timed out"),
    (
        (
            "too many connections",
            "max client connections",
            "remaining connection slots",
            "maxclientconn",
        ),
        _SATURATED,
    ),
    (
        (
            "server does not support ssl",
            "ssl is required",
            "sslmode",
            "ssl error",
            "ssl syscall",
            "certificate verify failed",
            "no pg_hba.conf entry",
        ),
        "SSL required/failed",
    ),
    (("connection refused",), "connection refused"),
)


def _text(exc: BaseException) -> str:
    """Lower-cased messages of the exception and its cause chain (in memory only)."""
    parts: list[str] = []
    seen: set[int] = set()
    cur: BaseException | None = exc
    while cur is not None and id(cur) not in seen and len(seen) < 4:
        seen.add(id(cur))
        try:
            parts.append(str(cur))
        except Exception:  # pragma: no cover - a hostile __str__
            pass
        cur = cur.__cause__ or cur.__context__
    return "\n".join(parts).lower()


def classify_connect_error(exc: BaseException) -> str:
    """Class name plus a fixed phrase; never any part of the exception message."""
    name = type(exc).__name__
    state = getattr(exc, "sqlstate", None)
    if not isinstance(state, str) or not re.fullmatch(r"[0-9A-Z]{5}", state):
        state = None
    if state in _BY_SQLSTATE:
        return f"{name}: {_BY_SQLSTATE[state]}"
    text = _text(exc)
    for needles, phrase in _BY_TEXT:
        if any(n in text for n in needles):
            return f"{name}: {phrase}"
    if 'database "' in text and "does not exist" in text:
        return f"{name}: database does not exist"
    return f"{name} (sqlstate {state})" if state else name


def url_shape_report(url: str) -> list[str]:
    """Booleans/categories about the URL's shape; never a value taken from the URL."""
    out: list[str] = []
    if url != url.strip() or re.search(r"\s", url) or re.search(r"[\"'`]", url):
        out.append("url has stray whitespace/newline/quotes (check the secret value)")
    else:
        out.append("url has no stray whitespace/newline/quotes")
    cleaned = url.strip().strip("\"'`").strip()
    rest = cleaned.split("://", 1)[-1]
    authority = re.split(r"[/?#]", rest, maxsplit=1)[0]
    userinfo = rest.rsplit("@", 1)[0] if "@" in rest else ""
    reserved = (
        rest.count("@") > 1
        or ("@" in rest and "@" not in authority)
        or re.search(r"%(?![0-9A-Fa-f]{2})", userinfo) is not None
    )
    note = "password appears to contain unencoded reserved characters"
    try:
        parts = urlsplit(cleaned)
        port = parts.port
        host = (parts.hostname or "").lower()
        user = parts.username
        password = parts.password
    except ValueError:
        out.append("url could not be parsed (check port and brackets)")
        if reserved:
            out.append(note)
        return out
    out.append(
        "scheme is postgresql/postgres"
        if parts.scheme in ("postgresql", "postgres")
        else "scheme is NOT postgresql/postgres"
    )
    if port is None:
        out.append("port is missing")
    elif port == 6543:
        out.append("port is 6543 (transaction pooler; the runner refuses it)")
    else:
        out.append("port is present and is not 6543")
    pooler = host.endswith(".pooler.supabase.com")
    if pooler:
        out.append("host kind: pooler")
    elif host.startswith("db.") and host.endswith(".supabase.co"):
        out.append("host kind: direct (db.*.supabase.co, IPv6-only)")
    else:
        out.append("host kind: other")
    if pooler:
        ok = bool(user) and re.fullmatch(r"postgres\.[^.\s]+", user or "") is not None
        out.append(
            "pooler username has the postgres.<project-ref> form"
            if ok
            else "pooler username does NOT have the postgres.<project-ref> form"
        )
    out.append("password is present" if password else "password is missing")
    if reserved:
        out.append(note)
    return out


def describe_connect_failure(exc: BaseException, url: str) -> str:
    """Multi-line, redaction-safe text for ``ExecutorError``."""
    lines = [f"cannot connect: {classify_connect_error(exc)}"]
    lines += [f"  url check: {line}" for line in url_shape_report(url)]
    return "\n".join(lines)
