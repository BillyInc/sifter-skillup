"""After a claim the school's guidance is kept, and only the student opens it.

Claiming, sharing and "Keep private" go to their real addresses on the whole
application, on one database, for one student from start to finish.
"""

import copy

import pytest

import routes.provisioning_routes as provisioning
import routes.student_pipeline_routes as student
import services.provisioning_reconcile as reconcile
from tests.test_stop_sharing_with_school import (
    DB, LAKE, ME, PAGES, SCHOOL, SCOPES, Query, _school_sees, _share, _stop, as_user,  # noqa: F401
)

CENTRE = "centre-1"
MADE_BY_SCHOOL = {
    "programme": {"id": "p-soc", "name": "Sociology"},
    "university": {"id": "u-hill", "name": "Hilltop University"},
    "learningPlanSnapshot": {"snapshotId": "school-route", "stacks": []},
}
MADE_BY_LAKE = {
    "programme": {"id": "p-law", "name": "Law"},
    "university": {"id": "u-lake", "name": "Lakeside University"},
    "learningPlanSnapshot": {"snapshotId": "lake-route", "stacks": []},
}
MINE = {
    "programme": {"id": "p-nur", "name": "Nursing"},
    "university": {"id": "u-own", "name": "Riverbank University"},
    "learningPlanSnapshot": {"snapshotId": "my-route", "stacks": []},
}
ALL_SHUT, ALL_BUT_CARD = [404, 404, 404, 404], [200, 200, 200, 409]


class CascadeQuery(Query):
    """Deleting an account deletes its path: ON DELETE CASCADE in the schema."""

    def execute(self):
        answer = super().execute()
        if self.op == "delete" and self.name == "users":
            gone = {row["id"] for row in answer.data}
            paths = self.db.tables["guidance_report_paths"]
            paths[:] = [row for row in paths if row["student_id"] not in gone]
        return answer


class CascadeDB(DB):
    def table(self, name):
        return CascadeQuery(self, name)


@pytest.fixture
def fake(monkeypatch):
    import database

    db = CascadeDB((
        "users", "schools", "institution_members", "student_affiliations", "student_consents",
        "student_consent_requests", "guidance_report_paths", "claim_codes", "student_starting_points",
    ))
    db.tables["users"].append({"id": ME, "username": "Ada", "auth_provider": "email", "settings": {"sound": True}})
    for school, kind in ((SCHOOL, "secondary_school"), (LAKE, "secondary_school"), (CENTRE, "tutorial_centre")):
        db.tables["schools"].append({"id": school, "name": school, "institution_type": kind})
        db.tables["institution_members"].append({
            "user_id": f"admin-{school}", "school_id": school, "role": "owner",
            "seat_status": "active", "verified": True,
        })
    for module in (database, provisioning, student, reconcile):
        monkeypatch.setattr(module, "db", db)
    provisioning.claim_limiter.reset()
    provisioning.claim_ip_limiter.reset()
    return db


def _card(db, school=SCHOOL, *, stage="ss2", label="SS 2 Gold", stream="science"):
    """An account the school made, with the code printed on its card."""
    card = f"card-{school}"
    db.tables["users"].append({
        "id": card, "username": "Ada", "provenance": "provisioned", "claim_state": "unclaimed",
        "provisioning_school_id": school, "student_class": label, "stream": stream,
        "chosen_direction": None, "settings": {"provisionedUserType": stage},
    })
    db.tables["student_affiliations"].append({"id": card, "student_id": card, "school_id": school, "source": "provisioned"})
    db.tables["claim_codes"].append({
        "id": f"code-{school}", "student_id": card, "school_id": school, "code": f"CODE-{school}".upper(),
    })
    return card


def _guide(sign_in, card, path, school=SCHOOL):
    answer = sign_in(f"admin-{school}").put(
        f"/api/provisioning/students/{card}/guidance-path", json={"path": copy.deepcopy(path)})
    assert answer.status_code == 200, answer.text


def _choose(sign_in, path):
    answer = sign_in(ME).put("/api/student/guidance-path", json={"source": "explore", "path": copy.deepcopy(path)})
    assert answer.json()["success"] is True


def _claim(sign_in, school=SCHOOL):
    answer = sign_in(ME).post("/api/provisioning/students/claim", json={"code": f"CODE-{school}".upper()})
    assert answer.status_code == 200, answer.text


def _get(sign_in, page, school=SCHOOL):
    return sign_in(f"admin-{school}").get(f"/api/provisioning/students/{ME}/{page}")


def _names_seen(sign_in, school=SCHOOL):
    """Which programmes the path a school opens says anything about."""
    text = _get(sign_in, "guidance-path", school).text
    return {name for name in ("Sociology", "Law", "Nursing") if name in text}


def _keep_private(sign_in, school=SCHOOL):
    for scope in SCOPES:
        assert _stop(sign_in(ME), scope, school).status_code == 200


CARDS = {
    "secondary school": (SCHOOL, {}),
    "tutorial centre": (CENTRE, {"stage": "jamb", "label": None, "stream": None}),
}


@pytest.mark.parametrize("own", [None, MINE], ids=["no route yet", "a route of their own"])
@pytest.mark.parametrize("card", CARDS)
def test_claim_share_keep_private_and_share_again(fake, as_user, card, own):  # noqa: F811
    school, details = CARDS[card]
    if own:
        _choose(as_user, own)
    shell = _card(fake, school, **details)
    _guide(as_user, shell, MADE_BY_SCHOOL, school)
    _claim(as_user, school)

    # Claimed, not shared: nothing of the student's is open to the school.
    assert _school_sees(as_user, ME, school) == (ALL_SHUT, False)
    assert as_user(f"admin-{school}").get(f"/api/provisioning/students/{shell}/guidance-path").status_code == 404

    # Shared: all of it, at once. Nobody has saved again.
    _share(as_user(ME), school=school)
    assert _school_sees(as_user, ME, school) == (ALL_BUT_CARD, True)
    chosen = (own or MADE_BY_SCHOOL)["programme"]["name"]
    page = _get(as_user, "report.html", school).text
    assert chosen in page
    assert _names_seen(as_user, school) == {"Sociology", chosen}
    if own:  # the school's own route is still there, and can be printed as itself
        assert "Sociology" not in page
        kept = _get(as_user, "report.html?snapshot_id=school-route", school)
        assert "Sociology" in kept.text and "Hilltop University" in kept.text and "Nursing" not in kept.text

    _keep_private(as_user, school)
    assert _school_sees(as_user, ME, school) == (ALL_SHUT, False)
    before = copy.deepcopy(fake.tables["guidance_report_paths"])
    admin = as_user(f"admin-{school}")
    url = f"/api/provisioning/students/{ME}"
    assert admin.put(f"{url}/guidance-path", json={"path": MADE_BY_LAKE}).status_code == 404
    assert admin.patch(f"{url}/guidance", json={"chosen_direction": {"programme_id": "x"}}).status_code == 404
    assert _get(as_user, "report.html?snapshot_id=school-route", school).status_code == 404
    assert fake.tables["guidance_report_paths"] == before  # and the student keeps everything

    _share(as_user(ME), school=school)
    assert _school_sees(as_user, ME, school) == (ALL_BUT_CARD, True)
    assert _names_seen(as_user, school) == {"Sociology", chosen}


def test_a_card_without_guidance_still_opens_the_students_own_report(fake, as_user):  # noqa: F811
    _choose(as_user, MINE)
    _card(fake)
    _claim(as_user)
    _share(as_user(ME))
    assert _school_sees(as_user) == (ALL_BUT_CARD, True)
    assert "Nursing" in _get(as_user, "report.html").text


def test_the_direction_is_the_students_own_programme(fake, as_user):  # noqa: F811
    _choose(as_user, MINE)
    _guide(as_user, _card(fake), MADE_BY_SCHOOL)
    _claim(as_user)
    assert next(u for u in fake.tables["users"] if u["id"] == ME)["chosen_direction"] == {"programme_id": "p-nur"}


def test_each_of_two_schools_needs_its_own_yes(fake, as_user):  # noqa: F811
    _guide(as_user, _card(fake), MADE_BY_SCHOOL)
    _claim(as_user)
    _guide(as_user, _card(fake, LAKE), MADE_BY_LAKE, LAKE)
    _claim(as_user, LAKE)
    for school in (SCHOOL, LAKE):
        assert _school_sees(as_user, ME, school) == (ALL_SHUT, False)

    _share(as_user(ME))
    assert _school_sees(as_user, ME, SCHOOL) == (ALL_BUT_CARD, True)
    assert _school_sees(as_user, ME, LAKE) == (ALL_SHUT, False)
    # Sharing is of the whole saved path: the copy from the other school is in it.
    assert _names_seen(as_user) == {"Sociology", "Law"}
    page = _get(as_user, "report.html").text
    assert "Sociology" in page and "Law" not in page

    _share(as_user(ME), school=LAKE)
    _keep_private(as_user)
    assert _school_sees(as_user, ME, SCHOOL) == (ALL_SHUT, False)
    assert _school_sees(as_user, ME, LAKE) == (ALL_BUT_CARD, True)
    assert _names_seen(as_user, LAKE) == {"Sociology", "Law"}


def test_a_js_student_is_listed_after_sharing_but_has_no_guidance_to_open(fake, as_user):  # noqa: F811
    _choose(as_user, MINE)
    _card(fake, stage="js2", label="JS2", stream=None)
    _claim(as_user)
    assert _school_sees(as_user) == ([403, 403, 403, 404], False)
    _share(as_user(ME))
    assert _school_sees(as_user) == ([403, 403, 403, 409], True)
    assert _names_seen(as_user) == set()
    _keep_private(as_user)
    assert _school_sees(as_user) == ([403, 403, 403, 404], False)


@pytest.mark.parametrize("known, card, expected", [
    # A tutorial centre's card carries a stage and no class.
    ({}, (None, "jamb"), (None, "jamb")),
    ({"student_class": "SS3"}, (None, "jamb"), ("SS3", None)),
    ({"settings": {"provisionedUserType": "ss3"}}, (None, "jamb"), (None, "ss3")),
    # The class and the stage come together.
    ({"settings": {"provisionedUserType": "jamb"}}, ("SS 2 Gold", "ss2"), ("SS 2 Gold", "ss2")),
    ({}, ("SS2", None), ("SS2", None)),
])
def test_the_stage_a_card_carries(fake, as_user, known, card, expected):  # noqa: F811
    me = fake.tables["users"][0]
    me.update({**known, "settings": {"sound": True, **known.get("settings", {})}})
    _card(fake, label=card[0], stage=card[1])
    _claim(as_user)
    assert (me.get("student_class"), me["settings"].get("provisionedUserType")) == expected
    assert me["settings"]["sound"] is True


def test_a_claim_that_fails_puts_the_stage_back(fake, as_user, monkeypatch):  # noqa: F811
    _card(fake)

    def fail(*_a, **_k):
        raise RuntimeError("no answer")

    monkeypatch.setattr(reconcile, "_move_school_path", fail)
    assert as_user(ME).post("/api/provisioning/students/claim", json={"code": f"CODE-{SCHOOL}".upper()}).status_code == 500
    me = fake.tables["users"][0]
    assert me["settings"] == {"sound": True} and me.get("student_class") is None
