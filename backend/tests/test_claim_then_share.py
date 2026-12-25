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


UNIVERSITY = "university-1"
JS_TYPES = ("js1", "js2", "js3")
REFUSED = [403, 403, 403, 403]
# What each organisation's card can say about the student: (school, stage).
OTHER_CARDS = [(CENTRE, "jamb"), (CENTRE, "ss3"), (CENTRE, None), (UNIVERSITY, "undergraduate"), (UNIVERSITY, None)]


def _add_university(db):
    db.tables["schools"].append({"id": UNIVERSITY, "name": UNIVERSITY, "institution_type": "university"})
    db.tables["institution_members"].append({
        "user_id": f"admin-{UNIVERSITY}", "school_id": UNIVERSITY, "role": "owner", "seat_status": "active", "verified": True,
    })


def _signed_up_as(db, user_type, ss_class=None):
    db.tables["student_starting_points"].append({"id": "sp-1", "user_id": ME, "user_type": user_type, "ss_class": ss_class})


def _save_answers(sign_in, school):
    """What the school is told when it saves a path and a direction."""
    admin, url = sign_in(f"admin-{school}"), f"/api/provisioning/students/{ME}"
    return [
        admin.put(f"{url}/guidance-path", json={"path": copy.deepcopy(MADE_BY_LAKE)}).status_code,
        admin.patch(f"{url}/guidance", json={"chosen_direction": {"programme_id": "x"}}).status_code,
    ]


@pytest.mark.parametrize("school, stage", OTHER_CARDS)
@pytest.mark.parametrize("js", JS_TYPES)
def test_js_stages_are_for_secondary_schools_only(fake, as_user, js, school, stage):  # noqa: F811
    _add_university(fake)
    _signed_up_as(fake, js)
    _choose(as_user, MINE)
    assert _school_sees(as_user, ME, school) == (ALL_SHUT, False)  # not linked yet
    _card(fake, school, stage=stage, label=None, stream=None)
    _claim(as_user, school)
    me = next(u for u in fake.tables["users"] if u["id"] == ME)
    assert "provisionedUserType" not in me["settings"]
    before = copy.deepcopy(fake.tables["guidance_report_paths"])

    def refused():
        assert _school_sees(as_user, ME, school) == (REFUSED, False)
        assert _get(as_user, "report.html?snapshot_id=my-route", school).status_code == 403
        assert _get(as_user, "report.docx?snapshot_id=my-route", school).status_code == 403
        assert _save_answers(as_user, school) == [403, 403]
        assert fake.tables["guidance_report_paths"] == before

    refused()
    _share(as_user(ME), school=school)
    refused()
    _keep_private(as_user, school)
    refused()
    _share(as_user(ME), school=school)
    refused()
    assert me.get("chosen_direction") == {"programme_id": "p-nur"}


@pytest.mark.parametrize("starting_point, student_class", [
    ("js1", None), ("js2", None), ("js3", None), (None, "JS2"), (None, "JSS 3 Gold"),
])
@pytest.mark.parametrize("school, recorded", [
    (CENTRE, {"settings": {"provisionedUserType": "jamb"}}),
    (CENTRE, {"settings": {"provisionedUserType": "ss3"}}),
    (UNIVERSITY, {"student_class": "undergraduate"}),
])
def test_any_record_of_a_js_stage_is_enough(  # noqa: F811
    fake, as_user, starting_point, student_class, school, recorded,  # noqa: F811
):
    """Also when the account records another stage beside it, as one claimed in place can."""
    _add_university(fake)
    _choose(as_user, MINE)
    fake.tables["student_affiliations"].append({"id": "a", "student_id": ME, "school_id": school, "source": "provisioned"})
    me = next(u for u in fake.tables["users"] if u["id"] == ME)
    me.update(
        provenance="provisioned", claim_state="claimed", provisioning_school_id=school,
        chosen_direction={"programme_id": "p-nur"}, **recorded,
    )
    _share(as_user(ME), school=school)
    assert _school_sees(as_user, ME, school) == (ALL_BUT_CARD, True)
    if starting_point:
        _signed_up_as(fake, starting_point)
    else:
        me["student_class"] = student_class
    assert _school_sees(as_user, ME, school) == (REFUSED, False)
    assert _save_answers(as_user, school) == [403, 403]


def _no_starting_points(db, monkeypatch):
    table = type(db).table

    def unreadable(self, name):
        if name == "student_starting_points":
            raise RuntimeError("no answer")
        return table(self, name)

    monkeypatch.setattr(type(db), "table", unreadable)


def test_a_starting_point_that_cannot_be_read_keeps_the_centre_out(fake, as_user, monkeypatch):  # noqa: F811
    for school in (CENTRE, SCHOOL):
        card = _card(fake, school, **({"stage": "jamb", "label": None, "stream": None} if school == CENTRE else {}))
        _guide(as_user, card, MADE_BY_SCHOOL, school)
        with monkeypatch.context() as outage:
            _no_starting_points(fake, outage)
            url = f"/api/provisioning/students/{card}/guidance-path"
            answer = as_user(f"admin-{school}").get(url).status_code
        assert answer == (403 if school == CENTRE else 200)


def test_a_claim_waits_for_the_starting_point_to_be_readable(fake, as_user, monkeypatch):  # noqa: F811
    _signed_up_as(fake, "js1")
    _card(fake, CENTRE, stage="jamb", label=None, stream=None)
    before = copy.deepcopy(fake.tables["users"])
    with monkeypatch.context() as outage:
        _no_starting_points(fake, outage)
        answer = as_user(ME).post("/api/provisioning/students/claim", json={"code": f"CODE-{CENTRE}".upper()})
    assert answer.status_code == 500 and fake.tables["users"] == before
    _claim(as_user, CENTRE)
    assert _school_sees(as_user, ME, CENTRE) == (REFUSED, False)


@pytest.mark.parametrize("own, ss_class, school, stage, kept", [
    # The card says the same as the student: the school's record is kept.
    ("jamb", None, CENTRE, "jamb", True),
    ("ss3_secondary", None, CENTRE, "ss3", True),
    ("senior_secondary", "ss2", SCHOOL, "ss2", True),
    ("senior_secondary", None, SCHOOL, "ss2", True),
    ("js2", None, SCHOOL, "js2", True),
    # It says something else: what the student gave stays theirs.
    ("ss3_secondary", None, CENTRE, "jamb", False),
    ("jamb", None, CENTRE, "ss3", False),
    ("senior_secondary", "ss1", SCHOOL, "ss2", False),
    ("senior_secondary", None, CENTRE, "jamb", False),
    ("student", None, CENTRE, "jamb", False),
    ("graduate", None, CENTRE, "ss3", False),
    ("professional", None, CENTRE, "jamb", False),
    ("js1", None, SCHOOL, "ss2", False),
])
def test_the_stage_given_at_sign_up_is_the_students_own(fake, as_user, own, ss_class, school, stage, kept):  # noqa: F811
    _signed_up_as(fake, own, ss_class)
    _card(fake, school, stage=stage, label=None if school == CENTRE else f"{stage[:2].upper()} {stage[2]} Gold",
          stream="science" if stage == "ss2" else None)
    _claim(as_user, school)
    _choose(as_user, MINE)
    me = next(u for u in fake.tables["users"] if u["id"] == ME)
    assert me["settings"].get("provisionedUserType") == (stage if kept else None)
    _share(as_user(ME), school=school)
    opens = kept and not own.startswith("js")
    assert _get(as_user, "guidance-path", school).status_code == (200 if opens else 403)


@pytest.mark.parametrize("record", [
    {"student_class": "JS2"}, {"student_class": "JSS 3 Gold"}, {"settings": {"provisionedUserType": "js1"}}, "js3",
])
@pytest.mark.parametrize("kind, changes", [
    ("tutorial_centre", False), ("university", False), (None, False), ("", False), ("secondary_school", True),
])
def test_a_recorded_js_stage_is_changed_by_a_secondary_school_only(fake, as_user, monkeypatch, kind, changes, record):  # noqa: F811
    """What the school is told it transferred is its own card, whatever the student had."""
    next(row for row in fake.tables["schools"] if row["id"] == SCHOOL)["institution_type"] = kind
    me = next(u for u in fake.tables["users"] if u["id"] == ME)
    if record == "js3":
        _signed_up_as(fake, record)
    else:
        me.update(copy.deepcopy(record))
    before = (me.get("student_class"), me.get("stream"), me["settings"].get("provisionedUserType"))
    told = []
    merge = provisioning.merge_provisioned_into_student
    monkeypatch.setattr(provisioning, "merge_provisioned_into_student", lambda **k: told.append(merge(**k)))
    _card(fake, label="SS 2 Gold", stage="ss2")
    _claim(as_user)
    after = (me.get("student_class"), me.get("stream"), me["settings"].get("provisionedUserType"))
    assert after == (("SS 2 Gold", "science", None if record == "js3" else "ss2") if changes else before)
    assert told[0]["transferred_fields"] == ["stream", "student_class"]


@pytest.mark.parametrize("school, asked", [(CENTRE, 1), (SCHOOL, 2)])
def test_only_a_secondary_school_asks_a_js_student_to_share(fake, as_user, school, asked):  # noqa: F811
    _signed_up_as(fake, "js1")
    _card(fake, school, stage="jamb" if school == CENTRE else "js1", label=None, stream=None)
    _claim(as_user, school)
    fake.tables["users"].append({"id": "older", "claim_state": "claimed", "settings": {}})
    fake.tables["student_affiliations"].append({"id": "o", "student_id": "older", "school_id": school, "source": "provisioned"})
    answer = as_user(f"admin-{school}").post("/api/provisioning/consent-requests", json={"scope": "progress"})
    assert answer.json()["data"]["queued"] == asked
    told = {row["student_id"] for row in fake.tables["student_consent_requests"]}
    assert (ME in told) == (school == SCHOOL)


@pytest.mark.parametrize("record", [
    {"student_class": "JS2"}, {"student_class": "JSS 3 Gold"}, {"settings": {"provisionedUserType": "js1"}}, "starting point",
])
@pytest.mark.parametrize("kind, asked", [
    ("tutorial_centre", 1), ("university", 1), (None, 1), ("", 1), ("secondary_school", 2),
])
def test_any_record_of_a_js_stage_decides_who_may_ask_to_share(fake, as_user, kind, asked, record):  # noqa: F811
    """Also the class or the stage on the account alone, and an organisation whose type is not recorded."""
    next(row for row in fake.tables["schools"] if row["id"] == CENTRE)["institution_type"] = kind
    if record == "starting point":
        _signed_up_as(fake, "js3")
        record = {}
    fake.tables["users"] = [row for row in fake.tables["users"] if row["id"] != ME] + [
        {"id": ME, "claim_state": "claimed", "settings": {}, **record},
        {"id": "older", "claim_state": "claimed", "settings": {}, "student_class": "SS2"},
    ]
    fake.tables["student_affiliations"].extend(
        {"id": f"a-{who}", "student_id": who, "school_id": CENTRE, "source": "school_code"} for who in (ME, "older")
    )
    answer = as_user(f"admin-{CENTRE}").post("/api/provisioning/consent-requests", json={"scope": "progress"})
    assert answer.json()["data"]["queued"] == asked
    told = {row["student_id"] for row in fake.tables["student_consent_requests"]}
    assert told == ({ME, "older"} if asked == 2 else {"older"})


def test_versions_deleted_by_the_student_stay_deleted_when_they_take_the_schools_route(fake, as_user):  # noqa: F811
    fake.tables["guidance_report_paths"].append({
        "id": "mine", "student_id": ME, "path": {"deletedLearningPlanSnapshotIds": ["deleted-by-me"]}, "updated_at": "2026-12-01",
    })
    _guide(as_user, _card(fake), {**MADE_BY_SCHOOL, "learningPlanSnapshots": [
        {"snapshotId": "deleted-by-me", "stacks": []}, {"snapshotId": "still-here", "stacks": []},
    ]})
    _claim(as_user)
    stored = next(row for row in fake.tables["guidance_report_paths"] if row["student_id"] == ME)["path"]
    assert stored["programme"]["name"] == "Sociology"
    assert stored["deletedLearningPlanSnapshotIds"] == ["deleted-by-me"]
    assert [v["snapshotId"] for v in stored["learningPlanSnapshots"]] == ["still-here"]
