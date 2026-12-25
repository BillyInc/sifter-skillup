"""UTME score indication: pure rules plus the stateless authenticated route.

Invariants: only a VERIFIED, UTME-form, numeric cut-off for the exact
school + programme can back a comparison; everything else is "not_available";
the score is never stored, logged or echoed; the wording never claims an
admission outcome.
"""

import json
import re

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from auth import Auth
from routes import student_score_indication_routes as route
from services import utme_score as svc

SCHOOL, PROG = "school-1", "jamb-1"

# What a log line says about itself: when, how long since the start, which process, which line of code.
_LOG_STAMP = re.compile(
    r'\d+:\d\d:\d\d[.,]\d+|"(?:timestamp|seconds)": [\d.]+|"(?:process|thread)": \{"id": \d+'
    r'|", line \d+, in |"line": \d+'
)


def logged_text(*parts):
    """Everything the lines say, without their stamps: any number can turn up in a clock."""
    return _LOG_STAMP.sub("", " ".join(parts))


def row(**kw):
    base = {
        "school_id": SCHOOL, "jamb_programme_id": PROG, "year": 2025, "form": "UTME",
        "jamb_cutoff": 250, "source_url": "https://example.test/doc", "verified_at": "2026-01-02T00:00:00Z",
    }
    base.update(kw)
    return base


# ── pure rules ──────────────────────────────────────────────

@pytest.mark.parametrize("value,ok", [
    (0, True), (400, True), (250, True), (-1, False), (401, False),
    (250.0, False), ("250", False), (True, False), (None, False),
])
def test_score_validation(value, ok):
    assert svc.is_valid_utme_score(value) is ok


def test_equal_to_cutoff_is_at_or_above():
    out = svc.score_indication(250, [row()])
    assert out["state"] == svc.AT_OR_ABOVE
    assert out["published"]["jambCutoff"] == 250 and out["published"]["year"] == 2025


def test_one_below_cutoff_is_below():
    assert svc.score_indication(249, [row()])["state"] == svc.BELOW


@pytest.mark.parametrize("rows", [
    [],
    [row(verified_at=None)],
    [row(form="DE")],
    [row(jamb_cutoff=None)],
    [row(jamb_cutoff="250")],
    [row(year=None)],
])
def test_anything_unverified_or_incomplete_is_not_available(rows):
    out = svc.score_indication(399, rows)
    assert out["state"] == svc.NOT_AVAILABLE and out["published"] is None
    assert out["reason"] == "no_verified_cutoff"


def test_newest_verified_year_wins_and_unverified_newer_year_is_ignored():
    rows = [row(year=2024, jamb_cutoff=200), row(year=2025, jamb_cutoff=260),
            row(year=2026, jamb_cutoff=999, verified_at=None)]
    out = svc.score_indication(255, rows)
    assert out["published"]["year"] == 2025 and out["state"] == svc.BELOW


def test_label_text_is_tied_to_each_state():
    above = svc.score_indication(250, [row()])
    below = svc.score_indication(249, [row()])
    na = svc.score_indication(250, [])
    assert (above["state"], above["label"]) == (svc.AT_OR_ABOVE, "At or above the published minimum")
    assert (below["state"], below["label"]) == (svc.BELOW, "Below the published minimum")
    assert (na["state"], na["label"]) == (svc.NOT_AVAILABLE, "Not available")
    assert "is at or above the published minimum" in above["note"]
    assert "is below the published minimum" in below["note"]
    assert "not available in this app" in na["note"]


def test_bool_cutoff_is_not_a_cutoff():
    assert svc.score_indication(399, [row(jamb_cutoff=True)])["state"] == svc.NOT_AVAILABLE


def test_cycle_wording_follows_the_migration_year_convention():
    note = svc.score_indication(300, [row(year=2025)])["note"]
    assert "2025/26 admission cycle" in note and "2025 cycle" not in note
    assert "2099/00 admission cycle" in svc.score_indication(300, [row(year=2099)])["note"]


@pytest.mark.parametrize("score,state", [(0, svc.BELOW), (400, svc.AT_OR_ABOVE)])
def test_boundary_scores_are_accepted_by_the_rules(score, state):
    assert svc.is_valid_utme_score(score)
    assert svc.score_indication(score, [row()])["state"] == state


def test_wording_is_an_indication_and_never_an_outcome():
    texts = []
    for score, rows in [(300, [row()]), (100, [row()]), (300, [])]:
        out = svc.score_indication(score, rows)
        assert out["indication"] is True
        texts.append(f"{out['label']} {out['note']}".lower())
    joined = " ".join(texts)
    for banned in ("admitted", "rejected", "you qualify", "eligible", "chance", "%", "guarantee"):
        assert banned not in joined
    assert "not an admission decision" in texts[0] and "not an admission decision" in texts[1]
    assert "confirm with jamb" in texts[0]


# ── route ───────────────────────────────────────────────────

class _Res:
    def __init__(self, data):
        self.data = data


class _Q:
    def __init__(self, db):
        self.db = db
        self.filters = []
        self._negate = False

    @property
    def not_(self):
        self._negate = True
        return self

    def select(self, *_a, **_k): return self
    def limit(self, *_a, **_k): return self
    def order(self, *_a, **_k): return self
    def eq(self, k, v):
        self.filters.append((k, v))
        return self
    def is_(self, k, v):
        if v == "null":
            self.filters.append((k, "__not_null__" if self._negate else "__null__"))
        self._negate = False
        return self

    def execute(self):
        self.db.calls.append("select")
        if self.db.fail:
            raise RuntimeError("boom")
        out = []
        for r in self.db.rows:
            ok = True
            for k, v in self.filters:
                if v == "__not_null__":
                    ok &= r.get(k) is not None
                elif v == "__null__":
                    ok &= r.get(k) is None
                else:
                    ok &= r.get(k) == v
            if ok:
                out.append(r)
        return _Res(out)

    def insert(self, *_a, **_k): raise AssertionError("score indication must not write")
    update = upsert = delete = insert


class _Db:
    def __init__(self, rows=(), fail=False):
        self.rows, self.fail, self.calls = list(rows), fail, []

    def table(self, name):
        assert name == route._TABLE
        return _Q(self)


@pytest.fixture
def client(monkeypatch):
    fake = _Db([row()])
    monkeypatch.setattr(route, "_svc", lambda: fake)
    app = FastAPI()
    app.include_router(route.router)
    app.dependency_overrides[Auth.get_current_user] = lambda: {"id": "u1"}
    c = TestClient(app)
    c.fake = fake
    c.app_ref = app
    return c


def post(c, **over):
    body = {"utme_score": 260, "school_id": SCHOOL, "jamb_programme_id": PROG}
    body.update(over)
    return c.post("/api/student/score-indication", json=body)


def test_at_or_above_with_a_verified_row(client):
    r = post(client)
    data = r.json()["data"]
    assert r.status_code == 200 and data["status"] == "real"
    assert data["data"]["state"] == svc.AT_OR_ABOVE
    assert data["data"]["published"]["sourceUrl"] == "https://example.test/doc"


def test_below(client):
    assert post(client, utme_score=249).json()["data"]["data"]["state"] == svc.BELOW


def test_unverified_row_is_not_available_even_when_the_db_returns_it(client):
    client.fake.rows = [row(verified_at=None)]
    d = post(client).json()["data"]["data"]
    assert d["state"] == svc.NOT_AVAILABLE


def test_row_for_another_school_or_programme_is_not_used(client):
    assert post(client, school_id="other").json()["data"]["data"]["state"] == svc.NOT_AVAILABLE
    assert post(client, jamb_programme_id="other").json()["data"]["data"]["state"] == svc.NOT_AVAILABLE


@pytest.mark.parametrize("bad", [-1, 401, 250.5, "250", True, None])
def test_invalid_score_is_422_and_never_queries(client, bad):
    r = post(client, utme_score=bad)
    assert r.status_code == 422
    assert client.fake.calls == []


def test_missing_or_blank_ids_and_extra_fields_are_422(client):
    assert post(client, school_id="  ").status_code == 422
    assert post(client, jamb_programme_id="").status_code == 422
    assert post(client, aggregate=50).status_code == 422


def test_requires_authentication(client):
    client.app_ref.dependency_overrides.clear()
    r = client.post("/api/student/score-indication",
                    json={"utme_score": 260, "school_id": SCHOOL, "jamb_programme_id": PROG})
    assert r.status_code in (401, 403)
    assert client.fake.calls == []


def test_db_failure_degrades_without_500_and_without_the_score(client, monkeypatch):
    logged = []
    monkeypatch.setattr(route.log, "error", lambda *a, **k: logged.append((a, k)))
    client.fake.fail = True
    r = post(client, utme_score=377)
    assert r.status_code == 200
    body = r.json()["data"]
    assert body["status"] == "coming_soon" and body["data"]["reason"] == "unavailable"
    assert "377" not in json.dumps(logged) and "377" not in json.dumps(body)


def test_score_is_not_echoed_or_stored(client):
    r = post(client, utme_score=377)
    assert "377" not in json.dumps(r.json())
    assert client.fake.calls == ["select"]  # one read, no writes (writes raise)


def test_model_repr_does_not_leak_the_score():
    m = route.ScoreIndicationIn(utme_score=377, school_id="s", jamb_programme_id="p")
    assert "377" not in repr(m) and "377" not in str(m)


def test_the_query_asks_only_for_verified_utme_rows_of_this_offering(monkeypatch):
    seen = []

    class Spy(_Q):
        def eq(self, k, v):
            seen.append((k, v))
            return super().eq(k, v)

        def is_(self, k, v):
            seen.append(("not_is" if self._negate else "is", k, v))
            return super().is_(k, v)

    class SpyDb(_Db):
        def table(self, name):
            return Spy(self)

    monkeypatch.setattr(route, "_svc", lambda: SpyDb([row()]))
    app = FastAPI()
    app.include_router(route.router)
    app.dependency_overrides[Auth.get_current_user] = lambda: {"id": "u1"}
    TestClient(app).post("/api/student/score-indication",
                         json={"utme_score": 260, "school_id": SCHOOL, "jamb_programme_id": PROG})
    assert ("school_id", SCHOOL) in seen and ("jamb_programme_id", PROG) in seen
    assert ("form", "UTME") in seen and ("not_is", "verified_at", "null") in seen


# ── real app routing: 422 must not echo the score ───────────

@pytest.fixture
def real(monkeypatch):
    import main

    fake = _Db([row()])
    monkeypatch.setattr(route, "_svc", lambda: fake)
    main.app.dependency_overrides[Auth.get_current_user] = lambda: {"id": "u1"}
    c = TestClient(main.app)
    c.fake = fake
    yield c
    main.app.dependency_overrides.pop(Auth.get_current_user, None)


def raw(c, score_json, **extra):
    body = '{"utme_score": %s, "school_id": "%s", "jamb_programme_id": "%s"}' % (score_json, SCHOOL, PROG)
    return c.post("/api/student/score-indication", content=body, headers={"content-type": "application/json"})


@pytest.mark.parametrize("token,needle", [
    ("377777", "377777"),
    ("250.5", r"250\.5"),
    ("250.0", r"250\.0"),
    ('"abc4242"', "abc4242"),
    ('"250"', "250"),
    ("true", "true"),
    ("null", "null"),
    ("NaN", "nan"),
    ("Infinity", r"\binf\b"),
    ("-Infinity", r"\binf\b"),
    ("-9183", "9183"),
])
def test_invalid_score_422_does_not_echo_or_log_the_value(real, caplog, capsys, token, needle):
    from loguru import logger as loguru_logger

    sunk = []
    sink_id = loguru_logger.add(lambda m: sunk.append(str(m)), level="DEBUG")
    caplog.set_level("DEBUG")
    try:
        r = raw(real, token)
    finally:
        loguru_logger.remove(sink_id)
    assert r.status_code == 422
    assert real.fake.calls == []
    body = r.json()
    assert body["detail"] and all(set(e) == {"type", "loc", "msg"} for e in body["detail"])
    assert not re.search(needle, r.text.lower())  # value absent from the body
    out = capsys.readouterr()
    haystack = logged_text(*sunk, *[rec.getMessage() for rec in caplog.records], out.out, out.err).lower()
    assert not re.search(needle, haystack)


def test_the_no_echo_handling_is_scoped_to_this_route(real):
    # Another route on the same app keeps FastAPI's default 422 shape.
    r = real.post("/api/student/subject-grades", json={"exam_body": 4242})
    assert r.status_code == 422
    assert any("input" in e for e in r.json()["detail"])


def test_extra_field_422_does_not_echo_its_value(real):
    r = real.post("/api/student/score-indication", json={
        "utme_score": 260, "school_id": SCHOOL, "jamb_programme_id": PROG, "aggregate": 88123})
    assert r.status_code == 422 and "88123" not in r.text


@pytest.mark.parametrize("score,state", [(0, svc.BELOW), (400, svc.AT_OR_ABOVE)])
def test_boundary_scores_are_accepted_by_the_route(real, score, state):
    r = raw(real, str(score))
    assert r.status_code == 200 and r.json()["data"]["data"]["state"] == state


def test_bool_score_is_rejected_by_the_route(real):
    assert raw(real, "true").status_code == 422


@pytest.mark.parametrize("bad_data", [{"year": 2025, "jamb_cutoff": 250}, 12345, "rows"])
def test_unexpected_failure_after_validation_never_leaks_the_score(real, monkeypatch, capsys, bad_data):
    from loguru import logger as loguru_logger

    class Weird(_Db):
        def table(self, name):
            q = _Q(self)
            q.execute = lambda: _Res(bad_data)
            return q

    weird = Weird([row()])
    monkeypatch.setattr(route, "_svc", lambda: weird)
    sunk = []
    sink_id = loguru_logger.add(
        lambda m: sunk.append(str(m)), level="DEBUG", diagnose=True, backtrace=True, format="{message} | {extra}",
    )
    try:
        r = raw(real, "377")
    finally:
        loguru_logger.remove(sink_id)
    assert r.status_code == 200
    data = r.json()["data"]
    assert data["status"] == "coming_soon"
    assert data["data"]["state"] == svc.NOT_AVAILABLE and data["data"]["reason"] == "unavailable"
    out = capsys.readouterr()
    haystack = logged_text(*sunk, out.out, out.err, r.text)
    assert not re.search(r"\b377\b", haystack)


@pytest.mark.parametrize("serialize", [False, True])
@pytest.mark.parametrize("message, extra, error, found", [
    ("read failed", "", "bad row", False),
    ("read failed for 377", "", "bad row", True),
    ("read failed", "377", "bad row", True),
    ("read failed", "", "bad row 377", True),
])
def test_logged_text_leaves_out_the_clock_and_nothing_else(serialize, message, extra, error, found):
    from loguru import logger as loguru_logger

    def stamp(record):
        record["time"] = record["time"].replace(hour=20, minute=8, second=18, microsecond=377000)

    sunk = []
    sink_id = loguru_logger.add(
        lambda m: sunk.append(str(m)), serialize=serialize, diagnose=True, backtrace=False,
        format="{time:YYYY-MM-DD HH:mm:ss.SSS} | {message} | {extra}",
    )
    try:
        lines = loguru_logger.patch(stamp).bind(seen=extra)
        try:
            raise ValueError(error)
        except ValueError:
            lines.exception(message)
    finally:
        loguru_logger.remove(sink_id)
    assert "20:08:18.377" in sunk[0]
    assert bool(re.search(r"\b377\b", logged_text(*sunk))) is found
