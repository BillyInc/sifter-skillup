"""The printed report uses words, names only what it shows, and says nothing untrue."""
import io
import re
import zipfile

import pytest

from services.guidance_report import _report_institution, resolve_guidance_report_context
from services.report_gen import ReportContext, build_report_docx, build_report_html


def _texts(path=None, **context):
    ctx = ReportContext(student_name="Ada", full_path=path or {}, **context)
    page = re.sub(r"<style>.*?</style>", "", build_report_html(ctx), flags=re.S)
    with zipfile.ZipFile(io.BytesIO(build_report_docx(ctx))) as docx:
        word = docx.read("word/document.xml").decode()
    return page, word


def _rows(path):
    page, word = _texts(path)
    printed = dict(re.findall(r"<div class='row'><strong>(.*?)</strong><span>(.*?)</span>", page))
    lines = re.findall(r"<w:t[^>]*>(.*?)</w:t>", word)
    assert all(f"{label}: {value}" in lines for label, value in printed.items() if "subjects" not in label or "UTME subjects" in label and ":" in value), printed
    return printed


CONTEXT = [
    ({"userType": "ss3_secondary", "class": "ss3", "stream": "science"}, {"Student type": "SS3 student", "Stream": "Science"}),
    ({"userType": "senior_secondary", "class": "ss2", "stream": "art"},
     {"Student type": "Senior secondary student", "Class": "SS2", "Stream": "Art"}),
    ({"userType": "js2"}, {"Student type": "JS2"}),
    ({"userType": "jamb"}, {"Student type": "JAMB candidate"}),
    ({"class": "jamb", "recordedStage": "jamb"}, {"Student type": "JAMB candidate"}),
    ({"class": "SS2 Gold", "recordedStage": "ss2"}, {"Class": "SS2 Gold"}),
    ({"userType": "student"}, {"Student type": "Undergraduate"}),
    ({"userType": "professional"}, {"Student type": "Professional"}),
    ({"userType": "some_new_type"}, {"Student type": "Some new type"}),
]


@pytest.mark.parametrize("academic, printed", CONTEXT)
def test_the_learner_is_described_in_words(academic, printed):
    rows = _rows({"academicContext": academic, "programme": {"name": "Law"}})
    assert {k: v for k, v in rows.items() if k in {"Student type", "Class", "Stream"}} == printed


@pytest.mark.parametrize("mode, printed", [
    ("programme", "Searching by programme"), ("subjects", "Searching by subjects"), ("school", "Searching by university"), (None, None),
])
def test_how_the_learner_started_is_printed_only_when_recorded(mode, printed):
    assert _rows({"discoveryDoor": mode, "programme": {"name": "Law"}}).get("How you started") == printed


def test_a_university_the_learner_named_is_the_one_they_chose():
    picked = _report_institution({"name": "Example University"}, "university", picked=True)
    rows = _rows({"programme": {"name": "Law"}, "attachedInstitution": picked})
    assert rows["University you chose"] == "Example University" and "Attached institution" not in rows


def test_the_university_of_a_saved_route_is_marked_as_chosen():
    class NoRows:
        data = []

        def __getattr__(self, _name):
            return lambda *_a, **_k: self

    path = {"programme": {"name": "Law"}, "university": {"name": "Example University"}}
    context = resolve_guidance_report_context(NoRows(), {"id": "u1", "username": "Ada"}, {"path": path})
    assert context["attachedInstitution"]["institutionTypeLabel"] == "University"
    assert _rows(context)["University you chose"] == "Example University"
    path["attachedInstitution"] = {"name": "Registered University", "institutionType": "university"}
    context = resolve_guidance_report_context(NoRows(), {"id": "u1", "username": "Ada"}, {"path": path})
    assert _rows(context)["Attached institution"] == "University: Registered University"


@pytest.mark.parametrize("kind, label, picked", [
    ("university", "University", False), ("secondary_school", "Secondary school", True), ("tutorial_centre", "Tutorial centre", True),
])
def test_a_school_centre_or_recorded_university_is_an_attached_institution(kind, label, picked):
    place = _report_institution({"name": "Example", "institutionType": kind}, picked=picked)
    assert _rows({"programme": {"name": "Law"}, "attachedInstitution": place})["Attached institution"] == f"{label}: Example"


@pytest.mark.parametrize("match", [None, {}, {"status": "not_checked"}, {"status": "something_new"}])
def test_a_subject_check_that_is_not_recorded_is_left_out(match):
    for text in _texts({"programme": {"name": "Law"}, "subjectMatch": match}):
        assert "Admission requirements" in text
        assert "subject check" not in text.lower() and "Not checked" not in text


@pytest.mark.parametrize("status, line", [
    ("verified", "Checked: The selected subjects were checked against the structured rule available for this path."),
    ("partial", "Partial check: The subject check was partial. Review the requirement gaps before treating this as a possible fit."),
    ("unavailable", "Unavailable: Structured subject matching was not available for this path. This report is not eligibility confirmation."),
])
def test_a_recorded_subject_check_is_printed(status, line):
    page, word = _texts({"programme": {"name": "Law"}, "subjectMatch": {"status": status}})
    label, words = line.split(": ", 1)
    assert "Subject check status" in page and label in page and words in page
    assert "Subject check status" in word and line in word


@pytest.mark.parametrize("path, printed", [
    ({}, {}),
    ({"requirements": {"utmeSubjects": "English"}},
     {"National UTME subjects": "English", "Not in our records": "National O-level requirements"}),
    ({"requirements": {"utmeSubjects": "English", "olevelRequirement": "Five credits"}, "university": {"name": "U"}},
     {"National UTME subjects": "English", "National O-level requirements": "Five credits",
      "Not in our records": "University UTME subjects; University O-level requirements"}),
])
def test_requirements_list_what_is_recorded_and_name_what_is_not(path, printed):
    path = {"programme": {"name": "Law"}, **path}
    rows = _rows(path)
    assert {k: v for k, v in rows.items() if "requirements" in k or "UTME" in k or k == "Not in our records"} == printed
    for text in _texts(path):
        assert ("requirement details were not available" in text) is (not printed)


UNCLEAR = "The UTME subjects for this programme are not clearly recorded yet. Check the current JAMB brochure or ask the university."


@pytest.mark.parametrize("text", [
    "EDUCATION 21 22 23 24 Science Education 25 26", "AGRICULTURE/VET.MEDICINE B.Agric.Tech.) DVM] 35 Fisheries",
    "OF ARTS (Hons.)] International Relations 53.", "OFENGINEERING/ENVIRONMENTAL/TECHNOLOGY B.Tech.", " UTME SUBJECTS ",
])
def test_a_saved_text_that_is_not_a_rule_is_not_printed(text):
    path = {"programme": {"name": "Building"}, "university": {"name": "U"},
            "requirements": {"utmeSubjects": text, "requirementStatus": "review_only"},
            "universityRequirements": {"utmeSubjects": text}}
    rows = _rows(path)
    assert rows["National UTME subjects"] == rows["University UTME subjects"] == UNCLEAR
    # Nothing that was published is shown, so the report does not say that it is.
    assert "Requirement evidence" not in rows
    assert all(text.strip() not in page for page in _texts(path))
    path["requirements"]["olevelRequirement"] = "Five credits"
    rows = _rows(path)
    assert rows["National O-level requirements"] == "Five credits" and "Requirement evidence" in rows


def test_a_report_with_only_a_note_still_says_to_check_it():
    path = {"programme": {"name": "Law"}, "requirements": {"requirementStatus": "review_only"}, "universityRequirements": {"note": "Government is required."}}
    assert "Requirement evidence" in _rows(path)


BARE = {"name": "Software", "matchType": "functional", "subgroups": [{"name": "Web"}],
        "roles": [{"name": "Developer", "tier": "entry"}]}


def test_a_field_with_nothing_recorded_prints_no_empty_headings():
    page, word = _texts({"programme": {"name": "Law"}, "domains": [BARE]})
    for text in (page, word):
        assert "Entry level" in text and "Shares some learning" in text
        for heading in ("competencies<", "tools<", "certifications<", "None recorded", "Not supplied", ">entry<", "functional"):
            assert heading not in text, heading
    assert "foundation competencies listed" not in page
    # No step is named for an area or a role that this report lists nothing for.
    assert "What to focus on next" not in page
    for name in ("Software", "Web", "Developer"):
        assert f"No reviewed skills, tools or credentials are listed for {name} yet." in page
    assert not re.search(r"<(p|ul|ol|h\d)[^>]*>\s*</\1>", page)


def test_a_field_prints_every_part_that_is_recorded():
    part = {"skills": ["Testing"], "tools": [{"name": "Git"}], "certifications": [{"name": "Associate"}]}
    page, word = _texts({"programme": {"name": "Law"}, "domains": [{**BARE, **part}]})
    assert "foundation competencies listed" in page
    for heading in ("Domain competencies", "Domain tools", "Domain certifications"):
        assert heading in page and heading in word
    for value in ("Testing", "Git", "Associate"):
        assert value in page and value in word


def test_a_field_with_no_part_chosen_claims_no_skills_to_learn():
    page, _ = _texts({"programme": {"name": "Law"}, "academicContext": {"userType": "jamb"}, "domains": [{"name": "Software"}]})
    assert "You have not started a university programme yet" in page
    assert "additional skills you need" not in page and "What to focus on next" not in page


def test_a_missing_choice_is_not_printed_as_a_blank_line():
    for text in _texts({"programme": {"name": "Law"}, "subjects": {"olevel": ["English"]}}):
        assert "Not confirmed" not in text and "UTME subjects" not in text and "O-level subjects" in text
    for text in _texts({"academicContext": {"userType": "jamb"}}):
        assert "No subjects were recorded." in text and "Current guidance path" not in text
        assert "No domain, sub-group, or role has been selected" in text


def test_the_short_plan_uses_the_same_words():
    for text in _texts(student_class="jamb"):
        assert "Career pathway plan / JAMB candidate" in text
    for text in _texts(student_class="ss3", stream="science"):
        assert "Career pathway plan / SS3 / Science" in text
