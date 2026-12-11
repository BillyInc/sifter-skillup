"""UTME score indication: pure rules plus the stateless authenticated route.

Invariants: only a VERIFIED, UTME-form, numeric cut-off for the exact
school + programme can back a comparison; everything else is "not_available";
the score is never stored, logged or echoed; the wording never claims an
admission outcome.
"""

import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from auth import Auth
from routes import student_score_indication_routes as route
from services import utme_score as svc

SCHOOL, PROG = "school-1", "jamb-1"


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
