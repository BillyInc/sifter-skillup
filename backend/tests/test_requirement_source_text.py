"""Student requirement text names its source in words and leaves out Direct Entry."""

import re
from collections import defaultdict

import pytest

from routes import student_pipeline_routes as spr
from tests.test_career_search_groups import Client
from tests.test_seed_load_integrity import seed
from tests.test_university_requirement_sources import SEED, _text

LATER = re.compile(r"direct\s*entry|\bDE\b", re.I)
SCHOOL, PROGRAMME = "u-1", "p-1"
IBASS = "https://ibass.example.test/brochure.pdf"


def source(layer, **changes):
    return {
        "jamb_programme_id": PROGRAMME, "layer": layer, "source_file": "Agriculture.pdf", "pdf_page": 3,
        "table_row": 3, "source_status": "exact", "resolution": None, "requirement_text": f"The {layer} rule",
        "course_cell": None, "waiver_cell": None, "source_label": f"Agriculture.pdf:p3:r3:Sociology:{layer}", **changes,
    }


def note(exam_type, text, **changes):
    return {
        "id": text, "school_id": SCHOOL, "jamb_programme_id": PROGRAMME, "exam_type": exam_type,
        "requirement_text": text, "source_file": "jamb/sciences_offerings.json",
        "source_label": f"{IBASS} | _jamb_txt/sciences.txt | jamb/sciences_offerings.json:SOCIOLOGY:X:0",
        "parse_status": "parsed", **changes,
    }


@pytest.fixture
def client(monkeypatch):
    fake = Client()
    fake.tables = defaultdict(list, {
        "programme_subject_requirements": [{
            "jamb_programme_id": PROGRAMME, "utme_subjects": "Three subjects", "olevel_requirement": "Five credits",
            "parse_status": "parsed", "parsed_at": None,
        }],
        "jamb_programme_requirement_sources": [source("olevel"), source("direct_entry")],
        "schools": [{"id": SCHOOL, "name": "LAGOS"}],
    })
    monkeypatch.setattr(spr, "_svc", lambda: fake)
    monkeypatch.setattr(spr, "_known_jamb_programme_labels", lambda _svc: [])
    monkeypatch.setattr(spr, "_all_rows", lambda build: build().execute().data)
    return fake


def offering(client, notes, options=(), remarks=None):
    client.tables["school_programme_requirement_exceptions"] = notes
    client.tables["school_programme_subject_options"] = list(options)
    client.tables["school_programmes"] = [{
        "id": "sp", "school_id": SCHOOL, "jamb_programme_id": PROGRAMME, "utme_subjects": None,
        "olevel_requirement": None, "remarks": remarks or " | ".join(row["requirement_text"] for row in notes),
    }]
    [item] = spr._attach_school_details([{"schoolId": SCHOOL, "schoolName": "LAGOS", "jambProgrammeId": PROGRAMME}])
    return item


@pytest.mark.parametrize(("changes", "label"), [
    ({}, "JAMB brochure, Agriculture, page 3"),
    ({"source_file": "Arts _ Humanities.pdf", "pdf_page": 118}, "JAMB brochure, Arts and Humanities, page 118"),
    ({"pdf_page": None}, "JAMB brochure, Agriculture"),
    ({"source_file": None}, None),
])
def test_the_source_of_a_national_rule_is_plain_text(client, changes, label):
    client.tables["jamb_programme_requirement_sources"][0].update(changes)
    [evidence] = spr._jamb_requirements_out(client, PROGRAMME)["sourceEvidence"]
    assert evidence["sourceLabel"] == label
    assert list(evidence) == [
        "layer", "sourceFile", "page", "tableRow", "sourceStatus", "resolution", "text", "sourceLabel",
    ]


def test_a_missing_rule_does_not_show_the_direct_entry_cell(client):
    client.tables["jamb_programme_requirement_sources"][0].update(
        requirement_text=None, waiver_cell="DIRECT ENTRY: (i) X accepts a degree. UTME: requires Physics.",
    )
    [evidence] = spr._jamb_requirements_out(client, PROGRAMME)["sourceEvidence"]
    assert evidence["text"] == "UTME: requires Physics."


@pytest.mark.parametrize(("changes", "file", "label"), [
    ({}, None, IBASS),
    ({"source_label": "row for X | jamb/a.json:SOCIOLOGY:X:0"}, None, None),
    ({"source_file": "Social Management Science.pdf", "source_label": "p3:r3"},
     "Social Management Science.pdf", "JAMB brochure, Social Management Science"),
    ({"source_file": "A university prospectus", "source_label": None}, "A university prospectus", "A university prospectus"),
])
def test_the_source_of_a_university_note_has_no_project_file_names(client, changes, file, label):
    [row] = offering(client, [note("utme", "Requires Physics.", **changes)])["universityRequirementExceptions"]
    assert (row["sourceFile"], row["sourceLabel"]) == (file, label)
    assert list(row) == ["examType", "text", "sourceFile", "sourceLabel", "parseStatus"]


@pytest.mark.parametrize(("text", "kept"), [
    ("Requires a credit in Physics.", "Requires a credit in Physics."),
    ("DE: accepts ND. O'level: requires Physics. UTME: accepts Biology.", "O'level: requires Physics. UTME: accepts Biology."),
    ("O'level: requires Physics. DE: accepts ND.", "O'level: requires Physics."),
    ("Accepts Biology. XYZ DE: accepts ND. UTME: requires Physics.", "Accepts Biology. UTME: requires Physics."),
    ("DIRECT ENTRY (iv) X accepts ND. UTME (ii) Y requires Physics.", "UTME (ii) Y requires Physics."),
    ("DIRECT ENTRY: (i) X accepts first degrees only.", None),
    ("X requires two (2) 'A' Level passes. Direct Entry candidates must satisfy the UTME requirements.", None),
    ("Direct Entry candidates must have two passes. NCE: a merit pass. They must also pass English.", None),
    ("Does not accept Direct Entry. Requires five credits.", "Requires five credits."),
    ("No Direct Entry. Accepts ND credit for 200 level.", None),
    ("Accepts Economics and Government (DE); accepts Economics (UTME).", "accepts Economics (UTME)."),
    ("As for Economics for both Direct Entry and UTME applicants.", "As for Economics for both Direct Entry and UTME applicants."),
    ("", None), (None, None),
])
def test_only_the_direct_entry_part_of_a_note_is_left_out(text, kept):
    assert spr._without_direct_entry(text) == kept


def test_a_remark_loses_a_direct_entry_note_that_has_no_label(client):
    item = offering(client, [note("utme", "Requires Physics."), note("direct_entry", "Accepts ND upper credit.")])
    assert item["universityNote"] == "Requires Physics."
    assert [row["text"] for row in item["universityRequirementExceptions"]] == ["Requires Physics."]


def test_wording_recorded_for_both_routes_stays_in_the_remark(client):
    text = "Requires a merit in Physics."
    assert offering(client, [note("utme", text), note("direct_entry", text)], remarks=text)["universityNote"] == text


def test_the_status_still_counts_a_note_whose_wording_is_left_out(client):
    text = "DE: accepts ND."
    held = offering(client, [note("general", text, parse_status="needs_review")])
    assert (held["universityNote"], held["universityRequirementExceptions"]) == (None, [])
    assert held["universityEligibilityStatus"] == "needs_confirmation"
    assert held["universityRequirementStatus"] == "review_only"
    assert "latest wording" in held["universityRequirementNotice"]
    assert held["hasUniversityException"] is True


def test_a_structured_rule_keeps_its_own_part(client):
    text = "DE: accepts RN. UTME: requires Physics."
    option = {
        "id": "o", "exception_id": "e", "school_programme_id": "sp", "school_id": SCHOOL, "jamb_programme_id": PROGRAMME,
        "exam_type": "utme", "rule_scope": "partial", "option_label": "A", "min_required": 1,
        "source_text": text, "condition_text": text, "pass_required_codes": [],
    }
    [rule] = offering(client, [note("utme", text)], [option])["universityStructuredSubjectRules"]
    assert (rule["text"], rule["conditionText"]) == ("UTME: requires Physics.", "UTME: requires Physics.")


def test_no_recorded_remark_still_describes_direct_entry():
    notes = defaultdict(list)
    for row in seed(SEED)["school_programme_requirement_exceptions"]:
        notes[row["school_programme_id"]].append({"examType": _text(row["exam_type"]), "text": _text(row["requirement_text"])})
    checked = 0
    for row in seed(SEED)["school_programmes"]:
        if row["remarks"] == "NULL":
            continue
        remark, own = _text(row["remarks"]), notes[row["id"]]
        shown = spr._university_note_out(remark, own)
        checked += bool(LATER.search(remark))
        # What is left names both routes in one rule.
        assert not LATER.search(spr._BOTH_ROUTES.sub("", shown or "")), shown
        if not LATER.search(remark) and all(item["examType"] != "direct_entry" for item in own):
            assert shown == remark.strip()
    assert checked > 300
