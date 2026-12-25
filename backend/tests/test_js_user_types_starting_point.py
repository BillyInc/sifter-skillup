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


def _school_types(monkeypatch, mapping):
    monkeypatch.setattr(prov, "_school_org_type", lambda sid: mapping.get(sid))


@pytest.mark.parametrize("stage", JS)
def test_js_secondary_school_is_linked_when_it_is_an_explicit_secondary_school(db, monkeypatch, stage):
    _school_types(monkeypatch, {"school-9": "secondary_school"})
    _save(spr.StartingPointIn(userType=stage, secondarySchoolId="school-9"))
    rows = db.writes("student_affiliations", "upsert")
    assert len(rows) == 1
    assert rows[0]["student_id"] == "user-1"
    assert rows[0]["school_id"] == "school-9"
    assert rows[0]["self_reported"] is True


@pytest.mark.parametrize("stage", JS)
@pytest.mark.parametrize("org_type", ("university", "tutorial_centre", "jamb_cafe", None, "", "unknown_kind"))
def test_js_is_never_linked_to_a_non_secondary_or_unknown_school(db, monkeypatch, stage, org_type):
    # None = school id does not exist or its type is NULL: fail closed.
    _school_types(monkeypatch, {"school-9": org_type})
    out = _save(spr.StartingPointIn(userType=stage, secondarySchoolId="school-9"))
    assert out.success is not False  # the save itself still succeeds
    assert db.writes("student_affiliations", "upsert") == []
    assert db.writes("student_starting_points", "insert")[0]["user_type"] == stage


@pytest.mark.parametrize("stage", JS)
def test_js_school_lookup_failure_skips_the_link_without_failing_the_save(db, monkeypatch, stage):
    def boom(_sid):
        raise RuntimeError("db down")

    monkeypatch.setattr(prov, "_school_org_type", boom)
    out = _save(spr.StartingPointIn(userType=stage, secondarySchoolId="school-9"))
    assert out.success is not False
    assert db.writes("student_affiliations", "upsert") == []


@pytest.mark.parametrize("stage", JS)
def test_js_without_a_school_creates_no_affiliation(db, stage):
    _save(spr.StartingPointIn(userType=stage))
    assert db.writes("student_affiliations", "upsert") == []


@pytest.mark.parametrize("stage", JS)
@pytest.mark.parametrize("client_class", ("ss1", "ss2", "ss3", "js1", "garbage"))
def test_js_ss_class_is_always_null_whatever_the_client_sends(db, stage, client_class):
    out = _save(spr.StartingPointIn(userType=stage, ssClass=client_class))
    row = db.writes("student_starting_points", "insert")[0]
    assert row["ss_class"] is None
    assert row["raw_profile"]["ssClass"] is None
    assert out.data["data"]["ssClass"] is None


def test_existing_types_keep_their_client_ss_class(db):
    _save(spr.StartingPointIn(userType="senior_secondary", ssClass="ss2"))
    assert db.writes("student_starting_points", "insert")[0]["ss_class"] == "ss2"


@pytest.mark.parametrize("stage", JS)
def test_js_never_records_an_admission_pathway_or_preferred_institution_type(db, stage):
    _save(
        spr.StartingPointIn(
            userType=stage,
            preferredSchoolId="uni-1",
            preferredSchool="Some University",
            intendedJambProgrammeId="jp-1",
            intendedProgrammeId="p-1",
            preferredInstitutionType="university",
            institutionType="university",
        )
    )
    row = db.writes("student_starting_points", "insert")[0]
    assert row["preferred_institution_type"] is None
    assert db.writes("student_pathway_choices", "insert") == []
    assert db.writes("student_pathway_choices", "update") == []


def test_admission_pathway_is_still_recorded_for_jamb(db):
    _save(
        spr.StartingPointIn(
            userType="jamb", preferredSchoolId="uni-1", intendedJambProgrammeId="jp-1"
        )
    )
    assert len(db.writes("student_pathway_choices", "insert")) == 1
    assert db.writes("student_starting_points", "insert")[0]["preferred_institution_type"] == "university"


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


@pytest.mark.parametrize("stage", JS)
def test_js_report_title_and_null_class(stage):
    assert report_gen._report_title({"userType": stage, "class": None}) == f"{stage.upper()} Exploration Summary"
    assert report_gen._report_title({"userType": stage.upper(), "class": ""}).endswith("Exploration Summary")


@pytest.mark.parametrize("stage", JS)
def test_report_prints_a_readable_js_student_type(stage):
    assert report_gen._student_type_label(stage) == stage.upper()
    assert report_gen._student_type_label(stage.upper()) == stage.upper()


@pytest.mark.parametrize("value, printed", (
    ("senior_secondary", "Senior secondary student"), ("ss3_secondary", "SS3 student"),
    ("jamb", "JAMB candidate"), ("graduate", "Graduate"), (None, ""), ("", ""),
))
def test_report_prints_every_student_type_in_words(value, printed):
    assert report_gen._student_type_label(value) == printed


def test_the_report_title_names_who_it_is_for():
    t = report_gen._report_title
    assert t({"userType": "senior_secondary", "class": "ss2"}) == "SS2 Guidance Summary"
    assert t({"userType": "senior_secondary", "class": None}) == "Secondary Student Guidance Summary"
    assert t({"userType": "ss3_secondary"}) == "SS3 Guidance Summary"
    assert t({"userType": "jamb"}) == "JAMB Guidance Summary"
    assert t({"userType": "student"}) == "Undergraduate Guidance Summary"
    assert t({"userType": "graduate"}) == "Graduate Guidance Summary"
    assert t({"userType": "professional"}) == "Professional Guidance Summary"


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


# ── self-signup JS learners must not reach non-secondary organisations ──────

from tests import test_js_stage_school_owner_only as _jsw  # noqa: E402
from routes import institutions_routes as inst  # noqa: E402


@pytest.fixture
def world(monkeypatch):
    db = _jsw._world()
    monkeypatch.setattr(prov, "_svc", lambda: db)
    monkeypatch.setattr(prov, "_users", lambda: db.table("users"))
    monkeypatch.setattr(inst, "_svc", lambda: db)
    return db


def _plant_self_signup_js(db, org, stage="js2"):
    """A self-signup JS learner: no provisioned stage, no class; only the
    student_starting_points row (and an affiliation) says they are JS."""
    sid = _jsw.ORGS[org]
    db.tables["users"] += [
        {"id": f"u-self-js-{org}", "username": "Self JS", "student_class": None, "stream": None,
         "provenance": "self", "claim_state": "claimed", "chosen_direction": None, "settings": {}},
        {"id": f"u-ss-{org}", "username": "Regular", "student_class": "SS2", "stream": "science",
         "provenance": "provisioned", "claim_state": "unclaimed", "chosen_direction": None,
         "settings": {"provisionedUserType": "ss2"}},
    ]
    db.tables["student_affiliations"] += [
        {"student_id": f"u-self-js-{org}", "school_id": sid, "source": "self_reported"},
        {"student_id": f"u-ss-{org}", "school_id": sid, "source": "provisioned"},
    ]
    db.tables["student_starting_points"] = db.tables.get("student_starting_points", []) + [
        {"user_id": f"u-self-js-{org}", "user_type": stage},
        {"user_id": f"u-ss-{org}", "user_type": "senior_secondary"},
    ]


@pytest.mark.parametrize("scope", ["progress", "full"])
@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
def test_roster_hides_a_consented_self_signup_js_learner_from_non_secondary_orgs(world, org, scope):
    # Both learners hold a progress/full grant, so each would be emitted as an
    # individual row; only the starting-point JS guard keeps the JS one out.
    _plant_self_signup_js(world, org)
    for uid in (f"u-self-js-{org}", f"u-ss-{org}"):
        world.tables["student_consents"].append(
            {"student_id": uid, "school_id": _jsw.ORGS[org], "scope": scope}
        )
    data = asyncio.run(prov.get_roster(current_user=_jsw._admin(org))).data
    assert [s["student_class"] for s in data["students"]] == ["SS2"]


def test_roster_shows_a_self_signup_js_learner_to_a_secondary_school_with_consent(world):
    _plant_self_signup_js(world, "secondary_school")
    world.tables["student_consents"].append(
        {"student_id": "u-self-js-secondary_school", "school_id": _jsw.ORGS["secondary_school"],
         "scope": "progress"}
    )
    data = asyncio.run(prov.get_roster(current_user=_jsw._admin("secondary_school"))).data
    assert len(data["students"]) == 2


def test_roster_fails_closed_if_the_starting_point_lookup_errors(world, monkeypatch):
    _plant_self_signup_js(world, "university")
    real = world.table

    def table(name):
        if name == "student_starting_points":
            raise RuntimeError("down")
        return real(name)

    monkeypatch.setattr(world, "table", table)
    data = asyncio.run(prov.get_roster(current_user=_jsw._admin("university"))).data
    assert data["students"] == []


def test_user_holds_js_stage_consults_the_starting_point_type():
    assert prov._user_holds_js_stage({}) is False
    assert prov._user_holds_js_stage({}, "js3") is True
    assert prov._user_holds_js_stage({}, "senior_secondary") is False


def _stages(world, org, monkeypatch):
    monkeypatch.setattr(inst, "_resolve_org", lambda _u: _jsw.ORGS[org])
    out = asyncio.run(
        inst.get_student_intelligence("me", days=30, current_user=_jsw._admin(org))
    ).data
    return {s["stage"]: s["total"] for s in out.get("stages") or out.get("stageCounts") or []}


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
def test_stage_rollup_has_no_js_bucket_for_non_secondary_institutions(world, monkeypatch, org):
    _plant_self_signup_js(world, org)
    stages = _stages(world, org, monkeypatch)
    assert stages == {"senior_secondary": 1}


def test_stage_rollup_keeps_the_js_bucket_for_a_secondary_school(world, monkeypatch):
    _plant_self_signup_js(world, "secondary_school")
    assert _stages(world, "secondary_school", monkeypatch) == {"js2": 1, "senior_secondary": 1}


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university", "secondary_school"])
def test_stage_rollup_drops_js_buckets_when_the_organisation_type_lookup_fails(world, monkeypatch, org):
    _plant_self_signup_js(world, org)
    real = world.table

    class _Broken:
        def table(self, name):
            if name == "schools":
                raise RuntimeError("schools unreadable")
            return real(name)

    # The rollup's own reads still work; only provisioning's schools lookup
    # (used by _school_org_type) fails, so the org type is unknown: fail closed.
    monkeypatch.setattr(prov, "_svc", lambda: _Broken())
    assert _stages(world, org, monkeypatch) == {"senior_secondary": 1}
