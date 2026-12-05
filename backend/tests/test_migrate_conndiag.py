"""Connection-failure diagnostics: fixed vocabulary, never any secret (no database)."""

import sys
import traceback
import types

import pytest

from migrate import conndiag
from migrate import executor as ex_mod

SECRET = "S3NTINEL-pa55"
HOST = "sentinel-host-ref123"
USER = "sentinel-user"
SENTINELS = (SECRET, HOST, USER, "ref123")


class FakeError(Exception):
    def __init__(self, msg, sqlstate=None):
        super().__init__(msg)
        self.sqlstate = sqlstate


def url(
    host="aws-0-x.pooler.supabase.com", user=f"postgres.{USER}", port=5432, pw=SECRET
):
    return f"postgresql://{user}:{pw}@{host}:{port}/postgres"


@pytest.mark.parametrize(
    "msg,state,phrase",
    [
        ("FATAL: password authentication failed", None, "authentication failed"),
        ("anything", "28P01", "authentication failed"),
        ("FATAL: Tenant or user not found", None, "postgres.<project-ref>"),
        (
            "could not translate host name to address",
            None,
            "host name could not be resolved",
        ),
        ("connection timeout expired", None, "connection timed out"),
        ("Network is unreachable", None, "IPv6-only"),
        (
            "server does not support SSL, but SSL was required",
            None,
            "SSL required/failed",
        ),
        ('FATAL: database "x" does not exist', None, "database does not exist"),
        ("anything", "3D000", "database does not exist"),
        ("FATAL: max client connections reached", None, "pooler saturated"),
        ("Connection refused", None, "connection refused"),
    ],
)
def test_known_errors_map_to_fixed_phrases(msg, state, phrase):
    assert phrase in conndiag.classify_connect_error(FakeError(msg, state))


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


def test_url_shape_pooler_ok():
    lines = conndiag.url_shape_report(url())
    text = "\n".join(lines)
    assert "host kind: pooler" in text
    assert "postgres.<project-ref> form" in text and "does NOT" not in text
    assert "password is present" in text
    assert "port is present and is not 6543" in text
    assert "no stray whitespace" in text
    assert "unencoded" not in text
    assert not any(s in text for s in SENTINELS)


def test_url_shape_problems():
    direct = "\n".join(
        conndiag.url_shape_report(url(host="db.ref123.supabase.co", user="postgres"))
    )
    assert "direct (db.*.supabase.co, IPv6-only)" in direct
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
        url() + "\n",
        f'"{url()}"',
        " " + url(),
        url().replace("/postgres", "/post gres"),
    ):
        assert "stray whitespace/newline/quotes (check" in "\n".join(
            conndiag.url_shape_report(dirty)
        )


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


def test_unparseable_url_is_reported_without_echo():
    text = "\n".join(
        conndiag.url_shape_report(f"postgresql://u:{SECRET}@{HOST}:notaport/db")
    )
    assert "could not be parsed" in text and SECRET not in text and HOST not in text


def _fake_psycopg(monkeypatch, exc):
    mod = types.ModuleType("psycopg")

    class Error(Exception):
        pass

    def connect(*_a, **_k):
        raise type("OperationalError", (Error,), {})(*exc.args)

    mod.Error = Error
    mod.connect = connect
    monkeypatch.setitem(sys.modules, "psycopg", mod)


def test_executor_connect_failure_is_diagnosable_and_leak_free(monkeypatch, capsys):
    secret_url = url(pw=f"{SECRET}@x") + "\n"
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
    assert "stray whitespace/newline/quotes (check" in message
    assert "unencoded reserved characters" in message
    trace = "".join(traceback.format_exception(info.value))
    captured = capsys.readouterr()
    for blob in (message, repr(info.value), trace, captured.out, captured.err):
        assert not any(s in blob for s in SENTINELS)
    assert info.value.__cause__ is None and info.value.__suppress_context__
