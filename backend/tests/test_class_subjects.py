"""Class subjects: a secondary school enters what it teaches in its Science, Art
and Commercial classes, and its own students read it once it is verified.

Run through the real app, so a route shadowed by an older one would fail here.
"""
import json
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import main
from auth import Auth
from routes import class_subjects_routes as cs
from routes import provisioning_routes as prov

OWNER_URL = "/api/institutions/me/class-subjects"
STUDENT_URL = "/api/student/class-subjects"
TABLE = "school_class_subjects"
SQL = Path(__file__).resolve().parents[1] / "migration_school_class_subjects_2026-12-23.sql"


class DbError(Exception):
    def __init__(self, code, message):
        super().__init__(f"{{'code': '{code}', 'message': '{message}'}}")
        self.code = code


class Query:
    def __init__(self, db, table):
        self.db, self.name, self.filters = db, table, []
        self.op, self.values, self.cols, self.sort, self.top = "select", None, "*", None, None

    def select(self, cols="*", **_):
        self.cols = cols
        return self

    def insert(self, values):
        self.op, self.values = "insert", values
        return self

    def update(self, values):
        self.op, self.values = "update", values
        return self

    def eq(self, key, value):
        self.filters.append(lambda r: r.get(key) == value)
        return self

    def in_(self, key, values):
        self.filters.append(lambda r: r.get(key) in values)
        return self

    def contains(self, key, values):
        self.filters.append(lambda r: set(values) <= set(r.get(key) or []))
        return self

    def order(self, key, desc=False):
        # Like Postgres, sorts by earlier keys first.
        self.sort = self.sort or (key, desc)
        return self

    def limit(self, n):
        self.top = n
        return self

    def execute(self):
        db = self.db
        db.log.append((self.name, self.op))
        if self.name in db.broken:
            raise RuntimeError("connection reset")
        if self.name not in db.tables:
            raise DbError("PGRST205", f"Could not find the table skillup_dev.{self.name} in the schema cache")
        for table, column in db.missing_columns:
            if table == self.name and column in self.cols:
                raise DbError("42703", f"column {table}.{column} does not exist")
        rows = db.tables[self.name]
        if self.op == "insert":
            if db.lose_writes:
                raise RuntimeError("timed out")
            key = (self.values["school_id"], self.values["class_key"])
            if any((r["school_id"], r["class_key"]) == key for r in rows):
                raise DbError("23505", "duplicate key value violates unique constraint")
            rows.append(dict(self.values))
            return type("Result", (), {"data": [] if db.return_nothing else [dict(self.values)]})
        hits = [r for r in rows if all(f(r) for f in self.filters)]
        if self.op == "update":
            for r in hits:
                r.update(self.values)
        if self.sort:
            hits.sort(key=lambda r: str(r.get(self.sort[0]) or ""), reverse=self.sort[1])
        return type("Result", (), {"data": [dict(r) for r in hits[: self.top]]})


class Db:
    def __init__(self):
        self.log, self.broken, self.missing_columns, self.lose_writes = [], set(), set(), False
        self.return_nothing = False
        subject = lambda i, code, name, active=True, exams=("utme", "olevel"): {  # noqa: E731
            "id": f"s{i}", "code": code, "name": name, "aliases": [], "active": active,
            "exam_types": list(exams), "stream_tags": ["science"],
        }
        self.tables = {
            TABLE: [],
            "subject_catalog": [
                subject(1, "PHY", "Physics"), subject(2, "CHEM", "Chemistry"), subject(3, "GOV", "Government"),
                subject(4, "OLD", "Old subject", active=False), subject(5, "UT", "UTME only", exams=("utme",)),
            ],
            "schools": [
                {"id": "sec", "institution_type": "secondary_school", "verification_status": "verified"},
                {"id": "sec2", "institution_type": "secondary_school", "verification_status": "verified"},
                {"id": "tut", "institution_type": "tutorial_centre", "verification_status": "verified"},
            ],
            "institution_members": [{"user_id": "u1", "school_id": "sec", "seat_status": "active", "role": "owner"}],
            "student_affiliations": [],
            "student_starting_points": [],
        }

    def schema(self, _name):
        return self

    def table(self, name):
        return Query(self, name)


@pytest.fixture
def db(monkeypatch):
    fake = Db()
    monkeypatch.setattr(cs, "_svc", lambda: fake)
    monkeypatch.setattr(prov, "_svc", lambda: fake)
    user = {"id": "u1", "account_type": "institution_admin"}
    monkeypatch.setitem(main.app.dependency_overrides, Auth.require_admin, lambda: user)
    monkeypatch.setitem(main.app.dependency_overrides, Auth.get_current_user, lambda: user)
    return fake


@pytest.fixture
def client():
    return TestClient(main.app)


def body(codes=("PHY",), offered=True, complete=False, version=0):
    return {"offered": offered, "subjectCodes": list(codes), "listComplete": complete, "expectedVersion": version}


def put(client, key="science", **kw):
    return client.put(f"{OWNER_URL}/{key}", json=body(**kw))


def read(client):
    res = client.get(OWNER_URL)
    assert res.status_code == 200, res.text
    return res.json()["data"]


def link(db, *school_ids):
    db.tables["student_affiliations"] = [
        {"student_id": "u1", "school_id": s, "created_at": f"2026-01-0{i + 1}"} for i, s in enumerate(school_ids)
    ]


def store(db, school="sec", key="science", codes=("PHY",), **kw):
    db.tables[TABLE].append({
        "school_id": school, "class_key": key, "offered": True, "subject_codes": list(codes), "list_complete": False,
        "confirmed_by_role": "owner", "confirmed_at": "2026-12-01T10:00:00+00:00", "version": 1, **kw,
    })


# ── who may use it ──────────────────────────────────────────────────────────


def refused(client, db, status=403):
    before = json.dumps(db.tables, default=str)
    for res in (client.get(OWNER_URL), put(client), client.put(f"{OWNER_URL}/nonsense", json={"bad": 1})):
        assert res.status_code == status, res.text
        assert "PHY" not in res.text and "subjectCodes" not in res.text
    assert json.dumps(db.tables, default=str) == before
    assert not [entry for entry in db.log if entry[0] == TABLE]


@pytest.mark.parametrize("org", ["tutorial_centre", "jamb_cafe", "university", None, "", "secondary"])
def test_other_organisations_are_refused_before_the_body_is_read(db, client, org):
    db.tables["schools"][0]["institution_type"] = org
    refused(client, db)


@pytest.mark.parametrize("role", ["data_viewer", "counsellor", "course_advisor", "admissions_officer", "hod", "dean"])
def test_seats_that_do_not_manage_students_are_refused(db, client, role):
    db.tables["institution_members"][0]["role"] = role
    refused(client, db)


@pytest.mark.parametrize("seat", ["invited", "suspended", "revoked"])
def test_a_seat_that_is_not_active_has_no_school(db, client, seat):
    db.tables["institution_members"][0]["seat_status"] = seat
    refused(client, db, status=409)


@pytest.mark.parametrize("table", ["schools", "institution_members"])
def test_an_unreadable_seat_or_type_is_refused(db, client, table):
    db.broken.add(table)
    refused(client, db, status=403 if table == "schools" else 409)


def test_signed_out_callers_are_refused(client):
    for res in (client.get(OWNER_URL), put(client), client.get(STUDENT_URL), client.get(f"{STUDENT_URL}/programmes?programmeIds=a")):
        assert res.status_code in (401, 403)


@pytest.mark.parametrize("role", sorted(prov.PROVISIONING_WRITE_ROLES))
def test_every_student_managing_seat_may_save_and_only_its_role_is_recorded(db, client, role):
    db.tables["institution_members"][0]["role"] = role
    res = put(client)
    assert res.status_code == 200
    row = db.tables[TABLE][0]
    assert row["confirmed_by_role"] == role
    assert set(row) == {
        "school_id", "class_key", "offered", "subject_codes", "list_complete",
        "confirmed_by_role", "confirmed_at", "version", "prefilled_from",
    }
    assert "u1" not in json.dumps(row)


def test_the_school_comes_from_the_seat_not_the_request(db, client):
    assert client.put(f"{OWNER_URL}/science", json={**body(), "schoolId": "sec2"}).status_code == 422
    res = client.put(f"{OWNER_URL}/science?school_id=sec2", json=body())
    assert res.status_code == 200
    assert [r["school_id"] for r in db.tables[TABLE]] == ["sec"]
    store(db, school="sec2", key="art", codes=("GOV",))
    listed = client.get(f"{OWNER_URL}?school_id=sec2").json()["data"]["data"]["classes"]
    assert [c["state"] for c in listed] == ["listed", "not_filled", "not_filled"]


# ── reading ─────────────────────────────────────────────────────────────────


def test_a_school_that_entered_nothing_gets_three_empty_classes_and_no_suggestion(db, client):
    data = read(client)["data"]
    assert [(c["classKey"], c["state"], c["subjects"], c["version"]) for c in data["classes"]] == [
        ("science", "not_filled", [], 0), ("art", "not_filled", [], 0), ("commercial", "not_filled", [], 0),
    ]
    assert data["schoolVerified"] is True
    # Active O-level subjects by name, with nothing that hints at a class.
    assert [s["code"] for s in data["catalogue"]] == ["CHEM", "GOV", "PHY"]
    assert set(data["catalogue"][0]) == {"id", "code", "name", "aliases"}


def test_missing_table_is_not_available_yet_and_never_a_form(db, client):
    del db.tables[TABLE]
    assert read(client) == {
        "status": "coming_soon", "data": None, "meta": {"notice": "Class subjects are not available yet."},
    }
    for version in (0, 1):
        res = put(client, version=version)
        assert res.status_code == 503
        assert res.json()["detail"] == "Class subjects are not available yet. Nothing was saved."


@pytest.mark.parametrize("table", [TABLE, "subject_catalog"])
def test_a_failed_read_is_an_error_never_an_empty_form(db, client, table):
    store(db)
    db.broken.add(table)
    res = client.get(OWNER_URL)
    assert res.status_code == 503
    assert res.json()["detail"] == cs.READ_FAILED


def test_an_empty_catalogue_is_a_failed_read(db, client):
    db.tables["subject_catalog"] = []
    assert client.get(OWNER_URL).status_code == 503
    assert put(client).status_code == 503
    assert db.tables[TABLE] == []


@pytest.mark.parametrize("status", ["pending", "unverified", "rejected", "Verified", None])
def test_only_the_exact_verified_state_counts(db, client, status):
    db.tables["schools"][0]["verification_status"] = status
    assert read(client)["data"]["schoolVerified"] is False


def test_no_verification_column_reads_as_not_verified(db, client):
    db.missing_columns.add(("schools", "verification_status"))
    assert read(client)["data"]["schoolVerified"] is False


def test_a_subject_that_left_the_catalogue_is_counted_not_named_and_the_list_is_no_longer_full(db, client):
    store(db, codes=("PHY", "OLD"), list_complete=True)
    row = read(client)["data"]["classes"][0]
    assert row["subjects"] == [{"code": "PHY", "name": "Physics"}]
    assert (row["unavailableCount"], row["listComplete"]) == (1, False)


# ── saving ──────────────────────────────────────────────────────────────────


def test_a_partly_filled_class_saves_and_comes_back_in_name_order(db, client):
    res = put(client, codes=(" phy", "CHEM", "PHY"))
    assert res.status_code == 200
    out = res.json()["data"]["data"]
    assert [s["code"] for s in out["subjects"]] == ["CHEM", "PHY"]
    assert (out["state"], out["listComplete"], out["version"], out["confirmedByRole"]) == ("listed", False, 1, "owner")
    assert read(client)["data"]["classes"][0] == out


def test_offered_with_no_subjects_is_saved_and_still_not_filled(db, client):
    out = put(client, codes=()).json()["data"]["data"]
    assert (out["state"], out["version"]) == ("not_filled", 1)


def test_a_class_can_be_marked_not_offered_and_one_class_never_touches_another(db, client):
    put(client)
    out = put(client, key="art", codes=(), offered=False).json()["data"]["data"]
    assert (out["state"], out["subjects"]) == ("not_offered", [])
    assert [c["state"] for c in read(client)["data"]["classes"]] == ["listed", "not_offered", "not_filled"]


@pytest.mark.parametrize("kw", [
    {"codes": ("PHY", "NOPE")}, {"codes": ("OLD",)}, {"codes": ("UT",)}, {"codes": ("Physics",)}, {"codes": ("",)},
    {"offered": False}, {"offered": False, "codes": (), "complete": True}, {"codes": (), "complete": True},
    {"version": -1}, {"key": "technical"}, {"key": "Science"},
])
def test_a_bad_list_is_refused_and_nothing_is_written(db, client, kw):
    assert put(client, **kw).status_code == 422
    assert db.tables[TABLE] == []


def test_the_version_is_required_and_must_be_a_number(db, client):
    for bad in ({"offered": True, "subjectCodes": ["PHY"]}, {**body(), "expectedVersion": "0"}):
        assert client.put(f"{OWNER_URL}/science", json=bad).status_code == 422
    assert db.tables[TABLE] == []


def test_two_people_saving_the_same_class_one_is_told(db, client):
    assert put(client).status_code == 200
    second = put(client, codes=("GOV",))  # also opened when nothing was saved
    assert (second.status_code, second.json()["detail"]) == (409, cs.CHANGED_SINCE)
    assert put(client, codes=("PHY", "CHEM"), version=1).status_code == 200
    stale = put(client, codes=("GOV",), version=1)
    assert (stale.status_code, stale.json()["detail"]) == (409, cs.CHANGED_SINCE)
    assert (db.tables[TABLE][0]["subject_codes"], db.tables[TABLE][0]["version"]) == (["CHEM", "PHY"], 2)


def test_a_save_that_was_not_confirmed_is_not_reported_as_saved(db, client):
    db.lose_writes = True
    res = put(client)
    assert (res.status_code, res.json()["detail"]) == (503, cs.SAVE_FAILED)
    db.lose_writes, db.return_nothing = False, True
    res = put(client, key="art")
    assert (res.status_code, res.json()["detail"]) == (503, cs.SAVE_FAILED)


def test_a_save_changes_only_this_school_and_only_this_class(db, client):
    """Every other row is at the same version, so the version alone cannot
    tell them apart."""
    store(db, school="sec2", codes=("GOV",))
    store(db, school="sec2", key="art", codes=("GOV",))
    store(db, key="art", codes=("GOV",))
    store(db, key="commercial", codes=("GOV",))
    store(db, codes=("PHY",))
    others = json.dumps(db.tables[TABLE][:4])
    assert put(client, codes=("CHEM",), version=1).status_code == 200
    assert json.dumps(db.tables[TABLE][:4]) == others
    mine = db.tables[TABLE][4]
    assert (mine["school_id"], mine["class_key"], mine["subject_codes"], mine["version"]) == ("sec", "science", ["CHEM"], 2)
    # A class this school has not saved is not found through another school's row.
    db.tables[TABLE] = [row for row in db.tables[TABLE] if (row["school_id"], row["class_key"]) != ("sec", "art")]
    assert put(client, key="art", codes=("CHEM",), version=1).status_code == 409


def test_an_admin_who_owes_a_security_code_gets_nothing(db, client, monkeypatch):
    del main.app.dependency_overrides[Auth.require_admin]
    monkeypatch.setattr(Auth, "admin_mfa_status", staticmethod(lambda _user_id: "enabled"))
    refused(client, db, status=428)
    monkeypatch.setattr(Auth, "admin_mfa_status", staticmethod(lambda _user_id: "not_set_up"))
    assert client.get(OWNER_URL).status_code == 200
    assert put(client).status_code == 200


# ── the student's read ──────────────────────────────────────────────────────


NOT_CONFIRMED = {"state": "not_confirmed", "schoolId": None, "classes": []}


def student(client):
    res = client.get(STUDENT_URL)
    assert res.status_code == 200, res.text
    return res.json()["data"]["data"]


def test_a_student_reads_their_verified_schools_lists_without_any_staff_detail(db, client):
    link(db, "sec")
    store(db, codes=("PHY", "CHEM"), list_complete=True)
    store(db, key="art", codes=(), offered=False)
    data = student(client)
    assert (data["state"], data["schoolId"]) == ("ready", "sec")
    assert data["classes"] == [
        {"classKey": "science", "state": "listed", "listComplete": True, "updatedAt": "2026-12-01T10:00:00+00:00",
         "subjects": [{"code": "CHEM", "name": "Chemistry"}, {"code": "PHY", "name": "Physics"}]},
        {"classKey": "art", "state": "not_offered", "listComplete": False, "subjects": [], "updatedAt": "2026-12-01T10:00:00+00:00"},
        {"classKey": "commercial", "state": "not_filled", "listComplete": False, "subjects": [], "updatedAt": None},
    ]
    assert not re.search(r"owner|role|version|unavailable", json.dumps(data), re.I)


def test_unlinked_unverified_silent_and_unapplied_all_read_the_same(db, client):
    store(db)
    assert student(client) == NOT_CONFIRMED  # not linked
    link(db, "tut")
    store(db, school="tut")
    assert student(client) == NOT_CONFIRMED  # not a secondary school
    link(db, "sec")
    db.tables["schools"][0]["verification_status"] = "pending"
    assert student(client) == NOT_CONFIRMED
    db.tables["schools"][0]["verification_status"] = "verified"
    assert student(client)["state"] == "ready"
    db.tables[TABLE] = []
    assert student(client) == NOT_CONFIRMED
    store(db, codes=())
    assert student(client) == NOT_CONFIRMED  # offered, nothing listed
    del db.tables[TABLE]
    assert student(client) == NOT_CONFIRMED


def test_another_students_school_is_never_used(db, client):
    link(db, "sec")
    store(db)
    store(db, school="sec2", codes=("GOV",))
    db.tables["student_affiliations"].append({"student_id": "u2", "school_id": "sec2", "created_at": "2026-06-01"})
    data = student(client)
    assert (data["schoolId"], data["classes"][0]["subjects"]) == ("sec", [{"code": "PHY", "name": "Physics"}])
    # Nor does one reach a student who has no link of their own.
    db.tables["student_affiliations"] = db.tables["student_affiliations"][1:]
    assert student(client) == NOT_CONFIRMED


def test_the_school_cannot_be_asked_for(db, client):
    link(db, "sec")
    store(db, school="sec2", codes=("GOV",))
    assert client.get(f"{STUDENT_URL}?schoolId=sec2&school_id=sec2").json()["data"]["data"] == NOT_CONFIRMED


def test_with_two_schools_the_starting_point_wins_and_nothing_falls_through(db, client):
    link(db, "sec", "sec2")  # sec2 is the newer link
    store(db)
    assert student(client) == NOT_CONFIRMED  # sec2 is "your school" and has no list
    db.tables["student_starting_points"] = [{"user_id": "u1", "raw_profile": {"secondarySchoolId": "sec"}}]
    assert student(client)["schoolId"] == "sec"
    # A school the student only typed, with no link, is never used.
    db.tables["schools"].append({"id": "typed", "institution_type": "secondary_school", "verification_status": "verified"})
    store(db, school="typed")
    db.tables["student_starting_points"][0]["raw_profile"] = {"secondarySchoolId": "typed"}
    assert student(client) == NOT_CONFIRMED


@pytest.mark.parametrize("table", [TABLE, "schools", "student_affiliations", "subject_catalog"])
def test_a_failed_student_read_says_try_again_not_unconfirmed(db, client, table):
    link(db, "sec")
    store(db)
    db.broken.add(table)
    assert client.get(STUDENT_URL).status_code == 503


# ── which JAMB programme an id is ───────────────────────────────────────────

IDENTIFY_URL = f"{STUDENT_URL}/programmes"
uid = lambda n: f"00000000-0000-4000-8000-{n:012d}"  # noqa: E731
JAMB_MED, JAMB_ACC, JAMB_ACC_ED, CUR_MED, CUR_ACC, CUR_NONE, CUR_LOST = (uid(n) for n in range(1, 8))


@pytest.fixture
def identify(db, client):
    db.tables |= {
        "jamb_programmes": [
            {"id": JAMB_MED, "jamb_name": "Medicine and Surgery"},
            {"id": JAMB_ACC, "jamb_name": "Accounting"},
            {"id": JAMB_ACC_ED, "jamb_name": "Accounting Education"},
        ],
        "programmes": [
            {"id": CUR_MED, "name": "MBBS"}, {"id": CUR_ACC, "name": "B.Sc Accounting"}, {"id": CUR_NONE, "name": "Unlinked"},
        ],
        "programme_mapping": [
            {"programme_id": CUR_MED, "jamb_programme_id": JAMB_MED},
            {"programme_id": CUR_MED, "jamb_programme_id": JAMB_MED},  # the same link twice is still one programme
            {"programme_id": CUR_ACC, "jamb_programme_id": JAMB_ACC},
            {"programme_id": CUR_ACC, "jamb_programme_id": JAMB_ACC_ED},
            {"programme_id": CUR_LOST, "jamb_programme_id": uid(99)},  # a link to a programme that is gone
        ],
    }

    def ask(*ids):
        res = client.get(IDENTIFY_URL, params={"programmeIds": ",".join(ids)})
        assert res.status_code == 200, res.text
        return [(p["programmeId"], p["jambProgrammeId"], p["name"], p["reason"]) for p in res.json()["data"]["data"]]

    return ask


def test_only_a_programme_with_one_jamb_programme_is_identified(db, identify):
    assert identify(CUR_MED, JAMB_ACC, CUR_ACC, CUR_NONE, CUR_LOST, uid(50), "BSC-SOC", CUR_MED) == [
        (CUR_MED, JAMB_MED, "Medicine and Surgery", None),
        (JAMB_ACC, JAMB_ACC, "Accounting", None),
        (CUR_ACC, None, "B.Sc Accounting", "several_programmes"),
        (CUR_NONE, None, "Unlinked", "no_jamb_programme"),
        (CUR_LOST, None, None, "no_jamb_programme"),
        (uid(50), None, None, "no_jamb_programme"),
        ("BSC-SOC", None, None, "no_jamb_programme"),
    ]


def test_an_id_that_is_not_a_database_id_asks_the_database_nothing(db, identify):
    assert identify("BSC-SOC")[0][3] == "no_jamb_programme"
    assert not {"programme_mapping", "jamb_programmes", "programmes"} & {name for name, _ in db.log}


@pytest.mark.parametrize("ids", ["", "a b", "a;drop", "a,", ",".join(str(n) for n in range(51))])
def test_bad_programme_ids_are_refused(db, client, ids):
    assert client.get(IDENTIFY_URL, params={"programmeIds": ids}).status_code == 422


@pytest.mark.parametrize("table", ["programme_mapping", "jamb_programmes", "programmes"])
def test_a_failed_lookup_is_an_error_not_an_unlinked_programme(db, client, identify, table):
    db.broken.add(table)
    assert client.get(IDENTIFY_URL, params={"programmeIds": CUR_MED}).status_code == 503


# ── the proposed migration ──────────────────────────────────────────────────


def test_the_migration_is_marked_proposed_locked_down_and_ships_no_list():
    text = SQL.read_text()
    assert text.startswith("-- PROPOSED, NOT APPLIED.")
    sql = "\n".join(line for line in text.splitlines() if not line.startswith("--"))
    assert "ENABLE ROW LEVEL SECURITY" in sql
    assert "REVOKE ALL ON TABLE skillup_dev.school_class_subjects FROM PUBLIC, anon, authenticated;" in sql
    assert not re.search(r"\b(INSERT|GRANT|CREATE POLICY|DROP|UPDATE)\b", sql)
    roles = set(re.findall(r"'(\w+)'", sql.split("confirmed_by_role IN (")[1].split(")")[0]))
    assert roles == set(prov.PROVISIONING_WRITE_ROLES)
    keys = re.findall(r"'(\w+)'", sql.split("class_key IN (")[1].split(")")[0])
    assert tuple(keys) == cs.CLASS_KEYS
