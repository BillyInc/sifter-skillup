"""JS1-JS3 as first-class student user types (backend contract).

A JS learner is stored as ``userType`` js1|js2|js3 with ``ss_class`` left NULL.
These tests cover the API round trip, the secondary-school affiliation, the
admission-resolution rule, the report title, that admin guidance still refuses
JS learners, and the prepared (not applied) migration file.
"""

import asyncio
import re
from pathlib import Path

import pytest

from routes import student_pipeline_routes as spr
from routes import provisioning_routes as prov
from services import report_gen

BACKEND = Path(__file__).resolve().parents[1]
JS = ("js1", "js2", "js3")
EXISTING = (
    "senior_secondary",
    "ss3_secondary",
    "jamb",
    "student",
    "skilled_worker",
    "professional",
    "graduate",
)


class _Result:
    def __init__(self, data):
        self.data = data


class _Query:
    def __init__(self, db, table):
        self.db, self.table_name = db, table
        self.action = "select"
        self.payload = None

    def __getattr__(self, name):
        # select/eq/limit/delete-filters/order/on_conflict etc. are no-ops.
        def chain(*args, **kwargs):
            if name in ("insert", "update", "upsert", "delete"):
                self.action, self.payload = name, args[0] if args else None
            return self

        return chain

    def execute(self):
        self.db.calls.append((self.table_name, self.action, self.payload))
        if self.action in ("insert", "update", "upsert") and isinstance(self.payload, dict):
            return _Result([self.payload])
        return _Result([])


class _Db:
    def __init__(self):
        self.calls = []

    def table(self, name):
        return _Query(self, name)

    def writes(self, table, action):
        return [p for t, a, p in self.calls if t == table and a == action]


@pytest.fixture
def db(monkeypatch):
    fake = _Db()
    monkeypatch.setattr(spr, "_svc", lambda: fake)
    monkeypatch.setattr(spr, "_users", lambda: fake.table("users"))
    monkeypatch.setattr(spr, "_resolve_subject_catalog", lambda *_a, **_k: {})
    return fake


def _save(payload):
    return asyncio.run(spr.save_starting_point(payload, {"id": "user-1"}))


@pytest.mark.parametrize("stage", JS)
def test_js_user_type_round_trips_with_null_ss_class(db, stage):
    out = _save(spr.StartingPointIn(userType=stage))
    assert out.success is not False
    row = db.writes("student_starting_points", "insert")[0]
    assert row["user_type"] == stage
    assert row["ss_class"] is None
    assert row["raw_profile"]["userType"] == stage
    data = out.data["data"]
    assert data["userType"] == stage
    assert data["ssClass"] is None
    # No programme/university is demanded of a JS learner, and none is invented.
    assert db.writes("student_pathway_choices", "insert") == []
    assert db.writes("student_subject_choices", "insert") == []
    assert db.writes("users", "update") == [{"onboarding_completed": True}]


@pytest.mark.parametrize("stage", JS)
def test_profile_out_returns_js_user_type_from_a_stored_row(stage):
    row = {"id": "sp-1", "user_id": "u", "user_type": stage, "ss_class": None, "raw_profile": {}}
    out = spr._profile_out(row, [])
    assert out["userType"] == stage and out["ssClass"] is None


@pytest.mark.parametrize("stage", JS)
def test_js_secondary_school_is_linked_when_reported(db, stage):
    _save(spr.StartingPointIn(userType=stage, secondarySchoolId="school-9"))
    rows = db.writes("student_affiliations", "upsert")
    assert len(rows) == 1
    assert rows[0]["student_id"] == "user-1"
    assert rows[0]["school_id"] == "school-9"
    assert rows[0]["self_reported"] is True


@pytest.mark.parametrize("stage", JS)
def test_js_without_a_school_creates_no_affiliation(db, stage):
    _save(spr.StartingPointIn(userType=stage))
    assert db.writes("student_affiliations", "upsert") == []


@pytest.mark.parametrize("stage", JS)
def test_js_never_needs_a_programme_or_university(stage):
    assert spr._admission_resolution_complete(spr.StartingPointIn(userType=stage)) is True


@pytest.mark.parametrize("user_type", ("senior_secondary", "ss3_secondary"))
def test_existing_secondary_types_still_link_their_school(db, user_type):
    _save(spr.StartingPointIn(userType=user_type, secondarySchoolId="school-9"))
    assert len(db.writes("student_affiliations", "upsert")) == 1


@pytest.mark.parametrize("user_type", ("jamb", "student", "skilled_worker", "professional", "graduate"))
def test_other_types_still_do_not_link_a_secondary_school(db, user_type):
    _save(spr.StartingPointIn(userType=user_type, secondarySchoolId="school-9"))
    assert db.writes("student_affiliations", "upsert") == []


@pytest.mark.parametrize("user_type", ("jamb", "ss3_secondary", "senior_secondary"))
def test_admission_types_still_require_programme_and_university(user_type):
    assert spr._admission_resolution_complete(spr.StartingPointIn(userType=user_type)) is False
    both = spr.StartingPointIn(userType=user_type, intendedProgramme="P", preferredSchool="U")
    assert spr._admission_resolution_complete(both) is True


@pytest.mark.parametrize("user_type", ("student", "skilled_worker", "professional", "graduate"))
def test_non_admission_types_are_still_complete(user_type):
    assert spr._admission_resolution_complete(spr.StartingPointIn(userType=user_type)) is True


def test_existing_user_types_are_still_accepted_unchanged():
    for value in (*EXISTING, *JS, "anything-else"):
        assert spr.StartingPointIn(userType=value).userType == value


@pytest.mark.parametrize("stage", JS)
def test_js_report_title_and_null_class(stage):
    assert report_gen._report_title({"userType": stage, "class": None}) == f"{stage.upper()} Exploration Summary"
    assert report_gen._report_title({"userType": stage.upper(), "class": ""}).endswith("Exploration Summary")


def test_existing_report_titles_are_unchanged():
    t = report_gen._report_title
    assert t({"userType": "senior_secondary", "class": "ss2"}) == "SS2 Guidance Summary"
    assert t({"userType": "senior_secondary", "class": None}) == "Secondary Student Guidance Summary"
    assert t({"userType": "ss3_secondary"}) == "SS3 Guidance Summary"
    assert t({"userType": "jamb"}) == "JAMB Guidance Summary"
    assert t({"userType": "student"}) == "Undergraduate Guidance Summary"
    assert t({"userType": "graduate"}) == "Student Guidance Summary"


@pytest.mark.parametrize("stage", JS)
def test_admin_guidance_still_refuses_js_learners(stage):
    for org in ("secondary_school", "tutorial_centre", "jamb_cafe", "university"):
        assert not prov._guidance_context_is_allowed(org, stage, stage.upper(), "science")
        assert not prov._guidance_context_is_allowed(org, stage, None, None)


def _constraint_values(sql: str, name: str) -> list[str]:
    block = re.search(rf"ADD CONSTRAINT {name}\s+CHECK \((.*?)\);", sql, re.S)
    assert block, name
    return re.findall(r"'([a-z0-9_]+)'", block.group(1))


def test_migration_is_prepared_not_applied_and_widens_only_user_type():
    sql = (BACKEND / "migration_js_user_types_2026-12-17.sql").read_text(encoding="utf-8")
    assert sql.startswith("-- PROPOSED, NOT APPLIED.")
    values = _constraint_values(sql, "student_starting_points_user_type_check")
    assert values == [*EXISTING, *JS]
    # The existing CHECK in the SS3 patch lists exactly the old seven.
    ss3 = (BACKEND / "migration_ss3_secondary_starting_point_patch.sql").read_text(encoding="utf-8")
    assert _constraint_values(ss3, "student_starting_points_user_type_check") == list(EXISTING)
    # ss_class CHECK is not re-created, and the file is transactional.
    live = (BACKEND / "migration_student_pipeline_live.sql").read_text(encoding="utf-8")
    assert "ss_class IN ('ss1', 'ss2', 'ss3')" in live
    assert "ss_class" not in re.sub(r"--[^\n]*", "", sql)
    code = re.sub(r"--[^\n]*", "", sql)
    assert code.strip().startswith("BEGIN;") and code.strip().endswith("COMMIT;")
    assert "DROP TABLE" not in code and "DELETE" not in code and "UPDATE " not in code
