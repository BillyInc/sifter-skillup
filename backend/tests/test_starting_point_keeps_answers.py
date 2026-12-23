"""Saving the setup form again keeps what the learner did not change.

Covers the subject lists, a JS learner's optional school, and what a school
already recorded for a student who claimed its card.
"""

import asyncio
import copy

import pytest

from routes import provisioning_routes as prov
from routes import student_pipeline_routes as spr
from services import guidance_report

FIVE = ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"]
UTME = ["English Language", "Biology", "Chemistry", "Physics"]
SECONDARY = {"id": "sch-1", "name": "Testville Secondary School", "institution_type": "secondary_school"}


class _Query:
    def __init__(self, db, name):
        self.db, self.name, self.op, self.filters, self.payload, self.conflict = db, name, "select", [], None, None

    def select(self, *_a, **_k):
        return self

    order = limit = select

    def eq(self, col, val):
        self.filters.append(lambda r: r.get(col) == val)
        return self

    def in_(self, col, vals):
        self.filters.append(lambda r: r.get(col) in vals)
        return self

    def insert(self, payload):
        self.op, self.payload = "insert", payload
        return self

    def update(self, payload):
        self.op, self.payload = "update", payload
        return self

    def upsert(self, payload, on_conflict="id"):
        self.op, self.payload, self.conflict = "upsert", payload, on_conflict.split(",")
        return self

    def delete(self):
        self.op = "delete"
        return self

    def execute(self):
        if (self.name, self.op) in self.db.broken:
            raise RuntimeError("write refused")
        rows = self.db.rows.setdefault(self.name, [])
        hit = [r for r in rows if all(f(r) for f in self.filters)]
        if self.op == "delete":
            self.db.rows[self.name] = [r for r in rows if r not in hit]
        elif self.op == "update":
            for r in hit:
                r.update(copy.deepcopy(self.payload))
        elif self.op in ("insert", "upsert"):
            hit = []
            for new in copy.deepcopy(self.payload if isinstance(self.payload, list) else [self.payload]):
                old = next(
                    (r for r in rows if self.op == "upsert" and all(r.get(c) == new.get(c) for c in self.conflict)), None
                )
                if old:
                    old.update(new)
                else:
                    rows.append(new)
                hit.append(old or new)
        return type("Result", (), {"data": copy.deepcopy(hit)})()


class _Db:
    def __init__(self):
        self.rows, self.broken = {}, set()

    def table(self, name):
        return _Query(self, name)

    def subjects(self, kind):
        return [r["subject_name_snapshot"] for r in self.rows.get("student_subject_choices", []) if r["choice_type"] == kind]


@pytest.fixture
def db(monkeypatch):
    fake = _Db()
    fake.rows = {"users": [{"id": "u1"}], "schools": [dict(SECONDARY)]}
    monkeypatch.setattr(spr, "_svc", lambda: fake)
    monkeypatch.setattr(prov, "_svc", lambda: fake)
    monkeypatch.setattr(spr, "_users", lambda: fake.table("users"))
    monkeypatch.setattr(spr, "_resolve_subject_catalog", lambda *_a, **_k: {})
    return fake


def _save(**fields):
    return asyncio.run(spr.save_starting_point(spr.StartingPointIn(**fields), {"id": "u1"}))


def _read():
    return asyncio.run(spr.get_starting_point({"id": "u1"})).data


SS3 = {"userType": "ss3_secondary", "ssClass": "ss3", "stream": "science"}
SS2 = {"userType": "senior_secondary", "ssClass": "ss2", "stream": "science"}


@pytest.fixture
def ss3(db):
    assert _save(**SS3, olevelSubjects=FIVE, jambSubjects=UTME).success
    return db


# ── an older client: its form opened blank ───────────────────────


@pytest.mark.parametrize("sent", [{}, {"olevelSubjects": []}, {"olevelSubjects": ["English Language", "Mathematics"]}])
def test_a_form_that_opened_blank_keeps_the_saved_o_level_subjects(ss3, sent):
    out = _save(**SS2, **sent)
    assert ss3.subjects("olevel") == FIVE
    assert out.data["data"]["olevelSubjects"] == FIVE


def test_the_fixed_utme_subject_alone_keeps_the_saved_utme_subjects(ss3):
    _save(**SS3, olevelSubjects=["English Language", "Mathematics"], jambSubjects=["Use of English"])
    assert ss3.subjects("utme") == UTME


def test_an_older_client_can_still_choose_other_subjects(ss3):
    _save(**SS3, olevelSubjects=["English Language", "Mathematics", "Economics"], jambSubjects=[])
    assert sorted(ss3.subjects("olevel")) == ["Economics", "English Language", "Mathematics"]
    assert ss3.subjects("utme") == UTME


# ── this client: the saved list was on screen ────────────────────


def test_removing_subjects_on_purpose_removes_them(ss3):
    _save(**SS3, olevelSubjects=FIVE[:2], jambSubjects=UTME[:1], subjectsReviewed=True)
    assert ss3.subjects("olevel") == FIVE[:2]
    assert ss3.subjects("utme") == UTME[:1]


def test_a_list_the_form_does_not_ask_for_is_never_removed(ss3):
    _save(**SS2, olevelSubjects=FIVE[:4], subjectsReviewed=True)
    assert ss3.subjects("olevel") == FIVE[:4]
    assert ss3.subjects("utme") == UTME


def test_the_review_flag_is_not_stored(ss3):
    _save(**SS3, olevelSubjects=FIVE, subjectsReviewed=True)
    assert "subjectsReviewed" not in ss3.rows["student_starting_points"][0]["raw_profile"]


def test_a_failed_write_loses_no_saved_subject(ss3):
    ss3.broken.add(("student_subject_choices", "upsert"))
    try:
        _save(**SS3, olevelSubjects=["Economics"], jambSubjects=UTME)
    except Exception:  # noqa: BLE001 - either answer is fine; the rows are the point
        pass
    assert ss3.subjects("olevel") == FIVE


# ── every class move, there and back ─────────────────────────────


@pytest.mark.parametrize("middle", ["js1", "js2", "js3", "jamb", "student", "graduate", "professional"])
def test_subjects_survive_a_move_to_another_type_and_back(ss3, middle):
    out = _save(userType=middle)
    if middle != "jamb":
        # Not part of this starting point's profile, but reported as kept.
        assert out.data["data"]["olevelSubjects"] == []
        assert _read()["data"]["jambSubjects"] == []
        assert _read()["meta"]["keptSubjects"] == {"olevelSubjects": FIVE, "jambSubjects": UTME}
    _save(**SS3)
    profile = _read()["data"]
    assert (profile["olevelSubjects"], profile["jambSubjects"]) == (FIVE, UTME)


def test_ss2_uses_its_o_level_subjects_and_reports_the_utme_ones_as_kept(ss3):
    _save(**SS2, olevelSubjects=FIVE, subjectsReviewed=True)
    answer = _read()
    assert (answer["data"]["olevelSubjects"], answer["data"]["jambSubjects"]) == (FIVE, [])
    assert answer["meta"]["keptSubjects"] == {"jambSubjects": UTME}


@pytest.mark.parametrize(
    "form, expected", [(SS3, (FIVE, UTME)), (SS2, (FIVE, [])), ({"userType": "js1"}, ([], [])), ({"userType": "student"}, ([], []))]
)
def test_the_printed_report_lists_only_subjects_the_starting_point_uses(ss3, form, expected):
    _save(**form)
    for table in ("student_starting_points", "student_subject_choices"):
        for row in ss3.rows[table]:
            row.setdefault("id", "sp")
    subjects = guidance_report.resolve_guidance_report_context(ss3, {"id": "u1"}, None)["subjects"]
    assert (subjects["olevel"], subjects["utme"]) == expected


def test_a_js_form_that_never_showed_the_school_keeps_it(db):
    school = {"secondarySchoolId": "sch-1", "secondarySchoolName": SECONDARY["name"]}
    _save(userType="js1", **school)
    _save(userType="js2")
    assert _read()["data"]["secondarySchoolId"] == "sch-1"
    _save(userType="js2", secondarySchoolName="")
    assert not _read()["data"]["secondarySchoolId"]


# ── a claimed card ───────────────────────────────────────────────


def _claimed(db, **user):
    db.rows["users"] = [{"id": "u1", **user}]
    db.rows["student_affiliations"] = [{"student_id": "u1", "school_id": "sch-1", "source": "provisioned"}]


def test_a_claimed_account_is_told_what_its_school_recorded(db):
    _claimed(db, student_class="SS1A", stream="science")
    assert _read()["meta"]["schoolRecord"] == {
        "schoolId": "sch-1", "schoolName": SECONDARY["name"], "institutionType": "secondary_school",
        "stage": "ss1", "stream": "science",
    }


def test_the_school_record_is_not_sent_once_setup_is_saved_or_without_a_claim(db):
    assert "schoolRecord" not in _read()["meta"]
    db.rows["student_affiliations"] = [{"student_id": "u1", "school_id": "sch-1", "source": "school_code"}]
    assert "schoolRecord" not in _read()["meta"]
    _claimed(db, student_class="SS1")
    _save(**SS2)
    assert "schoolRecord" not in _read()["meta"]


def test_a_js_class_is_named_only_for_a_secondary_school(db):
    _claimed(db, student_class="JS2", stream="science")
    record = _read()["meta"]["schoolRecord"]
    assert (record["stage"], record["stream"]) == ("js2", None)
    db.rows["schools"][0]["institution_type"] = "tutorial_centre"
    assert _read()["meta"]["schoolRecord"]["stage"] is None
