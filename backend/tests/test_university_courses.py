"""Courses, notes and rules under the approved university names, for every school and course of the committed seed."""

import asyncio
from collections import defaultdict
from functools import lru_cache

import pytest
from fastapi import HTTPException

import routes.learning_analytics_routes as analytics
import routes.provisioning_routes as prov
import services.guidance_report as report
import university_names as un
from routes import student_pipeline_routes as spr
from tests.test_held_university_rules import _Database, _database, _subjects
from tests.test_university_names import Query, Service
from tests.test_university_requirement_sources import EXCEPTIONS, OPTIONS

SAME = [name for name in un.SECOND_SPELLINGS]


@lru_cache(maxsize=None)
def _school_rows():
    return {row["name"]: row for row in _database().rows["schools"]}


@lru_cache(maxsize=None)
def _seen_as():
    """{row id: id of the school it is shown as, None for a row that is not a school}"""
    ids = {name: row["id"] for name, row in _school_rows().items()}
    return {
        school_id: None if name in un.HIDDEN_NAMES else ids[un.SECOND_SPELLINGS.get(name, name)]
        for name, school_id in ids.items()
    }


def _spellings(name):
    main = un.SECOND_SPELLINGS.get(name, name)
    return [main, *(other for other, of in un.SECOND_SPELLINGS.items() if of == main)]


@pytest.fixture(autouse=True)
def cache(monkeypatch):
    kept = {}
    monkeypatch.setattr(spr, "_svc", _database)
    monkeypatch.setattr(spr, "get_json", kept.get)
    monkeypatch.setattr(spr, "set_json", lambda key, value, _ttl: kept.__setitem__(key, value))
    return kept


def _real(response):
    assert response.data["status"] == "real", response.data
    return response.data["data"]


def _school_programmes(school_id, faculty=None):
    return _real(asyncio.run(spr.get_school_programmes(school_id, q=None, faculty=faculty)))


def _course(name):
    return next(row["id"] for row in _database().rows["jamb_programmes"] if row["jamb_name"] == name)


# --- one course -------------------------------------------------------------


def test_every_course_lists_each_university_once_by_its_full_name():
    expected = defaultdict(set)
    recorded = defaultdict(set)
    for row in _database().rows["school_programmes"]:
        recorded[row["jamb_programme_id"]].add(row["school_id"])
        if _seen_as()[row["school_id"]]:
            expected[row["jamb_programme_id"]].add(_seen_as()[row["school_id"]])
    names = {row["id"]: un.full_name(row) for row in _school_rows().values()}
    assert len(recorded) == 420
    for course in recorded:
        shown = _real(spr.get_jamb_programme_schools(course))
        assert shown, f"{course} has no university left"
        assert len(shown) == len(expected[course])
        assert {row["schoolId"]: row["schoolName"] for row in shown} == {key: names[key] for key in expected[course]}


def test_the_previews_of_a_course_search_count_the_same_universities(monkeypatch):
    rows = _database().rows
    monkeypatch.setitem(rows, "v_jamb_programme_details", [
        {"jamb_programme_id": row["id"], "jamb_name": row["jamb_name"]} for row in rows["jamb_programmes"]
    ])
    found = _real(asyncio.run(spr.search_jamb_programmes(q=None, limit=80)))
    assert len(found) == 80
    for item in found:
        shown = _real(spr.get_jamb_programme_schools(item["jambProgrammeId"]))
        assert item["schoolCount"] == len(shown), item["jambName"]
        assert set(item["schoolNames"]) <= {row["schoolName"] for row in shown}


def test_a_listed_school_is_not_left_out_because_its_name_looks_like_a_course(monkeypatch):
    monkeypatch.setattr(spr, "_looks_like_programme_label", lambda *_args: True)
    rows = [{"school_name": name, "jamb_name": "Law"} for name in ("COVENANT", "Covenant University, Ota", "PETROLEUM")]
    assert spr._filter_user_facing_school_rows(rows, _database()) == rows[:2]


# --- one school -------------------------------------------------------------


def test_every_school_has_the_courses_of_all_its_rows_once():
    courses = defaultdict(set)
    faculty = {row["id"]: row["jamb_faculty"] for row in _database().rows["jamb_programmes"]}
    for row in _database().rows["school_programmes"]:
        courses[row["school_id"]].add(row["jamb_programme_id"])
    own = 0
    for name, school in _school_rows().items():
        joined = set().union(*(courses[_school_rows()[spelling]["id"]] for spelling in _spellings(name)))
        shown = _school_programmes(school["id"])
        if name in un.HIDDEN_NAMES:
            # Left out of every list. Read by its own id it shows its own courses, or none when
            # its name is only part of a programme title.
            assert {row["jambProgrammeId"] for row in shown} in (joined, set()), name
            assert {row["schoolName"] for row in shown} <= {name}
            own += bool(shown)
            continue
        assert len(shown) == len(joined) and {row["jambProgrammeId"] for row in shown} == joined, name
        # The full name and the main school's id, also when an account is linked to the other row.
        assert {row["schoolName"] for row in shown} <= {un.full_name(school)}
        assert {row["schoolId"] for row in shown} <= {_seen_as()[school["id"]]}
        faculties = _real(asyncio.run(spr.get_school_faculties(school["id"])))
        assert {row["name"] for row in faculties} == {faculty[course] for course in joined if faculty[course]}
    assert own > 33  # the joined rows and more


def test_no_recorded_note_of_a_second_spelling_is_lost_or_moved_to_another_school():
    notes = defaultdict(list)
    for row in _database().rows[EXCEPTIONS]:
        if row["exam_type"] != "direct_entry":
            notes[row["school_id"], row["jamb_programme_id"]].append(row["requirement_text"])
    checked = 0
    for name in SAME:
        ids = [_school_rows()[spelling]["id"] for spelling in _spellings(name)]
        for item in _school_programmes(ids[0]):
            recorded = [text for row_id in ids for text in notes[row_id, item["jambProgrammeId"]]]
            shown = item["universityRequirementExceptions"]
            wanted = {spr._without_direct_entry(text) for text in recorded} - {None, ""}
            assert {row["text"] for row in shown} >= wanted, (name, item["jambName"])
            checked += len(wanted)
    assert checked > 100


def test_the_remarks_of_both_rows_of_a_course_are_kept():
    remarks = {
        (row["school_id"], row["jamb_programme_id"]): spr._clean_text(row["remarks"]) or ""
        for row in _database().rows["school_programmes"]
    }
    direct_entry = {row["requirement_text"] for row in _database().rows[EXCEPTIONS] if row["exam_type"] == "direct_entry"}
    from_the_second = 0
    for name in sorted({un.SECOND_SPELLINGS[spelling] for spelling in SAME}):
        main, *others = [_school_rows()[spelling]["id"] for spelling in _spellings(name)]
        for item in _school_programmes(main):
            course = item["jambProgrammeId"]
            [detail] = spr._attach_school_details([{"schoolId": main, "jambProgrammeId": course}], set(), set())
            shown = (detail["universityNote"] or "").split(" | ")
            for school in (main, *others):
                for part in set(remarks.get((school, course), "").split(" | ")) - direct_entry:
                    # The Direct Entry words of a remark are left out for every school.
                    if part and spr._without_direct_entry(part):
                        assert spr._without_direct_entry(part) in shown, (name, item["jambName"], part)
                        from_the_second += school != main and part not in remarks.get((main, course), "")
    assert from_the_second >= 10, from_the_second


def test_two_different_rules_for_one_course_are_both_shown():
    main, second = (_school_rows()[name]["id"] for name in ("KSUSTA", "KSUSTAA"))
    course = _course("Computer Science")
    recorded = [
        next(r for r in _database().rows["school_programmes"] if (r["school_id"], r["jamb_programme_id"]) == (school, course))
        for school in (main, second)
    ]
    for shown in (
        next(row for row in _school_programmes(second) if row["jambProgrammeId"] == course),
        next(row for row in _real(spr.get_jamb_programme_schools(course)) if row["schoolId"] == main),
    ):
        for column, key in (("utme_subjects", "universityUtmeSubjects"), ("olevel_requirement", "universityOlevelRequirement")):
            assert recorded[0][column] != recorded[1][column]
            if "utmeSubjects" in shown:
                assert shown[{"utme_subjects": "utmeSubjects", "olevel_requirement": "olevelRequirement"}[column]] == shown[key]
            assert shown[key] == (
                f"2 different rules are recorded. (1) {recorded[0][column]} (2) {recorded[1][column]}"
            )


def test_only_one_course_has_rules_that_differ():
    rules = defaultdict(set)
    for row in _database().rows["school_programmes"]:
        if _seen_as()[row["school_id"]]:
            for column in ("utme_subjects", "olevel_requirement"):
                if spr._clean_text(row[column]):
                    rules[_seen_as()[row["school_id"]], row["jamb_programme_id"], column].add(spr._clean_text(row[column]))
    course = _course("Computer Science")
    assert {key[:2] for key, texts in rules.items() if len(texts) > 1} == {(_school_rows()["KSUSTA"]["id"], course)}


# --- subject match ----------------------------------------------------------


def _every_subject():
    return {spr._normalise_subject(name) for name in _subjects().values()}


@pytest.mark.parametrize("exam", ["utme", "olevel"])
def test_a_university_match_names_only_listed_schools(exam):
    matches = spr._match_verified_school_subject_options(_every_subject(), exam_type=exam)
    listed = {main for main in _seen_as().values() if main}
    assert matches and {row["universityMatchSchoolId"] for row in matches} <= listed


def test_a_rule_answers_to_every_row_id_of_its_school_and_to_no_joined_row():
    rules = [o for o in _database().rows[OPTIONS] if o["rule_scope"] == "full"]
    names = {row["id"]: name for name, row in _school_rows().items()}
    joined = [o for o in rules if names[o["school_id"]] in un.HIDDEN_NAMES]
    assert {names[o["school_id"]] for o in joined} == {"MINNA AND ABSU"}
    for school in {o["school_id"] for o in rules if names[o["school_id"]] in un.SECOND_SPELLINGS}:
        main = _seen_as()[school]
        assert spr._verified_school_programme_rule_keys(school) == spr._verified_school_programme_rule_keys(main)
        for exam in ("utme", "olevel"):
            assert [
                {**row, "universityMatchSchoolId": main}
                for row in spr._match_verified_school_subject_options(_every_subject(), exam_type=exam, school_id=school)
            ] == spr._match_verified_school_subject_options(_every_subject(), exam_type=exam, school_id=main)


def test_an_unclear_note_on_one_row_holds_the_rule_of_the_other():
    # REDEEMER'S has a rule for Chemistry that was read in full; REDEEMERS has a note that was not.
    second, main = (_school_rows()[name]["id"] for name in ("REDEEMER'S", "REDEEMERS"))
    course = _course("Chemistry")
    assert any((o["school_id"], o["jamb_programme_id"]) == (second, course) for o in _database().rows[OPTIONS])
    for school in (second, main):
        [item] = spr._attach_school_details(
            [{"schoolId": school, "jambProgrammeId": course}], _every_subject(), _every_subject(),
        )
        assert (item["schoolId"], item["universityEligibilityStatus"]) == (main, "needs_confirmation")
        for exam, courses in spr._verified_school_programme_rule_keys(school).items():
            assert course not in courses, exam


@pytest.mark.parametrize("held_on, rule_on", [("ESUT", "ESUTECH"), ("ESUTECH", "ESUT")])
def test_a_note_holds_the_rule_whichever_row_has_it(monkeypatch, held_on, rule_on):
    ids = {name: _school_rows()[name]["id"] for name in ("ESUT", "ESUTECH")}
    rule = {
        "id": "rule", "exception_id": "read", "school_id": ids[rule_on], "jamb_programme_id": "course",
        "exam_type": "olevel", "rule_scope": "full", "min_required": 1, "condition_text": None,
        "source_text": "English Language. DIRECT ENTRY: accepts ND.", "pass_required_codes": [],
    }
    notes = [
        {"id": "read", "school_id": ids[rule_on], "jamb_programme_id": "course", "exam_type": "olevel", "parse_status": "parsed"},
        {"id": "held", "school_id": ids[held_on], "jamb_programme_id": "course", "exam_type": "olevel", "parse_status": "needs_review"},
    ]
    rows = {"schools": list(_school_rows().values()), OPTIONS: [rule], EXCEPTIONS: notes}
    monkeypatch.setattr(spr, "_svc", lambda: _Database(rows))
    assert spr._verified_school_programme_rule_keys(ids["ESUT"]).get("olevel", set()) == set()
    rows[EXCEPTIONS] = notes[:1]
    assert spr._verified_school_programme_rule_keys(ids["ESUT"])["olevel"] == {"course"}
    # The rule is the main school's then, also in a match over all schools and on the course page.
    rows["school_programme_subject_option_items"] = [{
        "option_id": "rule", "requirement_role": "compulsory", "group_key": None, "min_from_group": None,
        "distinct_group_key": None, "subject_catalog": {"code": "ENG", "name": "English Language"},
    }]
    english = {spr._normalise_subject("English Language")}
    [match] = spr._match_verified_school_subject_options(english, exam_type="olevel")
    assert match["universityMatchSchoolId"] == ids["ESUTECH"]
    assert match["requirementText"] == "English Language."
    [item] = spr._attach_school_details([{"schoolId": ids["ESUTECH"], "jambProgrammeId": "course"}], english, english)
    assert len(item["universityStructuredSubjectRules"]) == 1


def _match(subjects, olevel, school_id=None):
    names = _subjects()
    return _real(asyncio.run(spr.programmes_by_subjects(
        subjects=",".join(names[code] for code in subjects.split()),
        olevel_subjects=",".join(names[code] for code in olevel.split()),
        exam_type="combined", stream=None, school_id=school_id, limit=2000,
    )))


@pytest.fixture(scope="module")
def science():
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(spr, "_svc", _database)
        patch.setattr(spr, "get_json", lambda _key: None)
        patch.setattr(spr, "set_json", lambda *_args: None)
        yield _match("ENG PHY CHEM BIO", "ENG MATH PHY CHEM BIO")


def test_a_subject_search_shows_each_university_once_by_its_full_name(science):
    names = {row["id"]: un.full_name(row) for row in _school_rows().values()}
    offers = [offer for row in science for offer in row["schoolOfferings"]]
    assert len(science) > 50 and len(offers) > 1000
    for row in science:
        ids = [offer["schoolId"] for offer in row["schoolOfferings"]]
        assert len(ids) == len(set(ids)), row["jambName"]
    assert {offer["schoolId"] for offer in offers} <= {main for main in _seen_as().values() if main}
    assert all(offer["schoolName"] == names[offer["schoolId"]] for offer in offers)


@pytest.mark.parametrize("second", ["REDEEMER'S", "KBSUST"])
def test_a_subject_search_for_either_row_of_a_school_is_the_same(second):
    rows = _school_rows()
    subjects = ("ENG PHY CHEM BIO", "ENG MATH PHY CHEM BIO")
    found = _match(*subjects, rows[second]["id"])
    assert found and found == _match(*subjects, rows[un.SECOND_SPELLINGS[second]]["id"])


def test_a_subject_match_quotes_the_recorded_requirement(science):
    national = {row["source_text"] for row in _database().rows["programme_subject_options"]}
    recorded = national | {spr._without_direct_entry(row["source_text"]) for row in _database().rows[OPTIONS]}
    quoted = [row[key] for row in science for key in ("requirementText", "olevelRequirementText") if row.get(key)]
    assert len(quoted) > 50 and set(quoted) <= recorded
    rules = spr._match_verified_school_subject_options(_every_subject(), exam_type="utme")
    texts = {spr._without_direct_entry(row["source_text"]) for row in _database().rows[OPTIONS]}
    assert rules and all(row["requirementText"] in texts for row in rules)
    assert not any("direct entry" in row["requirementText"].lower() for row in rules)


# --- when the names cannot be read ------------------------------------------


def test_a_list_made_without_the_second_spellings_is_not_kept(monkeypatch, cache):
    broken = _Database(_database().rows, unreadable={"schools"})
    monkeypatch.setattr(spr, "_svc", lambda: broken)
    school = _school_rows()["COVENANT"]["id"]
    answer = asyncio.run(spr.get_school_programmes(school, q=None, faculty=None))
    assert answer.data["status"] == "coming_soon" and cache == {}


# --- saved choices and links ------------------------------------------------


@pytest.mark.parametrize("saved, shown", [
    ("LASU", "Lagos State University, Ojo"), ("CONVENAT", "Covenant University, Ota"),
    ("Bayero University, Kano (second course list: International Studies)", "Bayero University, Kano"),
    ("ABUAD AND OOU", "ABUAD AND OOU"), ("My own college", "My own college"), (None, None),
])
def test_a_saved_university_is_shown_by_its_full_name_and_keeps_its_id(saved, shown):
    row = {"id": "p", "preferred_school_id": "s", "preferred_school_name": saved, "preferred_institution_type": "university"}
    profile = spr._profile_out(row, [])
    assert (profile["preferredSchoolId"], profile["preferredSchool"], profile["schoolName"]) == ("s", shown, shown)


def test_a_saved_secondary_school_keeps_its_own_name():
    row = {"id": "p", "preferred_school_name": "JOS", "preferred_institution_type": "secondary_school"}
    assert spr._profile_out(row, [])["schoolName"] == "JOS"


def test_a_report_names_the_university_in_full():
    assert report._report_institution({"name": "LASU"}, "university")["name"] == "Lagos State University, Ojo"
    assert report._report_institution({"name": "LASU"}, "secondary_school")["name"] == "LASU"


def test_the_route_of_a_report_names_the_university_in_full():
    saved = {"path": {"university": {"id": "s", "name": "LASU"}, "programme": {"id": "p", "name": "Law"}}}
    context = report.resolve_guidance_report_context(_Database({}), {"id": "me"}, saved, None)
    assert context["university"] == {"id": "s", "name": "Lagos State University, Ojo"}


def test_an_organisation_of_a_second_spelling_is_named_by_its_main_school(monkeypatch):
    row = {"id": "row", "name": "ESUT", "institution_type": "university", "school_code": "ABC"}
    service = Service(schools=[row], student_affiliations=[])
    monkeypatch.setattr(prov, "_svc", lambda: service)
    assert prov._school_name("row") == "Enugu State University of Science and Technology"
    assert prov._consent_request_out({"school_id": "row"}, row)["school_name"] == prov._school_name("row")
    assert prov._consent_request_out({"school_id": "gone"})["school_name"] is None


def test_a_learner_links_to_such_a_row_and_sees_the_main_schools_name(monkeypatch):
    row = {"id": "row", "name": "ESUT", "institution_type": "university", "school_code": "ABC"}
    service = Service(schools=[row], student_affiliations=[])
    monkeypatch.setattr(Query, "upsert", lambda self, new, **_k: self.insert(new), raising=False)
    monkeypatch.setattr(spr, "_svc", lambda: service)
    monkeypatch.setattr(prov, "_svc", lambda: service)
    full, me = "Enugu State University of Science and Technology", {"id": "me"}
    linked = _real(asyncio.run(spr.affiliate_with_school_code(spr.SchoolCodeIn(code="abc"), me)))
    assert (linked["schoolId"], linked["schoolName"]) == ("row", full)
    answer = asyncio.run(prov.affiliate(prov.AffiliateRequest(school_code="ABC"), me))
    assert (answer.data["school_id"], answer.data["school_name"]) == ("row", full) and full in answer.message
    service.tables["student_affiliations"] = [{"id": "a", "student_id": "me", "schools": row}]
    assert [item["schoolName"] for item in _real(asyncio.run(spr.my_affiliations(me)))] == [full]


def test_the_analytics_school_list_uses_the_full_name(monkeypatch):
    rows = [{"id": "row", "name": "ESUT", "institution_type": "university"}]
    monkeypatch.setattr(analytics, "_service", lambda: Service(schools=rows))
    monkeypatch.setattr(analytics, "_verified_seat_rows", lambda _user: [{"school_id": "row"}])
    assert [row["school_name"] for row in analytics._verified_school_memberships("me")] == [
        "Enugu State University of Science and Technology"
    ]


# --- adding a school --------------------------------------------------------


def _register(service, monkeypatch, name, institution_type="university", address=None):
    monkeypatch.setattr(spr, "_svc", lambda: service)
    payload = spr.InstitutionRegisterIn(name=name, institutionType=institution_type, address=address)
    return asyncio.run(spr.register_school(payload, {"id": "me"}))


def test_a_name_that_is_not_offered_is_refused_and_not_added(monkeypatch):
    for name in [*un.HIDDEN_NAMES, *un.SECOND_SPELLINGS]:
        service = Service()
        before = len(service.tables["schools"])
        with pytest.raises(HTTPException) as refused:
            _register(service, monkeypatch, name.lower())
        assert refused.value.status_code == 409
        assert refused.value.detail == un.unlisted_message({"name": name, "institution_type": "university"})
        assert len(service.tables["schools"]) == before


def test_a_listed_school_typed_in_full_is_that_school(monkeypatch):
    service = Service()
    before = [dict(row) for row in service.tables["schools"]]
    written = []
    monkeypatch.setattr(Query, "update", lambda self, changes: written.append(changes) or self)
    for name, full in un.FULL_NAMES.items():
        for typed in (name, full, full.upper().replace(",", "")):
            answer = _register(service, monkeypatch, typed, address="1 Some Road").data["data"]
            assert (answer["id"], answer["name"], answer["created"]) == (_school_rows()[name]["id"], full, False), typed
    # Nothing is added, and an address someone typed is not written on a listed school.
    assert service.tables["schools"] == before and written == []


def test_a_name_without_its_town_is_matched_only_when_it_is_one_school(monkeypatch):
    service = Service()
    assert _register(service, monkeypatch, "Covenant University").data["data"]["name"] == "Covenant University, Ota"
    assert un.school_named("Usmanu Danfodiyo University") == "UDU"  # not its e-learning code
    assert un.school_named("Federal University") is None
    assert un.school_named("Federal College of Education") is None


def test_a_secondary_school_with_the_name_of_a_university_can_be_added(monkeypatch):
    answer = _register(Service(), monkeypatch, "University of Lagos", "secondary_school").data["data"]
    assert answer["created"] and answer["name"] == "University of Lagos"
