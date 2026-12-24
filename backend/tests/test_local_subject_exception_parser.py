import gzip
import json
import re
import sys
import uuid
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "data" / "career-mapping"))

from _parse_local_subject_exceptions import parse_local_exception  # noqa: E402
from _parse_subject_options import (  # noqa: E402
    ARTS,
    OLEVEL_CODES,
    UTME_CODES,
    olevel_parts_are_matchable,
    parse_olevel,
    parse_utme,
)
from routes import student_pipeline_routes as spr  # noqa: E402


def _read_seed_career_pilot(backend_dir: Path) -> str:
    """seed_career_pilot is committed only as .sql.gz (transport rule); fall back from raw .sql."""
    raw = backend_dir / "seed_career_pilot.sql"
    if raw.exists():
        return raw.read_text(encoding="utf-8")
    with gzip.open(backend_dir / "seed_career_pilot.sql.gz", "rt", encoding="utf-8") as handle:
        return handle.read()


def _seed_uid(*parts):
    namespace = uuid.UUID("5c1f7e00-0000-4000-8000-0000ca4ee401")
    return str(uuid.uuid5(namespace, "|".join(parts)))


class _Result:
    def __init__(self, data):
        self.data = data


class _Query:
    def __init__(self, data):
        self.data = data

    def select(self, *args, **kwargs):
        return self

    def in_(self, *args, **kwargs):
        return self

    def eq(self, *args, **kwargs):
        return self

    def limit(self, *args, **kwargs):
        return self

    def execute(self):
        return _Result(self.data)


class _Service:
    def __init__(self, tables):
        self.tables = tables

    def table(self, name):
        return _Query(self.tables.get(name, []))


def test_exact_local_utme_rule_is_structured():
    result = parse_local_exception(
        "UTME SUBJECTS: LAGOS requires Mathematics, Economics and any one (1) subject from Science, Social Science or Arts."
    )
    assert result["status"] == "parsed"
    assert result["exam_type"] == "utme"
    assert result["rule_scope"] == "full"
    assert result["min_required"] == 3


def test_fed_dutse_criminology_utme_collapses_only_a_subset_of_an_open_category():
    source_note = (
        "UTME SUBJECTS: For Criminology and Security Studies, FED-DUTSE requires "
        "Economics, Government/Geography, Islamic Studies/CRS/Hausa or any "
        "other Arts subject."
    )
    parsed = parse_local_exception(source_note)

    assert parsed["status"] == "parsed"
    assert parsed["exam_type"] == "utme"
    assert parsed["rule_scope"] == "full"
    assert parsed["min_required"] == 3
    assert ("required", "ECON") in parsed["parts"]
    groups = [part for part in parsed["parts"] if part[0] == "one_of"]
    assert {frozenset(part[2]) for part in groups} == {
        frozenset({"GOV", "GEO"}),
        frozenset(set(ARTS) - {"GOV", "GEO"}),
    }

    # A listed choice outside Arts prevents the category simplification.
    unsupported_union = parse_local_exception(
        "UTME: Economics, Physics/Chemistry or any other Arts subject."
    )
    assert unsupported_union["status"] == "needs_review"


def test_fed_dutse_criminology_utme_rule_is_seeded_and_matches_only_its_offering(monkeypatch):
    repo = Path(__file__).resolve().parents[2]
    source = json.loads(
        (repo / "data/career-mapping/jamb/social_management_offerings.json")
        .read_text(encoding="utf-8")
    )
    programme = next(
        row for row in source["programmes"]
        if row["jamb_name"] == "Criminology and Security Studies"
    )
    assert programme["utme_subjects"] is None
    assert programme["olevel_requirement"] is None
    correction = next(
        row for row in programme["requirement_extraction_corrections"]
        if row["layer"] == "utme"
    )
    assert correction["corrected_national_text"] is None
    waiver = next(
        row for row in programme["institution_waivers"]
        if row.get("institutions") == ["FED-DUTSE"]
        and "For Criminology and Security Studies, FED-DUTSE requires Economics" in row["note"]
    )
    parsed = parse_local_exception(waiver["note"])
    assert parsed["status"] == "parsed"
    assert parsed["rule_scope"] == "full"

    school_id = _seed_uid("school", "FED-DUTSE")
    jamb_id = _seed_uid("jamb", "Criminology and Security Studies")
    seed_lines = _read_seed_career_pilot(repo / "backend").splitlines()
    exception_line = next(
        line for line in seed_lines
        if waiver["source_locator"] in line
        and f"'{school_id}'" in line
        and f"'{jamb_id}'" in line
        and "'utme'" in line
        and "'parsed'" in line
    )
    exception_id = re.search(r"\('([^']+)'", exception_line).group(1)
    option_line = next(
        line for line in seed_lines
        if f"'{exception_id}'" in line
        and f"'{school_id}'" in line
        and f"'{jamb_id}'" in line
        and "'utme', 'full'" in line
    )
    option_id = re.search(r"\('([^']+)'", option_line).group(1)
    item_lines = [
        line for line in seed_lines
        if "INSERT INTO school_programme_subject_option_items" in line
        and f"'{option_id}'" in line
    ]
    seeded_codes = {re.search(r"sc\.code = '([A-Z]+)'", line).group(1) for line in item_lines}
    expected_codes = {"ECON", "GOV", "GEO", *(set(ARTS) - {"GOV", "GEO"})}
    assert seeded_codes == expected_codes

    subject_names = {
        "ARA": "Arabic", "ART": "Fine Art", "CRS": "Christian Religious Studies",
        "ECON": "Economics", "FRE": "French", "GEO": "Geography", "GOV": "Government",
        "HAU": "Hausa", "HIS": "History", "IGB": "Igbo", "IRS": "Islamic Studies",
        "LIT": "Literature in English", "MUS": "Music", "YOR": "Yoruba",
    }
    items = []
    group_number = 0
    for part in parsed["parts"]:
        if part[0] == "required":
            codes = [part[1]]
            role, group_key, group_min, distinct_group = "required", None, None, None
        else:
            _, group_min, codes, *tail = part
            group_number += 1
            role, group_key = "one_of", f"group_{group_number}"
            distinct_group = tail[0] if tail else None
        for code in codes:
            items.append({
                "option_id": option_id,
                "requirement_role": role,
                "group_key": group_key,
                "min_from_group": group_min,
                "distinct_group_key": distinct_group,
                "subject_catalog": {"code": code, "name": subject_names[code]},
            })

    monkeypatch.setattr(spr, "_svc", lambda: _Service({
        "school_programme_requirement_exceptions": [{
            "id": exception_id,
            "parse_status": "parsed",
        }],
        "school_programme_subject_options": [{
            "id": option_id,
            "exception_id": exception_id,
            "school_id": school_id,
            "jamb_programme_id": jamb_id,
            "exam_type": "utme",
            "rule_scope": "full",
            "min_required": parsed["min_required"],
            "source_text": parsed["rule_text"],
        }],
        "school_programme_subject_option_items": items,
    }))

    selected = {"english language", "economics", "government", "christian religious studies"}
    matches = spr._match_verified_school_subject_options(selected, "utme", school_id=school_id)
    assert len(matches) == 1
    assert matches[0]["jambProgrammeId"] == jamb_id
    assert matches[0]["universityMatchSchoolId"] == school_id
    assert spr._match_verified_school_subject_options(
        {"english language", "economics", "government", "physics"}, "utme", school_id=school_id
    ) == []
    assert spr._match_verified_school_subject_options(
        selected, "utme", school_id="another-school"
    ) == []


def test_criminology_open_olevel_waivers_keep_exact_counts_scope_and_university_links():
    repo = Path(__file__).resolve().parents[2]
    source = json.loads(
        (repo / "data/career-mapping/jamb/social_management_offerings.json")
        .read_text(encoding="utf-8")
    )
    programme = next(
        row for row in source["programmes"]
        if row["jamb_name"] == "Criminology and Security Studies"
    )
    school_expectations = {
        "AAUA": {
            "scope": "full",
            "required": {"ENG", "MATH"},
            "groups": {
                frozenset({"GOV", "HIS"}),
                frozenset({"ARA", "ART", "COMM", "CRS", "ECON", "EFIK", "FRE", "GEO", "HAU", "IGB", "IRS", "LIT", "MUS", "YOR"}),
            },
            "locator": "Special Consideration (Waiver) item (x), AAUA clause for Criminology and Security Studies",
        },
        "FED-OYE EKITI": {
            "scope": "full",
            "required": {"ENG", "MATH", "GOV"},
            "groups": {
                frozenset({"COMM", "ECON", "GEO"}),
                frozenset({"AGRIC", "ARA", "ART", "BIO", "CHEM", "CRS", "EFIK", "FMATH", "FRE", "FSN", "HAU", "HIS", "HSC", "IGB", "IRS", "LIT", "MUS", "PE", "PHY", "TD", "YOR"}),
            },
            "locator": "Special Consideration (Waiver) item (xxiv), FED-OYE EKITI Criminology and Security Studies subclause",
        },
        "FED-DUTSE": {
            "scope": "partial",
            "required": {"ENG", "MATH"},
            "groups": {
                frozenset({"COMM", "ECON", "GEO", "GOV"}),
                frozenset({"ARA", "ART", "CRS", "EFIK", "FRE", "HAU", "HIS", "IGB", "IRS", "LIT", "MUS", "YOR"}),
            },
            "locator": "Special Consideration (Waiver) item (xxxviii), FED-DUTSE Criminology and Security Studies subclause",
        },
    }
    seed_lines = _read_seed_career_pilot(repo / "backend").splitlines()
    jamb_id = _seed_uid("jamb", "Criminology and Security Studies")

    for institution, expected in school_expectations.items():
        waiver = next(
            row for row in programme["institution_waivers"]
            if row.get("institutions") == [institution]
            and row.get("note", "").startswith("O'Level:")
            and expected["locator"] in row.get("source_locator", "")
        )
        parsed = parse_local_exception(waiver["note"])
        assert parsed["status"] == "parsed"
        assert parsed["exam_type"] == "olevel"
        assert parsed["rule_scope"] == expected["scope"]
        assert parsed["min_required"] == 5
        assert {part[1] for part in parsed["parts"] if part[0] == "required"} == expected["required"]
        assert {
            frozenset(part[2]) for part in parsed["parts"] if part[0] == "one_of"
        } == expected["groups"]
        if institution == "FED-DUTSE":
            assert parsed["condition_text"].endswith("at not more than two (2) sittings.")
            assert "any one Arts subject" in parsed["condition_text"]

        school_id = _seed_uid("school", institution)
        exception_line = next(
            line for line in seed_lines
            if waiver["source_locator"] in line
            and f"'{school_id}'" in line
            and f"'{jamb_id}'" in line
            and "'olevel'" in line
            and "'parsed'" in line
        )
        exception_id = re.search(r"\('([^']+)'", exception_line).group(1)
        option_line = next(
            line for line in seed_lines
            if f"'{exception_id}'" in line
            and f"'{school_id}'" in line
            and f"'{jamb_id}'" in line
            and f"'olevel', '{expected['scope']}'" in line
        )
        option_id = re.search(r"\('([^']+)'", option_line).group(1)
        item_lines = [
            line for line in seed_lines
            if "INSERT INTO school_programme_subject_option_items" in line
            and f"'{option_id}'" in line
        ]
        seeded_codes = {
            re.search(r"sc\.code = '([A-Z]+)'", line).group(1)
            for line in item_lines
        }
        assert seeded_codes == expected["required"] | set().union(*expected["groups"])


def test_category_qualified_relevance_stays_partial_but_named_lists_resolve():
    category_rule = parse_local_exception(
        "UTME SUBJECTS: EVANGEL accepts Mathematics or Economics plus any two "
        "(2) relevant Arts or Social Science subjects."
    )
    assert category_rule["status"] == "needs_review"
    assert category_rule["reason"] == "utme_parse_failed"

    named_rule = parse_local_exception(
        "UTME SUBJECTS: requires Economics, Government and one other relevant "
        "subject from History or Geography."
    )
    assert named_rule["status"] == "parsed"
    assert named_rule["rule_scope"] == "full"
    assert ("one_of", 1, ["GEO", "HIS"]) in named_rule["parts"]

    suitable_named_rule = parse_local_exception(
        "UTME SUBJECTS: requires Economics, Government and one other suitable "
        "subject from History or Geography."
    )
    assert suitable_named_rule["rule_scope"] == "full"
    assert ("one_of", 1, ["GEO", "HIS"]) in suitable_named_rule["parts"]


def test_covenant_2026_sociology_prospectus_resolves_its_exact_exam_pools():
    path = (
        Path(__file__).resolve().parents[2]
        / "data"
        / "career-mapping"
        / "jamb"
        / "brochure_subject_overrides.json"
    )
    programme = json.loads(path.read_text(encoding="utf-8"))["Sociology"]
    rules = [
        row for row in programme["add_institution_waivers"]
        if row["institution"] == "COVENANT"
    ]
    assert len(rules) == 2
    assert all("covenantuniversity.edu.ng" in row["source_url"] for row in rules)

    utme = parse_local_exception(next(row["note"] for row in rules if row["note"].startswith("UTME:")))
    assert utme["status"] == "parsed"
    assert utme["rule_scope"] == "full"
    assert ("required", "ENG") in utme["parts"]
    utme_pool = next(part for part in utme["parts"] if part[0] == "one_of")
    assert utme_pool[1] == 3
    assert set(utme_pool[2]) == {
        "ARA", "ART", "BIO", "CHEM", "CRS", "ECON", "GEO", "GOV",
        "HIS", "IGB", "IRS", "MUS", "PHY", "YOR",
    }

    olevel = parse_local_exception(next(row["note"] for row in rules if row["note"].startswith("O'Level:")))
    assert olevel["status"] == "parsed"
    assert olevel["rule_scope"] == "full"
    assert {part[1] for part in olevel["parts"] if part[0] == "required"} == {"ENG", "MATH"}
    olevel_pool = next(part for part in olevel["parts"] if part[0] == "one_of")
    assert olevel_pool[1] == 3
    assert {"CSC", "CSCI", "DPR", "INTS"} <= set(olevel_pool[2])


def test_ibadan_open_ended_utme_rules_use_exact_programme_scopes():
    path = (
        Path(__file__).resolve().parents[2]
        / "data"
        / "career-mapping"
        / "jamb"
        / "brochure_subject_overrides.json"
    )
    overrides = json.loads(path.read_text(encoding="utf-8"))
    expected = {
        "Archaeology": {"CRS", "ECON", "GEO", "GOV", "HAU", "HIS", "IGB", "IRS", "LIT", "YOR"},
        "Anthropology": {"CRS", "ECON", "GEO", "GOV", "HAU", "HIS", "IGB", "IRS", "LIT", "YOR"},
        "ARCHEAOLOGY": {"BIO", "CHEM", "GEO", "MATH", "PHY"},
        "ANTHROPOLOGY": {"CHEM", "GEO", "MATH", "PHY"},
        "Zoology": {"CHEM", "GEO", "MATH", "PHY"},
    }
    for programme, expected_pool in expected.items():
        waiver = next(
            row for row in overrides[programme]["add_institution_waivers"]
            if row["institution"] == "IBADAN"
        )
        assert waiver["source_url"] in {
            "https://admissions.ui.edu.ng/Regulation.pdf",
            "https://ui.edu.ng/content/advertisement-course-requirements",
        }
        parsed = parse_local_exception(waiver["note"])
        assert parsed["status"] == "parsed"
        assert parsed["exam_type"] == "utme"
        assert parsed["rule_scope"] == "full"
        assert parsed["min_required"] == 4
        choice = next(part for part in parsed["parts"] if part[0] == "one_of")
        assert set(choice[2]) == expected_pool


def test_ibadan_other_faculty_pools_are_complete_and_checker_selectable():
    path = (
        Path(__file__).resolve().parents[2]
        / "data"
        / "career-mapping"
        / "jamb"
        / "brochure_subject_overrides.json"
    )
    overrides = json.loads(path.read_text(encoding="utf-8"))
    expected_group_counts = {
        "Arabic Studies": (2, 1),
        "Classical Studies": (3, 2),
        "Philosophy": (3, 2),
        "Political Science": (3, 2),
        "Psychology": (2, 2),
        "Sociology": (3, 1),
        "Eco-Tourism and Wildlife Management": (2, 2),
    }
    approved_utme_codes = set(UTME_CODES) - {"ENG"}

    for programme, (expected_slots, expected_groups) in expected_group_counts.items():
        waiver = next(
            row for row in overrides[programme]["add_institution_waivers"]
            if row["institution"] == "IBADAN"
        )
        assert waiver["source_url"] == "https://ui.edu.ng/content/advertisement-course-requirements"
        parsed = parse_local_exception(waiver["note"])
        assert parsed["status"] == "parsed"
        assert parsed["rule_scope"] == "full"
        groups = [part for part in parsed["parts"] if part[0] == "one_of"]
        assert sum(int(part[1]) for part in groups) == expected_slots
        assert len(groups) == expected_groups
        assert all(set(part[2]) <= approved_utme_codes for part in groups)


def test_local_utme_open_choices_exclude_olevel_only_catalogue_subjects():
    parsed = parse_local_exception("UTME: Any three (3) subjects.")
    assert parsed["status"] == "parsed"
    group = next(part for part in parsed["parts"] if part[0] == "one_of")
    assert set(group[2]) == set(UTME_CODES) - {"ENG"}
    assert {"CSC", "PHE"} <= set(group[2])
    assert not (set(group[2]) - set(UTME_CODES))


def test_official_local_rules_are_seeded_under_the_correct_university_and_programme():
    lines = _read_seed_career_pilot(Path(__file__).resolve().parents[1]).splitlines()
    cases = (
        (
            "ARCHEAOLOGY",
            "IBADAN",
            "https://admissions.ui.edu.ng/Regulation.pdf",
            "University of Ibadan Undergraduate Admission Regulations, Archaeology (Science)",
        ),
        (
            "ANTHROPOLOGY",
            "IBADAN",
            "https://admissions.ui.edu.ng/Regulation.pdf",
            "University of Ibadan Undergraduate Admission Regulations, Anthropology (Science)",
        ),
        (
            "Archaeology",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Archaeology (Arts)",
        ),
        (
            "Arabic Studies",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Arabic Studies",
        ),
        (
            "Anthropology",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Anthropology (Arts)",
        ),
        (
            "Classical Studies",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Classics",
        ),
        (
            "Philosophy",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Philosophy",
        ),
        (
            "Political Science",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Political Science",
        ),
        (
            "Psychology",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Psychology",
        ),
        (
            "Sociology",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Sociology",
        ),
        (
            "Zoology",
            "IBADAN",
            "https://admissions.ui.edu.ng/Regulation.pdf",
            "University of Ibadan Undergraduate Admission Regulations, Zoology and Science-subject definition",
        ),
        (
            "Eco-Tourism and Wildlife Management",
            "IBADAN",
            "https://ui.edu.ng/content/advertisement-course-requirements",
            "University of Ibadan current undergraduate admission requirements, Wildlife & Ecotourism Management",
        ),
        (
            "Sociology",
            "COVENANT",
            "https://storage.covenantuniversity.edu.ng/wp-content/uploads/2026/05/2026-Undergraduate-Prospectus-May-19.pdf",
            "Covenant 2026 Undergraduate Prospectus, Sociology Admission Requirements",
        ),
    )

    for jamb_name, institution, source_url, source_label in cases:
        school_id = _seed_uid("school", institution)
        jamb_id = _seed_uid("jamb", jamb_name)
        exception_line = next(
            line for line in lines
            if source_url in line
            and source_label in line
            and f"'{school_id}'" in line
            and f"'{jamb_id}'" in line
            and "UTME:" in line
        )
        exception_id = re.search(r"\('([^']+)'", exception_line).group(1)
        assert "'utme'" in exception_line and "'parsed'" in exception_line

        option_line_index = next(
            index for index, line in enumerate(lines)
            if f"'{exception_id}'" in line and "'utme', 'full'" in line
        )
        option_insert_index = max(
            index for index, line in enumerate(lines[:option_line_index])
            if "INSERT INTO school_programme_subject_options" in line
        )
        assert option_insert_index < option_line_index
        option_line = lines[option_line_index]
        option_id = re.search(r"\('([^']+)'", option_line).group(1)
        item_lines = [
            line for line in lines
            if "INSERT INTO school_programme_subject_option_items" in line
            and f"'{option_id}'" in line
        ]
        assert any("sc.code = 'ENG'" in line for line in item_lines)
        assert item_lines


def test_unscoped_relevant_local_rule_stays_review_only():
    result = parse_local_exception(
        "UTME SUBJECTS: requires English Language, Mathematics and any two "
        "relevant subjects."
    )
    assert result["status"] == "needs_review"
    assert result["reason"] == "utme_parse_failed"


def test_exact_local_olevel_rule_is_structured_even_when_marker_is_mislabeled():
    result = parse_local_exception(
        "UTME: PHC requires Five (5) SSC credit passes to include English Language, Mathematics, Economics and any other two (2) subjects from Government/History, Geography, Commerce."
    )
    assert result["status"] == "parsed"
    assert result["exam_type"] == "olevel"
    assert result["min_required"] == 5


def test_open_ended_olevel_credit_count_keeps_named_subjects_and_exact_remainder():
    text = (
        "Five SSC credit passes to include English Language, Mathematics "
        "and any other three subjects."
    )
    parsed = parse_olevel(text)

    assert parsed is not None
    minimum, parts = parsed
    assert minimum == 5
    assert ("required", "ENG") in parts
    assert ("required", "MATH") in parts
    remainder = next(part for part in parts if part[0] == "one_of")
    assert remainder[1] == 3
    assert not {"ENG", "MATH"}.intersection(remainder[2])
    assert olevel_parts_are_matchable(text, parsed)


def test_any_olevel_subjects_does_not_invent_english_or_mathematics():
    text = "Five SSC credit passes in any subjects."
    parsed = parse_olevel(text)

    assert parsed is not None
    minimum, parts = parsed
    assert minimum == 5
    assert len(parts) == 1
    assert parts[0][0:2] == ("one_of", 5)
    assert set(parts[0][2]) == set(OLEVEL_CODES)
    assert olevel_parts_are_matchable(text, parsed)


def test_open_ended_utme_three_subjects_uses_non_english_slots():
    parts = parse_utme("Any three subjects", UTME_CODES)

    assert parts is not None
    assert len(parts) == 1
    assert parts[0][0:2] == ("one_of", 3)
    assert "ENG" not in parts[0][2]


def test_open_ended_utme_count_over_three_stays_unparsed():
    assert parse_utme("Any four subjects", UTME_CODES) is None
    assert parse_utme("Mathematics and any other four subjects", UTME_CODES) is None


def test_local_in_lieu_substitution_composes_with_programme_baseline():
    note = "UTME: COOU accepts Commerce in lieu of Economics."
    baseline = "Use of English, Mathematics and Economics"

    partial = parse_local_exception(note)
    assert partial["status"] == "parsed"
    assert partial["rule_scope"] == "partial"
    assert partial["reason"] == "subject_substitution_requires_baseline"

    result = parse_local_exception(note, baseline_text=baseline)
    assert result["status"] == "parsed"
    assert result["rule_scope"] == "full"
    assert result["exam_type"] == "utme"
    assert result["min_required"] == 3
    assert ("required", "ENG") in result["parts"]
    assert ("required", "MATH") in result["parts"]
    choice = next(part for part in result["parts"] if part[0] == "one_of")
    assert {"ECON", "COMM"}.issubset(set(choice[2]))


def test_local_in_lieu_substitution_stays_partial_without_exact_baseline():
    result = parse_local_exception(
        "UTME: COOU accepts Commerce in lieu of Economics.",
        baseline_text="Use of English, Mathematics and Government",
    )

    assert result["status"] == "parsed"
    assert result["rule_scope"] == "partial"
    assert result["reason"] == "subject_substitution_requires_baseline"


def test_composed_local_substitution_matches_only_its_university_programme_pair(monkeypatch):
    note = "UTME: COOU accepts Commerce in lieu of Economics."
    parsed = parse_local_exception(
        note,
        baseline_text="Mathematics, Economics, plus any one (1) of Government and Geography.",
    )
    subject_names = {
        "MATH": "Mathematics",
        "ECON": "Economics",
        "COMM": "Commerce",
        "GOV": "Government",
        "GEO": "Geography",
    }
    items = []
    group_number = 0
    for part in parsed["parts"]:
        if part[0] == "required":
            codes = [part[1]]
            role = "required"
            group_key = None
            group_min = None
            distinct_group = None
        else:
            _, group_min, codes, *tail = part
            role = "one_of"
            group_number += 1
            group_key = f"group_{group_number}"
            distinct_group = tail[0] if tail else None
        for code in codes:
            items.append({
                "option_id": "coou-business-admin-utme",
                "requirement_role": role,
                "group_key": group_key,
                "min_from_group": group_min,
                "distinct_group_key": distinct_group,
                "subject_catalog": {"code": code, "name": subject_names[code]},
            })
    monkeypatch.setattr(
        spr,
        "_svc",
        lambda: _Service({
            "school_programme_requirement_exceptions": [{
                "id": "exception-coou-business-admin",
                "parse_status": "parsed",
            }],
            "school_programme_subject_options": [{
                "id": "coou-business-admin-utme",
                "exception_id": "exception-coou-business-admin",
                "school_id": "school-coou",
                "jamb_programme_id": "jamb-business-administration",
                "exam_type": "utme",
                "rule_scope": parsed["rule_scope"],
                "min_required": parsed["min_required"],
                "source_text": parsed["rule_text"],
            }],
            "school_programme_subject_option_items": items,
        }),
    )

    selected = {"mathematics", "commerce", "government"}
    coou_rows = spr._match_verified_school_subject_options(
        selected, "utme", school_id="school-coou"
    )
    other_school_rows = spr._match_verified_school_subject_options(
        selected, "utme", school_id="school-abuja"
    )

    assert len(coou_rows) == 1
    assert coou_rows[0]["jambProgrammeId"] == "jamb-business-administration"
    assert coou_rows[0]["universityMatchSchoolId"] == "school-coou"
    assert "Commerce" in coou_rows[0]["matchedSubjects"]
    assert other_school_rows == []


def test_generated_coou_business_administration_rule_links_composed_items_to_pair():
    lines = _read_seed_career_pilot(Path(__file__).resolve().parents[1]).splitlines()
    school_row = next(
        line for line in lines
        if "'COOU', 'university', true, 'COOU'" in line
    )
    school_id = re.search(r"\('([^']+)'", school_row).group(1)
    programme_row = next(
        line for line in lines
        if "'Business Administration', 'Administration', 'B.Sc/B.A'" in line
    )
    programme_id = re.search(r"\('([^']+)'", programme_row).group(1)
    option_row = next(
        line for line in lines
        if "institution-specific substitution: Commerce in lieu of Economics" in line
        and f"'{school_id}'" in line
        and f"'{programme_id}'" in line
        and "'utme', 'full'" in line
    )
    option_id = re.search(r"\('([^']+)'", option_row).group(1)
    item_rows = [
        line for line in lines
        if "INSERT INTO school_programme_subject_option_items" in line
        and f"'{option_id}'" in line
    ]

    assert any("'required'" in line and "sc.code = 'MATH'" in line for line in item_rows)
    for code in ("COMM", "ECON"):
        assert any(
            "'one_of', 'group_1', 1, 'local_subject_substitution'" in line
            and f"sc.code = '{code}'" in line
            for line in item_rows
        )
    for code in ("GOV", "GEO"):
        assert any(
            "'one_of', 'group_2', 1, NULL" in line
            and f"sc.code = '{code}'" in line
            for line in item_rows
        )


def test_sitting_limit_is_preserved_as_a_condition():
    result = parse_local_exception(
        "UTME: BOWEN requires five (5)'O' Level credit passes to include English Language, Literature in English and three (3) other Arts subjects at not more than two (2) sittings."
    )
    assert result["status"] == "parsed"
    assert result["rule_scope"] == "partial"
    assert result["condition_text"].endswith("three (3) other Arts subjects at not more than two (2) sittings.")


def test_lasu_peace_studies_institution_subject_rules_are_structured_with_sitting_condition_separate():
    olevel = parse_local_exception(
        "O'Level: Five credit passes in the Senior School Certificate, including "
        "Mathematics, English, Economics and Government/History, obtained at not "
        "more than two sittings."
    )
    utme = parse_local_exception(
        "UTME subjects: English Language and three (3) Arts or Social Science subjects."
    )

    assert olevel["status"] == "parsed"
    assert olevel["exam_type"] == "olevel"
    assert olevel["rule_scope"] == "partial"  # sittings are preserved, not silently treated as satisfied
    assert olevel["min_required"] == 5
    assert {part[1] for part in olevel["parts"] if part[0] == "required"} == {"ENG", "MATH", "ECON"}
    assert any(part[0] == "one_of" and set(part[2]) == {"GOV", "HIS"} for part in olevel["parts"])
    assert "obtained at not more than two sittings" in olevel["condition_text"]

    assert utme["status"] == "parsed"
    assert utme["exam_type"] == "utme"
    assert utme["rule_scope"] == "full"
    assert utme["min_required"] == 4
    assert ("required", "ENG") in utme["parts"]
    assert any(part[0] == "one_of" and part[1] == 3 for part in utme["parts"])


def test_cross_reference_stays_review_only():
    result = parse_local_exception("UTME SUBJECTS: AUN same as in Finance.")
    assert result == {"status": "needs_review", "reason": "cross_reference"}


def test_waiver_and_sitting_condition_are_structured_without_full_eligibility_claim():
    waiver = parse_local_exception(
        "UTME: PLASU accepts Commerce or Principles of Accounts in lieu of Economics."
    )
    sitting = parse_local_exception(
        "UTME: DELSU requires five credits at not more than two sittings."
    )
    assert waiver["status"] == "parsed"
    assert waiver["rule_scope"] == "partial"
    assert waiver["condition_text"]
    assert sitting["status"] == "parsed"
    assert sitting["rule_scope"] == "partial"
    assert "sittings" in sitting["condition_text"]


def test_direct_entry_note_is_not_a_subject_rule():
    result = parse_local_exception("DIRECT ENTRY (i) ABU accepts ND at Credit level.")
    assert result == {"status": "not_subject_rule", "reason": "direct_entry"}


def test_condition_only_rule_cannot_pass_without_subject_items():
    result = spr._evaluate_school_subject_option(
        {"exam_type": "utme", "min_required": 0, "condition_text": "Mathematics is not compulsory"},
        [],
        {"mathematics"},
    )
    assert result["passes"] is False
    assert result["missingSubjects"]


def test_university_rule_is_evaluated_only_for_its_offering(monkeypatch):
    monkeypatch.setattr(
        spr,
        "_svc",
        lambda: _Service(
            {
                "schools": [{"id": "s1", "address": "1 Main Road", "city": "Lagos", "state": "Lagos", "country": "Nigeria"}],
                "school_programmes": [{"id": "sp1", "school_id": "s1", "jamb_programme_id": "jp1", "remarks": None}],
                "school_programme_requirement_exceptions": [{
                    "school_id": "s1", "jamb_programme_id": "jp1", "exam_type": "utme",
                    "requirement_text": "Mathematics, Economics and any one Social Science subject",
                    "source_file": "brochure", "source_label": "brochure:jp1:s1:0", "parse_status": "parsed",
                }],
                "school_programme_subject_options": [{
                    "id": "local1", "exception_id": "ex1", "school_programme_id": "sp1",
                    "school_id": "s1", "jamb_programme_id": "jp1", "exam_type": "utme",
                    "rule_scope": "full", "option_label": "University UTME rule", "min_required": 3,
                    "source_text": "Mathematics, Economics and any one Social Science subject",
                    "condition_text": None,
                }],
                "school_programme_subject_option_items": [
                    {"option_id": "local1", "requirement_role": "required", "group_key": None, "min_from_group": None, "distinct_group_key": None, "subject_catalog": {"name": "Mathematics"}},
                    {"option_id": "local1", "requirement_role": "required", "group_key": None, "min_from_group": None, "distinct_group_key": None, "subject_catalog": {"name": "Economics"}},
                    {"option_id": "local1", "requirement_role": "one_of", "group_key": "g1", "min_from_group": 1, "distinct_group_key": None, "subject_catalog": {"name": "Government"}},
                ],
            }
        ),
    )
    rows = spr._attach_school_details(
        [{"schoolId": "s1", "jambProgrammeId": "jp1"}],
        {"mathematics", "economics", "government"},
        set(),
    )
    assert rows[0]["universityEligibilityStatus"] == "eligible_local_rule"
    assert rows[0]["address"] == "1 Main Road"


def test_direct_entry_is_hidden_from_current_student_offering_payload(monkeypatch):
    monkeypatch.setattr(
        spr,
        "_svc",
        lambda: _Service(
            {
                "schools": [],
                "school_programmes": [{
                    "id": "sp1",
                    "school_id": "s1",
                    "jamb_programme_id": "jp1",
                    "utme_subjects": "Mathematics, Physics and Chemistry",
                    "olevel_requirement": "Five credits",
                    "direct_entry": "Two A-Level passes",
                    "remarks": None,
                }],
                "school_programme_requirement_exceptions": [{
                    "school_id": "s1",
                    "jamb_programme_id": "jp1",
                    "exam_type": "direct_entry",
                    "requirement_text": "Two A-Level passes",
                    "source_file": "brochure",
                    "source_label": "brochure:jp1:s1:0",
                    "parse_status": "needs_review",
                }],
                "school_programme_subject_options": [{
                    "id": "direct1",
                    "school_id": "s1",
                    "jamb_programme_id": "jp1",
                    "exam_type": "direct_entry",
                    "rule_scope": "full",
                    "source_text": "Two A-Level passes",
                    "min_required": 2,
                }],
                "school_programme_subject_option_items": [],
            }
        ),
    )
    rows = spr._attach_school_details([{"schoolId": "s1", "jambProgrammeId": "jp1"}])
    assert "universityDirectEntry" not in rows[0]
    assert rows[0]["universityRequirementExceptions"] == []
    assert rows[0]["universityStructuredSubjectRules"] == []
