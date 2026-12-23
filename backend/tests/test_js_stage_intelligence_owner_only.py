"""JS1-JS3 counts in Institution Intelligence are for a write-role seat in an
explicit secondary school only.

Builds on the fake database of test_js_stage_school_owner_only. The stage rollup
(`/student-intelligence`) must never carry a JS bucket for a tutorial centre,
JAMB cafe, university, an unknown organisation type or a read-only seat, and
must count a school-provisioned JS account at the stage its school recorded.
"""
import asyncio

import pytest

from routes import institutions_routes as inst
from routes import provisioning_routes as prov
from tests import test_js_stage_school_owner_only as jsw

NON_SECONDARY = ["tutorial_centre", "jamb_cafe", "university"]


def _world_with(role):
    db = jsw._world(role=role)
    return db


@pytest.fixture
def patch(monkeypatch):
    def apply(db):
        monkeypatch.setattr(prov, "_svc", lambda: db)
        monkeypatch.setattr(prov, "_users", lambda: db.table("users"))
        monkeypatch.setattr(inst, "_svc", lambda: db)
        return db

    return apply


def _plant(db, org, *, self_js=None, provisioned_js=(), ss=0):
    """Affiliated students for ``org``: one self-signup per stage in ``self_js``
    (with a starting point), provisioned unclaimed JS accounts (school-recorded
    stage only, NO starting point), and ``ss`` provisioned SS2 accounts."""
    sid = jsw.ORGS[org]
    users, aff, sps = [], [], []
    for n, stage in enumerate(self_js or []):
        uid = f"self-{org}-{n}"
        users.append({"id": uid, "provenance": "self", "claim_state": "claimed", "student_class": None, "settings": {}})
        aff.append({"student_id": uid, "school_id": sid})
        sps.append({"user_id": uid, "user_type": stage})
    for n, stage in enumerate(provisioned_js):
        uid = f"prov-{org}-{n}"
        users.append({
            "id": uid, "provenance": "provisioned", "claim_state": "unclaimed",
            "student_class": stage.upper(), "settings": {"provisionedUserType": stage},
            "provisioning_school_id": sid,
        })
        aff.append({"student_id": uid, "school_id": sid})
    for n in range(ss):
        uid = f"ss-{org}-{n}"
        users.append({
            "id": uid, "provenance": "provisioned", "claim_state": "unclaimed",
            "student_class": "SS2", "settings": {"provisionedUserType": "ss2"},
            "provisioning_school_id": sid,
        })
        aff.append({"student_id": uid, "school_id": sid})
    db.tables["users"] += users
    db.tables["student_affiliations"] += aff
    db.tables["student_starting_points"] = db.tables.get("student_starting_points", []) + sps


def _rollup(monkeypatch, org):
    monkeypatch.setattr(inst, "_resolve_org", lambda _u: jsw.ORGS[org])
    data = asyncio.run(inst.get_student_intelligence("me", days=30, current_user=jsw._admin(org))).data
    return {s["stage"]: s["total"] for s in data["stageCounts"]}, data


def test_secondary_owner_sees_js_counts_from_starting_points_and_school_records(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", self_js=["js1", "js2"], provisioned_js=["js2", "js3"], ss=1)
    stages, data = _rollup(monkeypatch, "secondary_school")
    # school-recorded stage is counted for the unclaimed provisioned JS accounts
    assert stages == {"js2": 2, "js1": 1, "js3": 1, "senior_secondary": 1}
    # shape unchanged: counts only, no per-student field
    assert set(data["stageCounts"][0]) == {"stage", "total", "selfSignedUp", "provisionedByYou"}
    assert "js2" in {s["stage"] for s in data["stageCounts"]}
    row = next(s for s in data["stageCounts"] if s["stage"] == "js2")
    assert (row["selfSignedUp"], row["provisionedByYou"]) == (1, 1)


def test_school_recorded_stage_never_overrides_a_stage_the_student_recorded(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", provisioned_js=["js1"])
    db.tables["student_starting_points"] = [{"user_id": "prov-secondary_school-0", "user_type": "senior_secondary"}]
    stages, _ = _rollup(monkeypatch, "secondary_school")
    assert stages == {"senior_secondary": 1}


@pytest.mark.parametrize("role", ["owner", "institution_admin", "admin", "educator", "provisioning_manager"])
def test_every_write_role_seat_in_a_secondary_school_sees_js(patch, monkeypatch, role):
    db = patch(_world_with(role))
    _plant(db, "secondary_school", self_js=["js3"])
    stages, _ = _rollup(monkeypatch, "secondary_school")
    assert stages == {"js3": 1}


@pytest.mark.parametrize("role", ["data_viewer", "counsellor", "course_advisor", "hod", "dean", "admissions_officer", "", None])
def test_read_only_or_unknown_seat_in_a_secondary_school_sees_no_js(patch, monkeypatch, role):
    db = patch(_world_with(role))
    _plant(db, "secondary_school", self_js=["js1"], provisioned_js=["js2"], ss=1)
    # account_type must not stand in for a missing seat role
    user = {"id": "admin-secondary_school", "account_type": "data_viewer"}
    monkeypatch.setattr(inst, "_resolve_org", lambda _u: jsw.ORGS["secondary_school"])
    data = asyncio.run(inst.get_student_intelligence("me", days=30, current_user=user)).data
    stages = {s["stage"]: s["total"] for s in data["stageCounts"]}
    assert not any(k.startswith("js") for k in stages)
    # the account is still part of the affiliated total: only the JS bucket is hidden
    assert data["totalAffiliated"] == 3
    # and no JS account is relabelled as "not recorded"
    assert stages == {"senior_secondary": 1}


@pytest.mark.parametrize("org", NON_SECONDARY)
def test_non_secondary_institutions_get_no_js_bucket_even_with_js_records(patch, monkeypatch, org):
    db = patch(_world_with("owner"))
    _plant(db, org, self_js=["js1", "js3"], provisioned_js=["js2"], ss=2)
    stages, data = _rollup(monkeypatch, org)
    assert not any(k.startswith("js") for k in stages)
    assert "js" not in str(data["stageCounts"]).lower().replace("jamb", "")


@pytest.mark.parametrize("bad_type", [None, "", "  ", "Secondary School", "secondary"])
def test_unknown_or_unconfirmed_org_type_gets_no_js_bucket(patch, monkeypatch, bad_type):
    db = patch(_world_with("owner"))
    for school in db.tables["schools"]:
        if school["id"] == jsw.ORGS["secondary_school"]:
            school["institution_type"] = bad_type
    _plant(db, "secondary_school", self_js=["js1"], provisioned_js=["js2"])
    monkeypatch.setattr(inst, "_resolve_org", lambda _u: jsw.ORGS["secondary_school"])
    data = asyncio.run(inst.get_student_intelligence("me", days=30, current_user=jsw._admin("secondary_school"))).data
    stages = {s["stage"] for s in data["stageCounts"]}
    # " Secondary School " style values are normalised by the shared helper, so
    # only the values it accepts may see JS; everything else must not.
    if prov._normalise_org_type(bad_type) == "secondary_school":
        assert "js1" in stages
    else:
        assert not any(k.startswith("js") for k in stages)


def test_a_failed_role_lookup_fails_closed(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", self_js=["js1"], ss=1)
    monkeypatch.setattr(prov, "_member_role", lambda *_a, **_k: None)
    stages, _ = _rollup(monkeypatch, "secondary_school")
    assert not any(k.startswith("js") for k in stages)


def test_no_students_means_no_stage_counts_and_no_invented_js_zero(patch, monkeypatch):
    patch(_world_with("owner"))
    stages, data = _rollup(monkeypatch, "secondary_school")
    assert stages == {}
    assert data["totalAffiliated"] == 0


def test_fallback_ignores_an_account_provisioned_by_another_school(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", provisioned_js=["js1", "js2"])
    for u in db.tables["users"]:
        if u["id"] == "prov-secondary_school-1":
            u["provisioning_school_id"] = "school-OTHER"
    stages, _ = _rollup(monkeypatch, "secondary_school")
    assert stages == {"js1": 1, "not_recorded": 1}


def test_fallback_ignores_an_account_with_no_provisioning_school(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", provisioned_js=["js3"])
    db.tables["users"][0]["provisioning_school_id"] = None
    stages, _ = _rollup(monkeypatch, "secondary_school")
    assert stages == {}  # nothing recorded anywhere: no bucket is invented


def test_failed_starting_point_read_gives_no_stage_buckets_and_no_fallback(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", self_js=["js1"], provisioned_js=["js2"], ss=1)
    real = db.table

    def table(name):
        if name == "student_starting_points":
            raise RuntimeError("down")
        return real(name)

    monkeypatch.setattr(db, "table", table)
    stages, data = _rollup(monkeypatch, "secondary_school")
    assert stages == {}
    assert data["totalAffiliated"] == 3


def test_deleted_js_accounts_are_not_counted(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", self_js=["js1", "js1"], provisioned_js=["js2"], ss=1)
    for u in db.tables["users"]:
        if u["id"] in ("self-secondary_school-1", "prov-secondary_school-0"):
            u["is_deleted"] = True
    stages, _ = _rollup(monkeypatch, "secondary_school")
    assert stages == {"js1": 1, "senior_secondary": 1}


def test_a_deleted_non_js_account_stays_counted(patch, monkeypatch):
    db = patch(_world_with("owner"))
    _plant(db, "secondary_school", self_js=["js1"], ss=2)
    for u in db.tables["users"]:
        if u["id"] == "ss-secondary_school-0":
            u["is_deleted"] = True
    db.tables["student_starting_points"].append({"user_id": "ss-secondary_school-1", "user_type": "senior_secondary"})
    db.tables["student_starting_points"].append({"user_id": "ss-secondary_school-0", "user_type": "senior_secondary"})
    stages, _ = _rollup(monkeypatch, "secondary_school")
    # the deleted SS account keeps its (non-JS) count; only deleted JS is dropped
    assert stages == {"js1": 1, "senior_secondary": 2}


def test_a_stage_the_school_recorded_is_not_called_not_recorded(patch, monkeypatch):
    """SS1 to SS3 and JAMB accounts the school created are counted in the words
    students use for themselves, for the school that created them only."""
    db = patch(_world_with("data_viewer"))
    _plant(db, "secondary_school", ss=6)
    rows = [u for u in db.tables["users"] if u["id"].startswith("ss-")]
    for row, stage in zip(rows, ("ss1", "ss2", "ss3", "jamb", None, "ss1")):
        row["settings"] = {"provisionedUserType": stage} if stage else {}
        row["student_class"] = stage.upper() if stage else "SS 3 Gold"
    rows[5]["provisioning_school_id"] = "school-OTHER"
    stages, data = _rollup(monkeypatch, "secondary_school")
    assert stages == {"senior_secondary": 2, "ss3_secondary": 2, "jamb": 1, "not_recorded": 1}
    assert sum(stages.values()) == data["totalAffiliated"]


def test_the_stage_a_student_recorded_wins_over_the_schools(patch, monkeypatch):
    db = patch(_world_with("data_viewer"))
    _plant(db, "secondary_school", ss=2)
    for row in db.tables["users"]:
        if row["id"].startswith("ss-"):
            row["settings"] = {"provisionedUserType": "ss1"}
    db.tables["student_starting_points"] = [{"user_id": "ss-secondary_school-0", "user_type": "jamb"}]
    stages, _ = _rollup(monkeypatch, "secondary_school")
    assert stages == {"jamb": 1, "senior_secondary": 1}
