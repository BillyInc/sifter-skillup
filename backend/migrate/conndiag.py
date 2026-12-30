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
_AUTH_NEUTRAL = (
    "authentication or network access rejected "
    "(check password, user, SSL and IP restrictions)"
)
_SATURATED = "too many connections / pooler saturated"

# sqlstate -> phrase. Checked before message text.
_BY_SQLSTATE = {
    "28P01": _AUTH,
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
        ("no pg_hba.conf entry", "pg_hba.conf"),
        "no pg_hba.conf entry (server access rule rejected the connection; "
        "check IP restrictions and SSL)",
    ),
    (
        ("tenant or user not found",),
        "tenant or user not found (check the pooler username, the pooler region/host "
        "(e.g. aws-0 vs aws-1) and that the project is not paused)",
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
        "network unreachable / no route (direct db.* hosts are typically IPv6-only "
        "unless the IPv4 add-on is enabled; also check firewalls and IP restrictions)",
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


def _is_operational(exc: BaseException) -> bool:
    """True only for psycopg.OperationalError, whose message is server/libpq text.

    Other psycopg errors (e.g. ProgrammingError for a malformed conninfo) can echo URL
    fragments in their message, so their text is never inspected.
    """
    try:
        import psycopg  # type: ignore[import-not-found]

        return isinstance(exc, psycopg.OperationalError)
    except Exception:  # not installed / odd module: be conservative
        return False


def _match_text(text: str, *, skip_auth: bool = False) -> str | None:
    # Server "X "name" does not exist" messages echo an identifier the user chose, which
    # may itself contain a keyword such as "ssl" or "timeout"; classify them first.
    if "does not exist" in text:
        if 'database "' in text:
            return "database does not exist"
        if 'role "' in text:
            return "role (user) does not exist"
    for needles, phrase in _BY_TEXT:
        if skip_auth and phrase == _AUTH:
            continue
        if any(n in text for n in needles):
            return phrase
    return None


def classify_connect_error(exc: BaseException) -> str:
    """Class name plus a fixed phrase; never any part of the exception message."""
    name = type(exc).__name__
    state = getattr(exc, "sqlstate", None)
    if not isinstance(state, str) or not re.fullmatch(r"[0-9A-Z]{5}", state):
        state = None
    operational = _is_operational(exc)
    if state == "28000":
        # Generic "invalid authorization": text rules first, else a neutral phrase.
        phrase = _match_text(_text(exc), skip_auth=True) if operational else None
        return f"{name}: {phrase or _AUTH_NEUTRAL}"
    if state in _BY_SQLSTATE:
        return f"{name}: {_BY_SQLSTATE[state]}"
    if operational:
        phrase = _match_text(_text(exc))
        if phrase:
            return f"{name}: {phrase}"
    return f"{name} (sqlstate {state})" if state else name


_TAIL = re.compile(
    r"(?P<host>\[[0-9A-Fa-f:.]+\]|[^/?#@\s:\[\]]+)(?P<port>:\d+)?(?:[/?#]|$)"
)
_POOLER_USER = re.compile(r"postgres\.[^.\s]+")

FIRM_NOTE = "password appears to contain unencoded reserved characters"
AMBIGUOUS_NOTE = (
    'URL has an "@" after the path: either the password contains unencoded reserved '
    'characters, or this is a credential-less URL whose database name contains "@"'
)


def _numeric_prefix_password(authority: str, rest: str) -> str | None:
    """Classify ``name:digits/...@host`` shapes: ``"firm"``, ``"ambiguous"`` or ``None``.

    ``user:12345/abc@host:5432/db`` makes the authority end at ``user:12345`` (the digits
    parse as a port) while the real host follows a later '@'. A candidate needs: an
    authority of ``name:digits`` with a non-empty name that is not ``localhost``; a tail
    after the last '@' that is a host (bracketed IPv6, a name containing '.', or any name
    with an explicit ``:port``); and an '@' that is not inside a query or fragment.

    A credential-less ``host:port/path@x`` has the same shape, so it cannot always be told
    apart. The result is ``"firm"`` only when the name before the colon cannot be a
    hostname (no '.', not bracketed) or is a ``postgres.<ref>`` pooler username; when it
    could be a host the result is ``"ambiguous"`` and the caller must not claim a password
    problem. An empty name (``:12345/abc@h.x``) is deliberately left unflagged.
    """
    if not re.fullmatch(r"[^@]*:\d+", authority):
        return None
    name = authority.rpartition(":")[0]
    if not name or name.lower() == "localhost":
        return None
    head, sep, tail = rest[len(authority) :].rpartition("@")
    if not sep:  # also covers an authority that is the whole URL
        return None
    m = _TAIL.match(tail)
    if not m or not (m["port"] or "." in m["host"] or m["host"][0] == "["):
        return None
    if head[0] == "/" and ("?" in head or "#" in head):
        return None  # the '@' sits in the query string or fragment
    if head[0] == "?" and "=" in head:
        return None  # "?key=value@..." is a valid query
    host_like = "." in name or name[0] == "["
    if not host_like or _POOLER_USER.fullmatch(name):
        return "firm"
    return "ambiguous"


def url_shape_report(url: str) -> list[str]:
    """Booleans/categories about the URL's shape; never a value taken from the URL."""
    out: list[str] = []
    # connect_from_env strips surrounding whitespace, so only quotes or inner whitespace
    # are reported. Quotes count only when they wrap the value (or lead it).
    stripped = url.strip()
    quoted = bool(stripped) and (
        stripped[0] in "\"'`"
        or (len(stripped) > 1 and stripped[0] == stripped[-1] in "\"'`")
    )
    if quoted or re.search(r"\s", stripped):
        out.append("url has stray whitespace/newline/quotes (check the secret value)")
    else:
        out.append("url has no stray whitespace/newline/quotes")
    cleaned = stripped
    if len(cleaned) > 1 and cleaned[0] == cleaned[-1] and cleaned[0] in "\"'`":
        cleaned = cleaned[1:-1].strip()
    elif cleaned[:1] in ('"', "'", "`"):
        cleaned = cleaned[1:]
    rest = cleaned.split("://", 1)[-1]
    authority = re.split(r"[/?#]", rest, maxsplit=1)[0]
    userinfo = authority.rpartition("@")[0] if "@" in authority else ""
    # '@' only counts in the authority; an '@' after it with a user:password-looking
    # authority means the password contained '/', '?' or '#'.
    userish = ":" in authority and not authority.rpartition(":")[2].isdigit()
    reserved = (
        authority.count("@") > 1
        or ("@" in rest and "@" not in authority and userish)
        or re.search(r"%(?![0-9A-Fa-f]{2})", userinfo or (authority if userish else ""))
        is not None
    )
    prefix = _numeric_prefix_password(authority, rest)
    reserved = reserved or prefix == "firm"
    note = FIRM_NOTE if reserved else AMBIGUOUS_NOTE
    reserved = reserved or prefix == "ambiguous"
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
        out.append(
            "host kind: direct (db.*.supabase.co, typically IPv6-only unless the IPv4 add-on is enabled)"
        )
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
