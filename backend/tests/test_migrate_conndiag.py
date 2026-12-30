"""Connection-failure diagnostics: fixed vocabulary, never any secret (no database)."""

import sys
import traceback
import types

import pytest

from migrate import conndiag
from migrate import executor as ex_mod
from tests.migrate_env import clean_ci_env  # noqa: F401  (autouse: no CI variables)

SECRET = "S3NTINEL-pa55"
HOST = "sentinel-host-ref123"
USER = "sentinel-user"
SENTINELS = (SECRET, HOST, USER, "ref123")


class _PgError(Exception):
    pass


class OperationalError(_PgError):
    pass


class ProgrammingError(_PgError):
    pass


class FakeError(OperationalError):
    def __init__(self, msg, sqlstate=None):
        super().__init__(msg)
        self.sqlstate = sqlstate


@pytest.fixture(autouse=True)
def fake_psycopg(monkeypatch):
    mod = types.ModuleType("psycopg")
    mod.Error = _PgError
    mod.OperationalError = OperationalError
    mod.ProgrammingError = ProgrammingError
    monkeypatch.setitem(sys.modules, "psycopg", mod)
    return mod


def url(
    host="aws-0-x.pooler.supabase.com", user=f"postgres.{USER}", port=5432, pw=SECRET
):
    return f"postgresql://{user}:{pw}@{host}:{port}/postgres"


@pytest.mark.parametrize(
    "msg,state,phrase",
    [
        ("FATAL: password authentication failed", None, "authentication failed"),
        ("anything", "28P01", "authentication failed"),
        ("FATAL: Tenant or user not found", None, "aws-0 vs aws-1"),
        ("FATAL: Tenant or user not found", None, "project is not paused"),
        ("anything", "28000", "authentication or network access rejected"),
        ("no pg_hba.conf entry for host", "28000", "pg_hba.conf"),
        ("server does not support SSL", "28000", "SSL required/failed"),
        (
            "could not translate host name to address",
            None,
            "host name could not be resolved",
        ),
        ("connection timeout expired", None, "connection timed out"),
        ("Network is unreachable", None, "typically IPv6-only unless the IPv4 add-on"),
        ("No route to host", None, "also check firewalls"),
        (
            "server does not support SSL, but SSL was required",
            None,
            "SSL required/failed",
        ),
        ('FATAL: database "x" does not exist', None, "database does not exist"),
        ("anything", "3D000", "database does not exist"),
        ('FATAL: database "sslmode" does not exist', None, "database does not exist"),
        (
            'FATAL: database "db timed out" does not exist',
            None,
            "database does not exist",
        ),
        ('FATAL: role "ssl_user" does not exist', None, "role (user) does not exist"),
        ("FATAL: max client connections reached", None, "pooler saturated"),
        ("Connection refused", None, "connection refused"),
    ],
)
def test_known_errors_map_to_fixed_phrases(msg, state, phrase):
    assert phrase in conndiag.classify_connect_error(FakeError(msg, state))


def test_28000_is_not_always_wrong_password():
    out = conndiag.classify_connect_error(FakeError("anything", "28000"))
    assert "wrong password" not in out
    assert "wrong password" in conndiag.classify_connect_error(FakeError("x", "28P01"))


def test_non_operational_errors_get_class_name_only():
    exc = ProgrammingError('missing "=" after "u:p@h:5432/db?sslmode=require"')
    assert conndiag.classify_connect_error(exc) == "ProgrammingError"
    noscheme = "u:p@h:5432/db?sslmode=require"
    text = conndiag.describe_connect_failure(exc, noscheme)
    assert "SSL" not in text.split("url check")[0]
    assert text.startswith("cannot connect: ProgrammingError\n")


def test_unknown_error_is_class_and_sqlstate_only():
    assert conndiag.classify_connect_error(FakeError(f"weird {SECRET}")) == "FakeError"
    assert (
        conndiag.classify_connect_error(FakeError(f"weird {SECRET}", "XX999"))
        == "FakeError (sqlstate XX999)"
    )
    # A non-sqlstate-shaped attribute is never echoed.
    assert conndiag.classify_connect_error(FakeError("x", f"{SECRET}")) == "FakeError"


def test_exception_text_with_secret_never_appears_in_the_result():
    for msg in (
        f"password authentication failed for user {USER} host {HOST} pw {SECRET}",
        f"Tenant or user not found {SECRET}",
        f"unmapped {SECRET} {HOST}",
    ):
        out = conndiag.classify_connect_error(FakeError(msg))
        assert not any(s in out for s in SENTINELS)


def all_shapes():
    """Every URL shape, with sentinels in host, user and password."""
    return {
        "pooler_ok": url(host=f"{HOST}.pooler.supabase.com"),
        "direct": url(host=f"db.{HOST}.supabase.co", user=USER),
        "other_host": url(host=f"{HOST}.example.com"),
        "bad_pooler_user": url(host=f"{HOST}.pooler.supabase.com", user=USER),
        "unparseable": f"postgresql://{USER}:{SECRET}@{HOST}:notaport/db",
        "missing_port": url(host=f"{HOST}.pooler.supabase.com").replace(":5432", ""),
        "no_scheme": f"{USER}:{SECRET}@{HOST}:5432/db?sslmode=require",
    }


@pytest.mark.parametrize("name", list(all_shapes()))
def test_every_output_is_sentinel_free(name):
    shape = all_shapes()[name]
    report = "\n".join(conndiag.url_shape_report(shape))
    assert not any(s in report for s in SENTINELS), report
    for msg in (
        f"password authentication failed for {USER} at {HOST} {SECRET}",
        f"Tenant or user not found {USER} {HOST}",
        f"unmapped {SECRET} {HOST} {USER}",
    ):
        for exc in (FakeError(msg), FakeError(msg, "28000"), ProgrammingError(msg)):
            out = conndiag.describe_connect_failure(exc, shape)
            assert not any(s in out for s in SENTINELS), out


def test_url_shape_pooler_ok():
    text = "\n".join(conndiag.url_shape_report(url()))
    assert "host kind: pooler" in text
    assert "postgres.<project-ref> form" in text and "does NOT" not in text
    assert "password is present" in text
    assert "port is present and is not 6543" in text
    assert "no stray whitespace" in text
    assert "unencoded" not in text


def test_url_shape_problems():
    direct = "\n".join(
        conndiag.url_shape_report(url(host="db.ref123.supabase.co", user="postgres"))
    )
    assert "direct (db.*.supabase.co, typically IPv6-only" in direct
    bad_user = "\n".join(conndiag.url_shape_report(url(user="postgres")))
    assert "pooler username does NOT" in bad_user
    assert "port is missing" in "\n".join(
        conndiag.url_shape_report(url().replace(":5432", ""))
    )
    assert "port is 6543" in "\n".join(conndiag.url_shape_report(url(port=6543)))
    assert "scheme is NOT" in "\n".join(
        conndiag.url_shape_report(url().replace("postgresql", "mysql"))
    )
    assert "password is missing" in "\n".join(conndiag.url_shape_report(url(pw="")))
    for dirty in (
        f'"{url()}"',
        f"'{url()}'",
        url().replace("/postgres", "/post gres"),
    ):
        assert "stray whitespace/newline/quotes (check" in "\n".join(
            conndiag.url_shape_report(dirty)
        )


def test_surrounding_whitespace_and_trailing_apostrophe_are_not_flagged():
    for ok in (url() + "\n", " " + url() + " ", url(pw=SECRET + "'")):
        text = "\n".join(conndiag.url_shape_report(ok))
        assert "no stray whitespace/newline/quotes" in text, ok


def test_at_sign_in_query_is_not_a_reserved_password_character():
    text = "\n".join(conndiag.url_shape_report(url() + "?contact=a@b"))
    assert "unencoded" not in text


def test_unencoded_reserved_characters_flagged_without_printing_them():
    for pw in (
        f"{SECRET}@x",
        f"{SECRET}/x",
        f"{SECRET}#x",
        f"{SECRET}%zz",
        f"{SECRET}?x",
    ):
        text = "\n".join(conndiag.url_shape_report(url(pw=pw)))
        assert "password appears to contain unencoded reserved characters" in text
        assert not any(s in text for s in SENTINELS)
    encoded = "\n".join(conndiag.url_shape_report(url(pw=f"{SECRET}%40x")))
    assert "unencoded" not in encoded


@pytest.mark.parametrize("sep", ["/", "?", "#"])
def test_numeric_prefix_password_before_reserved_separator_is_flagged(sep):
    bad = f"postgresql://postgres.{USER}:12345{sep}{SECRET}@{HOST}:5432/postgres"
    text = "\n".join(conndiag.url_shape_report(bad))
    assert "password appears to contain unencoded reserved characters" in text
    assert not any(s in text for s in SENTINELS)


@pytest.mark.parametrize("query", ["?application_name=a@b", "?contact=a@b.example"])
def test_numeric_port_with_at_sign_in_valid_query_is_not_flagged(query):
    for base in (f"postgresql://{HOST}:5432/postgres", f"postgresql://{HOST}:5432"):
        text = "\n".join(conndiag.url_shape_report(base + query))
        assert "unencoded" not in text


@pytest.mark.parametrize(
    "valid",
    [
        "postgresql://u:pw@h.x:5432/db?application_name=a@b",
        "postgresql://u:pw@h.x:5432/db#a@b.c",
        "postgresql://u:12345@h.x:5432/db",
        "postgresql://u:12345@h.x:5432/db?application_name=a@b",
        "postgresql://u:12345@h.x:5432/db#a@b.c",
        "postgresql://u:pw@h.x:5432#a@b.c:5432",
        "postgresql://u:pw@h.x:5432?application_name=a@b.c:5432",
    ],
)
def test_valid_userinfo_urls_are_not_flagged(valid):
    assert "unencoded" not in "\n".join(conndiag.url_shape_report(valid))


FIRM = conndiag.FIRM_NOTE
AMBIGUOUS = conndiag.AMBIGUOUS_NOTE


def _notes(u):
    text = "\n".join(conndiag.url_shape_report(u))
    return FIRM in text, AMBIGUOUS in text


@pytest.mark.parametrize(
    "credentialless",
    [
        "postgresql://localhost:5432/team@dept.example",
        "postgresql://localhost:5432/team@h.x:5432/db",
        "postgresql://h:5432/db#a@b.c",
        "postgresql://h:5432?flag&k=v@a.b",
        # the '@' sits in a query: each query guard on its own
        "postgresql://h.x:5432/db?application_name=a@b.c:5432",
        "postgresql://h.x:5432?application_name=a@b.c:5432",
        # an empty name is left unflagged on purpose
        "postgresql://:12345/abc@h.x:5432/db",
        # tails that are not a host
        "postgresql://u:12345/abc@h",
        "postgresql://u:12345/abc@h.x:5432abc",
        "postgresql://u:12345/x@h/d:5432",
        "postgresql://u:12345/x@h?d:5432",
        "postgresql://u:12345/x@h#d:5432",
        "postgresql://u:12345/x@a:b.c/db",
        "postgresql://u:12345/x@h.x y:5432",
    ],
)
def test_url_without_a_password_problem_gets_no_hint(credentialless):
    assert _notes(credentialless) == (False, False)


@pytest.mark.parametrize(
    "bad",
    [
        "postgresql://u:12345/abc@h.x:5432/db",
        "postgresql://u:12345?abc@h.x:5432/db",
        "postgresql://u:12345#abc@h.x:5432/db",
        "postgresql://u:12345/abc@h.x/db",
        "postgresql://u:12345/abc@db.x.supabase.co/postgres",
        "postgresql://u:12345/abc@[::1]:5432/db",
        "postgresql://u:12345/abc@[::1]/db",
        "postgresql://u:12345/abc@h.x:5432",  # tail ends the string
        "postgresql://u:12345/a@b/c@h.x:5432/db",  # the last '@' decides
        "postgresql://postgres.ref:12345/abc@host:5432/postgres",
    ],
)
def test_numeric_prefix_password_shapes_are_flagged_firmly(bad):
    assert _notes(bad) == (True, False)


@pytest.mark.parametrize(
    "ambiguous",
    [
        "postgresql://h.x:5432/a@b.c:5432",
        "postgresql://db.example.com:5432/a@b.c:7",
        "postgresql://[::1]:5432/a@b.c:5",
        "postgresql://h.x:5432/team@dept.example",
    ],
)
def test_host_like_name_before_port_gets_only_the_ambiguous_hint(ambiguous):
    assert _notes(ambiguous) == (False, True)


def test_ambiguous_hint_does_not_echo_the_url():
    text = "\n".join(conndiag.url_shape_report(f"postgresql://h.x:5432/{SECRET}@b.c:7"))
    assert AMBIGUOUS in text and not any(s in text for s in SENTINELS)


def test_unparseable_url_is_reported_without_echo():
    text = "\n".join(
        conndiag.url_shape_report(f"postgresql://u:{SECRET}@{HOST}:notaport/db")
    )
    assert "could not be parsed" in text and SECRET not in text and HOST not in text


def _fake_psycopg(monkeypatch, exc):
    mod = sys.modules["psycopg"]

    def connect(*_a, **_k):
        raise OperationalError(*exc.args)

    mod.connect = connect


def test_executor_connect_failure_is_diagnosable_and_leak_free(monkeypatch, capsys):
    secret_url = url(host=f"{HOST}.pooler.supabase.com", pw=f"{SECRET}@x") + "\n"
    _fake_psycopg(
        monkeypatch,
        FakeError(
            f"connection to server at {HOST} failed: Tenant or user not found {SECRET}"
        ),
    )
    with pytest.raises(ex_mod.ExecutorError) as info:
        ex_mod.connect_from_env({ex_mod.URL_ENV: secret_url})
    message = str(info.value)
    assert "cannot connect: OperationalError: tenant or user not found" in message
    assert "host kind: pooler" in message
    assert "no stray whitespace/newline/quotes" in message
    assert "unencoded reserved characters" in message
    trace = "".join(traceback.format_exception(info.value))
    captured = capsys.readouterr()
    for blob in (message, repr(info.value), trace, captured.out, captured.err):
        assert not any(s in blob for s in SENTINELS)
    assert info.value.__cause__ is None and info.value.__suppress_context__


def test_failure_inside_the_diagnostic_does_not_chain_the_raw_error(monkeypatch):
    raw = f"RAWPSYCOPG connection to {HOST} failed {SECRET} {USER}"
    _fake_psycopg(monkeypatch, FakeError(raw))

    def boom(_url):
        raise RuntimeError(f"diag exploded {SECRET}")

    monkeypatch.setattr(conndiag, "url_shape_report", boom)
    with pytest.raises(ex_mod.ExecutorError) as info:
        ex_mod.connect_from_env({ex_mod.URL_ENV: url()})
    assert str(info.value) == "cannot connect: OperationalError"
    trace = "".join(
        traceback.format_exception(
            type(info.value), info.value, info.value.__traceback__, chain=True
        )
    )
    for blob in (str(info.value), trace):
        assert not any(s in blob for s in SENTINELS)
        assert "RAWPSYCOPG" not in blob and "diag exploded" not in blob
    assert info.value.__cause__ is None and info.value.__suppress_context__


def test_non_psycopg_connect_exception_is_also_contained():
    mod = sys.modules["psycopg"]

    def connect(*_a, **_k):
        raise UnicodeEncodeError("utf-8", f"{SECRET}\ud800", 0, 1, f"bad {SECRET}")

    mod.connect = connect
    with pytest.raises(ex_mod.ExecutorError) as info:
        ex_mod.connect_from_env({ex_mod.URL_ENV: url()})
    trace = "".join(
        traceback.format_exception(
            type(info.value), info.value, info.value.__traceback__, chain=True
        )
    )
    assert str(info.value).startswith("cannot connect: UnicodeEncodeError")
    assert SECRET not in trace and SECRET not in str(info.value)
    assert info.value.__cause__ is None and info.value.__suppress_context__


def test_cli_does_not_double_the_cannot_connect_prefix(monkeypatch):
    from migrate import cli

    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)  # CI mode prints generic text
    msg = "cannot connect: OperationalError"
    assert cli._connect_failure_text(ex_mod.ExecutorError(msg)) == msg
    assert (
        cli._connect_failure_text(ex_mod.ExecutorError("DATABASE_URL is not set"))
        == "cannot connect: DATABASE_URL is not set"
    )


def test_cli_connect_failure_text_is_generic_in_ci(monkeypatch):
    from migrate import cli

    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    text = cli._connect_failure_text(
        ex_mod.ExecutorError("cannot connect: password authentication failed for user x")
    )
    assert text == "cannot connect: the connection failed (detail is not printed in CI)"
    assert "password" not in text
