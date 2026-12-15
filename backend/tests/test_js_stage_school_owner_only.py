"""JS1-JS3 are a secondary-school-only starting point.

The restriction must hold at the API and import boundary, not only in the UI:
tutorial centres, JAMB cafes and universities can neither create, import, nor
list JS-stage students, and a rejected batch must create nothing.
"""
import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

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
