"""JS1-JS3 are a secondary-school-only starting point.

The restriction must hold at the API and import boundary, not only in the UI:
tutorial centres, JAMB cafes and universities can neither create, import, nor
list JS-stage students, and a rejected batch must create nothing.
"""
import asyncio
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

JS = ("js1", "js2", "js3")
ORGS = {
    "secondary_school": "school-sec",
    "tutorial_centre": "school-tut",
    "jamb_cafe": "school-cafe",
    "university": "school-uni",
}


class _Query:
    def __init__(self, db, table):
        self.db, self.table_name = db, table
        self.filters = []
        self.action = "select"
        self.payload = None

    def select(self, *_a, **_k):
        return self

    def eq(self, key, value):
        self.filters.append((key, "eq", value))
        return self

    def in_(self, key, values):
        self.filters.append((key, "in", list(values)))
        return self

    def __getattr__(self, name):  # is_, not_, order, limit, neq ... are no-ops here
        if name == "not_":
            return self
        return lambda *a, **k: self

    def insert(self, payload):
        self.action, self.payload = "insert", payload
        return self

    def update(self, payload):
        self.action, self.payload = "update", payload
        return self

    def delete(self):
        self.action = "delete"
        return self

    def _matches(self, row):
        for key, op, value in self.filters:
            if op == "eq" and row.get(key) != value:
                return False
            if op == "in" and row.get(key) not in value:
                return False
        return True

    def execute(self):
        rows = self.db.tables.setdefault(self.table_name, [])
        if self.action == "insert":
            items = self.payload if isinstance(self.payload, list) else [self.payload]
            rows.extend(dict(item) for item in items)
            return SimpleNamespace(data=[dict(item) for item in items])
        matched = [row for row in rows if self._matches(row)]
        if self.action == "update":
            for row in matched:
                row.update(self.payload)
        if self.action == "delete":
            self.db.tables[self.table_name] = [r for r in rows if r not in matched]
        return SimpleNamespace(data=[dict(row) for row in matched])


class _DB:
    def __init__(self, tables):
        self.tables = tables

    def table(self, name):
        return _Query(self, name)


def _world(role="owner"):
    tables = {
        "institution_members": [
            {"user_id": f"admin-{org}", "school_id": sid, "seat_status": "active", "role": role}
            for org, sid in ORGS.items()
        ],
        "schools": [
            {"id": sid, "institution_type": org, "name": f"{org} school"} for org, sid in ORGS.items()
        ],
        "student_provision_drafts": [],
        "users": [],
        "student_affiliations": [],
        "claim_codes": [],
        "student_consents": [],
    }
    return _DB(tables)


@pytest.fixture
def routes(monkeypatch):
    import routes.provisioning_routes as module

    db = _world()
    monkeypatch.setattr(module, "_svc", lambda: db)
    monkeypatch.setattr(module, "_users", lambda: db.table("users"))
    module._test_db = db
    return module


def _admin(org):
    return {"id": f"admin-{org}", "account_type": "institution_admin"}


def _run(coro):
    return asyncio.run(coro)


def _seed_draft(db, org, name="Ada", student_class=None, draft_id="d1"):
    db.tables["student_provision_drafts"].append({
        "id": draft_id, "school_id": ORGS[org], "full_name": name,
        "student_class": student_class, "stream": None, "status": "draft",
        "guardian_consent": False, "guardian_name": None, "needs_review": False,
    })


# ── validation matrix: org type x stage ─────────────────────────────────────

@pytest.mark.parametrize("stage", JS)
def test_secondary_school_may_use_each_js_stage(routes, stage):
    assert routes._validate_provisioning_type(stage, "secondary_school") == stage


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
@pytest.mark.parametrize("stage", JS)
def test_no_other_organisation_type_may_use_a_js_stage(routes, org, stage):
    with pytest.raises(HTTPException) as error:
        routes._validate_provisioning_type(stage, org)
    assert error.value.status_code == 403
    assert "secondary school" in error.value.detail


@pytest.mark.parametrize("org", list(ORGS))
@pytest.mark.parametrize("stage", JS)
def test_js_is_never_a_guidance_learner_stage(routes, org, stage):
    # Guidance (SS/O-level/UTME) stays closed to JS students for every org type
    # until a separate, approved JS guidance contract exists.
    assert not routes._guidance_context_is_allowed(org, stage, "JS1", "science")
    assert not routes._guidance_context_is_allowed(org, stage, None, None)


# ── bulk / import staging (POST /drafts) ────────────────────────────────────

def test_secondary_owner_can_stage_js_rows(routes):
    payload = routes.DraftImportRequest(manual_rows=[
        routes.DraftInput(full_name="Ada", student_class="JS1", student_type="js1"),
        routes.DraftInput(full_name="Bola", student_type="js3"),
    ])
    out = _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert len(out.data) == 2
    assert len(routes._test_db.tables["student_provision_drafts"]) == 2


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe"])
@pytest.mark.parametrize("row", [
    {"full_name": "Ada", "student_type": "js1"},
    {"full_name": "Ada", "student_class": "JS2", "student_type": "ss3"},
    {"full_name": "Ada", "student_class": "JSS3"},
])
def test_provider_import_rejects_js_rows_and_stages_nothing(routes, org, row):
    payload = routes.DraftImportRequest(manual_rows=[
        routes.DraftInput(full_name="Valid", student_type="jamb"),
        routes.DraftInput(**row),
    ])
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin(org)))
    assert error.value.status_code == 403
    assert routes._test_db.tables["student_provision_drafts"] == []


@pytest.mark.parametrize("stage", JS)
def test_university_cannot_reach_the_import_with_a_js_stage(routes, stage):
    payload = routes.DraftImportRequest(
        student_type=stage, manual_rows=[routes.DraftInput(full_name="Ada", student_type=stage)]
    )
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin("university")))
    assert error.value.status_code == 403
    assert routes._test_db.tables["student_provision_drafts"] == []


def test_batch_level_js_stage_is_rejected_for_a_provider(routes):
    payload = routes.DraftImportRequest(student_type="js2", manual_rows=[])
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin("tutorial_centre")))
    assert error.value.status_code == 403


@pytest.mark.parametrize("row", [
    {"student_type": "js1", "student_class": "JS2"},
    {"student_type": "ss1", "student_class": "JS1"},
    {"student_type": "js3", "student_class": "SS3"},
])
def test_secondary_school_rejects_a_class_that_contradicts_the_stage(routes, row):
    payload = routes.DraftImportRequest(manual_rows=[routes.DraftInput(full_name="Ada", **row)])
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert error.value.status_code == 400
    assert routes._test_db.tables["student_provision_drafts"] == []


def test_read_only_role_cannot_stage_js_rows(monkeypatch):
    import routes.provisioning_routes as module

    db = _world(role="data_viewer")
    monkeypatch.setattr(module, "_svc", lambda: db)
    payload = module.DraftImportRequest(manual_rows=[module.DraftInput(full_name="Ada", student_type="js1")])
    with pytest.raises(HTTPException) as error:
        _run(module.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert error.value.status_code == 403


def test_update_draft_rejects_js_for_a_provider(routes):
    _seed_draft(routes._test_db, "tutorial_centre")
    with pytest.raises(HTTPException) as error:
        _run(routes.update_draft(
            draft_id="d1",
            payload=routes.DraftInput(full_name="Ada", student_type="js1"),
            current_user=_admin("tutorial_centre"),
        ))
    assert error.value.status_code == 403


# ── account creation (POST /generate) ───────────────────────────────────────

def _generate(routes, org, items):
    return _run(routes.generate_accounts(
        payload=routes.GenerateRequest(items=[routes.GenerateItem(**i) for i in items]),
        current_user=_admin(org),
    ))


@pytest.mark.parametrize("stage", JS)
def test_secondary_owner_creates_js_students_with_the_stage_as_class(routes, stage):
    _seed_draft(routes._test_db, "secondary_school", student_class=None)
    out = _generate(routes, "secondary_school", [{"draft_id": "d1", "student_type": stage}])
    assert out.data[0]["student_type"] == stage
    assert out.data[0]["student_class"] == stage.upper()
    user = routes._test_db.tables["users"][0]
    assert user["student_class"] == stage.upper()
    assert user["settings"] == {"provisionedUserType": stage}


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe"])
def test_provider_cannot_generate_js_accounts_and_nothing_is_created(routes, org):
    db = routes._test_db
    _seed_draft(db, org, name="Ada", draft_id="d1")
    _seed_draft(db, org, name="Bola", draft_id="d2")
    with pytest.raises(HTTPException) as error:
        # d1 is valid and listed first: a partial batch must not be created.
        _generate(routes, org, [
            {"draft_id": "d1", "student_type": "jamb"},
            {"draft_id": "d2", "student_type": "js1"},
        ])
    assert error.value.status_code == 403
    assert db.tables["users"] == []
    assert db.tables["claim_codes"] == []
    assert db.tables["student_affiliations"] == []


def test_provider_keeps_olevel_and_utme_creation(routes):
    db = routes._test_db
    _seed_draft(db, "tutorial_centre", name="Ada", draft_id="d1")
    _seed_draft(db, "tutorial_centre", name="Bola", draft_id="d2")
    out = _generate(routes, "tutorial_centre", [
        {"draft_id": "d1", "student_type": "ss3"},
        {"draft_id": "d2", "student_type": "jamb"},
    ])
    assert [g["student_type"] for g in out.data] == ["ss3", "jamb"]
    assert all(g["student_class"] is None for g in out.data)


def test_generate_rejects_a_draft_class_that_names_another_stage(routes):
    _seed_draft(routes._test_db, "secondary_school", student_class="JS1")
    with pytest.raises(HTTPException) as error:
        _generate(routes, "secondary_school", [{"draft_id": "d1", "student_type": "ss2"}])
    assert error.value.status_code == 400
    assert routes._test_db.tables["users"] == []


# ── roster (GET /roster) ────────────────────────────────────────────────────

def _plant_js_student(db, org):
    sid = ORGS[org]
    db.tables["users"].append({
        "id": f"u-js-{org}", "username": "Planted", "student_class": "JS1", "stream": None,
        "provenance": "provisioned", "claim_state": "unclaimed", "chosen_direction": None,
        "settings": {"provisionedUserType": "js1"},
    })
    db.tables["users"].append({
        "id": f"u-ss-{org}", "username": "Regular", "student_class": "SS2", "stream": "science",
        "provenance": "provisioned", "claim_state": "unclaimed", "chosen_direction": None,
        "settings": {"provisionedUserType": "ss2"},
    })
    db.tables["student_affiliations"] += [
        {"student_id": f"u-js-{org}", "school_id": sid, "source": "provisioned"},
        {"student_id": f"u-ss-{org}", "school_id": sid, "source": "provisioned"},
    ]


def _roster(routes, org):
    return _run(routes.get_roster(current_user=_admin(org))).data


def test_secondary_owner_roster_includes_js_students(routes):
    _plant_js_student(routes._test_db, "secondary_school")
    data = _roster(routes, "secondary_school")
    assert {s["student_class"] for s in data["students"]} == {"JS1", "SS2"}


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
def test_other_organisations_never_receive_a_js_roster_row(routes, org):
    _plant_js_student(routes._test_db, org)
    data = _roster(routes, org)
    assert [s["student_class"] for s in data["students"]] == ["SS2"]
    assert data["total_affiliated"] == 2
    assert data["aggregate_only"] == 1


def test_roster_fails_closed_when_the_organisation_type_cannot_be_read(routes, monkeypatch):
    _plant_js_student(routes._test_db, "secondary_school")
    monkeypatch.setattr(routes, "_school_org_type", lambda _id: None)
    data = _roster(routes, "secondary_school")
    assert [s["student_class"] for s in data["students"]] == ["SS2"]


def test_update_draft_rejects_a_class_that_contradicts_the_stage(routes):
    _seed_draft(routes._test_db, "secondary_school")
    with pytest.raises(HTTPException) as error:
        _run(routes.update_draft(
            draft_id="d1",
            payload=routes.DraftInput(full_name="Ada", student_type="js1", student_class="JS2"),
            current_user=_admin("secondary_school"),
        ))
    assert error.value.status_code == 400


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe"])
def test_update_draft_rejects_a_js_class_label_for_a_provider(routes, org):
    _seed_draft(routes._test_db, org)
    with pytest.raises(HTTPException) as error:
        _run(routes.update_draft(
            draft_id="d1",
            payload=routes.DraftInput(full_name="Ada", student_type="ss3", student_class="JS1"),
            current_user=_admin(org),
        ))
    assert error.value.status_code == 403


def test_roster_fails_closed_when_the_organisation_lookup_raises(routes, monkeypatch):
    _plant_js_student(routes._test_db, "secondary_school")
    real = routes._test_db

    class _Broken:
        def table(self, name):
            if name == "schools":
                raise RuntimeError("schools unavailable")
            return real.table(name)

    monkeypatch.setattr(routes, "_svc", lambda: _Broken())
    data = _roster(routes, "secondary_school")
    assert [s["student_class"] for s in data["students"]] == ["SS2"]


# ═══════════════════════════════════════════════════════════════════════════
# Review follow-up: label normalisation, org-type resolution, write roles,
# image import, streams, and HTTP-level (TestClient) enforcement.
#
# Role scope: JS1-JS3 is seen and
# manageable by every PROVISIONING_WRITE_ROLES seat (owner, institution_admin,
# admin, educator, provisioning_manager) in an explicit secondary_school, not
# by the literal `owner` role only. Read-only seats in a secondary school get
# the SS rows on GET /roster and GET /drafts, never a JS row.
# ═══════════════════════════════════════════════════════════════════════════

JS_LABELS_TO_STAGE = [
    ("JS1", "js1"), ("js 2", "js2"), ("JSS-1", "js1"), ("JSS1A", "js1"), ("JS1A", "js1"),
    ("JS 1A", "js1"), ("JSS 1 Gold", "js1"), ("JS_1", "js1"), ("J.S.1", "js1"),
    ("J.S.S. 3", "js3"), ("Junior Secondary 1", "js1"), ("junior secondary school 2B", "js2"),
    ("Basic 7", "js1"), ("Basic 8A", "js2"), ("basic-9", "js3"),
    ("ＪＳＳ１", "js1"),  # fullwidth letters and digit
    ("JS٢", "js2"),  # Arabic-Indic digit
    ("  jss\t3  ", "js3"),
    ("JSS 1 2024", "js1"), ("JSS1/2024", "js1"), ("JS1 2025/2026", "js1"), ("JSS3A2", "js3"),
    ("Basic 8 2024", "js2"),
]
JS_FAMILY_ONLY = ["Basic 7-9", "JS 1-3", "JSS1-3", "Basic 7 to 9"]
NOT_JS = ["SS1", "SS 2A", "Primary 6", "Basic 5", "Gold", "JS4", "JSS0", "", None, "JS10", "Jamb",
          "JS 12", "JS 4", "JSS 4", "JSS 1 24", "JS 1 202", "Year 7", "Grade 7", "JHS 1"]


@pytest.mark.parametrize("label,stage", JS_LABELS_TO_STAGE)
def test_class_label_normaliser_recognises_js_variants(routes, label, stage):
    assert routes._js_stage_from_class(label) == stage


@pytest.mark.parametrize("label", JS_FAMILY_ONLY)
def test_range_labels_are_js_family_only(routes, label):
    assert routes._js_stage_from_class(label) == "js"


@pytest.mark.parametrize("label", NOT_JS)
def test_non_js_labels_are_not_js(routes, label):
    assert routes._js_stage_from_class(label) is None


@pytest.mark.parametrize("label,stage", [("SS3", "ss3"), ("sss 2a", "ss2"), ("Senior Secondary 1", "ss1"), ("SS 1 Science", "ss1")])
def test_ss_labels_normalise(routes, label, stage):
    assert routes._class_stage_label(label) == stage


@pytest.mark.parametrize("label,stage", JS_LABELS_TO_STAGE)
def test_agreement_accepts_any_variant_of_the_same_stage_number(routes, label, stage):
    routes._check_stage_class_agreement("secondary_school", stage, label)  # no false 400


@pytest.mark.parametrize("stage,label", [
    ("js1", "JSS2A"), ("js1", "SS1"), ("ss1", "JSS1A"), ("ss2", "JS 2"), ("js1", "JSS 2 2024"),
    ("js2", "Basic 7"), ("ss3", "Basic 7-9"), ("js3", "SS 1-3"),
])
def test_agreement_rejects_stage_class_mismatch_on_either_side(routes, stage, label):
    with pytest.raises(HTTPException) as error:
        routes._check_stage_class_agreement("secondary_school", stage, label)
    assert error.value.status_code == 400


@pytest.mark.parametrize("stage,label", [
    ("ss1", "SS2"), ("ss3", "SS 2"), ("ss2", "SS1A"), ("ss1", "Senior Secondary 3"), ("ss3", "SS 1-3"),
])
def test_ss_stage_with_a_disagreeing_ss_label_is_still_accepted(routes, stage, label):
    # Unchanged from main: SS labels are not validated against the SS stage
    # (this PR is validation-only for JS).
    routes._check_stage_class_agreement("secondary_school", stage, label)


@pytest.mark.parametrize("stage,label", [("js2", "Basic 7-9"), ("ss2", "SS 2A"), ("js1", "Gold"), ("ss1", "Science Gold"), ("ss1", None)])
def test_agreement_allows_consistent_or_unlabelled_classes(routes, stage, label):
    routes._check_stage_class_agreement("secondary_school", stage, label)


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university", "mystery_type", None])
@pytest.mark.parametrize("label,_stage", JS_LABELS_TO_STAGE[:8])
def test_every_js_label_variant_is_refused_outside_secondary_school(routes, org, label, _stage):
    with pytest.raises(HTTPException) as error:
        routes._check_stage_class_agreement(org, "ss3", label)
    assert error.value.status_code == 403


# ── one org-type resolver ───────────────────────────────────────────────────

def _set_org_type(db, org, value):
    for row in db.tables["schools"]:
        if row["id"] == ORGS[org]:
            row["institution_type"] = value


@pytest.mark.parametrize("value", [None, "", "   "])
def test_null_or_blank_org_type_is_never_a_js_org_but_keeps_non_js_provisioning(routes, value):
    _set_org_type(routes._test_db, "secondary_school", value)
    # Non-JS behaviour kept for legacy rows: still treated as a secondary
    # school, so SS students can be staged/created and the class is stored.
    school_id, org_type, confirmed = routes._provisioning_ctx(_admin("secondary_school"), None, routes.PROVISIONING_WRITE_ROLES)
    assert not confirmed
    assert (school_id, org_type) == (ORGS["secondary_school"], "secondary_school")
    assert routes._validate_provisioning_type("ss2", org_type) == "ss2"
    assert routes._stored_student_class(org_type, "ss2", "SS2") == "SS2"
    # JS is refused (fail closed) -- identical to what the roster does.
    assert not routes._org_allows_js_stages(org_type, confirmed)
    with pytest.raises(HTTPException) as error:
        routes._validate_provisioning_type("js1", org_type, confirmed)
    assert error.value.status_code == 403
    assert routes._school_org_type(school_id) is None
    assert not routes._org_allows_js_stages(routes._school_org_type(school_id), False)


@pytest.mark.parametrize("value", [None, "", "  "])
def test_null_org_type_cannot_create_js_students_via_the_api(routes, value):
    _set_org_type(routes._test_db, "secondary_school", value)
    _seed_draft(routes._test_db, "secondary_school")
    with pytest.raises(HTTPException) as error:
        _generate(routes, "secondary_school", [{"draft_id": "d1", "student_type": "js1"}])
    assert error.value.status_code == 403
    assert routes._test_db.tables["users"] == []
    # ... but an SS student at the same legacy school is still created.
    out = _generate(routes, "secondary_school", [{"draft_id": "d1", "student_type": "ss1"}])
    assert out.data[0]["student_type"] == "ss1"


@pytest.mark.parametrize("value", ["Secondary_School", "  SECONDARY_SCHOOL ", "secondary_school\n"])
def test_odd_case_secondary_org_type_is_an_explicit_secondary_school(routes, value):
    _set_org_type(routes._test_db, "secondary_school", value)
    _seed_draft(routes._test_db, "secondary_school")
    out = _generate(routes, "secondary_school", [{"draft_id": "d1", "student_type": "js2"}])
    assert out.data[0]["student_class"] == "JS2"
    # and the roster (the other reader of the org type) shows that student
    assert [s["student_class"] for s in _roster(routes, "secondary_school")["students"]] == ["JS2"]


@pytest.mark.parametrize("value", ["Tutorial_Centre", " JAMB_CAFE ", "University "])
def test_odd_case_other_org_types_are_still_refused_js(routes, value):
    org = {"Tutorial_Centre": "tutorial_centre", " JAMB_CAFE ": "jamb_cafe", "University ": "university"}[value]
    _set_org_type(routes._test_db, org, value)
    with pytest.raises(HTTPException) as error:
        routes._provisioning_context(_admin(org), None, routes.PROVISIONING_WRITE_ROLES)
        routes._validate_provisioning_type("js1", routes._school_org_type(ORGS[org]))
    assert error.value.status_code == 403


def test_roster_resolver_and_context_agree_for_every_org_value(routes):
    for value in [None, "", " ", "Secondary_School", "secondary_school", "tutorial_centre", "weird"]:
        _set_org_type(routes._test_db, "secondary_school", value)
        ctx = routes._provisioning_ctx(_admin("secondary_school"), None)
        roster_org = routes._school_org_type(ORGS["secondary_school"])
        assert routes._org_allows_js_stages(ctx.org_type, ctx.org_type_confirmed) == routes._org_allows_js_stages(
            roster_org, roster_org is not None
        ), value


# ── roster: no label variant leaks to a non-secondary org ──────────────────

@pytest.mark.parametrize("label,_s", JS_LABELS_TO_STAGE + [("Basic 7-9", "js")])
@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
def test_roster_hides_js_students_under_any_label_variant(routes, org, label, _s):
    db = routes._test_db
    db.tables["users"].append({
        "id": "u1", "username": "Planted", "student_class": label, "stream": None,
        "provenance": "provisioned", "claim_state": "unclaimed", "chosen_direction": None,
        "settings": {},
    })
    db.tables["student_affiliations"].append({"student_id": "u1", "school_id": ORGS[org], "source": "provisioned"})
    data = _roster(routes, org)
    assert data["students"] == []
    assert data["aggregate_only"] == 1


@pytest.mark.parametrize("stored", ["JS1", "Junior Secondary 2", "jss3a"])
def test_roster_hides_js_students_identified_only_by_stored_stage_variant(routes, stored):
    db = routes._test_db
    db.tables["users"].append({
        "id": "u1", "username": "Planted", "student_class": None, "stream": None,
        "provenance": "provisioned", "claim_state": "unclaimed", "chosen_direction": None,
        "settings": {"provisionedUserType": stored},
    })
    db.tables["student_affiliations"].append({"student_id": "u1", "school_id": ORGS["tutorial_centre"], "source": "provisioned"})
    assert _roster(routes, "tutorial_centre")["students"] == []


def test_roster_hides_js_students_of_a_null_org_type_school(routes):
    _set_org_type(routes._test_db, "secondary_school", None)
    _plant_js_student(routes._test_db, "secondary_school")
    # fail closed for JS; the SS2 student at the same school stays visible
    assert [s["student_class"] for s in _roster(routes, "secondary_school")["students"]] == ["SS2"]


# ── streams ─────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("stage", JS)
def test_generate_drops_item_and_draft_streams_for_js_students(routes, stage):
    _seed_draft(routes._test_db, "secondary_school")
    routes._test_db.tables["student_provision_drafts"][0]["stream"] = "science"
    out = _generate(routes, "secondary_school", [{"draft_id": "d1", "student_type": stage, "stream": "art"}])
    assert out.data[0]["stream"] is None
    assert routes._test_db.tables["users"][0]["stream"] is None


def test_generate_keeps_the_stream_for_ss_students(routes):
    _seed_draft(routes._test_db, "secondary_school")
    out = _generate(routes, "secondary_school", [{"draft_id": "d1", "student_type": "ss2", "stream": "science"}])
    assert out.data[0]["stream"] == "science"


def test_staging_drops_streams_for_js_rows_but_not_ss_rows(routes):
    payload = routes.DraftImportRequest(stream="science", manual_rows=[
        routes.DraftInput(full_name="Ada", student_type="js1", stream="art"),
        routes.DraftInput(full_name="Bola", student_class="JSS2A"),
        routes.DraftInput(full_name="Chi", student_type="ss1", stream="science"),
    ])
    out = _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert [d["stream"] for d in out.data] == [None, None, "science"]


def test_batch_level_js_stage_drops_the_batch_stream(routes):
    payload = routes.DraftImportRequest(
        student_type="js1", stream="science", manual_rows=[routes.DraftInput(full_name="Ada")]
    )
    out = _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert out.data[0]["stream"] is None


# ── image-extraction path ───────────────────────────────────────────────────

def _fake_extract(*labels):
    from services.roster_extract import ExtractedRow

    async def _extract(_images):
        return [ExtractedRow(full_name=f"Name {i}", student_class=label) for i, label in enumerate(labels)]

    return _extract


_IMG = [{"media_type": "image/png", "data": "AAAA"}]


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
@pytest.mark.parametrize("label", ["JS1", "JSS 2A", "Junior Secondary 3", "Basic 8"])
def test_image_rows_with_a_js_class_reject_the_whole_import_for_non_secondary(routes, monkeypatch, org, label):
    monkeypatch.setattr(routes, "extract_rows", _fake_extract("SS3", label))
    payload = routes.DraftImportRequest(images=[routes.ImageInput(**_IMG[0])])
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin(org)))
    assert error.value.status_code == 403
    assert routes._test_db.tables["student_provision_drafts"] == []


def test_image_rows_are_staged_for_secondary_school_with_streams_dropped_for_js(routes, monkeypatch):
    monkeypatch.setattr(routes, "extract_rows", _fake_extract("JSS1A", "SS2", None))
    payload = routes.DraftImportRequest(images=[routes.ImageInput(**_IMG[0])], stream="science")
    out = _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert [(d["student_class"], d["stream"]) for d in out.data] == [
        ("JSS1A", None), ("SS2", "science"), (None, "science"),
    ]


def test_image_rows_contradicting_the_batch_stage_are_rejected_for_secondary(routes, monkeypatch):
    monkeypatch.setattr(routes, "extract_rows", _fake_extract("JSS1A", "SS3"))
    payload = routes.DraftImportRequest(images=[routes.ImageInput(**_IMG[0])], student_type="js1")
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert error.value.status_code == 400
    assert "Row 2" in error.value.detail  # names the offending row
    assert routes._test_db.tables["student_provision_drafts"] == []


def test_image_mixed_ss_classes_under_an_ss_batch_stage_are_not_rejected(routes, monkeypatch):
    monkeypatch.setattr(routes, "extract_rows", _fake_extract("SS1", "SS2", "SS3"))
    payload = routes.DraftImportRequest(images=[routes.ImageInput(**_IMG[0])], student_type="ss1")
    out = _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert [d["student_class"] for d in out.data] == ["SS1", "SS2", "SS3"]


def test_image_js_label_vs_ss_batch_stage_is_rejected_naming_the_row(routes, monkeypatch):
    monkeypatch.setattr(routes, "extract_rows", _fake_extract("SS1", "SS1", "JSS2"))
    payload = routes.DraftImportRequest(images=[routes.ImageInput(**_IMG[0])], student_type="ss1")
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin("secondary_school")))
    assert error.value.status_code == 400 and "Row 3" in error.value.detail


def test_image_js_label_for_a_provider_names_the_row(routes, monkeypatch):
    monkeypatch.setattr(routes, "extract_rows", _fake_extract("SS3", "JSS1A"))
    payload = routes.DraftImportRequest(images=[routes.ImageInput(**_IMG[0])])
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(payload=payload, current_user=_admin("tutorial_centre")))
    assert error.value.status_code == 403 and "Row 2" in error.value.detail


def test_image_rows_in_a_provider_without_js_labels_still_stage(routes, monkeypatch):
    monkeypatch.setattr(routes, "extract_rows", _fake_extract("SS3", None))
    payload = routes.DraftImportRequest(images=[routes.ImageInput(**_IMG[0])])
    out = _run(routes.create_drafts(payload=payload, current_user=_admin("jamb_cafe")))
    assert len(out.data) == 2


# ── mid-batch behaviour ─────────────────────────────────────────────────────

@pytest.mark.parametrize("bad_position", [0, 1, 2])
def test_one_bad_manual_row_anywhere_rejects_the_whole_staging_batch(routes, bad_position):
    rows = [routes.DraftInput(full_name=f"S{i}", student_type="ss1") for i in range(3)]
    rows[bad_position] = routes.DraftInput(full_name="Bad", student_type="js1", student_class="SS3")
    with pytest.raises(HTTPException) as error:
        _run(routes.create_drafts(
            payload=routes.DraftImportRequest(manual_rows=rows), current_user=_admin("secondary_school")))
    assert error.value.status_code == 400
    assert routes._test_db.tables["student_provision_drafts"] == []


def test_generate_with_a_bad_last_item_creates_no_earlier_account(routes):
    db = routes._test_db
    for i, cls in enumerate([None, None, "SS3"], start=1):
        _seed_draft(db, "secondary_school", name=f"S{i}", student_class=cls, draft_id=f"d{i}")
    with pytest.raises(HTTPException) as error:
        _generate(routes, "secondary_school", [
            {"draft_id": "d1", "student_type": "js1"},
            {"draft_id": "d2", "student_type": "ss1"},
            {"draft_id": "d3", "student_type": "js2"},  # draft class SS3 contradicts js2
        ])
    assert error.value.status_code == 400
    assert db.tables["users"] == [] and db.tables["claim_codes"] == []
    assert {d["status"] for d in db.tables["student_provision_drafts"]} == {"draft"}


# ── HTTP level: auth dependency + body validation through the real router ──

PROVISIONING_WRITE = ["owner", "institution_admin", "admin", "educator", "provisioning_manager"]
READ_ONLY = ["data_viewer", "counsellor", "course_advisor", "admissions_officer", "hod", "dean"]


@pytest.fixture
def http(monkeypatch):
    """The real router behind the app's ``Auth.require_admin`` dependency
    (overridden to read the caller from a header, so the account-type/MFA lookup
    is bypassed; the seat/role/org-type checks under test still run for real)."""
    import routes.provisioning_routes as module
    from auth import Auth

    app = FastAPI()
    app.include_router(module.router)

    def _caller():
        from fastapi import Request

        async def dep(request: Request):
            return {"id": request.headers["x-test-user"], "account_type": "institution_admin"}

        return dep

    app.dependency_overrides[Auth.require_admin] = _caller()
    state = {"db": None}

    def build(role, org_value=None, use_value=False):
        db = _world(role=role)
        if use_value:
            _set_org_type(db, "secondary_school", org_value)
        state["db"] = db
        monkeypatch.setattr(module, "_svc", lambda: db)
        monkeypatch.setattr(module, "_users", lambda: db.table("users"))
        return TestClient(app), db

    return build


def _h(org):
    return {"x-test-user": f"admin-{org}"}


@pytest.mark.parametrize("role", PROVISIONING_WRITE)
def test_http_every_write_role_in_a_secondary_school_can_stage_and_create_js(http, role):
    client, db = http(role)
    r = client.post("/api/provisioning/drafts", headers=_h("secondary_school"), json={
        "manual_rows": [{"full_name": "Ada", "student_class": "JSS1A", "student_type": "js1"}]})
    assert r.status_code == 200, r.text
    draft_id = r.json()["data"][0]["id"]
    r = client.post("/api/provisioning/generate", headers=_h("secondary_school"), json={
        "items": [{"draft_id": draft_id, "student_type": "js1"}]})
    assert r.status_code == 200, r.text
    assert r.json()["data"][0]["student_class"] == "JS1"


@pytest.mark.parametrize("role", READ_ONLY)
def test_http_read_only_roles_cannot_stage_create_or_see_js_but_can_view_the_roster(http, role):
    client, db = http(role)
    _plant_js_student(db, "secondary_school")
    r = client.post("/api/provisioning/drafts", headers=_h("secondary_school"), json={
        "manual_rows": [{"full_name": "Ada", "student_type": "js1"}]})
    assert r.status_code == 403
    _seed_draft(db, "secondary_school")
    r = client.post("/api/provisioning/generate", headers=_h("secondary_school"), json={
        "items": [{"draft_id": "d1", "student_type": "js1"}]})
    assert r.status_code == 403
    assert len([u for u in db.tables["users"]]) == 2  # only the two planted rows
    r = client.get("/api/provisioning/roster", headers=_h("secondary_school"))
    assert r.status_code == 200
    data = r.json()["data"]
    assert [s["student_class"] for s in data["students"]] == ["SS2"]
    assert (data["total_affiliated"], data["aggregate_only"]) == (2, 1)
    _seed_draft(db, "secondary_school", student_class="JS1", draft_id="d-js")
    # The stage staff chose is stored too (#445); the class may then be empty.
    _seed_draft(db, "secondary_school", draft_id="d-js-stage")
    db.tables["student_provision_drafts"][-1]["student_type"] = "js2"
    r = client.get("/api/provisioning/drafts", headers=_h("secondary_school"))
    assert [d["id"] for d in r.json()["data"]] == ["d1"]


def _plant_merge_candidates(db, org, monkeypatch):
    """One SS pair, and a JS pair per place a JS stage can be recorded."""
    import routes.provisioning_routes as module

    monkeypatch.setattr(module, "reconcile_school_merge_candidates", lambda *_a, **_k: {})
    people = {
        "ss": ({"student_class": "SS2"}, {}, None),
        "js-class-in-snapshot": ({}, {"student_class": "JS1"}, None),
        "js-class-on-account": ({"student_class": "JSS 2"}, {}, None),
        "js-stage-in-settings": ({"settings": {"provisionedUserType": "js3"}}, {}, None),
        "js-own-starting-point": ({}, {}, "js1"),
    }
    db.tables["student_starting_points"], db.tables["student_merge_candidates"] = [], []
    for key, (account, snapshot, start) in people.items():
        # The stage is recorded on the self-signed-up account of the pair.
        db.tables["users"] += [{"id": f"p-{key}", "settings": None}, {"id": f"r-{key}", "settings": None, **account}]
        if start:
            db.tables["student_starting_points"].append({"user_id": f"r-{key}", "user_type": start})
        db.tables["student_merge_candidates"].append({
            "id": key, "school_id": ORGS[org], "status": "pending", "provisioned_student_id": f"p-{key}",
            "real_student_id": f"r-{key}", "provisioned_snapshot": {"id": f"p-{key}"}, "real_snapshot": snapshot,
        })
    return list(people)


def _candidate_ids(client, org):
    r = client.get("/api/provisioning/merge-candidates", headers=_h(org))
    assert r.status_code == 200, r.text
    return [c["id"] for c in r.json()["data"]]


@pytest.mark.parametrize("role", READ_ONLY)
def test_http_read_only_roles_get_no_js_merge_candidate(http, role, monkeypatch):
    client, db = http(role)
    _plant_merge_candidates(db, "secondary_school", monkeypatch)
    assert _candidate_ids(client, "secondary_school") == ["ss"]


@pytest.mark.parametrize("role", PROVISIONING_WRITE)
def test_http_write_roles_keep_js_merge_candidates(http, role, monkeypatch):
    client, db = http(role)
    everyone = _plant_merge_candidates(db, "secondary_school", monkeypatch)
    assert _candidate_ids(client, "secondary_school") == everyone


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
def test_http_other_org_types_get_no_js_merge_candidate(http, org, monkeypatch):
    client, db = http("owner")
    _plant_merge_candidates(db, org, monkeypatch)
    assert _candidate_ids(client, org) == ["ss"]


def test_http_a_school_without_a_recorded_type_gets_no_js_merge_candidate(http, monkeypatch):
    client, db = http("owner", org_value=None, use_value=True)
    _plant_merge_candidates(db, "secondary_school", monkeypatch)
    assert _candidate_ids(client, "secondary_school") == ["ss"]


@pytest.mark.parametrize("role", ["owner", "institution_admin", "admin", "educator", "provisioning_manager"])
def test_http_write_roles_see_js_rows_and_drafts(http, role):
    client, db = http(role)
    _plant_js_student(db, "secondary_school")
    _seed_draft(db, "secondary_school", student_class="JS1", draft_id="d-js")
    r = client.get("/api/provisioning/roster", headers=_h("secondary_school"))
    assert {s["student_class"] for s in r.json()["data"]["students"]} == {"JS1", "SS2"}
    r = client.get("/api/provisioning/drafts", headers=_h("secondary_school"))
    assert [d["id"] for d in r.json()["data"]] == ["d-js"]


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
@pytest.mark.parametrize("role", ["owner", "educator"])
def test_http_other_org_types_get_403_for_js_on_every_write_endpoint(http, org, role):
    client, db = http(role)
    h = _h(org)
    for body in (
        {"manual_rows": [{"full_name": "Ada", "student_type": "js1"}]},
        {"manual_rows": [{"full_name": "Ada", "student_class": "JS 1A", "student_type": "ss3"}]},
        {"student_type": "js3", "manual_rows": []},
    ):
        assert client.post("/api/provisioning/drafts", headers=h, json=body).status_code == 403, body
    _seed_draft(db, org)
    r = client.patch("/api/provisioning/drafts/d1", headers=h, json={"full_name": "Ada", "student_type": "js1"})
    assert r.status_code == 403
    r = client.post("/api/provisioning/generate", headers=h, json={"items": [{"draft_id": "d1", "student_type": "js1"}]})
    assert r.status_code == 403
    assert db.tables["users"] == []


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe"])
def test_http_provider_roster_never_shows_js_variants(http, org):
    client, db = http("owner")
    for i, label in enumerate(["JSS1A", "J.S.2", "Junior Secondary 3", "Basic 9"]):
        db.tables["users"].append({
            "id": f"u{i}", "username": "P", "student_class": label, "stream": None,
            "provenance": "provisioned", "claim_state": "unclaimed", "chosen_direction": None, "settings": {}})
        db.tables["student_affiliations"].append({"student_id": f"u{i}", "school_id": ORGS[org], "source": "provisioned"})
    r = client.get("/api/provisioning/roster", headers=_h(org))
    assert r.status_code == 200
    assert r.json()["data"]["students"] == []


def test_http_body_validation_rejects_malformed_payloads(http):
    client, _db = http("owner")
    h = _h("secondary_school")
    assert client.post("/api/provisioning/drafts", headers=h, json={"manual_rows": "nope"}).status_code == 422
    assert client.post("/api/provisioning/generate", headers=h, json={}).status_code == 422
    r = client.post("/api/provisioning/drafts", headers=h, json={"manual_rows": [{"full_name": "A", "student_type": "js9"}]})
    assert r.status_code == 400  # unknown stage


def test_http_null_org_type_secondary_cannot_create_js_but_can_create_ss(http):
    client, db = http("owner", None, use_value=True)
    h = _h("secondary_school")
    r = client.post("/api/provisioning/drafts", headers=h, json={
        "manual_rows": [{"full_name": "Ada", "student_type": "js1"}]})
    assert r.status_code == 403
    r = client.post("/api/provisioning/drafts", headers=h, json={
        "manual_rows": [{"full_name": "Ada", "student_class": "SS1", "student_type": "ss1"}]})
    assert r.status_code == 200


# ── explicit confirmed flag (no str subclass) ───────────────────────────────

@pytest.mark.parametrize("value", [None, "", "  "])
def test_context_exposes_an_explicit_unconfirmed_flag_and_a_plain_str_org_type(routes, value):
    _set_org_type(routes._test_db, "secondary_school", value)
    ctx = routes._provisioning_ctx(_admin("secondary_school"), None, routes.PROVISIONING_WRITE_ROLES)
    assert type(ctx.org_type) is str and ctx.org_type == "secondary_school"
    assert ctx.org_type_confirmed is False
    # No string operation on org_type can re-open JS: only the flag decides.
    for transformed in (ctx.org_type, ctx.org_type.strip(), f"{ctx.org_type}", str(ctx.org_type).lower(), "".join(ctx.org_type)):
        assert not routes._org_allows_js_stages(transformed, ctx.org_type_confirmed)
        with pytest.raises(HTTPException) as error:
            routes._validate_provisioning_type("js1", transformed, ctx.org_type_confirmed)
        assert error.value.status_code == 403
        with pytest.raises(HTTPException):
            routes._check_stage_class_agreement(transformed, "ss1", "JSS1A", ctx.org_type_confirmed)
        # legacy non-JS behaviour is unchanged
        assert routes._validate_provisioning_type("ss1", transformed, ctx.org_type_confirmed) == "ss1"


def test_context_marks_a_real_secondary_school_confirmed(routes):
    ctx = routes._provisioning_ctx(_admin("secondary_school"), None, routes.PROVISIONING_WRITE_ROLES)
    assert ctx.org_type_confirmed is True and routes._org_allows_js_stages(ctx.org_type, ctx.org_type_confirmed)
    # the two-tuple wrapper keeps its old shape
    assert routes._provisioning_context(_admin("secondary_school")) == (ORGS["secondary_school"], "secondary_school")


# ── documented behaviour change: org-type normalisation ─────────────────────

def test_odd_case_org_types_now_get_their_real_restrictions(routes):
    """Before: only the exact lower-case value matched, so ' University ' was
    treated as an unknown type (no university block) and 'Tutorial_Centre ' got
    no stage restriction. Now the value is stripped and lower-cased first."""
    _set_org_type(routes._test_db, "university", " University ")
    with pytest.raises(HTTPException) as error:
        routes._provisioning_context(_admin("university"), None, routes.PROVISIONING_WRITE_ROLES)
    assert error.value.status_code == 403

    _set_org_type(routes._test_db, "tutorial_centre", "Tutorial_Centre ")
    _school, org, confirmed = routes._provisioning_ctx(_admin("tutorial_centre"), None, routes.PROVISIONING_WRITE_ROLES)
    assert (org, confirmed) == ("tutorial_centre", True)
    assert routes._validate_provisioning_type("jamb", org) == "jamb"
    for stage in ("ss1", "ss2"):  # outside the provider's ss3/jamb set
        with pytest.raises(HTTPException) as error:
            routes._validate_provisioning_type(stage, org)
        assert error.value.status_code == 403


# ── claim card (GET /students/{id}/login-card.html) ─────────────────────────

def _plant_card_student(db, org, student_class="JS1", stage="js1", stream=None):
    db.tables["users"].append({
        "id": "card-1", "username": "Ada", "student_class": student_class, "stream": stream,
        "provenance": "provisioned", "claim_state": "unclaimed", "chosen_direction": None,
        "provisioning_school_id": ORGS[org], "settings": {"provisionedUserType": stage},
    })
    db.tables["claim_codes"].append({"student_id": "card-1", "code": "SCHOOL-CARD-ABCDEF123456"})


def _card(client, org):
    return client.get("/api/provisioning/students/card-1/login-card.html", headers=_h(org))


@pytest.mark.parametrize("role", PROVISIONING_WRITE)
@pytest.mark.parametrize("stage", JS)
def test_secondary_school_prints_the_claim_card_of_a_js_student(http, role, stage):
    client, db = http(role)
    _plant_card_student(db, "secondary_school", stage.upper(), stage)
    r = _card(client, "secondary_school")
    assert r.status_code == 200, r.text
    assert "SCHOOL-CARD-ABCDEF123456" in r.text and stage.upper() in r.text


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
@pytest.mark.parametrize("student_class", ["JS1", None])
def test_no_other_organisation_prints_a_js_claim_card(http, org, student_class):
    client, db = http("owner")
    _plant_card_student(db, org, student_class)
    r = _card(client, org)
    assert r.status_code == 403
    assert "SCHOOL-CARD" not in r.text


@pytest.mark.parametrize("value", [None, "", "  "])
def test_a_school_without_a_recorded_type_prints_no_js_claim_card(http, value):
    client, db = http("owner", value, use_value=True)
    _plant_card_student(db, "secondary_school")
    assert _card(client, "secondary_school").status_code == 403


@pytest.mark.parametrize("role", READ_ONLY)
def test_a_read_only_seat_prints_no_js_claim_card(http, role):
    client, db = http(role)
    _plant_card_student(db, "secondary_school")
    assert _card(client, "secondary_school").status_code == 403


def test_another_school_cannot_print_a_js_claim_card(http):
    client, db = http("owner")
    _plant_card_student(db, "secondary_school")
    db.tables["users"][0]["provisioning_school_id"] = "school-other"
    assert _card(client, "secondary_school").status_code == 404


def test_the_card_rule_does_not_open_js_guidance_or_reports(http):
    client, db = http("owner")
    _plant_card_student(db, "secondary_school")
    base = "/api/provisioning/students/card-1"
    assert client.get(f"{base}/guidance-path", headers=_h("secondary_school")).status_code == 403
    assert client.get(f"{base}/report.html", headers=_h("secondary_school")).status_code in {403, 503}


def test_an_ss_claim_card_still_prints(http):
    client, db = http("owner")
    _plant_card_student(db, "secondary_school", "SS2", "ss2", "science")
    assert _card(client, "secondary_school").status_code == 200


def test_the_card_exception_is_for_js_students_only(http):
    client, db = http("owner")
    _plant_card_student(db, "secondary_school", None, "jamb")
    assert _card(client, "secondary_school").status_code == 403


# ── a student who joined alone: the stage is their own answer ───────────────

def _plant_self_joined(db, org, sid, user_type, ss_class=None, consent=True, student_class=None):
    db.tables["users"].append({
        "id": sid, "username": sid, "student_class": student_class, "stream": None,
        "provenance": "self", "claim_state": None, "chosen_direction": None, "settings": {},
    })
    db.tables["student_affiliations"].append({"student_id": sid, "school_id": ORGS[org], "source": "self"})
    db.tables.setdefault("student_starting_points", []).append(
        {"user_id": sid, "user_type": user_type, "ss_class": ss_class})
    if consent:
        db.tables["student_consents"].append({
            "student_id": sid, "school_id": ORGS[org], "scope": "progress",
            "granted_at": "2026-12-01", "revoked_at": None})


@pytest.mark.parametrize("user_type, ss_class, shown", [
    ("js1", None, "JS1"), ("js2", None, "JS2"), ("js3", None, "JS3"),
    ("senior_secondary", "ss2", "SS2"), ("senior_secondary", None, None), ("ss3_secondary", None, "SS3"),
    ("jamb", None, None), ("professional", None, None),
])
def test_the_list_shows_the_stage_a_student_recorded(routes, user_type, ss_class, shown):
    _plant_self_joined(routes._test_db, "secondary_school", "alone", user_type, ss_class)
    [student] = _roster(routes, "secondary_school")["students"]
    assert (student["student_class"], student["student_type"]) == (shown, None)


def test_a_class_on_the_account_is_not_replaced(routes):
    _plant_self_joined(routes._test_db, "secondary_school", "alone", "senior_secondary", "ss1", student_class="SS2 Gold")
    assert _roster(routes, "secondary_school")["students"][0]["student_class"] == "SS2 Gold"


def test_a_stage_never_adds_a_student_to_the_list(routes):
    db = routes._test_db
    _plant_self_joined(db, "secondary_school", "private", "js1", consent=False)
    data = _roster(routes, "secondary_school")
    assert (data["students"], data["total_affiliated"], data["aggregate_only"]) == ([], 1, 1)


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
def test_other_organisations_do_not_receive_a_js_student_who_joined_alone(routes, org):
    _plant_self_joined(routes._test_db, org, "alone", "js2")
    assert _roster(routes, org)["students"] == []


def test_the_list_still_loads_when_the_stage_cannot_be_read(routes, monkeypatch):
    _plant_self_joined(routes._test_db, "secondary_school", "alone", "js2")
    table = routes._test_db.table

    def unread(name):
        if name == "student_starting_points":
            raise RuntimeError("lookup failed")
        return table(name)

    monkeypatch.setattr(routes._test_db, "table", unread)
    [student] = _roster(routes, "secondary_school")["students"]
    assert student["student_class"] is None


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university"])
def test_other_organisations_list_a_student_who_joined_alone_without_a_class(routes, org):
    _plant_self_joined(routes._test_db, org, "alone", "senior_secondary", "ss2")
    [student] = _roster(routes, org)["students"]
    assert (student["user_id"], student["student_class"]) == ("alone", None)
