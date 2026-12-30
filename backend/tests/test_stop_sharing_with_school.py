"""A student can stop sharing with a school, and then the school is shut out.

Every request goes to its real address on the whole application, with real
sign-in rules: called by function, the old tests never saw that another route
answered "Keep private" first.
"""

import pytest
from fastapi.testclient import TestClient

import database
import main
import routes.provisioning_routes as provisioning
import routes.student_pipeline_routes as student
from auth import Auth
from tests.test_collections_routes import FakeDB, _Query, _Result

ME, OTHER, SCHOOL, LAKE = "student-1", "student-2", "school-1", "school-2"
CONSENT = "/api/provisioning/students/consent"
SCOPES = ("full", "progress", "contact")
PAGES = ("guidance-path", "report.html", "report.docx", "login-card.html")


class Query(_Query):
    """The shared table, plus NOT, upsert, and returning only the columns asked for."""

    negate, columns = False, "*"

    def select(self, columns="*", **_k):
        self.columns = columns
        return super().select()

    def execute(self):
        rows = super().execute().data
        if self.op != "select" or self.columns == "*" or "(" in self.columns:
            return _Result(rows)
        names = [name.strip() for name in self.columns.split(",")]
        return _Result([{name: row.get(name) for name in names} for row in rows])

    @property
    def not_(self):
        self.negate = True
        return self

    def is_(self, col, val):
        negate, self.negate = self.negate, False
        self.filters.append(lambda r, c=col: (r.get(c) is None) is not negate)
        return self

    def upsert(self, payload, on_conflict=""):
        keys = on_conflict.split(",")
        same = [r for r in self.db.tables[self.name] if all(r.get(k) == payload.get(k) for k in keys)]
        if not same:
            return self.insert(payload)
        self.filters = [lambda r: r is same[0]]
        return self.update({k: v for k, v in payload.items() if k != "id"})


class DB(FakeDB):
    def table(self, name):
        return Query(self, name)


@pytest.fixture
def fake(monkeypatch):
    db = DB((
        "users", "schools", "institution_members", "student_affiliations", "student_consents",
        "student_consent_requests", "guidance_report_paths", "claim_codes",
    ))
    # Made by the school, since claimed: from then on only the student decides.
    db.tables["users"] += [{
        "id": who, "username": f"Learner {who}", "provenance": "provisioned", "claim_state": "claimed",
        "provisioning_school_id": SCHOOL, "student_class": "SS2", "stream": "science",
        "chosen_direction": {"programme_id": "p1"}, "settings": {"provisionedUserType": "ss2"},
    } for who in (ME, OTHER)]
    db.tables["schools"] += [
        {"id": s, "name": s, "institution_type": "secondary_school"} for s in (SCHOOL, LAKE)
    ]
    db.tables["institution_members"] += [
        {"user_id": f"admin-{s}", "school_id": s, "role": "owner", "seat_status": "active", "verified": True}
        for s in (SCHOOL, LAKE)
    ]
    db.tables["student_affiliations"] += [
        {"student_id": who, "school_id": s} for who in (ME, OTHER) for s in (SCHOOL, LAKE)
    ]
    db.tables["guidance_report_paths"] += [{
        "student_id": who, "source": "admin_guidance", "updated_at": "2026-12-01T10:00:00+00:00",
        "path": {"programme": {"id": "p1", "name": "Nursing"}, "university": {"name": "Example University"}},
    } for who in (ME, OTHER)]
    db.tables["claim_codes"] += [{"student_id": who, "code": "HILL-1", "created_at": "2026-12-01"} for who in (ME, OTHER)]
    for module in (database, provisioning, student):
        monkeypatch.setattr(module, "db", db)
    return db


@pytest.fixture
def as_user(fake):
    """A client signed in as one person. An admin check runs for admins only."""
    def sign_in(user_id):
        def admin():
            if not user_id.startswith("admin-"):
                raise main.HTTPException(status_code=403, detail="Admin access required")
            return {"id": user_id}

        main.app.dependency_overrides[Auth.get_current_user] = lambda: {"id": user_id, "email": f"{user_id}@example.com"}
        main.app.dependency_overrides[Auth.require_admin] = admin
        return TestClient(main.app)

    before = dict(main.app.dependency_overrides)
    yield sign_in
    main.app.dependency_overrides.clear()
    main.app.dependency_overrides.update(before)


def _share(client, scope="progress", school=SCHOOL):
    return client.post(CONSENT, json={"school_id": school, "scope": scope})


def _stop(client, scope="progress", school=SCHOOL):
    return client.request("DELETE", CONSENT, json={"school_id": school, "scope": scope})


def _school_sees(as_user, student_id=ME, school=SCHOOL):
    admin = as_user(f"admin-{school}")
    codes = [admin.get(f"/api/provisioning/students/{student_id}/{page}").status_code for page in PAGES]
    roster = admin.get("/api/provisioning/roster").json()["data"]
    return codes, student_id in [row["user_id"] for row in roster["students"]]


def test_keep_private_shuts_the_school_out(as_user):
    for scope in SCOPES:
        assert _share(as_user(ME), scope).status_code == 200
    assert _school_sees(as_user) == ([200, 200, 200, 200], True)

    for scope in SCOPES:  # what the button sends
        answer = _stop(as_user(ME), scope)
        assert (answer.status_code, answer.json()["data"]) == (200, {"revoked": True})
    assert _school_sees(as_user) == ([404, 404, 404, 404], False)

    # The school cannot write to the account either.
    admin = as_user(f"admin-{SCHOOL}")
    path = {"path": {"programme": {"id": "p2", "name": "Law"}}}
    assert admin.put(f"/api/provisioning/students/{ME}/guidance-path", json=path).status_code == 404
    direction = {"chosen_direction": {"programme_id": "p2"}}
    assert admin.patch(f"/api/provisioning/students/{ME}/guidance", json=direction).status_code == 404

    # Changing their mind works in both directions.
    _share(as_user(ME))
    assert _school_sees(as_user)[1] is True
    _stop(as_user(ME))
    assert _school_sees(as_user)[1] is False


def test_only_this_student_and_this_school_are_changed(as_user, fake):
    for who in (ME, OTHER):
        for school in (SCHOOL, LAKE):
            _share(as_user(who), school=school)
        _share(as_user(who), "contact")
    _stop(as_user(ME))
    active = [
        (c["student_id"], c["school_id"], c["scope"])
        for c in fake.tables["student_consents"] if not c["revoked_at"]
    ]
    assert active == [
        (ME, LAKE, "progress"), (ME, SCHOOL, "contact"),
        (OTHER, SCHOOL, "progress"), (OTHER, LAKE, "progress"), (OTHER, SCHOOL, "contact"),
    ]
    # Contact alone opens nothing.
    assert _school_sees(as_user, ME) == ([404, 404, 404, 404], False)
    assert _school_sees(as_user, ME, LAKE)[1] and _school_sees(as_user, OTHER)[1]


def test_sharing_can_stop_after_the_link_to_the_school_is_gone(as_user, fake):
    """The school that made the account sees it by consent alone."""
    _share(as_user(ME))
    fake.tables["student_affiliations"].clear()
    assert _school_sees(as_user)[0][0] == 200
    assert _stop(as_user(ME)).status_code == 200
    assert _school_sees(as_user)[0][0] == 404


def test_a_wrong_request_is_named_and_changes_nothing(as_user, fake):
    _share(as_user(ME))
    assert _stop(as_user(ME), "everything").status_code == 400
    assert _share(as_user(ME), school="school-9").status_code == 403
    assert [c["revoked_at"] for c in fake.tables["student_consents"]] == [None]


def test_a_student_still_cannot_delete_an_account_through_the_general_address(as_user, fake):
    assert as_user(ME).delete(f"/api/provisioning/students/{OTHER}").status_code == 403
    assert as_user(f"admin-{SCHOOL}").delete(f"/api/provisioning/students/{OTHER}").status_code >= 400
    assert len(fake.tables["users"]) == 2
