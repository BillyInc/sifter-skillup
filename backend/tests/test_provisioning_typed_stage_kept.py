"""A student typed in by a school keeps the class the school chose.

The stage travels: request -> student_provision_drafts.student_type -> account.
It is never replaced by a default, and it is always checked against the stages
the organisation may hold. Where the database has no ``student_type`` column on
drafts yet, adding students keeps working and the stage is asked for again.
"""
import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from postgrest.exceptions import APIError

ORGS = {"secondary_school": "s-sec", "tutorial_centre": "s-tut", "jamb_cafe": "s-cafe", "unset": "s-none"}


class _Q:
    """Like supabase-py: after insert/update there is no ``.select()``."""

    def __init__(self, db, name):
        self._db, self._name, self._op, self._where, self._cols = db, name, "select", [], "*"

    def __getattr__(self, name):
        if name.startswith("_") or (name == "select" and self._op != "select"):
            raise AttributeError(name)
        if name == "not_":
            return self
        return lambda *a, **k: self

    @property
    def select(self):
        if self._op != "select":
            raise AttributeError("select")

        def pick(cols="*", **_k):
            self._cols = cols
            return self
        return pick

    def insert(self, v):
        self._op, self._v = "insert", v if isinstance(v, list) else [v]
        return self

    def update(self, v):
        self._op, self._v = "update", [v]
        return self

    def eq(self, k, v):
        self._where.append(lambda r: r.get(k) == v)
        return self

    def in_(self, k, vs):
        self._where.append(lambda r: r.get(k) in vs)
        return self

    def execute(self):
        drafts = self._name == "student_provision_drafts"
        if drafts and self._db.fail:
            failure, self._db.fail = self._db.fail, None  # only the first call fails
            raise failure
        if drafts and self._db.no_column:
            if self._op == "select" and "student_type" in self._cols:
                raise APIError({"code": "42703", "message": "column student_provision_drafts.student_type does not exist"})
            if self._op != "select" and any("student_type" in v for v in self._v):
                raise APIError({"code": "PGRST204", "message": "Could not find the 'student_type' column of 'student_provision_drafts' in the schema cache"})
        rows = self._db.t.setdefault(self._name, [])
        if self._op == "insert":
            rows.extend(dict(v) for v in self._v)
            out = [dict(v) for v in self._v]
            if drafts and self._db.empty_insert:
                out = []
            return SimpleNamespace(data=out)
        hit = [r for r in rows if all(f(r) for f in self._where)]
        if self._op == "update":
            for r in hit:
                r.update(self._v[0])
        if drafts and self._db.empty_insert:
            hit = hit[::-1]
        return SimpleNamespace(data=[dict(r) for r in hit])


class _DB:
    def __init__(self):
        self.no_column = self.empty_insert = False
        self.fail = None
        self.t = {
            "institution_members": [
                {"user_id": f"admin-{o}", "school_id": s, "seat_status": "active", "role": "owner"}
                for o, s in ORGS.items()
            ],
            "schools": [
                {"id": s, "institution_type": None if o == "unset" else o, "name": o} for o, s in ORGS.items()
            ],
        }

    def table(self, name):
        return _Q(self, name)


@pytest.fixture
def world(monkeypatch):
    import routes.provisioning_routes as m

    db = _DB()
    monkeypatch.setattr(m, "_svc", lambda: db)
    monkeypatch.setattr(m, "_users", lambda: db.table("users"))
    return m, db


def _admin(org):
    return {"id": f"admin-{org}", "account_type": "institution_admin"}


def _stage(m, org="secondary_school", batch=None, rows=({"full_name": "Ada", "student_type": "ss2"},)):
    payload = m.DraftImportRequest(student_type=batch, manual_rows=[m.DraftInput(**r) for r in rows])
    return asyncio.run(m.create_drafts(payload=payload, current_user=_admin(org))).data


def _generate(m, draft_id, org="secondary_school", **item):
    payload = m.GenerateRequest(items=[m.GenerateItem(draft_id=draft_id, **item)])
    return asyncio.run(m.generate_accounts(payload=payload, current_user=_admin(org))).data


def _patch(m, draft_id, org="secondary_school", **row):
    return asyncio.run(m.update_draft(draft_id=draft_id, payload=m.DraftInput(**row), current_user=_admin(org))).data


def _list(m, org="secondary_school"):
    return asyncio.run(m.list_drafts(organization_id=None, current_user=_admin(org))).data


def _refused(call):
    with pytest.raises(HTTPException) as exc:
        call()
    return exc.value


@pytest.mark.parametrize("stage", ["js1", "js2", "js3", "ss1", "ss2", "ss3"])
def test_the_chosen_stage_is_stored_returned_listed_and_becomes_the_account(world, stage):
    m, db = world
    row = _stage(m, rows=[{"full_name": "Ada", "student_type": stage, "student_class": stage.upper()}])[0]
    assert row["student_type"] == stage
    assert db.t["student_provision_drafts"][0]["student_type"] == stage
    assert _list(m)[0]["student_type"] == stage
    made = _generate(m, row["id"])  # the item carries no stage: the draft's own is used
    assert len(made) == 1
    user = db.t["users"][0]
    assert user["settings"]["provisionedUserType"] == stage
    assert user["student_class"] == stage.upper()
    assert f"-{stage.upper()}-" in made[0]["claim_code"]


def test_no_stage_is_never_turned_into_ss1(world):
    m, db = world
    row = _stage(m, rows=[{"full_name": "Ada"}])[0]
    assert row["student_type"] is None
    err = _refused(lambda: _generate(m, row["id"]))
    assert (err.status_code, err.detail) == (400, "Choose the Student stage before creating an account.")
    assert not db.t.get("users") and not db.t.get("claim_codes")


def test_a_row_stage_wins_over_the_batch_and_a_contradicting_batch_is_not_used(world):
    m, _db = world
    rows = _stage(m, batch="ss1", rows=[
        {"full_name": "Own", "student_type": "ss3"}, {"full_name": "Batch"}, {"full_name": "Label", "student_class": "SS3"},
    ])
    assert [r["student_type"] for r in rows] == ["ss3", "ss1", None]


def test_rows_come_back_in_the_order_sent_when_the_insert_returns_nothing(world):
    m, db = world
    db.empty_insert = True
    rows = _stage(m, rows=[{"full_name": n, "student_type": s} for n, s in (("A", "ss1"), ("B", "ss2"), ("C", "js1"))])
    assert [(r["full_name"], r["student_type"]) for r in rows] == [("A", "ss1"), ("B", "ss2"), ("C", "js1")]


def test_a_correction_is_saved_and_changes_the_stage_only_when_one_is_sent(world):
    m, db = world
    row = _stage(m)[0]
    assert _patch(m, row["id"], full_name="Ada Obi")["student_type"] == "ss2"
    assert db.t["student_provision_drafts"][0]["full_name"] == "Ada Obi"
    assert _patch(m, row["id"], full_name="Ada Obi", student_type="ss3")["student_type"] == "ss3"
    assert db.t["student_provision_drafts"][0]["student_type"] == "ss3"
    assert _refused(lambda: _patch(m, row["id"], full_name="Ada", student_type="year9")).status_code == 400
    assert db.t["student_provision_drafts"][0]["student_type"] == "ss3"


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "unset"])
def test_only_an_explicit_secondary_school_can_hold_a_js_stage(world, org):
    m, db = world
    assert _refused(lambda: _stage(m, org, rows=[{"full_name": "Kid", "student_type": "js1"}])).status_code in (400, 403)
    assert not db.t.get("student_provision_drafts")
    # A JS stage already on a draft is neither shown nor turned into an account.
    db.t["student_provision_drafts"] = [{
        "id": "d1", "school_id": ORGS[org], "full_name": "Kid", "student_class": None, "stream": None,
        "status": "draft", "guardian_consent": False, "needs_review": False, "student_type": "js1",
    }]
    assert _list(m, org)[0]["student_type"] is None
    assert _refused(lambda: _generate(m, "d1", org)).status_code in (400, 403)
    assert not db.t.get("users")


def test_without_the_column_adding_students_still_works_and_the_stage_is_asked_for(world):
    m, db = world
    db.no_column = True
    row = _stage(m, rows=[{"full_name": "Kid", "student_type": "js1", "student_class": "JS1"}])[0]
    assert row["student_type"] == "js1"  # the open page keeps it
    assert "student_type" not in db.t["student_provision_drafts"][0]
    assert _list(m)[0]["student_type"] is None  # a reload cannot, so the page asks
    assert _patch(m, row["id"], full_name="Kid B", student_type="js1", student_class="JS1")["student_type"] == "js1"
    assert _refused(lambda: _generate(m, row["id"])).status_code == 400
    _generate(m, row["id"], student_type="js1")
    assert db.t["users"][0]["settings"]["provisionedUserType"] == "js1"


@pytest.mark.parametrize("error", [
    RuntimeError("timeout while writing student_type"),
    APIError({"code": "42703", "message": "column other_thing does not exist"}),
])
def test_another_database_error_is_not_taken_for_a_missing_column(world, error):
    m, db = world
    db.fail = error
    assert _refused(lambda: _stage(m)).status_code == 500
    assert not db.t.get("student_provision_drafts")  # no silent retry without the stage


def test_the_printed_link_and_qr_open_the_page_the_app_carries_the_code_from():
    from pathlib import Path

    root = Path(__file__).resolve().parents[2]
    report = (root / "backend/services/report_gen.py").read_text(encoding="utf-8")
    link = (root / "src/lib/claimLink.ts").read_text(encoding="utf-8")
    assert 'CLAIM_PATH = "/settings/my-school"' in link
    assert report.count("/settings/my-school?claim=") >= 2
