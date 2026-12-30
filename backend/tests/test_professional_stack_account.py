"""A professional's self-described stack and goal, saved to their own account."""

import asyncio
import json
import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from auth import Auth
from routes import student_pipeline_routes as spr
from services import contact_details, guidance_report, professional_stack as ps

BACKEND = Path(__file__).resolve().parents[1]
STACK = {"role": "Data analyst", "items": ["SQL", "Excel"]}
GOAL = "grow_current_role"
PRIVATE_WORDS = "Zebra wrangling"


class _Result:
    def __init__(self, data):
        self.data = data


class _Query:
    def __init__(self, db, table):
        self.db, self.name, self.action, self.payload, self.filters = db, table, "select", None, {}

    def eq(self, column, value):
        self.filters[column] = value
        return self

    def __getattr__(self, name):
        def chain(*args, **_kwargs):
            if name in ("insert", "update", "upsert", "delete"):
                self.action, self.payload = name, args[0] if args else None
            return self

        return chain

    def execute(self):
        if self.name != "student_starting_points":
            return _Result([])
        if self.db.fail:
            raise self.db.fail
        rows = [r for r in self.db.rows if all(r.get(k) == v for k, v in self.filters.items())]
        if self.action == "insert":
            self.db.rows.append(dict(self.payload))
            return _Result([self.payload])
        if self.action == "update":
            for row in rows:
                row.update(self.payload)
        return _Result([dict(r) for r in rows])


class _Db:
    def __init__(self):
        self.rows, self.fail = [], None

    def table(self, name):
        return _Query(self, name)

    def schema(self, _name):
        return self


@pytest.fixture
def db(monkeypatch):
    fake = _Db()
    monkeypatch.setattr(spr, "_svc", lambda: fake)
    monkeypatch.setattr(spr, "_users", lambda: fake.table("users"))
    monkeypatch.setattr(spr, "_resolve_subject_catalog", lambda *_a, **_k: {})
    return fake


@pytest.fixture
def client(db):
    app = FastAPI()
    app.include_router(spr.router)
    app.dependency_overrides[Auth.get_current_user] = lambda: {"id": "user-1"}
    return TestClient(app)


URL = "/api/student/starting-point"


def _post(client, **body):
    return client.post(URL, json={"userType": "professional", **body})


def _get(client):
    return client.get(URL).json()["data"]


def test_round_trip_and_capability_list(client, db):
    assert _get(client) == {
        "status": "real", "data": None,
        "meta": {"accountFields": ["professionalStack", "professionalGoal"]},
    }
    out = _post(client, professionalStack=STACK, professionalGoal=GOAL).json()["data"]
    assert out["meta"]["accountFields"] == ["professionalStack", "professionalGoal"]
    for data in (out["data"], _get(client)["data"]):
        assert data["professionalStack"] == STACK
        assert data["professionalGoal"] == GOAL
        assert data["userId"] == "user-1"
    assert db.rows[0]["raw_profile"]["professionalStack"] == STACK
    # Stored in the existing JSONB only: no new column is written.
    assert not {"professionalStack", "professionalGoal", "professional_stack"} & set(db.rows[0])


def test_older_client_that_omits_the_fields_keeps_the_saved_stack(client):
    _post(client, professionalStack=STACK, professionalGoal=GOAL)
    out = _post(client, regions=["Nigeria"]).json()["data"]["data"]
    assert (out["professionalStack"], out["professionalGoal"]) == (STACK, GOAL)
    data = _get(client)["data"]
    assert (data["professionalStack"], data["professionalGoal"]) == (STACK, GOAL)


def test_each_field_is_kept_or_cleared_on_its_own(client):
    _post(client, professionalStack=STACK, professionalGoal=GOAL)
    _post(client, professionalGoal="explore_transition")
    data = _get(client)["data"]
    assert (data["professionalStack"], data["professionalGoal"]) == (STACK, "explore_transition")
    _post(client, professionalStack=None)
    data = _get(client)["data"]
    assert (data["professionalStack"], data["professionalGoal"]) == (None, "explore_transition")


@pytest.mark.parametrize("other", ["graduate", "student", "senior_secondary", "js1"])
def test_switching_type_clears_it_and_other_types_never_store_it(client, db, other):
    _post(client, professionalStack=STACK, professionalGoal=GOAL)
    out = client.post(URL, json={"userType": other, "professionalStack": STACK, "professionalGoal": GOAL})
    assert "professionalStack" not in out.json()["data"]["data"]
    # Ignored, not judged: it never blocks another type's save.
    ignored = client.post(URL, json={"userType": other, "professionalStack": {"role": "me@x.com"}})
    assert ignored.status_code == 200
    assert "professionalStack" not in _get(client)["data"]
    assert not set(ps.FIELDS) & set(db.rows[0]["raw_profile"])
    # Coming back does not bring the old stack back.
    _post(client)
    assert _get(client)["data"]["professionalStack"] is None


@pytest.mark.parametrize("bad", [
    {"role": "me@x.com", "items": []},
    {"role": "call 0803 123 4567", "items": []},
    {"items": ["SQL", "https://x.io"]},
    {"items": ["08031234567"]},
    {"items": ["see mysite.com"]},
])
def test_contact_details_are_refused_without_repeating_them(client, db, bad):
    response = _post(client, professionalStack=bad, professionalGoal=GOAL)
    assert response.status_code == 422
    assert response.json() == {"detail": ps.CONTACT_MESSAGE}
    assert db.rows == []


def test_unknown_goal_and_wrong_shape_are_refused(client, db):
    assert _post(client, professionalGoal="get_promoted").status_code == 422
    assert _post(client, professionalStack={"items": [1, {}]}).status_code == 422
    assert _post(client, professionalStack="SQL").status_code == 422
    assert db.rows == []


def test_same_limits_as_the_client(client):
    items = ["  SQL ", "sql", "", "y" * 300, "a\x00b", *[f"Item {i}" for i in range(40)]]
    out = _post(client, professionalStack={"role": " x" * 200, "items": items}).json()["data"]["data"]
    stack = out["professionalStack"]
    assert len(stack["role"]) <= 60 and stack["role"] == stack["role"].strip()
    assert stack["items"][:3] == ["SQL", "y" * 40, "a b"]
    assert len(stack["items"]) == 12
    source = (BACKEND.parent / "src/lib/professionalStack.ts").read_text(encoding="utf-8")
    for name in ("MAX_ROLE_LENGTH", "MAX_STACK_ITEMS", "MAX_STACK_ITEM_LENGTH"):
        assert int(re.search(rf"export const {name} = (\d+)", source).group(1)) == getattr(ps, name)
    assert set(re.findall(r'^  (\w+): \{\n    label:', source, re.M)) == set(ps.GOALS)


def test_emoji_are_cut_whole_and_by_the_clients_length():
    assert ps._clean("a" * 39 + "\U0001f600", 40) == "a" * 39
    assert ps._clean("\U0001f600" * 30, 40) == "\U0001f600" * 20
    assert ps._clean("ok\ud83d", 40) == "ok"


CASES = json.loads((BACKEND.parent / "src/lib/__fixtures__/contactDetailCases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["text"])
def test_contact_rules_match_the_shared_table(case):
    assert contact_details.looks_like_contact_detail(case["text"]) is case["strict"]
    assert contact_details.looks_like_professional_contact_detail(case["text"]) is case["professional"]


def test_tool_name_list_is_the_clients():
    source = (BACKEND.parent / "src/lib/professionalStack.ts").read_text(encoding="utf-8")
    block = re.search(r"DOTTED_TOOL_NAMES: readonly string\[\] = \[(.*?)\];", source, re.S).group(1)
    assert set(re.findall(r'"([^"]+)"', block)) == contact_details.DOTTED_TOOL_NAMES


def test_dotted_tool_names_are_saved(client):
    stack = {"role": "ASP.NET developer", "items": ["Socket.io", "Node.js", "C#", "ISO 9001"]}
    assert _post(client, professionalStack=stack, professionalGoal=GOAL).json()["data"]["data"]["professionalStack"] == stack


def test_a_failed_save_never_logs_the_words(db, monkeypatch):
    lines = []
    monkeypatch.setattr(spr.log, "error", lambda *a, **k: lines.append((a, k)))
    db.fail = RuntimeError(f"Failing row contains ({PRIVATE_WORDS})")
    payload = spr.StartingPointIn(userType="professional", professionalStack={"items": [PRIVATE_WORDS]})
    out = asyncio.run(spr.save_starting_point(payload, {"id": "user-1"}))
    assert out.success is False
    assert lines and PRIVATE_WORDS not in repr(lines) and PRIVATE_WORDS not in repr(out)


def test_reports_built_for_school_staff_never_contain_it():
    fake = _Db()
    fake.rows = [{
        "id": "sp", "user_id": "user-1", "user_type": "professional",
        "raw_profile": {"professionalStack": {"role": PRIVATE_WORDS, "items": [PRIVATE_WORDS]}, "professionalGoal": GOAL},
    }]
    context = guidance_report.resolve_guidance_report_context(fake, {"id": "user-1"}, None, None)
    assert PRIVATE_WORDS not in repr(context) and GOAL not in repr(context)


def test_no_other_backend_module_reads_the_fields():
    """School/admin endpoints, rosters, analytics and exports must not touch them."""
    allowed = {"services/professional_stack.py", "routes/student_pipeline_routes.py"}
    found = {
        str(path.relative_to(BACKEND))
        for folder in (BACKEND, BACKEND / "routes", BACKEND / "services")
        for path in folder.glob("*.py")
        if re.search(r"professional(Stack|Goal)\b(?!\.ts)", path.read_text(encoding="utf-8"))
    }
    assert found == allowed
    source = (BACKEND / "routes/student_pipeline_routes.py").read_text(encoding="utf-8")
    # _profile_out is used only by the owner's GET and POST.
    assert source.count("_profile_out(") == 3


def test_account_deletion_removes_the_words_and_keeps_the_rest(db):
    db.rows = [{"id": "sp", "user_id": "user-1", "user_type": "professional",
                "raw_profile": {"regions": ["Nigeria"], "professionalStack": STACK, "professionalGoal": GOAL}}]
    spr.purge_professional_stack("user-1")
    assert db.rows[0]["raw_profile"] == {"regions": ["Nigeria"]}
    db.fail = RuntimeError("down")
    spr.purge_professional_stack("user-1")  # never raises


@pytest.mark.parametrize("broken", [None, "user_notes", "student_starting_points"])
def test_deletion_runs_both_purges_and_one_failing_does_not_stop_the_other(monkeypatch, broken):
    import career_plans
    import main
    import routes.collections_routes as collections

    tried = []

    class Svc(_Db):
        def table(self, name):
            if name in ("user_notes", "student_starting_points"):
                tried.append(name)
                if name == broken:
                    raise RuntimeError("down")
            return _Query(self, name)

    svc = Svc()
    svc.rows = [{"id": "sp", "user_id": "user-1", "raw_profile": {"professionalStack": STACK}}]
    monkeypatch.setattr(main.db, "get_service_client", lambda: svc)
    monkeypatch.setattr(career_plans.db, "get_service_client", lambda: svc)
    monkeypatch.setattr(spr, "_svc", lambda: svc)
    monkeypatch.setattr(main, "_purge_avatar_objects", lambda _keys: None)
    monkeypatch.setattr(main.avatar_storage, "get_storage", lambda: SimpleNamespace(list_keys=lambda _uid: []))
    monkeypatch.setattr(collections, "purge_user_collections", lambda _uid: None)
    out = asyncio.run(main.delete_me(None, {"id": "user-1"}, None))
    assert out.data["deleted"] is True
    assert {"user_notes", "student_starting_points"} <= set(tried)
    assert ("professionalStack" in svc.rows[0]["raw_profile"]) is (broken == "student_starting_points")


def test_the_starting_point_row_cascades_with_the_user():
    sql = (BACKEND / "migration_student_pipeline_live.sql").read_text(encoding="utf-8")
    table = sql[sql.index("CREATE TABLE IF NOT EXISTS skillup_dev.student_starting_points"):]
    assert "REFERENCES skillup_dev.users(id) ON DELETE CASCADE" in table[:400]


@pytest.fixture
def complete(db, monkeypatch):
    import main

    monkeypatch.setattr(main.db, "get_service_client", lambda: db)
    monkeypatch.setattr(main, "_update_user_returning", lambda _svc, uid, updates: {"id": uid, **updates})

    def run(account_type):
        db.rows = [{"id": "sp", "user_id": "user-1", "user_type": "professional",
                    "raw_profile": {"regions": ["Nigeria"], "professionalStack": STACK, "professionalGoal": GOAL}}]
        user = {"id": "user-1", "account_type": account_type}
        return asyncio.run(main.complete_onboarding({"account_type": account_type}, user))

    return run


@pytest.mark.parametrize("account_type", ["educator", "institution_admin"])
def test_becoming_an_educator_clears_the_stack(complete, db, account_type):
    assert complete(account_type).data["account_type"] == account_type
    assert db.rows[0]["raw_profile"] == {"regions": ["Nigeria"]}


def test_completing_as_a_student_keeps_it(complete, db, monkeypatch):
    import main
    monkeypatch.setattr(main, "_active_seat", lambda _user: None)
    complete("student")
    assert db.rows[0]["raw_profile"]["professionalStack"] == STACK


def _break_updates(monkeypatch):
    real = _Query.execute

    def execute(self):
        if self.name == "student_starting_points" and self.action == "update":
            raise RuntimeError(PRIVATE_WORDS)
        return real(self)

    monkeypatch.setattr(_Query, "execute", execute)


def test_an_educator_is_not_told_it_is_done_when_the_stack_could_not_be_removed(complete, monkeypatch):
    _break_updates(monkeypatch)
    with pytest.raises(HTTPException) as caught:
        complete("educator")
    assert caught.value.status_code == 503
    assert "could not remove your saved work stack" in caught.value.detail
    assert PRIVATE_WORDS not in caught.value.detail


def test_an_unreadable_row_or_no_stack_never_blocks_an_educator(complete, db, monkeypatch):
    db.fail = RuntimeError("table missing")
    assert complete("educator").data["account_type"] == "educator"
    db.fail = None
    _break_updates(monkeypatch)
    db.rows = [{"id": "sp", "user_id": "user-1", "user_type": "graduate", "raw_profile": {"professionalStack": None}}]
    spr.clear_professional_stack("user-1")  # nothing there, nothing to fail


@pytest.fixture
def claim(db, monkeypatch):
    """A claim on a listed school nobody administers: a pending educator seat."""
    from routes import institutions_routes as ir

    users = []

    class Users(_Query):
        def execute(self):
            if self.action == "update":
                users.append(self.payload)
            return _Result([])

    svc = SimpleNamespace(table=lambda name: (Users if name == "users" else _Query)(db, name))
    db.rows = [{"id": "sp", "user_id": "user-1", "user_type": "professional",
                "raw_profile": {"regions": ["Nigeria"], "professionalStack": STACK}}]
    monkeypatch.setattr(ir, "_svc", lambda: svc)
    monkeypatch.setattr(ir, "_find_or_create_school", lambda *_a: ir.Organization(id="s1", type="university", name="Stub"))
    monkeypatch.setattr(ir, "_invite_for_user", lambda *_a: None)
    monkeypatch.setattr(ir, "_existing_member_row", lambda *_a: None)
    monkeypatch.setattr(ir, "_attach_member", lambda *_a, **_k: None)

    def run():
        user = {"id": "user-1", "account_type": "student", "admin_access_granted_at": "2026-01-01"}
        body = ir.VerificationClaim(account_type="institution_admin", role="dean")
        return asyncio.run(ir.submit_verification(body, user))

    return run, users


def test_the_claim_that_changes_the_type_clears_the_stack_and_returns_the_type(claim, db):
    run, users = claim
    out = run()
    assert db.rows[0]["raw_profile"] == {"regions": ["Nigeria"]}
    assert users[0]["account_type"] == "educator"
    assert out.data["accountType"] == "educator"  # not the institution_admin asked for


def test_the_claim_does_not_change_the_type_while_the_stack_cannot_be_removed(claim, monkeypatch):
    run, users = claim
    _break_updates(monkeypatch)
    with pytest.raises(HTTPException) as caught:
        run()
    assert caught.value.status_code == 503
    assert PRIVATE_WORDS not in caught.value.detail
    assert users == []


def test_an_unreadable_row_does_not_block_a_claim(claim, db):
    run, users = claim
    db.fail = RuntimeError("table missing")
    assert run().data["accountType"] == "educator"
    assert users


def test_saved_plans_accept_tool_names_and_still_refuse_contact_details():
    import career_plans

    for case in CASES:
        text = case["text"]
        if case["professional"]:
            with pytest.raises(career_plans.PlanError):
                career_plans._text(text, "Item", 80)
        else:
            assert career_plans._text(text, "Item", 80) == text
