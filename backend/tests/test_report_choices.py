"""A report names a university beside the programme it was chosen for, and suits who it is for."""
import io
import json
import re
import zipfile

import pytest

import routes.career_routes as career
import routes.student_pipeline_routes as student
from services.guidance_report import resolve_guidance_report_context
from services.report_gen import ReportContext, build_report_html, build_report_docx
from tests.test_university_names import Service

UNI = {"id": "u-1", "name": "Example University"}
OTHER = {"id": "u-2", "name": "Second University"}
NURSING, LAW, LIB_A, LIB_B = "j-nursing", "j-law", "j-lib-a", "j-lib-b"
SUBJECTS = {NURSING: "Biology, Chemistry, Physics", LAW: "Literature in English, Government", LIB_A: "Any three", LIB_B: "Any three"}
START = {
    "user_type": "jamb", "preferred_institution_type": "university", "preferred_school_id": "u-1",
    "preferred_school_name": UNI["name"], "intended_jamb_programme_id": NURSING, "intended_programme_name": "Nursing",
}


def item(name, kind="skill", level="needed", **extra):
    return {"id": name, "name": name, "itemType": kind, "requirementLevel": level,
            "dataState": "source_backed", "sourceConfidence": "high", **extra}


def service(start=None, **tables):
    return Service(**{
        "student_starting_points": [{"user_id": "s1", **START, **(start or {})}],
        "schools": [{**UNI, "institution_type": "university"}, {**OTHER, "institution_type": "university"}],
        "jamb_programmes": [
            {"id": NURSING, "jamb_name": "Nursing"}, {"id": LAW, "jamb_name": "Law"},
            {"id": LIB_A, "jamb_name": "Library Science"}, {"id": LIB_B, "jamb_name": "LIBRARY SCIENCE"},
        ],
        "programme_mapping": [{"jamb_programme_id": LIB_B, "programme_id": "p-lib"}],
        "domains": [{"id": "d1", "domain_key": "D001", "name": "Care", "data_state": "source_backed"}],
        "domain_roles": [{"id": "r1", "role_key": "role-1", "role_name": "Nurse", "tier": "entry", "domain_id": "d1",
                          "essential_skills": ["Imported skill"], "optional_skills": []}],
        "role_tools": [{"role_key": "role-1", "tool_name": "Imported tool"}],
        "role_certifications": [{"role_key": "role-1", "name": "Imported certificate"}],
        "domain_certifications": [], "domain_tools": [], "domain_subgroups": [],
        **tables,
    })


@pytest.fixture(autouse=True)
def pages(monkeypatch):
    """What the programme page and the pages of a field and a role show."""
    monkeypatch.setattr(student, "_jamb_requirements_out", lambda _svc, jamb_id: {"utmeSubjects": SUBJECTS[jamb_id]})
    monkeypatch.setattr(student, "_attach_school_details", lambda rows: [
        {**rows[0], "universityUtmeSubjects": "English and Biology", "universityOlevelRequirement": "Five credits",
         "universityNote": f"Note of {rows[0]['schoolName']}.", "hasUniversityException": True}
    ])
    listed = {}
    monkeypatch.setattr(career, "_career_context_items", lambda _svc, *, context_level, context_key: listed.get((context_level, context_key), []))
    return listed


def word_text(content):
    with zipfile.ZipFile(io.BytesIO(content)) as docx:
        return re.sub(r"<[^>]+>", " ", docx.read("word/document.xml").decode("utf-8"))


def report(path, start=None, **tables):
    svc = service(start, **tables)
    full = resolve_guidance_report_context(svc, {"id": "s1", "username": "ada_1"}, {"path": path})
    ctx = ReportContext(student_name="ada_1", student_identity_label="Username", full_path=full, generated_on="2026-12-25")
    page = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"<style.*?</style>", "", build_report_html(ctx), flags=re.S)))
    return full, [page, word_text(build_report_docx(ctx))]


# ── The university belongs to the programme it was chosen for ─

@pytest.mark.parametrize("programme", [{"id": LAW, "name": "Law"}, {"id": "p-lib", "name": "Library Science"}])
def test_the_set_up_university_is_not_put_beside_another_programme(programme):
    full, texts = report({"programme": programme})
    assert not full["university"].get("name")
    assert full["attachedInstitution"]["institutionTypeLabel"] == "University in your set-up"
    for text in texts:
        assert "University in your set-up" in text and "University you chose" not in text
        assert f"{programme['name']} at" not in text and "Note of" not in text


@pytest.mark.parametrize("path", [{}, {"programme": {"id": NURSING, "name": "Nursing"}}, {"programme": {"name": "nursing"}}])
def test_the_set_up_university_goes_with_the_set_up_programme(path):
    full, texts = report(path)
    assert full["university"]["name"] == UNI["name"]
    for text in texts:
        assert "University you chose" in text and "University in your set-up" not in text


def test_a_university_chosen_on_the_route_goes_with_its_programme():
    full, texts = report({"programme": {"id": LAW, "name": "Law"}, "university": OTHER})
    assert full["university"]["name"] == OTHER["name"]
    assert all("University you chose" in text and "in your set-up" not in text for text in texts)


def test_two_programmes_of_one_name_are_not_one_choice():
    start = {"intended_jamb_programme_id": LIB_A, "intended_programme_name": "Library Science"}
    assert not report({"programme": {"id": LIB_B, "name": "LIBRARY SCIENCE"}}, start)[0]["university"].get("name")
    assert report({"programme": {"id": LIB_A, "name": "Library Science"}}, start)[0]["university"]["name"] == UNI["name"]


# ── The requirements of the programme page ───────────────────

@pytest.mark.parametrize("path", [{}, {"programme": {"name": "nursing"}}])
def test_a_choice_made_in_set_up_prints_the_requirements_of_the_programme_page(path):
    for text in report(path)[1]:
        assert "Biology, Chemistry, Physics" in text and "Five credits" in text and "Note of Example University." in text
        assert "not available for this selection" not in text


def test_without_a_university_only_the_national_subjects_are_printed():
    for text in report({"programme": {"id": LAW, "name": "Law"}})[1]:
        assert "Literature in English, Government" in text and "Five credits" not in text


def test_a_curriculum_programme_prints_the_subjects_of_its_own_jamb_programme(monkeypatch):
    monkeypatch.setitem(SUBJECTS, LIB_B, "Subjects of the second")
    assert "Subjects of the second" in report({"programme": {"id": "p-lib", "name": "Library Science"}})[1][0]


@pytest.mark.parametrize("programme", [{"id": "p-x", "name": "Library Science"}, {"name": "Library Science"}])
def test_two_programmes_of_one_name_without_a_record_of_which_are_not_guessed_at(monkeypatch, programme):
    monkeypatch.setitem(SUBJECTS, LIB_A, "Subjects of the first")
    monkeypatch.setitem(SUBJECTS, LIB_B, "Subjects of the second")
    full, texts = report({"programme": programme})
    assert full["requirements"] == {} and full["universityRequirements"] == {}
    for text in texts:
        assert "Library Science" in text and "Subjects of the" not in text
    assert "not available for this selection" in texts[0]


def test_requirements_kept_with_the_route_are_not_replaced():
    text = report({"programme": {"id": LAW, "name": "Law"}, "university": OTHER, "requirements": {"utmeSubjects": "Kept subjects"}})[1][0]
    assert "Kept subjects" in text and "Government" not in text


def test_the_report_still_prints_when_the_requirements_cannot_be_read(monkeypatch):
    def broken(*_args):
        raise RuntimeError("down")

    monkeypatch.setattr(student, "_jamb_requirements_out", broken)
    assert "not available for this selection" in report({})[1][0]


# ── One rule for reviewed skills and tools ───────────────────

ROLE_PATH = {"domains": [{"id": "D001", "name": "Care"}], "roles": [{"id": "role-1", "name": "Nurse", "domainId": "D001"}]}


def test_imported_lists_that_the_role_page_does_not_show_are_not_printed():
    for text in report(ROLE_PATH)[1]:
        assert "Nurse" in text and "Imported" not in text and "What to focus on next" not in text
    assert "No reviewed skills, tools or credentials are listed for Nurse yet." in report(ROLE_PATH)[1][0]


def test_the_reviewed_items_of_the_role_page_are_printed(pages):
    pages["role", "role-1"] = [
        item("Care planning"), item("Ward reading", level="optional"), item("Chart", "tool"), item("Licence", "certification"),
        item("Loose claim", sourceConfidence="unsourced"), item("Draft claim", dataState="review_only"),
    ]
    pages["domain", "D001"] = [item("Hygiene")]
    full, texts = report(ROLE_PATH)
    role = full["domains"][0]["roles"][0]
    assert role["skills"] == {"essential": ["Care planning"], "supplementary": ["Ward reading"]}
    assert [row["name"] for row in role["tools"]] == ["Chart"]
    assert [row["name"] for row in role["certifications"]] == ["Licence"]
    for text in texts:
        for name in ("Care planning", "Ward reading", "Chart", "Licence", "Hygiene"):
            assert name in text, name
        assert "Loose claim" not in text and "Draft claim" not in text and "Imported" not in text


def test_an_area_prints_its_own_reviewed_items(pages):
    """The key of the area page: the field, then the area's own code."""
    pages["subgroup", "D001|sg:22"] = [item("Wound care"), item("Monitor", "tool")]
    pages["subgroup", "D001|sg:32"] = [item("Of the other area")]
    path = {"domains": [{"id": "D001", "name": "Care"}], "subgroups": [{"id": "sg-1", "name": "Hospital care", "domainId": "D001"}]}
    full, texts = report(path, domain_subgroups=[
        {"id": "sg-1", "domain_id": "d1", "label": "Hospital care", "isco_submajor": "22"},
        {"id": "sg-2", "domain_id": "d1", "label": "Other care", "isco_submajor": "32"},
    ])
    [area] = full["domains"][0]["subgroups"]
    assert area["skills"] == ["Wound care"] and [row["name"] for row in area["tools"]] == ["Monitor"]
    for text in texts:
        assert "Hospital care" in text and "Wound care" in text and "Of the other area" not in text


def test_a_social_sciences_role_prints_the_reviewed_tasks_of_its_role_page(monkeypatch, pages):
    asked = []
    monkeypatch.setattr(career, "d078_role_context_items", lambda key: asked.append(key) or [
        item("Plan an interview", itemKey="plan-an-interview"),
    ])
    pages["role", "D078|researcher"] = [item("Read a survey", itemKey="read-a-survey")]
    full, texts = report(
        {"domains": [{"id": "D078", "name": "Social Sciences"}], "roles": [{"id": "D078|researcher", "name": "Researcher", "domainId": "D078"}]},
        domains=[{"id": "d78", "domain_key": "D078", "name": "Social Sciences", "data_state": "source_backed"}],
        domain_roles=[{"id": "r78", "role_key": "D078|researcher", "role_name": "Researcher", "tier": "entry", "domain_id": "d78"}],
    )
    assert asked == ["D078|researcher"]
    [role] = full["domains"][0]["roles"]
    assert sorted(role["skills"]["essential"]) == ["Plan an interview", "Read a survey"]
    assert all("Plan an interview" in text and "Read a survey" in text for text in texts)


# ── A choice saved with the page codes of its source ─────────

CODED = "MASS COMMUNICATION — P12, P13, P14"


@pytest.mark.parametrize("learner", ["jamb", "graduate"])
def test_an_older_choice_prints_without_page_codes(learner):
    path = {
        "programme": {"id": LAW, "name": CODED, "sourceLocator": "CCMAS — P12"},
        "programmes": [{"programme": {"id": LAW, "name": CODED}, "university": OTHER}],
        "university": OTHER,
    }
    saved = json.dumps(path)
    full, texts = report(path, {"user_type": learner, "intended_jamb_programme_id": None, "intended_programme_name": CODED})
    assert json.dumps(path) == saved
    assert full["programme"]["name"] == "MASS COMMUNICATION" and full["programme"]["sourceLocator"] == "CCMAS — P12"
    for text in texts:
        assert "MASS COMMUNICATION" in text and "P12" not in text and "P14" not in text


def test_the_learners_own_report_is_headed_without_page_codes(monkeypatch):
    svc = service({"intended_programme_name": CODED, "intended_jamb_programme_id": None}, users=[{"id": "s1", "username": "ada_1"}])
    monkeypatch.setattr(student, "_svc", lambda: svc)
    monkeypatch.setattr(student, "_users", lambda: svc.table("users"))
    assert student._current_guidance_report_context({"id": "s1"}).programme_name == "MASS COMMUNICATION"


# ── Who the report is for ────────────────────────────────────

ENTRY = ("Subjects you entered", "Admission requirements", "Subject check status")


@pytest.mark.parametrize("learner, title", [("graduate", "Graduate Guidance Summary"), ("professional", "Professional Guidance Summary")])
def test_somebody_who_has_finished_gets_no_admission_sections(learner, title):
    path = {**ROLE_PATH, "subjects": {"olevel": ["Biology"]}, "requirements": {"utmeSubjects": "Kept"}}
    for text in report(path, {"user_type": learner})[1]:
        assert title in text and "Programme you completed" in text and "Nurse" in text
        assert "Student Guidance Summary" not in text and "University you chose" not in text
        assert not [heading for heading in ENTRY if heading in text]
        assert "Programmes you saved" not in text and "Current guidance path" not in text


def test_another_programme_of_the_completed_name_is_still_a_saved_choice():
    start = {"user_type": "graduate", "intended_jamb_programme_id": LIB_A, "intended_programme_name": "Library Science"}
    for saved, listed in ((LIB_A, False), (LIB_B, True)):
        page, word = report({"programme": {"id": saved, "name": "Library Science"}}, start)[1]
        assert ("Programmes you saved" in page, "Programme and university" in word) == (listed, listed)


@pytest.mark.parametrize("learner, words", [
    ("graduate", "The programme you completed may already cover part of this preparation."),
    ("professional", "Your work and training may already cover part of this preparation."),
    ("student", "You already have partial preparation from your programme and primary domain."),
])
def test_the_preparation_so_far_suits_the_reader(learner, words):
    assert words in report(ROLE_PATH, {"user_type": learner})[1][0]


def test_a_graduate_who_saved_another_programme_sees_both_named_for_what_they_are():
    text = report({"programme": {"id": LAW, "name": "Law"}, "university": OTHER}, {"user_type": "graduate"})[1][0]
    assert re.search(r"Programme you completed\W+Nursing", text) and re.search(r"Programmes you saved\W+Law", text)
    assert re.search(r"University\W+Example University", text) and re.search(r"University you chose\W+Second University", text)


def test_an_undergraduate_gets_only_the_sections_with_something_in_them():
    assert all(not [h for h in ENTRY if h in text] for text in report({}, {"user_type": "student"})[1])
    for text in report({"subjects": {"olevel": ["Biology"]}}, {"user_type": "student"})[1]:
        assert "Subjects you entered" in text and "Admission requirements" not in text


def test_a_candidate_keeps_every_section():
    page, word = report({})[1]
    assert all(heading in text for heading in ENTRY for text in (page, word))
    assert "Programmes you saved" in page and "Programme and university" in word and "Programme you completed" not in page


@pytest.mark.parametrize("username, names, label", [
    ("Gina Obi", {"first_name": "Gina", "last_name": "Obi"}, None),
    ("Ada", {"first_name": "Ada", "last_name": None}, None),
    ("gina_obi", {"first_name": "Gina", "last_name": "Obi"}, "Username"),
])
def test_only_a_username_is_called_one(monkeypatch, username, names, label):
    svc = service(users=[{"id": "s1", "username": username}])
    monkeypatch.setattr(student, "_svc", lambda: svc)
    monkeypatch.setattr(student, "_users", lambda: svc.table("users"))
    page = build_report_html(student._current_guidance_report_context({"id": "s1", **names}))
    assert username in page and ("Username" in page) is bool(label)


def test_a_full_name_printed_by_staff_is_not_called_a_username():
    ctx = ReportContext(student_name="Gina Obi", student_identity_label="Username", full_path={"programme": {"name": "Law"}})
    assert "Username" not in build_report_html(ctx)
