"""Saved career plans (/api/career/plans) and their isolation from notes.

A PostgREST-style fake holds rows for two people, so ownership, the revision
lock and the notes guards run against real filters.
"""
import copy
import inspect
import json
import re
import uuid
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import career_plans as cp
import main
import routes.career_routes as career
import routes.learning_analytics_routes as analytics
import routes.plans_routes as pr
from auth import Auth
from tests.test_collections_routes import FakeDB, ME, OTHER, _Query

URL = "/api/career/plans"
PLAN_ID = "7b1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a10"
AREA_ID = "0a1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a11"
D078_AREA = "D078:social-research-evaluation"


class Conflict(Exception):
    code = "23505"


class PlanQuery(_Query):
    def order(self, col, desc=False):
        self.newest_first = desc
        return super().order(col, desc)

    def execute(self):
        self.db.calls.append((self.op, self.name))
        if self.db.fail and self.db.fail(self):
            raise RuntimeError("SECRET-ROW-TEXT Failing row contains (Accountant)")
        if self.op == "insert":
            if self.db.before_insert:
                hook, self.db.before_insert = self.db.before_insert, None
                hook()
            if any(r["id"] == self.payload.get("id") for r in self.db.tables[self.name]):
                raise Conflict("duplicate key")
        if self.op == "update" and self.db.before_update:
            hook, self.db.before_update = self.db.before_update, None
            hook()
        out = super().execute()
        if getattr(self, "newest_first", False):
            out.data.reverse()
        return out


class PlanDB(FakeDB):
    def __init__(self):
        super().__init__(tables=("user_notes", "student_starting_points", "domains", "domain_roles",
                                 "domain_subgroups"))
        self.calls, self.fail, self.before_insert, self.before_update = [], None, None, None
        self.tables["domains"] += [
            {"id": "dom-1", "domain_key": "D001", "name": "Finance", "excluded": False},
            {"id": "dom-2", "domain_key": "D086", "name": "Hidden", "excluded": True},
            {"id": "dom-78", "domain_key": "D078", "name": "Social Sciences", "excluded": False},
        ]
        self.tables["domain_roles"] += [
            {"id": "r1", "role_key": "D001|analyst", "role_name": "Analyst", "domain_id": "dom-1"},
            {"id": "r2", "role_key": "D001|draft", "role_name": "Draft", "domain_id": "dom-1",
             "data_state": "review_only"},
            {"id": "r3", "role_key": "D086|x", "role_name": "X", "domain_id": "dom-2"},
        ]
        self.tables["domain_subgroups"].append({"id": AREA_ID, "label": "Markets", "domain_id": "dom-1"})

    def table(self, name):
        return PlanQuery(self, name)

    @property
    def plans(self):
        return [r for r in self.tables["user_notes"] if r.get("entity_type") == "career_plan"]


@pytest.fixture
def fake(monkeypatch):
    f = PlanDB()
    for module in (pr, cp, career, analytics):
        monkeypatch.setattr(module, "db", f)
    f.tables["student_starting_points"] += [
        {"id": "sp1", "user_id": ME, "user_type": "professional"},
        {"id": "sp2", "user_id": OTHER, "user_type": "professional"},
    ]
    return f


@pytest.fixture
def client(fake):
    app = FastAPI()
    app.include_router(pr.router)
    app.include_router(career.router)
    user = {"id": ME, "auth_provider": "email"}
    app.dependency_overrides[Auth.get_current_user] = lambda: dict(user)
    c = TestClient(app, raise_server_exceptions=False)
    c.be = lambda **k: user.update(k)
    return c


def _plan(**over):
    plan = {
        "schemaVersion": 1, "kind": "career_transition", "title": "Accountant to analyst", "state": "active",
        "startingContext": {"userType": "professional", "programme": None, "currentRole": "Accountant",
                            "capabilities": ["Excel", "Month-end reporting"]},
        "target": {"kind": "role", "id": "D001|analyst", "label": "client text", "domainId": "D001", "areaId": None},
        "toExplore": ["SQL"],
    }
    plan.update(over)
    return plan


def _context(**over):
    return {**_plan()["startingContext"], **over}


def _post(client, plan=None, pid=PLAN_ID):
    return client.post(URL, json={"id": pid, "plan": plan or _plan()})


def _saved(client, plan=None, pid=PLAN_ID):
    r = _post(client, plan, pid)
    assert r.status_code == 200, r.text
    return r.json()["data"]["data"]


def _patch(client, revision, pid=PLAN_ID, **changes):
    return client.patch(f"{URL}/{pid}", json={"revision": revision, "changes": changes})


def _list(client):
    r = client.get(URL)
    assert r.status_code == 200, r.text
    return r.json()["data"]["data"]


def _as_type(fake, value, user=ME):
    for row in fake.tables["student_starting_points"]:
        if row["user_id"] == user:
            row["user_type"] = value


# ── Create, read, edit ────────────────────────────────────────


def test_requires_auth(fake):
    app = FastAPI()
    app.include_router(pr.router)
    c = TestClient(app)
    assert c.get(URL).status_code == 401
    assert c.post(URL, json={}).status_code == 401
    assert c.patch(f"{URL}/{PLAN_ID}", json={}).status_code == 401
    assert c.delete(f"{URL}/{PLAN_ID}").status_code == 401


def test_routes_are_mounted_on_the_app():
    paths = main.app.openapi()["paths"]
    assert set(paths[URL]) == {"get", "post"}
    assert set(paths[URL + "/{plan_id}"]) == {"patch", "delete"}


def test_create_and_list(fake, client):
    out = _saved(client)
    assert out["id"] == PLAN_ID and out["revision"] == 1
    assert out["plan"]["target"]["label"] == "Analyst"  # the catalogue's name, not the client's
    assert out["plan"]["startingContext"]["capturedAt"]
    assert out["targetStatus"] == {"status": "available", "currentLabel": None}
    assert _list(client) == [out]
    row = fake.plans[0]
    assert row["user_id"] == ME
    # Content lives in body only.
    assert set(row) - {"id", "user_id", "entity_type", "body", "created_at", "updated_at"} == set()


def test_text_is_normalised_and_duplicates_removed(client):
    out = _saved(client, _plan(title="  A\n b ", toExplore=["SQL", "sql ", "Python"]))
    assert out["plan"]["title"] == "A b" and out["plan"]["toExplore"] == ["SQL", "Python"]


def test_edit_every_changeable_field(fake, client):
    created = _saved(client)
    out = _patch(client, 1, title="New", state="paused", toExplore=[], target=None,
                 startingContext=_context(currentRole="Auditor"))
    assert out.status_code == 200, out.text
    out = out.json()["data"]["data"]
    assert out["revision"] == 2 and out["plan"]["title"] == "New" and out["plan"]["state"] == "paused"
    assert out["plan"]["target"] is None and out["targetStatus"] == {"status": "none", "currentLabel": None}
    assert out["plan"]["startingContext"]["currentRole"] == "Auditor"
    assert out["plan"]["startingContext"]["capturedAt"] > created["plan"]["startingContext"]["capturedAt"]
    assert _list(client) == [out]


def test_snapshot_date_only_moves_with_the_snapshot(client):
    before = _saved(client)["plan"]["startingContext"]
    assert _patch(client, 1, title="New").json()["data"]["data"]["plan"]["startingContext"] == before


@pytest.mark.parametrize("changes", [{}, {"kind": "role_growth"}, {"schemaVersion": 1}, {"title": ""},
                                     {"startingContext": {"userType": "graduate", "capabilities": ["x"]}}])
def test_edit_refuses_fixed_unknown_or_bad_fields(fake, client, changes):
    _saved(client)
    before = copy.deepcopy(fake.plans)
    assert _patch(client, 1, **changes).status_code == 422
    assert fake.plans == before


def test_closed_plan_is_read_only_until_reopened(fake, client):
    _saved(client)
    assert _patch(client, 1, state="closed").status_code == 200
    assert _patch(client, 2, title="New").status_code == 409
    assert _patch(client, 2, state="closed", title="New").status_code == 409
    assert _patch(client, 2, state="active").json()["data"]["data"]["plan"]["title"] == "Accountant to analyst"
    assert _patch(client, 3, title="New").status_code == 200


# ── Ownership ─────────────────────────────────────────────────


def test_another_person_cannot_see_change_or_delete_a_plan(fake, client):
    _saved(client)
    before = copy.deepcopy(fake.plans)
    client.be(id=OTHER)
    assert _list(client) == []
    theirs, missing = _patch(client, 1, title="x"), _patch(client, 1, pid=str(uuid.uuid4()), title="x")
    assert theirs.status_code == missing.status_code == 404 and theirs.json() == missing.json()
    assert client.delete(f"{URL}/{PLAN_ID}").status_code == 200  # same answer as a missing id
    clash = _post(client)
    assert clash.status_code == 409 and "Accountant" not in clash.text
    assert fake.plans == before


def test_plan_endpoints_never_touch_an_ordinary_note(fake, client):
    note = {"id": PLAN_ID, "user_id": ME, "entity_type": "role", "body": "mine", "updated_at": "t"}
    fake.tables["user_notes"].append(note)
    before = dict(note)
    assert _list(client) == []
    assert _patch(client, 1, title="x").status_code == 404
    assert client.delete(f"{URL}/{PLAN_ID}").status_code == 200
    assert _post(client).status_code == 409
    assert fake.tables["user_notes"] == [before]


def test_guest_is_refused_everywhere(fake, client):
    client.be(auth_provider="guest")
    for r in (client.get(URL), _post(client), _patch(client, 1, title="x"), client.delete(f"{URL}/{PLAN_ID}")):
        assert r.status_code == 403
    assert fake.calls == []


@pytest.mark.parametrize("user_type", ["js1", "js2", "js3", "senior_secondary", "ss3_secondary", "jamb",
                                       "student", "skilled_worker", None])
def test_other_user_types_cannot_create(fake, client, user_type):
    _as_type(fake, user_type)
    assert _post(client).status_code == 403
    assert fake.plans == []


def test_no_starting_point_cannot_create(fake, client):
    fake.tables["student_starting_points"].clear()
    assert _post(client).status_code == 403


@pytest.mark.parametrize("extra", [{"student_class": "JSS 2A"}, {"settings": {"provisionedUserType": "js1"}}])
def test_a_provisioned_js_learner_is_refused_whatever_the_starting_point_says(fake, client, extra):
    client.be(**extra)
    assert _post(client).status_code == 403 and fake.plans == []


def test_js_after_a_type_change_cannot_edit_but_can_read_and_delete(fake, client):
    _saved(client)
    _as_type(fake, "js2")
    assert _patch(client, 1, title="x").status_code == 403
    assert len(_list(client)) == 1
    assert client.delete(f"{URL}/{PLAN_ID}").status_code == 200 and fake.plans == []


def test_type_mismatch_is_a_conflict_and_old_plans_stay_editable(fake, client):
    _saved(client)
    _as_type(fake, "graduate")
    assert _post(client, pid=str(uuid.uuid4())).status_code == 409
    assert _patch(client, 1, title="Still mine").status_code == 200
    grad = _plan(kind="graduate_skills", startingContext={"userType": "graduate", "capabilities": ["Excel"]})
    assert _post(client, grad, str(uuid.uuid4())).status_code == 200


def test_stage_lookup_failure_does_not_create(fake, client):
    fake.fail = lambda q: q.name == "student_starting_points"
    assert _post(client).status_code == 503 and fake.plans == []


def test_stage_lookup_failure_does_not_edit(fake, client):
    _saved(client)
    before = copy.deepcopy(fake.plans)
    fake.fail = lambda q: q.name == "student_starting_points"
    assert _patch(client, 1, title="x").status_code == 503
    assert fake.plans == before


def test_list_is_newest_change_first(fake, client):
    ids = [str(uuid.uuid4()) for _ in range(3)]
    for pid, when in zip(ids, ("2026-12-02", "2026-12-03", "2026-12-01")):
        _saved(client, pid=pid)
        fake.plans[-1]["updated_at"] = when
    assert [p["id"] for p in _list(client)] == [ids[1], ids[0], ids[2]]


# ── Repeat saves and two devices ──────────────────────────────


def test_retry_returns_the_same_plan(fake, client):
    first = _saved(client)
    assert _saved(client, _plan(target={"kind": "role", "id": "D001|analyst", "domainId": "D001"})) == first
    assert _saved(client, pid=PLAN_ID.upper()) == first
    assert len(fake.plans) == 1
    assert _post(client, _plan(title="Different")).status_code == 409
    assert _list(client) == [first]


def test_retry_succeeds_at_the_limit_and_after_the_target_is_withdrawn(fake, client):
    _saved(client)
    for _ in range(cp.MAX_PLANS_PER_USER - 1):
        _saved(client, pid=str(uuid.uuid4()))
    assert _post(client, pid=str(uuid.uuid4())).status_code == 422
    assert len(fake.plans) == cp.MAX_PLANS_PER_USER
    fake.tables["domain_roles"].clear()
    assert _saved(client)["targetStatus"]["status"] == "unavailable"


def test_two_simultaneous_saves_give_one_row(fake, client):
    fake.before_insert = lambda: _saved(client)
    out = _saved(client)
    assert out["revision"] == 1 and len(fake.plans) == 1


def test_stale_revision_is_refused_without_a_write(fake, client):
    _saved(client)
    assert _patch(client, 1, title="Phone").status_code == 200
    before = copy.deepcopy(fake.plans)
    assert _patch(client, 1, title="Laptop").status_code == 409
    assert _patch(client, 3, title="Laptop").status_code == 409
    assert _patch(client, True, title="Laptop").status_code == 422
    assert fake.plans == before


def test_a_save_between_read_and_write_is_not_overwritten(fake, client):
    _saved(client)
    fake.before_update = lambda: _patch(client, 1, title="Phone")
    assert _patch(client, 1, title="Laptop").status_code == 409
    assert _list(client)[0]["plan"]["title"] == "Phone" and _list(client)[0]["revision"] == 2


def test_delete_can_be_repeated(fake, client):
    _saved(client)
    for pid in (PLAN_ID, PLAN_ID, "not-a-uuid"):
        assert client.delete(f"{URL}/{pid}").json()["data"]["data"] == {"deleted": True}
    assert fake.plans == []


# ── Validation ────────────────────────────────────────────────

GRAD = {"userType": "graduate", "capabilities": ["Excel"]}
BAD_PLANS = {
    "missing title": {k: v for k, v in _plan().items() if k != "title"},
    "version": _plan(schemaVersion=2),
    "bool version": _plan(schemaVersion=True),
    "kind": _plan(kind="js_exploration"),
    "list kind": _plan(kind=["career_transition"]),
    "state": _plan(state="completed"),
    "new plan not active": _plan(state="closed"),
    "long title": _plan(title="x" * 81),
    "blank title": _plan(title="  "),
    "control character": _plan(title="a\x00b"),
    "long role": _plan(startingContext=_context(currentRole="x" * 61)),
    "long item": _plan(toExplore=["x" * 41]),
    "13 items": _plan(toExplore=[f"i{n}" for n in range(13)]),
    "13 capabilities": _plan(startingContext=_context(capabilities=[f"i{n}" for n in range(13)])),
    "item type": _plan(toExplore=[1]),
    "in both lists": _plan(toExplore=["EXCEL"]),
    "user type": _plan(startingContext=_context(userType="js1")),
    "kind does not fit type": _plan(startingContext=GRAD),
    "graduate with a role": _plan(kind="graduate_skills", startingContext={**GRAD, "currentRole": "Clerk"}),
    "programme start": _plan(kind="graduate_programme", startingContext=GRAD),
    "skills start": _plan(kind="graduate_skills", startingContext={"userType": "graduate"}),
    "growth start": _plan(kind="role_growth", startingContext=_context(currentRole=None)),
    "transition start": _plan(startingContext={"userType": "professional"}),
    "programme id": _plan(startingContext=_context(programme={"name": "Law", "schoolId": "call me"})),
    "long programme": _plan(startingContext=_context(programme={"name": "x" * 201})),
    "programme extra": _plan(startingContext=_context(programme={"name": "Law", "grade": "A"})),
    "target kind": _plan(target={"kind": "school", "id": "x"}),
    "target id": _plan(target={"kind": "role", "id": None}),
    "long target id": _plan(target={"kind": "role", "id": "x" * 201}),
    "wrong domain": _plan(target={"kind": "role", "id": "D001|analyst", "domainId": "D002"}),
    "role area text": _plan(target={"kind": "role", "id": "D001|analyst", "areaId": "my words"}),
    "unknown target": _plan(target={"kind": "role", "id": "D001|nobody"}),
    "quoted target": _plan(target={"kind": "role", "id": 'D001|"x'}),
    "hidden role": _plan(target={"kind": "role", "id": "D001|draft"}),
    "hidden field": _plan(target={"kind": "domain", "id": "D086"}),
    "role in hidden field": _plan(target={"kind": "role", "id": "D086|x"}),
    "D078 role without area": _plan(target={"kind": "role", "id": "D078|sociologist"}),
}


@pytest.mark.parametrize("name", BAD_PLANS)
def test_invalid_plans_are_refused(fake, client, name):
    r = _post(client, BAD_PLANS[name])
    assert r.status_code == 422, (r.status_code, r.text)
    assert fake.plans == []


@pytest.mark.parametrize("field", ["score", "match", "percentage", "readiness", "deadline", "salary", "demand",
                                   "likelihood", "email", "id", "revision"])
def test_unsupported_fields_are_refused_at_every_level(fake, client, field):
    for plan in (_plan(**{field: 1}), _plan(startingContext=_context(**{field: 1})),
                 _plan(target={"kind": "domain", "id": "D001", **({field: 1} if field != "id" else {"x": 1})})):
        assert _post(client, plan).status_code == 422
    assert client.post(URL, json={"id": PLAN_ID, "plan": _plan(), "userId": OTHER}).status_code == 422
    assert fake.plans == []


@pytest.mark.parametrize("text", ["me@example.com", "@handle", "08031234567", "0803 123 4567", "(080) 312-3456",
                                  "https://x.org", "www.site.com", "site.ng", "123456", "０８０３１２３４５６７"])
def test_contact_details_are_refused_in_every_text_field(fake, client, text):
    for plan in (_plan(title=text), _plan(toExplore=[text]), _plan(startingContext=_context(currentRole=text)),
                 _plan(startingContext=_context(capabilities=[text])),
                 _plan(startingContext=_context(programme={"name": text})),
                 _plan(startingContext=_context(programme={"name": "Law", "schoolName": text}))):
        r = _post(client, plan)
        assert r.status_code == 422 and text not in r.text
    assert fake.plans == []


@pytest.mark.parametrize("text", ["Grade 7 maths", "Minecraft 1.20", "Top 100 2024 songs", "Class of 2024 2025",
                                  "Node.js", "ISO 27001", "Maths 101 201"])
def test_ordinary_text_is_not_mistaken_for_contact_details(text):
    assert cp.looks_like_professional_contact_detail(text) is False


def test_shared_cases_match_the_client():
    """The same file is run against src/lib/planModel.ts, so the two rules stay equal."""
    cases = json.loads((Path(__file__).parent / "fixtures" / "career_plan_cases.json").read_text(encoding="utf-8"))
    for case in cases["accepted"]:
        plan = cp.clean_plan(case["plan"])
        assert {k: plan[k] for k in case["saved"]} == case["saved"], case["name"]
    for case in cases["refused"]:
        with pytest.raises(cp.PlanError):
            cp.clean_plan(case["plan"])
            pytest.fail(f"accepted: {case['name']}")


def test_stored_body_is_at_most_8_kb(fake, client, monkeypatch):
    # The per-field limits keep an ordinary plan well under the cap, so the cap
    # is checked directly (in bytes) and then lowered to reach it end to end.
    assert len(cp.encode(1, {"x": "\U00020000" * 2000}).encode()) <= cp.MAX_BODY_BYTES == 8192
    with pytest.raises(cp.PlanError):
        cp.encode(1, {"x": "\U00020000" * 2050})
    _saved(client)
    before = copy.deepcopy(fake.plans)
    monkeypatch.setattr(cp, "MAX_BODY_BYTES", 300)
    assert _post(client, pid=str(uuid.uuid4())).status_code == 422
    assert _patch(client, 1, title="x").status_code == 422
    assert fake.plans == before


@pytest.mark.parametrize("body", [None, [], "x", {}, {"id": PLAN_ID}, {"id": "nope", "plan": _plan()},
                                  {"id": PLAN_ID, "plan": None}, {"id": PLAN_ID, "plan": []}])
def test_malformed_requests(fake, client, body):
    assert client.post(URL, json=body).status_code == 422
    assert client.patch(f"{URL}/{PLAN_ID}", json=body).status_code == 422


# ── Targets ───────────────────────────────────────────────────


@pytest.mark.parametrize("target,label", [
    ({"kind": "domain", "id": "D001"}, "Finance"),
    ({"kind": "subgroup", "id": AREA_ID, "domainId": "D001"}, "Markets"),
    ({"kind": "subgroup", "id": D078_AREA, "domainId": "D078"}, None),
])
def test_field_and_area_targets(client, target, label):
    out = _saved(client, _plan(target=target))
    assert out["targetStatus"]["status"] == "available" and out["plan"]["target"]["label"]
    if label:
        assert out["plan"]["target"]["label"] == label


def test_d078_role_needs_one_of_its_reviewed_areas(fake, client):
    area = next(a for a in cp.d078_guided_area_data()["areas"] if a["id"] == D078_AREA)
    name = area["roleRoutes"][0]["roleName"]
    linked = {r["areaId"] for r in cp.d078_role_routes_for_key(f"D078|{cp._identity(name)}")}
    key = f"D078|{cp._identity(name)}"
    fake.tables["domain_roles"].append({"id": "r78", "role_key": key, "role_name": name, "domain_id": "dom-78"})
    assert D078_AREA in linked
    assert _post(client, _plan(target={"kind": "role", "id": key, "areaId": "D078:nowhere"})).status_code == 422
    out = _saved(client, _plan(target={"kind": "role", "id": key, "areaId": D078_AREA, "domainId": "D078"}))
    assert out["plan"]["target"]["areaId"] == D078_AREA and out["targetStatus"]["status"] == "available"


def test_a_d078_role_target_follows_its_key_not_its_wording(fake, client):
    area = next(a for a in cp.d078_guided_area_data()["areas"] if a["id"] == D078_AREA)
    key, other = (f"D078|{cp._identity(r['roleName'])}" for r in area["roleRoutes"][:2])
    role = {"id": "r78", "role_key": key, "role_name": "A clearer role name", "domain_id": "dom-78"}
    fake.tables["domain_roles"].append(role)
    plan = _plan(target={"kind": "role", "id": key, "areaId": D078_AREA, "domainId": "D078"})
    assert _saved(client, plan)["plan"]["target"]["label"] == "A clearer role name"
    role["role_name"] = other.partition("|")[2]
    assert _list(client)[0]["targetStatus"]["status"] == "unavailable"


def test_retired_d078_database_area_is_not_a_target(fake, client):
    fake.tables["domain_subgroups"][0]["domain_id"] = "dom-78"
    assert _post(client, _plan(target={"kind": "subgroup", "id": AREA_ID})).status_code == 422


def test_renamed_withdrawn_and_unreadable_targets(fake, client):
    _saved(client)
    role = fake.tables["domain_roles"][0]
    role["role_name"] = "Data analyst"
    out = _list(client)[0]
    assert out["targetStatus"] == {"status": "available", "currentLabel": "Data analyst"}
    assert out["plan"]["target"]["label"] == "Analyst"
    role["data_state"] = "review_only"
    assert _list(client)[0]["targetStatus"]["status"] == "unavailable"
    # An unavailable target can stay while something else is edited.
    assert _patch(client, 1, title="New").status_code == 200
    role["data_state"] = None
    for table in ("domain_roles", "domains"):
        fake.fail = lambda q, t=table: q.name == t
        assert _list(client)[0]["targetStatus"] == {"status": "unknown", "currentLabel": None}
        assert _post(client, pid=str(uuid.uuid4())).status_code == 503
    assert len(fake.plans) == 1


OTHER_AREA = "0a1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a12"
ROLE = {"kind": "role", "id": "D001|analyst", "domainId": "D001"}


def test_a_role_area_must_be_a_visible_area_of_the_same_field(fake, client):
    out = _saved(client, _plan(target={**ROLE, "areaId": AREA_ID.upper()}))
    assert out["plan"]["target"]["areaId"] == AREA_ID and out["targetStatus"]["status"] == "available"
    before = copy.deepcopy(fake.plans)
    target = {**ROLE, "areaId": OTHER_AREA}
    assert _post(client, _plan(target=target), str(uuid.uuid4())).status_code == 422  # no such area
    row = {"id": OTHER_AREA, "label": "Elsewhere", "domain_id": "dom-78"}
    fake.tables["domain_subgroups"].append(row)
    assert _post(client, _plan(target=target), str(uuid.uuid4())).status_code == 422  # another field's area
    row.update(domain_id="dom-1", data_state="review_only")
    assert _post(client, _plan(target=target), str(uuid.uuid4())).status_code == 422  # hidden area
    assert _patch(client, 1, target=target).status_code == 422
    assert fake.plans == before
    row["data_state"] = None
    assert _patch(client, 1, target=target).json()["data"]["data"]["plan"]["target"]["areaId"] == OTHER_AREA


def test_a_role_stays_available_when_only_its_area_is_gone(fake, client):
    _saved(client, _plan(target={**ROLE, "areaId": AREA_ID}))
    fake.tables["domain_subgroups"].clear()
    assert _list(client)[0]["targetStatus"]["status"] == "available"
    assert _patch(client, 1, title="New").status_code == 200


@pytest.mark.parametrize("target", [{"kind": "subgroup", "id": AREA_ID}, {**ROLE, "areaId": AREA_ID}])
def test_area_lookup_failure_is_unknown_and_saves_nothing(fake, client, target):
    _saved(client, _plan(target=target))
    before = copy.deepcopy(fake.plans)
    fake.fail = lambda q: q.name == "domain_subgroups"
    assert _list(client)[0]["targetStatus"] == {"status": "unknown", "currentLabel": None}
    assert _post(client, _plan(target=target), str(uuid.uuid4())).status_code == 503
    assert fake.plans == before


def test_an_edited_target_is_checked_like_a_new_one(fake, client):
    _saved(client)
    before = copy.deepcopy(fake.plans)
    for target in ({"kind": "role", "id": "D001|nobody"}, {"kind": "domain", "id": "D086"},
                   {"kind": "subgroup", "id": AREA_ID, "domainId": "D078"}):
        assert _patch(client, 1, target=target).status_code == 422
    fake.fail = lambda q: q.name == "domains"
    assert _patch(client, 1, target={"kind": "domain", "id": "D001"}).status_code == 503
    assert fake.plans == before
    fake.fail = None
    out = _patch(client, 1, target={"kind": "domain", "id": "D001", "label": "client text"})
    assert out.json()["data"]["data"]["plan"]["target"]["label"] == "Finance"


def test_target_lookups_are_grouped(fake, client):
    for target in ({"kind": "role", "id": "D001|analyst"}, {"kind": "domain", "id": "D001"},
                   {"kind": "subgroup", "id": AREA_ID}, {**ROLE, "areaId": AREA_ID}) * 3:
        _saved(client, _plan(target=target), str(uuid.uuid4()))
    fake.calls.clear()
    assert len(_list(client)) == 12
    assert len(fake.calls) <= 5


def test_any_catalogue_name_reads_back():
    label = cp.catalogue_label("  Ro\u200ble\n™ " + "x" * 300)
    plan = cp.clean_plan(_plan(target={"kind": "domain", "id": "D001", "label": label}))
    assert plan["target"]["label"] == label and len(label) <= cp.MAX_NAME


# ── Damaged rows and failures ─────────────────────────────────


def test_damaged_and_newer_rows_do_not_break_the_list(fake, client):
    good = _saved(client)
    stored = json.loads(fake.plans[0]["body"])
    newer = {**stored, "plan": {**stored["plan"], "schemaVersion": 2, "extra": 1}}
    bodies = {"bad-1": "{", "bad-2": None, "bad-3": "[]", "bad-4": json.dumps({**stored, "revision": 0}),
              "bad-5": json.dumps({**stored, "plan": {**stored["plan"], "score": 9}}), "new": json.dumps(newer)}
    for name, body in bodies.items():
        fake.tables["user_notes"].append(
            {"id": name, "user_id": ME, "entity_type": "career_plan", "body": body, "updated_at": "t"})
    out = {p["id"]: p for p in _list(client)}
    assert out.pop(PLAN_ID) == good
    assert out.pop("new") == {"id": "new", "unreadable": True, "reason": "newer_version"}
    assert out == {k: {"id": k, "unreadable": True, "reason": "damaged"} for k in bodies if k != "new"}


def test_damaged_row_can_be_deleted_but_not_edited(fake, client):
    fake.tables["user_notes"].append({"id": PLAN_ID, "user_id": ME, "entity_type": "career_plan", "body": "{",
                                      "updated_at": "t"})
    assert _patch(client, 1, title="x").status_code == 409 and _post(client).status_code == 409
    assert client.delete(f"{URL}/{PLAN_ID}").status_code == 200 and fake.plans == []


def test_storage_failure_is_an_error_and_logs_hold_no_plan_text(fake, client, monkeypatch):
    lines = []
    for module in (pr, cp, analytics, career):
        for attr in ("log", "_log"):
            logger = getattr(module, attr, None)
            for level in ("debug", "info", "warning", "error", "exception"):
                if hasattr(logger, level):
                    monkeypatch.setattr(logger, level, lambda *a, **k: lines.append((a, k)))
    _saved(client)
    assert _post(client, _plan(title="me@secret.com")).status_code == 422
    fake.fail = lambda q: q.name == "user_notes"
    other = str(uuid.uuid4())
    for r in (client.get(URL), _post(client, pid=other), _patch(client, 1, title="x"),
              client.delete(f"{URL}/{PLAN_ID}")):
        assert r.status_code == 503 and "SECRET" not in r.text
    fake.fail = lambda q: q.name in ("domains", "domain_roles")
    _list(client)
    cp.purge_user_plans(ME)
    fake.fail = lambda q: True
    cp.purge_user_plans(ME)
    assert len(lines) >= 6
    text = repr(lines)
    for secret in ("SECRET", "Accountant", "Excel", "secret.com", "SQL"):
        assert secret not in text


def test_missing_table_hides_the_feature_but_never_reports_a_save(fake, client):
    class Missing(Exception):
        code = "PGRST205"

    def missing(q):
        if q.name == "user_notes":
            raise Missing()
    fake.fail = missing
    assert client.get(URL).json()["data"]["status"] == "coming_soon"
    assert _post(client).status_code == 503


# ── Isolation from notes ──────────────────────────────────────

NOTES = "/api/career/notes"


@pytest.fixture
def with_notes(fake, client):
    _saved(client)
    fake.tables["user_notes"] += [
        {"id": "n1", "user_id": ME, "entity_type": "role", "entity_id": "D001|analyst", "body": "one", "updated_at": "1"},
        {"id": "n2", "user_id": ME, "entity_type": None, "body": "untyped", "updated_at": "2"},
        {"id": "n3", "user_id": OTHER, "entity_type": "role", "body": "theirs", "updated_at": "3"},
    ]
    return fake


def test_notes_list_hides_plans_and_keeps_untyped_notes(with_notes, client):
    r = client.get(NOTES)
    assert {n["id"] for n in r.json()["data"]["data"]} == {"n1", "n2"} and "Accountant" not in r.text
    with_notes.plans[0]["entity_id"] = "x"
    r = client.get(NOTES, params={"entity_type": "career_plan", "entity_id": "x"})
    assert r.json()["data"]["data"] == []


@pytest.mark.parametrize("extra", [{}, {"entityType": "role", "entityId": "x"}])
def test_note_save_cannot_overwrite_a_plan(with_notes, client, extra):
    before = copy.deepcopy(with_notes.tables["user_notes"])
    r = client.post(NOTES, json={"id": PLAN_ID, "body": "overwrite", **extra})
    assert r.status_code == 404 and "Accountant" not in r.text
    assert with_notes.tables["user_notes"] == before


@pytest.mark.parametrize("key", ["entityType", "entity_type"])
@pytest.mark.parametrize("value", ["career_plan", " Career_Plan "])
@pytest.mark.parametrize("note_id", [None, "n1"])
def test_note_save_cannot_make_a_plan_row(with_notes, client, key, value, note_id):
    before = copy.deepcopy(with_notes.tables["user_notes"])
    body = {"body": "{}", key: value, **({"id": note_id} if note_id else {})}
    assert client.post(NOTES, json=body).status_code == 422
    assert with_notes.tables["user_notes"] == before


def test_note_delete_cannot_remove_a_plan(with_notes, client):
    assert client.delete(f"{NOTES}/{PLAN_ID}").status_code == 404
    assert len(with_notes.plans) == 1


def test_ordinary_note_save_edit_and_delete_still_work(with_notes, client):
    made = client.post(NOTES, json={"body": "new", "entityType": "role", "entityId": "x"}).json()["data"]["data"]
    assert made["body"] == "new"
    edited = client.post(NOTES, json={"id": "n2", "body": "edited"}).json()["data"]["data"]
    assert edited["id"] == "n2" and edited["body"] == "edited"
    assert client.delete(f"{NOTES}/n1").json()["data"]["status"] == "real"
    assert {n["id"] for n in client.get(NOTES).json()["data"]["data"]} == {"n2", made["id"]}


def test_the_plan_check_does_not_reveal_another_persons_plan(with_notes, client):
    """Their plan id must answer exactly like an id that does not exist."""
    theirs = str(uuid.uuid4())
    with_notes.tables["user_notes"].append(
        {**with_notes.plans[0], "id": theirs, "user_id": OTHER})
    before = copy.deepcopy(with_notes.tables["user_notes"])

    def answers(note_id):
        saved = client.post(NOTES, json={"id": note_id, "body": "x"})
        gone = client.delete(f"{NOTES}/{note_id}")
        return [(r.status_code, r.json()) for r in (saved, gone)]

    assert answers(theirs) == answers(str(uuid.uuid4()))
    assert with_notes.tables["user_notes"] == before


def test_note_is_not_touched_when_the_plan_check_fails(with_notes, client):
    before = copy.deepcopy(with_notes.tables["user_notes"])
    with_notes.fail = lambda q: q.op == "select"
    assert client.post(NOTES, json={"id": PLAN_ID, "body": "x"}).json()["success"] is False
    assert client.delete(f"{NOTES}/{PLAN_ID}").json()["success"] is False
    assert with_notes.tables["user_notes"] == before


def test_only_the_owner_facing_code_reads_the_table():
    """School, admin, report and analytics code must never read plans or notes."""
    root = Path(inspect.getfile(cp)).parent
    users = {
        path.relative_to(root).as_posix()
        for path in root.rglob("*.py")
        if not {".venv", "tests"} & set(path.relative_to(root).parts)
        and re.search(r"user_notes|career_plan\b", path.read_text(encoding="utf-8", errors="ignore"))
    }
    assert users == {"account_purge.py", "career_plans.py", "routes/career_routes.py", "routes/plans_routes.py"}
