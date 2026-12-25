"""Student requirement text names its source in words and leaves out Direct Entry."""

import asyncio
import json
import re
from collections import defaultdict
from functools import lru_cache

import pytest

from routes import student_pipeline_routes as spr
from tests.test_career_search_groups import Client
from tests.test_seed_load_integrity import read_rows, seed, seed_files
from tests.test_university_requirement_sources import SEED, _text

LATER = re.compile(r"direct\s*entry|\bDE\b", re.I)
SCHOOL, PROGRAMME = "u-1", "p-1"
IBASS = "https://ibass.example.test/brochure.pdf"


def source(layer, **changes):
    return {
        "jamb_programme_id": PROGRAMME, "layer": layer, "source_file": "Agriculture.pdf", "pdf_page": 3,
        "table_row": 3, "source_status": "exact", "resolution": None, "requirement_text": f"The {layer} rule",
        "course_cell": None, "waiver_cell": None, "inherited_from": None, "continuation_sources": None, "source_label": f"Agriculture.pdf:p3:r3:Sociology:{layer}", **changes,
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
            "jamb_programme_id": PROGRAMME, "utme_subjects": "Three subjects", "olevel_requirement": "The olevel rule",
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


def place(page, file="Agriculture.pdf"):
    return {"source_file": file, "pdf_page": page, "table_row": 4, "course_cell": "X"}


@pytest.mark.parametrize(("changes", "label", "page"), [
    ({}, "JAMB brochure, Agriculture, page 3 of the file", 3),
    ({"source_file": "Arts _ Humanities.pdf", "pdf_page": 118}, "JAMB brochure, Arts and Humanities, page 118 of the file", 118),
    ({"pdf_page": None}, "JAMB brochure, Agriculture", None),
    ({"source_file": None}, None, 3),
    # The programme is listed on page 3 and shares the wording of page 2.
    ({"source_status": "inherited_shared", "inherited_from": place(2)}, "JAMB brochure, Agriculture, page 2 of the file", 2),
    ({"source_status": "inherited_shared"}, "JAMB brochure, Agriculture", None),
    # The wording is joined from two pages, or from two rows of one page.
    ({"continuation_sources": [place(3), place(4)]}, "JAMB brochure, Agriculture", None),
    ({"continuation_sources": [place(3), place(3)]}, "JAMB brochure, Agriculture, page 3 of the file", 3),
    ({"source_status": "inherited_shared", "inherited_from": place(2), "continuation_sources": [place(2), place(4)]},
     "JAMB brochure, Agriculture", None),
    # The same words, with the brochure's lost spaces.
    ({"requirement_text": "Theolevel (1) rule."}, "JAMB brochure, Agriculture, page 3 of the file", 3),
    ({"requirement_text": "The olevel rule and Physics"}, None, 3),
    ({"requirement_text": None}, None, 3),
])
def test_the_source_of_a_national_rule_is_plain_text(client, changes, label, page):
    client.tables["jamb_programme_requirement_sources"][0].update(changes)
    [evidence] = spr._jamb_requirements_out(client, PROGRAMME)["sourceEvidence"]
    assert (evidence["sourceLabel"], evidence["page"]) == (label, page)
    assert list(evidence) == [
        "layer", "sourceFile", "page", "tableRow", "sourceStatus", "resolution", "text", "sourceLabel",
    ]


def test_the_row_that_supplies_the_shown_text_comes_first(client):
    client.tables["jamb_programme_requirement_sources"] = [
        source("olevel", requirement_text="Another rule"),
        source("olevel", source_file="Law.pdf", source_status="inherited_shared"),
        source("olevel", source_file="Social Management Science.pdf", pdf_page=103),
        source("utme", requirement_text="The olevel rule"),
    ]
    evidence = spr._jamb_requirements_out(client, PROGRAMME)["sourceEvidence"]
    assert [(row["text"], row["layer"], row["sourceLabel"]) for row in evidence] == [
        ("The olevel rule", "olevel", "JAMB brochure, Social Management Science, page 103 of the file"),
        ("The olevel rule", "olevel", "JAMB brochure, Law"),
        ("Another rule", "olevel", None),
        ("The olevel rule", "utme", None),
    ]


def test_an_empty_rule_has_no_source(client):
    client.tables["programme_subject_requirements"][0]["olevel_requirement"] = None
    client.tables["jamb_programme_requirement_sources"][0]["requirement_text"] = " "
    [evidence] = spr._jamb_requirements_out(client, PROGRAMME)["sourceEvidence"]
    assert evidence["sourceLabel"] is None


@lru_cache(maxsize=None)
def _national_rules():
    """(programme, layer, shown text, evidence rows) for every programme in the committed seed."""
    tables = read_rows(seed_files(SEED), limit=20)
    sources = defaultdict(list)
    for raw in tables["jamb_programme_requirement_sources"]:
        row = {key: _text(value) or None for key, value in raw.items()}
        for key in ("inherited_from", "continuation_sources"):
            row[key] = json.loads(row[key]) if row[key] else None
        row["pdf_page"] = int(row["pdf_page"]) if row["pdf_page"] else None
        if row["layer"] != "direct_entry":
            sources[row["jamb_programme_id"]].append(row)
    result = []
    for raw in tables["programme_subject_requirements"]:
        shown = {"utme": _text(raw["utme_subjects"]), "olevel": _text(raw["olevel_requirement"])}
        rows = sorted(
            sources[_text(raw["jamb_programme_id"])], key=lambda row: (row["layer"], row["pdf_page"] or 0),
        )
        result.append((shown, rows, spr._source_evidence_out(rows, shown)))
    return result


def test_every_label_in_the_seed_names_the_source_of_the_shown_text():
    rules = _national_rules()
    assert len(rules) == 420
    labelled = defaultdict(int)
    for shown, rows, evidence in rules:
        assert len(evidence) == len(rows)
        labels = [bool(row["sourceLabel"]) for row in evidence]
        assert labels == sorted(labels, reverse=True)
        for layer, text in shown.items():
            named = [row for row in evidence if row["layer"] == layer and row["sourceLabel"]]
            labelled[layer] += bool(named)
            for row in named:
                assert text and re.sub(r"\(\d+\)|\W|and", "", row["text"].lower()) == re.sub(
                    r"\(\d+\)|\W|and", "", text.lower())
                assert row["sourceLabel"].startswith("JAMB brochure, ")
                if " of the file" in row["sourceLabel"]:
                    # The page is one where the seed records this wording, not where the programme is only listed.
                    assert any(
                        (origin.get("source_file"), origin.get("pdf_page")) == (row["sourceFile"], row["page"])
                        for item in rows if item["requirement_text"] == row["text"]
                        for origin in [item["inherited_from"] or item]
                    )
    assert min(labelled.values()) > 230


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


DELSU_MUSIC = (
    "DE: accepts (a) NCE in Music with merit pass and above, (b) DELSU Diploma in Music with merit pass and above, "
    "(c) ND in Music with upper credit and above; does not insist on 'O' Level credit pass in Music; both UTME and DE "
    "candidates must pass departmental audition. O'Level: requires five credits which may include Mathematics, English "
    "Language and four other subjects from Arts, Social Science and Science. UTME subject: requires three subjects "
    "from Arts, Social Science and Science."
)


def test_the_delsu_music_audition_stays(client):
    item = offering(client, [note("general", DELSU_MUSIC)])
    kept = "both UTME and DE candidates must pass departmental audition. " + DELSU_MUSIC[DELSU_MUSIC.index("O'Level: "):]
    assert item["universityNote"] == kept
    assert [row["text"] for row in item["universityRequirementExceptions"]] == [kept]


BOTH = "both UTME and DE candidates must sit an audition"


@pytest.mark.parametrize(("text", "kept"), [
    *[(f"DE: accepts ND{mark}{BOTH}. O'level: requires Physics.", f"{BOTH}. O'level: requires Physics.")
      for mark in ("; ", ";", ", ", ": ", " - ", " \u2013 ", " | ")],
    (f"DE: accepts ND. {BOTH.capitalize()}.", f"{BOTH.capitalize()}."),
    (f"DE: accepts ND and {BOTH}.", f"and {BOTH}."),
    (f"DE: accepts ND ({BOTH}).", f"({BOTH})."),
    ("DE: accepts ND; all candidates must pass an interview.", "all candidates must pass an interview."),
    ("DE: accepts ND; UTME candidates need Physics.", "UTME candidates need Physics."),
    ("DE: accepts ND; UTME requires Physics.", "UTME requires Physics."),
    ("DE: accepts ND; (d) candidates would be interviewed.", "(d) candidates would be interviewed."),
    ("Four (4) years for UTME and three (3) years for DE; may consider HND.", "Four (4) years for UTME and three (3) years for DE"),
    # The scope of a school subject rule without a Direct Entry label is not certain.
    ("No Direct Entry; accepts ND credit; 'O' Level credit pass in Geography an advantage.",
     "'O' Level credit pass in Geography an advantage."),
    ("No Direct Entry; same as in Agricultural Engineering.", "same as in Agricultural Engineering."),
    ("Direct Entry must have two JUPEB passes. SSCE credit passes in five subjects.", "SSCE credit passes in five subjects."),
    # These only say what a Direct Entry applicant needs.
    ("DE: accepts ND; requires 'O' Level credit pass in Physics.", None),
    ("DE: accepts ND; HND holders would be interviewed.", None),
    ("Direct Entry must have two JUPEB passes. Candidates must also satisfy the O/L requirement for admission.", None),
    ("DE: accepts ND plus the UTME requirements. All Direct Entry candidates must satisfy the UTME requirements.", None),
    # The label keeps the university it is about.
    ("ABC does not accept ND. XYZ DE: accepts ND. XYZ O'level: requires Physics. XYZ UTME: requires Biology.",
     "ABC does not accept ND. XYZ O'level: requires Physics. XYZ UTME: requires Biology."),
])
def test_a_rule_that_is_not_only_for_direct_entry_stays(text, kept):
    assert spr._without_direct_entry(text) == kept


@pytest.mark.parametrize(("text", "kept"), [
    ("Two (2) 'A' Level passes; ND upper credit; conducts audition before selection.", "conducts audition before selection."),
    ("Does not accept Economics but accepts HND.", "Does not accept Economics but accepts HND."),
    ("Does not accept NCE but accepts HND.", None),
])
def test_a_note_recorded_as_direct_entry_keeps_what_a_utme_applicant_must_see(client, text, kept):
    item = offering(client, [note("direct_entry", text)])
    assert (item["universityNote"], item["universityRequirementExceptions"]) == (kept, [])


def test_no_recorded_remark_loses_a_rule_for_both_routes():
    notes = defaultdict(list)
    for row in seed(SEED)["school_programme_requirement_exceptions"]:
        notes[row["school_programme_id"]].append({"examType": _text(row["exam_type"]), "text": _text(row["requirement_text"])})
    rule = re.compile(
        r"both UTME[^.;|]*|[^.;|]*\b(?:for UTME|at UTME|post UTME|audition|interview)\b[^.;|]*", re.I)
    found = set()
    for row in seed(SEED)["school_programmes"]:
        remark = _text(row["remarks"])
        shown = spr._university_note_out(remark, notes[row["id"]]) or ""
        for clause in rule.findall(remark):
            found.add(clause)
            assert clause.strip() in shown, remark
    assert len(found) > 5


def test_a_course_list_kept_with_the_older_text_is_not_served(monkeypatch):
    keys = []
    monkeypatch.setattr(spr, "get_json", lambda key: keys.append(key) or [])
    asyncio.run(spr.get_school_programmes(SCHOOL, q="Music", faculty=None))
    assert keys == [f"student:school-programmes:v2:{SCHOOL}::music"]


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
        assert not LATER.search(re.sub(r"(?:UTME|both)[^.;|]*\bDE\b|direct entry and utme", "", shown or "", flags=re.I)), shown
        if not LATER.search(remark) and all(item["examType"] != "direct_entry" for item in own):
            assert shown == remark.strip()
    assert checked > 300
