"""A university rule that is not settled never gives a firm university answer.

Each case runs the real programme search on the committed seed files, held in
memory. No database or network is used. A request returns at most 1,000 rows, as
the hosted API does.
"""

import asyncio
import json
import re
from collections import defaultdict
from functools import lru_cache

import pytest

from migrate import sqlio
from routes import student_pipeline_routes as spr
from tests.test_seed_load_integrity import seed, seed_files
from tests.test_university_requirement_sources import EXCEPTIONS, ITEM, OPTIONS, SEED, _text
from university_names import SchoolRows, is_hidden

FULL = 1000
CATEGORY = re.compile(r"\b(?:sciences?|arts?|commercial|humanities|social\s*sciences?)\b", re.I)
# Subjects and study routes that only contain such a word.
NOT_A_CATEGORY = re.compile(r"agric\w*\s+sciences?|laboratory\s+sciences?|computer\s+sciences?|(?:fine|visual)\s+arts?|^DE:.*?(?=O'level:)", re.I)


class _Query:
    def __init__(self, table, name):
        self.table, self.name, self.rows = table, name, table.rows[name]

    def select(self, *_args):
        return self

    order = contains = select

    def eq(self, column, value):
        return self.in_(column, [value])

    def in_(self, column, values):
        index = self.table.index(self.name, column)
        found = [pair for value in {str(value) for value in values} for pair in index.get(value, ())]
        if self.rows is self.table.rows[self.name]:
            self.rows = [row for _, row in sorted(found, key=lambda pair: pair[0])]
        else:
            keep = {position for position, _ in found}
            places = self.table.places(self.name)
            self.rows = [row for row in self.rows if places[id(row)] in keep]
        return self

    def limit(self, count):
        self.rows = self.rows[:count]
        return self

    def range(self, start, end):
        self.rows = self.rows[start:end + 1]
        return self

    def execute(self):
        if self.name in self.table.unreadable:
            raise RuntimeError("table unavailable")
        # The national reads ask for one large page. That is older behaviour and not tested here.
        rows = self.rows[:FULL] if self.name.startswith("school_") else self.rows
        return type("Result", (), {"data": [dict(row) for row in rows]})()


class _Database:
    def __init__(self, rows, unreadable=()):
        self.rows, self.unreadable, self._indexes, self._places = rows, unreadable, {}, {}

    def table(self, name):
        self.rows.setdefault(name, [])
        return _Query(self, name)

    def index(self, name, column):
        if (name, column) not in self._indexes:
            index = self._indexes[name, column] = defaultdict(list)
            for position, row in enumerate(self.rows[name]):
                index[str(row.get(column))].append((position, row))
        return self._indexes[name, column]

    def places(self, name):
        if name not in self._places:
            self._places[name] = {id(row): position for position, row in enumerate(self.rows[name])}
        return self._places[name]


def _rows(name, table):
    return [
        {key: None if value == "NULL" else _text(value) for key, value in row.items()}
        for row in seed(name)[table]
    ]


@lru_cache(maxsize=None)
def _subjects():
    text = "".join(sqlio.read_bytes(path).decode("utf-8-sig") for path in seed_files("seed_subject_catalog"))
    pairs = re.findall(r"^\s*\(\s*'([A-Z0-9_]+)'\s*,\s*'((?:''|[^'])*)'\s*,", text, re.M)
    return {code: name.replace("''", "'") for code, name in pairs}


def _items(name):
    names = _subjects()
    return [
        {
            "option_id": match[1], "requirement_role": match[2], "group_key": match[3],
            "min_from_group": int(match[4] or 0) or None, "distinct_group_key": match[5],
            "subject_catalog": {"code": match[6], "name": names[match[6]]},
        }
        for path in seed_files(name) for match in ITEM.finditer(sqlio.read_bytes(path).decode("utf-8-sig"))
    ]


@lru_cache(maxsize=None)
def _database():
    rows = {
        "programme_subject_options": _rows("seed_subject_options", "programme_subject_options"),
        "programme_subject_option_items": _items("seed_subject_options"),
        "programme_subject_rule_records": _rows("seed_subject_rule_records", "programme_subject_rule_records"),
        "subject_catalog": [{"id": code, "code": code, "name": name} for code, name in _subjects().items()],
        "school_programme_subject_option_items": _items(SEED),
        **{table: _rows(SEED, table) for table in (
            "schools", "jamb_programmes", "school_programmes", EXCEPTIONS, OPTIONS)},
    }
    for option in rows["programme_subject_options"] + rows[OPTIONS]:
        option["min_required"] = int(option["min_required"])
    for option in rows[OPTIONS]:
        option["pass_required_codes"] = json.loads(option["pass_required_codes"] or "[]")
    for record in rows["programme_subject_rule_records"]:
        record["rule_json"] = json.loads(record["rule_json"])
    schools = {row["id"]: row["name"] for row in rows["schools"]}
    programmes = {row["id"]: row["jamb_name"] for row in rows["jamb_programmes"]}
    rows["v_school_jamb_programmes"] = [
        {**row, "school_name": schools[row["school_id"]], "institution_type": "university",
         "jamb_name": programmes[row["jamb_programme_id"]]}
        for row in rows["school_programmes"]
    ]
    return _Database(rows)


def _id(table, column, value):
    return next(row["id"] for row in _database().rows[table] if row[column] == value)


@lru_cache(maxsize=None)
def _national_only():
    """The same database without any university rule."""
    return _Database({**_database().rows, OPTIONS: []})


@pytest.fixture(scope="module")
def label_answers():
    return {}


@pytest.fixture
def search(monkeypatch, label_answers):
    """search(programme, university, utme, olevel, chosen) -> (result row or None, offering row or None, school id)."""
    monkeypatch.setattr(spr, "_svc", _database)
    # The university-label check is slow and does not depend on the search.
    check = spr._looks_like_programme_label

    def remembered(school, programme, labels):
        if (school, programme) not in label_answers:
            label_answers[school, programme] = check(school, programme, labels)
        return label_answers[school, programme]

    monkeypatch.setattr(spr, "_looks_like_programme_label", remembered)

    def run(programme, university, utme, olevel, chosen):
        names, school = _subjects(), _id("schools", "name", university)
        response = asyncio.run(spr.programmes_by_subjects(
            subjects=",".join(names[code] for code in utme.split()),
            olevel_subjects=",".join(names[code] for code in olevel.split()),
            exam_type="combined", stream=None, school_id=school if chosen else None, limit=2000,
        ))
        assert response.data["data"], "the search returned nothing at all"
        wanted = _id("jamb_programmes", "jamb_name", programme)
        row = next((row for row in response.data["data"] if row["jambProgrammeId"] == wanted), None)
        offering = next((o for o in (row or {}).get("schoolOfferings", []) if o["schoolId"] == school), None)
        return row, offering, school

    return run


PHYSICAL = "Physical Sciences (with options in i. Industrial Physics, ii. Physics with Electronics)"
# (programme, university, words of the held note, UTME, O-level). Every selection meets the
# national rule, so the programme is listed. International Studies has no national rule that
# can be matched, so without a settled university rule it is not listed at all.
NOT_LISTED = {"International Studies and"}
HELD = [
    # A category without its subjects.
    ("Surveying and Geoinformatics", "IBADAN", "any three (3) Science subjects", "ENG MATH PHY CHEM", "ENG MATH PHY CHEM GEO"),
    (PHYSICAL, "IBADAN", "two (2) other Science subjects", "ENG PHY MATH CHEM", "ENG MATH PHY CHEM BIO"),
    ("BIOLOGY", "KSUSTA", "any other Science subject", "ENG BIO CHEM PHY", "ENG MATH BIO CHEM PHY"),
    ("BIOLOGY", "EKSU", "any other Science subject", "ENG BIO CHEM PHY", "ENG MATH BIO CHEM PHY"),
    ("Psychology", "FED-OYE EKITI", "from Science or Social Sciences", "ENG GOV BIO LIT", "ENG MATH BIO ECON GOV"),
    ("Public Administration", "SALEM", "any Social Science subject", "ENG GOV ECON GEO", "ENG MATH ECON GOV GEO"),
    ("Psychology", "AAUA", "three (3) Social Science subjects", "ENG GOV BIO LIT", "ENG MATH BIO ECON GOV"),
    # The same without a number.
    ("International Studies and", "ABU", "any other Arts or Social Sciences subjects", "ENG FRE GOV HIS", "ENG FRE GOV HIS MATH"),
    ("Archaeology", "JOS", "any Social Sciences/Arts subjects", "ENG HIS GEO GOV", "ENG HIS GEO GOV ECON"),
    ("Music", "JOS", "any Arts/Social Science subjects", "ENG MUS LIT GOV", "ENG MUS LIT GOV HIS"),
    ("International Studies and", "UNIOSUN", "any other Arts Subjects", "ENG FRE GOV HIS", "ENG FRE GOV HIS MATH"),
    ("Civil Law", "CUAB", "any other Arts or Social Science subjects", "ENG LIT GOV ECON", "ENG LIT GOV ECON MATH"),
    # One note is read and another is held.
    ("Sociology", "COVENANT", "Five credit passes including English Language, Mathematics and any three", "ENG GOV ECON GEO", "ENG MATH GOV ECON GEO"),
    ("Medicine and Surgery (Human Medicine)", "NILE", "any Science subject in lieu of Physics", "ENG BIO CHEM PHY", "ENG MATH BIO CHEM PHY"),
]


@pytest.mark.parametrize("chosen", [False, True], ids=["any university", "university chosen"])
@pytest.mark.parametrize("programme, university, words, utme, olevel", HELD, ids=[f"{c[0][:20]} {c[1]}" for c in HELD])
def test_a_search_never_answers_for_a_university_with_a_held_note(
    search, monkeypatch, programme, university, words, utme, olevel, chosen
):
    row, offering, school = search(programme, university, utme, olevel, chosen)
    if programme in NOT_LISTED:
        assert row is None
        names, row = _subjects(), {}
        [offering] = spr._attach_school_details(
            [{"schoolId": school, "jambProgrammeId": _id("jamb_programmes", "jamb_name", programme)}],
            *({spr._normalise_subject(names[code]) for code in codes.split()} for codes in (utme, olevel)),
        )
    assert row is not None, "the national match is gone"
    assert school not in (row.get("universitySpecificMatchSchoolIds") or [])
    assert offering["universityEligibilityStatus"] == "needs_confirmation"
    note = next(n for n in offering["universityRequirementExceptions"] if words in n["text"])
    assert note["parseStatus"] == "needs_review"
    if chosen and row:
        monkeypatch.setattr(spr, "_svc", _national_only)
        national = search(programme, university, utme, olevel, chosen)[0]
        assert row["eligibilityStatus"] == national["eligibilityStatus"]


@pytest.mark.parametrize("chosen", [False, True], ids=["any university", "university chosen"])
def test_a_settled_rule_still_answers(search, chosen):
    row, offering, school = search("Zoology", "ABUJA", "ENG BIO PHY CHEM", "ENG MATH BIO CHEM PHY", chosen)
    matched = row["universitySpecificMatchSchoolIds"]
    assert matched == [school] if chosen else matched
    assert offering["universityEligibilityStatus"] == "eligible_local_rule"


def test_a_search_does_not_name_a_university_whose_other_exam_rule_is_not_met(search):
    # KASU's O-level rule is met. Its UTME rule needs Chemistry; the national UTME rule does not.
    row, offering, school = search("Architecture", "KASU", "ENG MATH PHY ECON", "ENG MATH PHY CHEM ECON", False)
    assert offering["universityEligibilityStatus"] == "local_rule_gap"
    assert school not in (row.get("universitySpecificMatchSchoolIds") or [])


def test_no_kept_rule_depends_on_a_category():
    rows = _database().rows
    kept = {row["id"]: row for row in rows[EXCEPTIONS] if row["parse_status"] == "parsed"}
    assert len(kept) > 400
    assert [
        row["requirement_text"] for row in kept.values()
        if CATEGORY.search(NOT_A_CATEGORY.sub("", row["requirement_text"]))
    ] == []


def _held_pairs():
    return {
        (row["school_id"], row["jamb_programme_id"]) for row in _database().rows[EXCEPTIONS]
        if row["parse_status"] == "needs_review" and row["exam_type"] != "direct_entry"
    }


def test_no_matcher_function_uses_an_offering_with_a_held_note(monkeypatch):
    monkeypatch.setattr(spr, "_svc", _database)
    database = _database()
    # Every row of a university speaks for its main school; a row that is not a school for none.
    same = SchoolRows(database.rows["schools"])
    not_schools = {row["id"] for row in database.rows["schools"] if is_hidden(row)}

    def pair(row):
        return same.main_id(row["school_id"]), row["jamb_programme_id"]

    held = {(same.main_id(school), programme) for school, programme in _held_pairs()}
    options = [o for o in database.rows[OPTIONS] if o["rule_scope"] == "full"]
    blocked = [o for o in options if pair(o) in held]
    assert len(blocked) > 50 and len(options) - len(blocked) > 100
    every = {spr._normalise_subject(name) for name in _subjects().values()}
    for exam in ("utme", "olevel"):
        free = {pair(o) for o in options if o["exam_type"] == exam and o["school_id"] not in not_schools} - held
        matched = {
            (row["universityMatchSchoolId"], row["jambProgrammeId"])
            for row in spr._match_verified_school_subject_options(every, exam_type=exam)
        }
        assert matched == free
    for school in {o["school_id"] for o in options}:
        keys = spr._verified_school_programme_rule_keys(school)
        for exam in ("utme", "olevel"):
            assert keys.get(exam, set()) == {
                o["jamb_programme_id"] for o in options
                if pair(o)[0] == same.main_id(school) and o["exam_type"] == exam and pair(o) not in held
            }


def test_every_held_offering_asks_to_confirm_when_one_request_is_not_enough(monkeypatch):
    monkeypatch.setattr(spr, "_svc", _database)
    held = sorted(_held_pairs())
    assert len(held) > FULL and len(_database().rows[EXCEPTIONS]) > 3 * FULL
    rows = spr._attach_school_details(
        [{"schoolId": school, "jambProgrammeId": programme} for school, programme in held],
        {"english"}, {"english"},
    )
    assert {row["universityEligibilityStatus"] for row in rows} == {"needs_confirmation"}


def test_a_stored_rule_does_not_answer_when_the_notes_cannot_be_read(monkeypatch):
    option = next(
        o for o in _database().rows[OPTIONS]
        if o["rule_scope"] == "full" and (o["school_id"], o["jamb_programme_id"]) not in _held_pairs()
    )
    pair = {"schoolId": option["school_id"], "jambProgrammeId": option["jamb_programme_id"]}
    broken = _Database(_database().rows, unreadable={EXCEPTIONS})
    monkeypatch.setattr(spr, "_svc", lambda: broken)
    every = {spr._normalise_subject(name) for name in _subjects().values()}
    [row] = spr._attach_school_details([dict(pair)], every, every)
    assert row["universityEligibilityStatus"] == "needs_confirmation"
    assert spr._match_verified_school_subject_options(every, exam_type=option["exam_type"]) == []


def test_a_match_on_one_exam_is_dropped_when_the_other_exam_rule_is_not_met(monkeypatch):
    monkeypatch.setattr(spr, "_svc", _database)
    rows, held = _database().rows, _held_pairs()
    exams = defaultdict(set)
    for option in rows[OPTIONS]:
        if option["rule_scope"] == "full":
            exams[option["school_id"], option["jamb_programme_id"]].add(option["exam_type"])
    school, programme = next(pair for pair, both in sorted(exams.items()) if len(both) == 2 and pair not in held)
    every = {spr._normalise_subject(name) for name in _subjects().values()}
    match = {"universityMatchSchoolId": school, "jambProgrammeId": programme}
    assert spr._matches_its_row_supports([match], every, every) == [match]
    assert spr._matches_its_row_supports([match], every, {"english"}) == []
