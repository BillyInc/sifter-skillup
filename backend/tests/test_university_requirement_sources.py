"""Each university option in the programme seed agrees with the sentence it was read from.

The reading here is deliberately separate from the parser that builds the seed: it has
its own subject names and looks only at the stored text, the option and its subjects.

The generator keeps a rule only when ``_second_requirement_reader`` finds the same rule
in the note's own text. The first tests below repeat that check on the committed seed.
"""

import ast
import json
import re
from collections import defaultdict
from functools import lru_cache

import pytest

from migrate import sqlio
from routes import student_pipeline_routes as spr
from tests.test_seed_load_integrity import CAREER, _module, seed, seed_files

SEED = "seed_career_pilot"
EXCEPTIONS = "school_programme_requirement_exceptions"
OPTIONS = "school_programme_subject_options"
ITEM = re.compile(
    r"INSERT INTO (?:school_)?programme_subject_option_items .*?SELECT '[^']+', '([^']+)', sc\.id, '(\w+)'"
    r"(?:, (?:NULL|'([^']*)'), (?:NULL|(\d+)), (?:NULL|'([^']*)'))? FROM subject_catalog sc WHERE sc\.code = '(\w+)'"
)
SUBJECTS = {
    "ENG": r"english(?: language)?",
    "MATH": r"(?<!further )(?:mathematics|maths)",
    "PHY": r"physics",
    "CHEM": r"chemistry",
    "BIO": r"biology",
    "GEO": r"geography",
    "ECON": r"(?<!home )economics",
    "GOV": r"government",
    "HIS": r"history",
    "COMM": r"commerce",
}
OLEVEL_WORD = re.compile(r"\bo\W{0,2}\s?/?level|\bo/l\b|credit|\bssc|pass|sitting|ordinary", re.I)
UTME_WORD = re.compile(r"\butme\s+subjects?\b", re.I)
OTHER_ROUTE = re.compile(r"\ba\W{0,2}\s?level|direct entry|\bnce\b|\bhnd\b|\bnd\b|\bijmb\b|\bjupeb\b", re.I)
SUBSTITUTION = re.compile(r"in lieu|instead of|not (?:accept|required|compulsory)", re.I)
PASS_ONLY = re.compile(
    r"(?<!credit )(?<!credits )(?<!credits, )(?<!credit passes, )\bpass in "
    r"(?:o\W{0,2}\s?level )?(\w+(?: language)?)", re.I
)


def _text(value):
    if value in (None, "NULL"):
        return ""
    return re.sub(r"::\w+$", "", value).strip("'").replace("''", "'")


@lru_cache(maxsize=None)
def _options():
    """(option, its exception, [(role, group, minimum, code, shared key)]) for every option."""
    items = defaultdict(list)
    for path in seed_files(SEED):
        for match in ITEM.finditer(sqlio.read_bytes(path).decode("utf-8-sig")):
            items[match[1]].append((match[2], match[3], int(match[4] or 0), match[6], match[5]))
    exceptions = {_text(row["id"]): row for row in seed(SEED)[EXCEPTIONS]}
    result = []
    for row in seed(SEED)[OPTIONS]:
        option = {key: _text(value) for key, value in row.items()}
        exception = {k: _text(v) for k, v in exceptions[option["exception_id"]].items()}
        result.append((option, exception, items[option["id"]]))
    return result


def _named(text):
    text = re.sub(r"literature(?: in english)?", "", text, flags=re.I)
    return {
        code for code, pattern in SUBJECTS.items()
        if re.search(rf"(?<![A-Za-z]){pattern}(?![A-Za-z])", text, re.I)
    }


def _show(rows):
    return [(option["id"][:8], option["source_text"][:160]) for option, *_ in rows]


def _passes(option):
    return set(re.findall(r"\w+", option["pass_required_codes"]))


@lru_cache(maxsize=None)
def _notes():
    """{(programme, university): [every stored note]} with its rules in reader form."""
    rows = seed(SEED)
    programmes = {row["id"]: _text(row["jamb_name"]) for row in rows["jamb_programmes"]}
    universities = {row["id"]: _text(row["name"]) for row in rows["schools"]}
    remarks = {row["id"]: _text(row["remarks"]) for row in rows["school_programmes"]}
    options = defaultdict(list)
    for option, _, items in _options():
        options[option["exception_id"]].append((
            option["exam_type"], option["rule_scope"], option["min_required"],
            option["condition_text"], json.loads(option["pass_required_codes"]),
            [(code, role, group, minimum, shared) for role, group, minimum, code, shared in items],
        ))
    result = defaultdict(list)
    for row in rows[EXCEPTIONS]:
        result[programmes[row["jamb_programme_id"]], universities[row["school_id"]]].append({
            "exam": _text(row["exam_type"]),
            "text": _text(row["requirement_text"]),
            "status": _text(row["parse_status"]),
            "shown": remarks[row["school_programme_id"]],
            "options": options[_text(row["id"])],
        })
    return result


def _why_not(note, university):
    parser = _module("_parse_subject_options")
    return _module("_second_requirement_reader").why_not_confirmed(
        note["text"], university, note["options"],
        {"utme": parser.UTME_CODES, "olevel": parser.OLEVEL_CODES},
    )


def test_a_stored_rule_is_the_rule_both_readers_find():
    stored = [(key, note) for key, notes in _notes().items() for note in notes if note["status"] == "parsed"]
    assert len(stored) > 400
    assert [(key, note["text"][:120], why) for key, note in stored if (why := _why_not(note, key[1]))] == []


def test_every_other_note_that_may_state_a_requirement_is_held_and_shown():
    no_rule = _module("_second_requirement_reader").states_no_rule
    notes = [(key, note) for key, notes in _notes().items() for note in notes if note["status"] != "parsed"]
    assert {note["status"] for _, note in notes} == {"needs_review", "not_subject_rule"}
    assert [
        (key, note["text"][:120]) for key, note in notes
        if note["options"]
        # The student sees the whole note, so its exam may not be the hidden Direct Entry route.
        or note["status"] == "needs_review" and (note["exam"] == "direct_entry" or note["text"] not in note["shown"])
        or note["status"] == "not_subject_rule" and not no_rule(note["text"])
    ] == []


def test_the_second_reader_shares_no_code_with_the_parser():
    tree = ast.parse((CAREER / "_second_requirement_reader.py").read_text(encoding="utf-8"))
    imported = {
        name for node in ast.walk(tree) if isinstance(node, (ast.Import, ast.ImportFrom))
        for name in ([node.module] if isinstance(node, ast.ImportFrom) else [alias.name for alias in node.names])
    }
    assert imported <= {"re", "typing", "collections"}


# (programme, university, words of the note, stored state)
READ_AGAIN = [
    ("Biomedical Engineering", "ILORIN", "Accepts a) five (5)", "needs_review"),
    ("International Studies and", "COVENANT", "one Science subject from Biology", "needs_review"),
    ("Mathematics", "WESTERN-DEL", "Same as in Industrial Mathematics", "needs_review"),
    ("Literature in English", "UNIHEZ", "A Pass in Mathematics is required", "needs_review"),
    ("Political Science", "AAU", "Government and Mathematics are mandatory", "needs_review"),
    ("Actuarial Science", "ESUTECH", "plus any Social Science subject", "needs_review"),
    ("Actuarial Science", "UNN", "plus any Social Science subject", "needs_review"),
    ("Actuarial Science", "OOU", "plus any Social Science subject", "needs_review"),
    ("Fisheries", "OOU", "any other two (2) relevant subjects", "needs_review"),
    ("Yoruba", "OAU", "three (3) subjects from Arts and/or", "needs_review"),
    ("International Studies", "ABU", "preferably French or Arabic", "needs_review"),
    ("Civil Law", "DELSU", "any other two (2) subjects in Art/Social Science", "needs_review"),
    ("Mathematics", "DELSU", "any two (2) of Physics, Chemistry, Biology and Further", "parsed"),
    # A category word without its subjects.
    ("Yoruba", "OAU", "and any Arts subject", "needs_review"),
    ("Hausa", "TSUJ", "plus one other Arts subject", "needs_review"),
    ("Hausa", "YSU", "plus one other Arts subject", "needs_review"),
    ("International Studies and", "ABU", "plus any other Arts or Social Sciences subjects", "needs_review"),
]


@pytest.mark.parametrize("programme, university, words, status", READ_AGAIN)
def test_notes_from_the_last_review(programme, university, words, status):
    notes = [note for note in _notes()[programme, university] if words in note["text"]]
    assert [note["status"] for note in notes] == [status]
    assert bool(notes[0]["options"]) == (status == "parsed")


@pytest.mark.parametrize("programme, university, words, exam, chosen, enough", [
    # An open place takes a subject the rule lists, but one subject fills one place.
    ("Fisheries", "OOU", "Biology or Agricultural Science", "olevel", "ENG MATH BIO AGRIC ECON", True),
    ("Fisheries", "OOU", "Biology or Agricultural Science", "olevel", "ENG MATH BIO AGRIC", False),
    ("Mathematics", "DELSU", "any two (2) of Physics, Chemistry, Biology and Further", "olevel", "ENG MATH PHY CHEM BIO", True),
])
def test_an_open_place_accepts_a_listed_subject_once(programme, university, words, exam, chosen, enough):
    note = next(
        note for note in _notes()[programme, university]
        if words in note["text"] and note["status"] == "parsed" and any(rule[0] == exam for rule in note["options"])
    )
    _, scope, places, condition, passes, items = next(rule for rule in note["options"] if rule[0] == exam)
    result = spr._evaluate_school_subject_option(
        {"exam_type": exam, "rule_scope": scope, "min_required": places, "condition_text": condition,
         "pass_required_codes": passes},
        [{"requirement_role": role, "group_key": group, "min_from_group": minimum, "distinct_group_key": shared,
          "subject_catalog": {"code": code, "name": code}} for code, role, group, minimum, shared in items],
        {spr._normalise_subject(code) for code in chosen.split()},
    )
    assert result["passes"] is enough


@pytest.mark.parametrize("text, reason", [
    ("UTME SUBJECTS: Physics, Mathematics and Chemistry.", None),
    ("Requires Physics, Mathematics and Chemistry.", "the exam is not stated"),
    ("UTME SUBJECTS: BENIN requires Physics, Mathematics and Chemistry.", "another university"),
    ("UTME SUBJECTS: Physics, Mathematics and Chemistry. Same as in Geology.", ""),
    ("UTME SUBJECTS: Physics, Mathematics and Chemistry. Biology is compulsory.", ""),
    ("UTME SUBJECTS: Physics, Mathematics and Chemistry or a relevant subject.", ""),
    # What a category includes is not settled, so no category is read, in any form.
    ("UTME SUBJECTS: Physics, Chemistry and any other Science subject.", "a category the sources do not define"),
    ("UTME SUBJECTS: Physics and any two (2) of Mathematics, Chemistry or Science.", "a category the sources do not define"),
    ("UTME SUBJECTS: Physics, Mathematics and Commercial.", "a category the sources do not define"),
    ("Five (5) 'O' Level credit passes to include English Language, Physics plus any other Arts or Social Science subjects.",
     "a category the sources do not define"),
    ("UTME SUBJECTS: Physics and any two (2) other Science subjects from Mathematics, Chemistry and Biology.",
     "a category the sources do not define"),
    # An open plural needs a number too.
    ("UTME SUBJECTS: Physics and any subjects from Mathematics, Chemistry and Biology.", "subjects without a number"),
    ("UTME SUBJECTS: Physics, Mathematics and any other subjects.", "subjects without a number"),
    ("Women only. UTME SUBJECTS: Physics, Mathematics and Chemistry.", "a sentence without subjects"),
])
def test_a_note_agrees_only_when_all_of_it_is_read(text, reason):
    items = [(code, "required", None, None, None) for code in ("PHY", "MATH", "CHEM")]
    why = _module("_second_requirement_reader").why_not_confirmed(
        text, "LAGOS", [("utme", "full", 3, "", [], items)], {"utme": {"PHY", "MATH", "CHEM", "BIO"}, "olevel": set()}
    )
    assert why is None if reason is None else why and reason in why


@pytest.mark.parametrize("change", [
    {"places": 4},
    {"required": ("ENG", "MATH", "PHY")},
    {"required": ("ENG",)},
    {"passes": ["MATH"]},
    {"first": [(code, "one_of", "a", 1, None) for code in ("GOV", "ECON")]},
    {"first": [(code, "one_of", "a", 1, "k") for code in ("GOV", "HIS")]},
    {"scope": "partial", "exam": "utme"},
])
def test_a_rule_that_differs_from_the_note_is_not_confirmed(change):
    """The choice "Government or Economics" may also fill the open place, but one subject fills one place."""
    text = "Requires five (5) 'O' Level credit passes in English Language, Mathematics, Government or Economics and any two (2) other subjects."
    everything = {"ENG", "MATH", "GOV", "ECON", "HIS", "LIT"}

    def why(exam="olevel", scope="full", places=5, required=("ENG", "MATH"), passes=(), first=None):
        items = [(code, "required", None, None, None) for code in required]
        items += first or [(code, "one_of", "a", 1, "k") for code in ("GOV", "ECON")]
        items += [(code, "one_of", "b", 2, "k") for code in everything - {"ENG", "MATH"}]
        return _module("_second_requirement_reader").why_not_confirmed(
            text, "LAGOS", [(exam, scope, places, "", list(passes), items)], {"olevel": everything, "utme": set()}
        )

    assert why() is None
    assert why(**change)


def test_every_option_is_read_from_a_settled_requirement():
    assert len(_options()) > 400
    assert _show(row for row in _options() if row[1]["parse_status"] != "parsed") == []


def test_an_olevel_option_comes_from_an_olevel_statement():
    rows = [row for row in _options() if row[2] and row[0]["exam_type"] == "olevel"]
    assert len(rows) > 250
    assert _show(
        row for row in rows
        if not OLEVEL_WORD.search(row[0]["source_text"])
        or OTHER_ROUTE.search(row[0]["source_text"])
        or UTME_WORD.search(row[0]["source_text"])
    ) == []


def test_a_utme_option_comes_from_a_utme_statement():
    rows = [row for row in _options() if row[2] and row[0]["exam_type"] == "utme"]
    assert len(rows) > 150
    assert _show(
        row for row in rows
        if re.search(r"credit|\bo\W{0,2}\s?level|\bssce?\b", row[0]["source_text"], re.I)
        or OTHER_ROUTE.search(row[0]["source_text"])
    ) == []


def test_a_pass_only_subject_is_recorded_as_a_pass():
    missing = []
    for row in _options():
        option, _, items = row
        text = f"{option['source_text']} {option['condition_text']}"
        if not items or option["exam_type"] != "olevel" or re.search(
            r"pass in \w+ (?:will be accepted|may be considered)", text, re.I
        ):
            continue
        for name in PASS_ONLY.findall(text):
            if _named(name) - _passes(option):
                missing.append(row)
    assert _show(missing) == []


def test_every_subject_the_sentence_names_is_in_the_option():
    assert _show(
        (option, exception, items) for option, exception, items in _options()
        if items
        and not SUBSTITUTION.search(option["source_text"])
        and _named(option["source_text"]) - {item[3] for item in items} - _passes(option)
    ) == []


def test_the_places_in_an_option_add_up_to_its_minimum():
    wrong = []
    for row in _options():
        option, _, items = row
        if not items:
            continue
        groups = {group: minimum for role, group, minimum, *_ in items if role != "required"}
        required = {code for role, _, _, code, _ in items if role == "required"} - _passes(option)
        places = len(required) + sum(groups.values())
        if places != int(option["min_required"]) or (option["exam_type"] == "utme" and places > 3 + ("ENG" in required)):
            wrong.append(row)
    assert _show(wrong) == []


def test_a_condition_is_a_whole_sentence_of_the_requirement():
    def letters(text):
        text = re.sub(r"\butme(?: subjects?)?\b", "", text.lower())
        return re.sub(r"[^a-z0-9]", "", text).replace("0", "o")

    fragments = []
    for row in _options():
        option, exception, _ = row
        condition = letters(option["condition_text"])
        text = exception["requirement_text"]
        if not condition or re.search(r"\bas (?:in|for)\b|same as", text, re.I):
            # A reference to another programme takes over that programme's sentence.
            continue
        starts = [0, *(m.end() for m in re.finditer(r"[.;:)\]]|\bsubjects?\b", text, re.I))]
        if not any(letters(text[start:]).startswith(condition) for start in starts):
            fragments.append(row)
    assert _show(fragments) == []


@pytest.mark.parametrize("note, status, exam_type, passes", [
    # The O-level sentence decides the O-level rule, whatever stands beside it.
    ("DIRECT ENTRY: accepts two (2) 'A' Level passes in Geography and Economics. UTME: five (5) 'O' Level "
     "credit passes including English Language, Geography and any three (3) from Arts or Social Science "
     "subjects and at least 'O' Level pass in Mathematics.", "parsed", "olevel", ["MATH"]),
    ("UTME SUBJECTS: Geography, Economics and any one of Government or History.", "parsed", "utme", []),
    ("DIRECT ENTRY: accepts two (2) 'A' Level passes in Geography and Economics.", "not_subject_rule", None, None),
    ("UTME: requires five (5) 'O' Level credit passes from any Social Science or Arts subjects.", "parsed", "olevel", []),
    ("UTME: requires Five 'O' Level credit passes in English Language and Mathematics, Government or History, "
     "Economics, Geography, Commerce and Civic Education.", "needs_review", None, None),
    ("UTME: accepts five (5) 'O' Level credit passes in English Language, Mathematics, Physics, Chemistry and "
     "Biology. DIRECT ENTRY: accepts NCE. UTME: requires 'O' Level credit pass in Geography.", "needs_review", None, None),
    ("Accepts a) 'O' Level credit pass in Chemistry; b) ND/HND upper credit in Engineering.", "needs_review", None, None),
    ("UTME SUBJECTS: Mathematics, Chemistry, Biology, Physics and Geography.", "needs_review", None, None),
])
def test_one_note_gives_one_reading(note, status, exam_type, passes):
    rule = _module("_parse_local_subject_exceptions").parse_local_exception(note)
    assert rule["status"] == status
    if status == "parsed":
        assert rule["exam_type"] == exam_type
        assert (rule.get("pass_required_codes") or []) == passes
        if passes:
            assert "pass in Mathematics" in rule["condition_text"]
            assert "Geography" in rule["condition_text"]
            assert "Direct Entry" not in rule["condition_text"]


def test_credits_from_one_list_stay_in_that_list():
    rule = _module("_parse_local_subject_exceptions").parse_local_exception(
        "UTME: accepts five (5) 'O' Level credit passes from any Social Science or Arts subjects."
    )
    assert [(part[0], part[1]) for part in rule["parts"]] == [("one_of", 5)]
    assert not {"PHY", "CHEM", "MATH"} & set(rule["parts"][0][2])


# (programme, university, exam, status, first words, page of the brochure table)
PRINTED_FOR_ONE_UNIVERSITY = [
    ("Hausa", "TSUJ", "olevel", "needs_review", "Five (5) SSC credit passes including Hausa", "p57:r5"),
    ("Hausa", "YSU", "olevel", "needs_review", "Five (5) SSC credit passes including Hausa", "p57:r5"),
    ("Sociology", "EVANGEL", "utme", "needs_review", "Government/ History plus two (2)", "p125:r5"),
    ("Sociology", "PLASU", "utme", "needs_review", "Government/ History plus two (2)", "p125:r5"),
    ("Sociology", "SALEM", "utme", "needs_review", "Government/ History plus two (2)", "p125:r5"),
    ("Zoology", "AAU", "utme", "parsed", "Biology and any two (2) of Physics", "p118:r5"),
    ("Zoology", "ABUJA", "utme", "parsed", "Biology and any two (2) of Physics", "p118:r5"),
    # Held: a category without its subjects. For COVENANT another stored source
    # also prints a different rule.
    ("Psychology", "COVENANT", "utme", "needs_review", "Any three (3) subjects from Arts", "p91:r2"),
    ("Sociology", "COVENANT", "utme", "needs_review", "Government/ History plus two (2)", "p125:r5"),
]


@pytest.mark.parametrize("programme, school, exam, status, words, page", PRINTED_FOR_ONE_UNIVERSITY)
def test_a_rule_printed_for_one_university_keeps_its_source(programme, school, exam, status, words, page):
    rows = seed(SEED)
    jamb = next(r["id"] for r in rows["jamb_programmes"] if _text(r["jamb_name"]) == programme)
    university = next(r["id"] for r in rows["schools"] if _text(r["name"]) == school)
    found = [
        r for r in rows[EXCEPTIONS]
        if (r["school_id"], r["jamb_programme_id"], _text(r["exam_type"])) == (university, jamb, exam)
        and words in _text(r["requirement_text"])
    ]
    assert len(found) == 1
    assert _text(found[0]["parse_status"]) == status
    assert f".pdf:{page}" in _text(found[0]["source_label"])
    options = [r for r in rows[OPTIONS] if r["exception_id"] == found[0]["id"]]
    assert len(options) == (1 if status == "parsed" else 0)


def test_a_national_utme_rule_is_never_read_from_a_levels():
    texts = [
        _text(row["source_text"]) for row in seed("seed_subject_options")["programme_subject_options"]
        if _text(row["exam_type"]) == "utme"
    ]
    assert len(texts) > 100
    assert [text for text in texts if OTHER_ROUTE.search(text)] == []


def test_a_list_that_joins_separate_subjects_is_held():
    parse = _module("_parse_local_subject_exceptions").parse_local_exception
    assert parse("UTME SUBJECTS: Mathematics or Physics, Chemistry and Biology.")["status"] == "needs_review"
    assert parse("UTME SUBJECTS: Biology, Chemistry and any one of Physics or Mathematics.")["status"] == "parsed"


def _rule(option_id, exam, scope, required, condition=None, passes=()):
    option = {
        "id": option_id, "exam_type": exam, "rule_scope": scope, "min_required": len(set(required) - set(passes)),
        "condition_text": condition, "pass_required_codes": list(passes),
    }
    return option, [
        {"requirement_role": "required", "subject_catalog": {"name": name, "code": name}} for name in required
    ]


@pytest.mark.parametrize("rules, expected", [
    ([_rule("a", "utme", "full", ["Biology"])], "eligible_local_rule"),
    ([_rule("a", "utme", "full", ["Physics"])], "local_rule_gap"),
    ([_rule("a", "olevel", "partial", [], "at not more than two sittings")], "needs_confirmation"),
    ([_rule("a", "utme", "full", ["Biology"]), _rule("b", "olevel", "full", ["Physics"])], "local_rule_gap"),
    ([_rule("a", "utme", "full", ["Biology"]), _rule("b", "olevel", "partial", ["Physics"])], "local_condition_gap"),
    ([_rule("a", "utme", "full", ["Biology"]), _rule("b", "utme", "full", ["Physics"])], "needs_confirmation"),
    ([_rule("a", "olevel", "partial", ["Biology"]), _rule("b", "olevel", "partial", [], "note")], "needs_confirmation"),
    ([_rule("a", "olevel", "partial", ["Biology"])], "local_condition_met"),
    ([_rule("a", "olevel", "partial", ["Biology", "Chemistry"], passes=["Chemistry"])], "needs_confirmation"),
    ([_rule("a", "olevel", "partial", ["Biology", "Physics"], passes=["Physics"])], "local_condition_gap"),
])
def test_every_layer_has_to_agree_before_a_university_rule_reads_as_met(rules, expected):
    selected = {"biology", "chemistry"}
    assert spr._local_rule_status(
        [option for option, _ in rules],
        {option["id"]: items for option, items in rules},
        {"utme": selected, "olevel": selected},
    ) == expected


def test_a_pass_subject_is_named_in_the_note_to_the_student():
    option, items = _rule("a", "olevel", "partial", ["Biology", "Physics"], passes=["Physics"])
    result = spr._evaluate_school_subject_option(option, items, {"biology", "physics"})
    assert result["passes"] is True
    assert "a pass in Physics" in result["verificationNotes"][0]
    assert spr._evaluate_school_subject_option(option, items, {"biology", "chemistry"})["passes"] is False




class _Query:
    """A query that returns only the columns it selected, as the API does."""

    def __init__(self, rows):
        self.rows, self.columns = rows, "*"

    def select(self, columns, **_):
        self.columns = columns
        return self

    def __getattr__(self, _name):
        return lambda *args, **kwargs: self

    def execute(self):
        names = {name.strip() for name in re.sub(r"\([^)]*\)", "", self.columns).split(",")}
        rows = [{k: v for k, v in row.items() if self.columns == "*" or k in names} for row in self.rows]
        return type("Result", (), {"data": rows})()


@pytest.mark.parametrize("status, selected, expected", [
    # Three credits and a pass: the pass subject is not a fourth credit.
    ("parsed", {"english language", "biology", "mathematics", "chemistry"}, "needs_confirmation"),
    ("parsed", {"english language", "biology", "mathematics"}, "local_condition_gap"),
    ("needs_review", {"english language", "biology", "mathematics", "chemistry"}, "needs_confirmation"),
])
def test_a_chosen_university_keeps_its_own_answer(monkeypatch, status, selected, expected):
    pair = {"school_id": "s1", "jamb_programme_id": "jp1"}
    option, items = _rule("local", "olevel", "partial", ["English Language", "Biology", "Mathematics"], passes=["MATH"])
    items[2]["subject_catalog"]["code"] = "MATH"
    tables = {
        "schools": [{"id": "s1"}],
        "school_programmes": [{**pair, "id": "sp1"}],
        "v_school_jamb_programmes": [
            {**pair, "school_name": "Example", "institution_type": "university", "jamb_name": "Example"}
        ],
        "school_programme_requirement_exceptions": [
            {**pair, "exam_type": "olevel", "requirement_text": "text", "parse_status": status}
        ],
        "school_programme_subject_options": [{**pair, **option, "min_required": 3}] if status == "parsed" else [],
        "school_programme_subject_option_items": [{**item, "option_id": "local"} for item in items],
    }
    # The joined subject columns are part of the item query.
    service = type("Service", (), {"table": lambda self, name: _Query(tables.get(name, []))})()
    monkeypatch.setattr(spr, "_svc", lambda: service)
    monkeypatch.setattr(spr, "_filter_user_facing_school_rows", lambda rows, _svc: rows)
    row = spr._attach_school_context(
        [{"jambProgrammeId": "jp1", "eligibilityStatus": "eligible"}], set(), selected, "s1"
    )[0]
    assert row["schoolOfferings"][0]["universityEligibilityStatus"] == expected
    assert row["eligibilityStatus"] == "olevel_grade_check_required"
    assert "Confirm it with the university" in row["verificationNotes"][-1]
