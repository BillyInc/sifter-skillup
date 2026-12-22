"""Regression tests for brochure qualifier and open-slot semantics."""

import sys
import json
import re
from pathlib import Path


PARSER_DIR = Path(__file__).parents[2] / "data" / "career-mapping"
if str(PARSER_DIR) not in sys.path:
    sys.path.insert(0, str(PARSER_DIR))

import _parse_subject_options as parser
from _gen_subject_rule_records import load_programmes, source_rule, source_rule_with_variants
from _parse_local_subject_exceptions import parse_local_exception
from _jamb_source_rules import apply_brochure_subject_overrides
from _gen_subject_rule_records import resolve_contextual_rules


def test_any_other_subject_is_an_open_slot_after_an_arts_requirement():
    parts = parser.parse_utme(
        "Two (2) Arts subjects including CRS and any other subject."
    )

    assert parts[0] == ("required", "CRS")
    assert ("one_of", 1, "distinct_1") == (
        parts[1][0],
        parts[1][1],
        parts[1][3],
    )
    assert ("one_of", 1, "distinct_1") == (
        parts[2][0],
        parts[2][1],
        parts[2][3],
    )
    assert "PHY" in parts[2][2]


def test_utme_catalogue_matches_current_jamb_approved_subject_set():
    # JAMB's 2026 training manual lists 25 approved subjects; the live checker
    # dropdown currently omits Computer Studies and Physical and Health Education.
    assert len(parser.UTME_CODES) == 25
    assert parser.UTME_CODES == {
        "ENG", "AGRIC", "ARA", "ART", "BIO", "CHEM", "CRS", "COMM",
        "ECON", "FRE", "GEO", "GOV", "HAU", "HEC", "HIS", "IGB",
        "IRS", "LIT", "MATH", "MUS", "PHY", "ACC", "YOR", "CSC", "PHE",
    }
    assert {"FMATH", "CIV", "CAT", "TD", "IT"}.isdisjoint(parser.UTME_CODES)
    assert {"FMATH", "CIV", "CAT", "TD", "IT"}.issubset(parser.OLEVEL_CODES)
    assert {"CSC", "PHE"}.issubset(parser.OLEVEL_CODES)


def test_agricultural_engineering_named_olevel_list_uses_existing_and_missing_subject_identities():
    source = Path(__file__).resolve().parents[2] / "data/career-mapping/jamb/engineering_offerings.json"
    programme = next(
        row for row in json.loads(source.read_text(encoding="utf-8"))["programmes"]
        if row["jamb_name"] == "Agricultural Engineering"
    )
    parsed = parser.parse_olevel(programme["olevel_requirement"])

    assert parsed is not None
    minimum, parts = parsed
    assert minimum == 5
    assert {part[1] for part in parts if part[0] == "required"} == {"ENG", "MATH", "PHY", "CHEM"}
    pool = next(part[2] for part in parts if part[0] == "one_of")
    assert set(pool) == {
        "AGR_MACH", "CROP_HUSB", "IMPL_MACH", "INT_AGR", "MAT_MACH",
        "MAT_WORK", "MWK", "TD", "TRACTOR", "TRANS_SYS", "WWK",
    }
    assert {"INT_AGR", "MAT_MACH", "TRACTOR", "TRANS_SYS", "IMPL_MACH", "CROP_HUSB", "MAT_WORK", "AGR_MACH"}.issubset(parser.OLEVEL_CODES)
    assert {"INT_AGR", "MAT_MACH", "TRACTOR", "TRANS_SYS", "IMPL_MACH", "CROP_HUSB", "MAT_WORK", "AGR_MACH"}.isdisjoint(parser.UTME_CODES)
    assert parser.SUBJECT_CODES["building/engineering drawing"] == "TD"
    assert parser.SUBJECT_CODES["general metal work"] == "MWK"
    assert parser.SUBJECT_CODES["general wood work"] == "WWK"


def test_exact_sociology_brochure_rule_is_matchable_without_turning_math_pass_into_credit():
    source_file = Path(__file__).parents[2] / "data" / "career-mapping" / "jamb" / "social_management_offerings.json"
    source = json.loads(source_file.read_text(encoding="utf-8"))
    sociology = next(row for row in source["programmes"] if row["jamb_name"] == "Sociology")

    parsed = parser.parse_olevel(sociology["olevel_requirement"])
    assert parsed is not None
    minimum, parts = parsed
    assert minimum == 5
    assert ("required", "ENG") in parts
    gov_history = next(part for part in parts if part[0] == "one_of" and set(part[2]) == {"GOV", "HIS"})
    other_three = next(part for part in parts if part[0] == "one_of" and part[1] == 3)
    assert "ENG" not in other_three[2] and "GOV" not in other_three[2] and "HIS" not in other_three[2]
    assert gov_history[3] == other_three[3]
    assert parser.olevel_parts_are_matchable(sociology["olevel_requirement"], parsed)
    assert parser.olevel_pass_conditions(sociology["olevel_requirement"]) == ["MATH"]

    typed = source_rule(sociology["olevel_requirement"], "olevel")
    assert typed["rule_status"] == "matchable"
    assert typed["rule_json"]["creditMinimum"] == 5
    assert typed["rule_json"]["passRequiredCodes"] == ["MATH"]

    utme = parser.parse_utme(sociology["utme_subjects"])
    assert utme == [("one_of", 3, ["ARA", "ART", "COMM", "CRS", "ECON", "FRE", "GEO", "GOV", "HAU", "HIS", "IGB", "IRS", "LIT", "MUS", "YOR"])]
    assert source_rule(sociology["utme_subjects"], "utme")["rule_status"] == "matchable"


def test_effective_sociology_national_rules_remain_matchable_with_source_variants():
    programmes = load_programmes()
    sociology = programmes["Sociology"]
    source_report = json.loads(Path(parser.SOURCE_RULES_PATH).read_text(encoding="utf-8"))
    contextual = resolve_contextual_rules(programmes)["Sociology"]

    for layer, field in (("olevel", "olevel_requirement"), ("utme", "utme_subjects")):
        typed = source_rule_with_variants(
            sociology[field],
            layer,
            contextual[layer],
            parser.source_variant_texts(source_report, "Sociology", layer),
        )
        assert typed["rule_status"] == "matchable"

    utme = parser.parse_utme(sociology["utme_subjects"])
    assert utme == [("one_of", 3, ["ARA", "ART", "COMM", "CRS", "ECON", "FRE", "GEO", "GOV", "HAU", "HIS", "IGB", "IRS", "LIT", "MUS", "YOR"])]


def test_sociology_arts_offerings_have_distinct_exact_and_university_rules():
    arts_rule = parser.parse_olevel(
        "Five (5) SSC credit passes to include English Language, Mathematics, "
        "History/Government/Ec onomics one Science subject and any Arts or Social Science subject"
    )
    assert arts_rule is not None and arts_rule[0] == 5
    assert ("required", "ENG") in arts_rule[1]
    assert ("required", "MATH") in arts_rule[1]
    assert any(part[0] == "one_of" and part[1] == 1 and set(part[2]) == {"GOV", "HIS", "ECON"} for part in arts_rule[1])
    assert any(part[0] == "one_of" and part[1] == 1 and set(parser.OLEVEL_ARTS + parser.SOCIAL).issuperset(part[2]) for part in arts_rule[1])

    kashere = parse_local_exception(
        "UTME: requires Five credit passes at SSCE (or its equivalent) in English, "
        "Mathematics, Government/History and two other Arts or Social Sciences subjects."
    )
    assert kashere["status"] == "parsed"
    assert kashere["exam_type"] == "olevel"
    assert kashere["min_required"] == 5
    assert ("one_of", 2) == next((part[0], part[1]) for part in kashere["parts"] if part[0] == "one_of" and part[1] == 2)

    plasu = parse_local_exception(
        "UTME: requires 'O' Level credit passes in English Language and three (3) "
        "Social Sciences or Arts subjects plus at least 'O' Level pass in Mathematics."
    )
    assert plasu["status"] == "parsed"
    assert plasu["exam_type"] == "olevel"
    assert plasu["min_required"] == 4
    assert plasu["pass_required_codes"] == ["MATH"]
    assert ("one_of", 3) == next((part[0], part[1]) for part in plasu["parts"] if part[0] == "one_of")


def test_subject_seed_exam_memberships_match_parser_catalogues():
    seed = Path(__file__).parents[1] / "seed_subject_catalog.sql"
    memberships = {"utme": set(), "olevel": set()}
    for line in seed.read_text(encoding="utf-8-sig").splitlines():
        match = re.match(r"\('([^']+)'", line.strip())
        if not match:
            continue
        code = match.group(1)
        if "ARRAY['utme'" in line:
            memberships["utme"].add(code)
        if "'olevel'" in line:
            memberships["olevel"].add(code)

    assert memberships["utme"] == parser.UTME_CODES
    assert memberships["olevel"] == parser.OLEVEL_CODES
    assert len(memberships["olevel"]) == 91
    assert {"CSCI", "INTS"} <= memberships["olevel"]
    assert not ({"CSCI", "INTS"} & memberships["utme"])
    assert {"BIO", "ECON", "MATH"} <= memberships["utme"] & memberships["olevel"]

    # Computer Science and Computer Studies are distinct identities. Computer
    # Studies and Physical and Health Education are shared exam subjects per
    # JAMB's approved list; Integrated Science remains O'Level-only.
    catalog_rows = {
        row.split("'", 2)[1]: row
        for row in seed.read_text(encoding="utf-8-sig").splitlines()
        if row.startswith("('")
    }
    assert "('CSC',  'Computer Studies'," in catalog_rows["CSC"]
    assert "('CSCI', 'Computer Science'," in catalog_rows["CSCI"]
    assert "('INTS', 'Integrated Science'," in catalog_rows["INTS"]
    assert "ARRAY['utme','olevel']" in catalog_rows["CSC"]
    assert "ARRAY['utme','olevel']" in catalog_rows["PHE"]


def test_efik_ibibio_brochure_rule_requires_efik_and_three_other_olevel_credits():
    source_file = PARSER_DIR / "jamb" / "arts_hum_offerings.json"
    source = json.loads(source_file.read_text(encoding="utf-8"))
    offering = next(row for row in source["programmes"] if row["jamb_name"] == "Efik-Ibibio")
    enrich_file = PARSER_DIR / "jamb" / "enrich" / "arts_hum__efik_ibibio.json"
    enrich = json.loads(enrich_file.read_text(encoding="utf-8"))
    text = enrich["olevel_requirement"]

    assert offering["institutions"] == ["UYO"]
    assert text == "Five (5) SSC credit passes or equivalent including English Language and Efik."
    correction = enrich["requirement_extraction_corrections"][0]
    assert correction["layer"] == "olevel"
    assert correction["source_locator"].startswith("Arts and Humanities brochure, printed p. 248 (PDF page 119)")

    parsed = parser.parse_olevel(text)
    assert parsed is not None
    minimum, parts = parsed
    assert minimum == 5
    assert {part[1] for part in parts if part[0] == "required"} == {"ENG", "EFIK"}
    group = next(part for part in parts if part[0] == "one_of")
    assert group[1] == 3
    assert set(group[2]) == parser.OLEVEL_CODES - {"ENG", "EFIK"}
    assert parser.olevel_parts_are_matchable(text, parsed)

    rule = source_rule(text, "olevel")
    assert rule["rule_status"] == "matchable"
    assert rule["rule_json"]["creditMinimum"] == 5
    assert set(rule["rule_json"]["required"]) == {"ENG", "EFIK"}
    assert rule["rule_json"]["groups"][0]["minimum"] == 3

    assert "EFIK" in parser.OLEVEL_CODES
    assert "EFIK" not in parser.UTME_CODES
    catalog_seed = (Path(__file__).parents[1] / "seed_subject_catalog.sql").read_text(encoding="utf-8-sig")
    assert "('EFIK', 'Efik'," in catalog_seed
    efik_row = next(line for line in catalog_seed.splitlines() if line.startswith("('EFIK'"))
    assert "ARRAY['olevel']" in efik_row


def test_subject_seed_has_no_aliases_owned_by_multiple_canonical_codes():
    seed = Path(__file__).parents[1] / "seed_subject_catalog.sql"
    owners = {}
    for line in seed.read_text(encoding="utf-8-sig").splitlines():
        match = re.match(
            r"\('([^']+)',\s*'([^']+)',\s*ARRAY\[(.*?)\],\s*ARRAY\[",
            line.strip(),
        )
        if not match:
            continue
        code, canonical_name, aliases_sql = match.groups()
        labels = [canonical_name] + re.findall(r"'((?:[^']|'')*)'", aliases_sql)
        for label in labels:
            identity = re.sub(r"[^a-z0-9]+", " ", label.casefold()).strip()
            owners.setdefault(identity, set()).add(code)

    collisions = {
        label: sorted(codes)
        for label, codes in owners.items()
        if len(codes) > 1
    }
    assert not collisions, json.dumps(collisions, indent=2)


def test_agriculture_is_one_subject_identity_across_utme_and_olevel():
    assert parser.parse_utme(
        "Mathematics, Physics and Agricultural Science."
    ) == [("required", "MATH"), ("required", "PHY"), ("required", "AGRIC")]
    olevel = parser.parse_olevel(
        "Five credit passes including Agricultural Science."
    )
    assert olevel[1][0] == ("required", "AGRIC")


def test_utme_subject_pool_category_unions_are_explicit_not_stream_guesses():
    social_or_commercial = parser.category_codes(
        "Social Science or Commercial subjects", parser.UTME_CODES
    )
    assert set(social_or_commercial) == {"ECON", "GOV", "GEO", "COMM", "ACC"}

    science_or_social = parser.category_codes(
        "Sciences or Social Sciences", parser.UTME_CODES
    )
    assert {"PHY", "CHEM", "BIO", "ECON", "GOV", "GEO", "COMM"} <= set(science_or_social)


def test_unverified_botany_and_zoology_are_not_invented_as_utme_subject_aliases():
    assert parser.resolve_token("Botany", parser.UTME_CODES) is None
    assert parser.resolve_token("Zoology", parser.UTME_CODES) is None
    assert parser.parse_utme("Chemistry, Biology and Zoology") is None
    assert parser.parse_utme(
        "Chemistry and any two of Biology, Botany, Physics, Mathematics"
    ) is None


def test_olevel_any_other_subject_includes_trade_and_vocational_catalogue():
    parsed = parser.parse_olevel(
        "Five (5) SSC credit passes in English Language, Mathematics, "
        "Physics, Chemistry and any other subject."
    )

    assert parsed is not None
    choices = parsed[1][-1][2]
    assert "AUTO" in choices
    assert "CAT" in choices
    assert "WWK" in choices
    assert "ENG" not in choices
    assert "MATH" not in choices
    assert "PHY" not in choices
    assert "CHEM" not in choices


def test_olevel_plural_any_other_subjects_uses_credit_minimum_for_slot_count():
    parsed = parser.parse_olevel(
        "Five (5) SSC credit passes including English Language, Mathematics "
        "and any other subjects."
    )

    assert parsed is not None
    minimum, parts = parsed
    assert minimum == 5
    assert parts[:2] == [("required", "ENG"), ("required", "MATH")]
    assert parts[2][0:2] == ("one_of", 3)
    assert "ENG" not in parts[2][2]
    assert "MATH" not in parts[2][2]
    assert parser.olevel_parts_are_matchable(
        "Five (5) SSC credit passes including English Language, Mathematics "
        "and any other subjects.",
        parsed,
    )


def test_unrestricted_general_credits_survive_nbc_specific_relevant_clause():
    text = (
        "Five (5) SSC credit passes to include English Language, Mathematics "
        "and any other subjects. For NBC, the other two (2) relevant subjects "
        "could be from Accounting, Commerce, Office Practice and Economics."
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    assert parsed[0] == 5
    assert parsed[1][:2] == [("required", "ENG"), ("required", "MATH")]
    assert parsed[1][2][0:2] == ("one_of", 3)
    assert parser.olevel_parts_are_matchable(text, parsed)


def test_olevel_numbered_category_group_remains_scoped_and_exact():
    parsed = parser.parse_olevel(
        "Five (5) SSC credit passes including English Language, Mathematics "
        "and any three (3) Science subjects."
    )

    assert parsed is not None
    assert parsed[0] == 5
    group = parsed[1][-1]
    assert group[0:2] == ("one_of", 3)
    assert set(group[2]) == set(parser.OLEVEL_SCIENCE) - {"ENG", "MATH"}


def test_olevel_glued_any_other_arts_subject_is_recovered_without_widening_scope():
    parsed = parser.parse_olevel(
        "Five (5) SSC credit passes to include Igbo, English Language "
        "and anyotherArtssubject."
    )

    assert parsed is not None
    assert parsed[0] == 5
    assert parsed[1][:2] == [("required", "IGB"), ("required", "ENG")]
    assert parsed[1][2][0:2] == ("one_of", 1)
    assert set(parsed[1][2][2]) == set(parser.OLEVEL_ARTS) - {"IGB", "ENG"}


def test_olevel_glued_conjunction_before_any_other_is_recovered_from_ibass_cell():
    source = (
        "Five (5) SSC credit passes in English Language, Biology, Chemistry, "
        "Mathematics andanyothersubject."
    )

    parsed = parser.parse_olevel(source)

    assert parsed is not None
    assert parsed[0] == 5
    assert {part[1] for part in parsed[1] if part[0] == "required"} == {
        "ENG", "BIO", "CHEM", "MATH"
    }
    assert any(part[0:2] == ("one_of", 1) for part in parsed[1])
    assert parser.olevel_parts_are_matchable(source, parsed)


def test_science_or_social_science_is_a_union_category_not_all_subjects():
    category = parser.category_codes("Science/Social Science", parser.UTME_CODES)

    expected = set(parser.SCIENCE + parser.SOCIAL) & parser.UTME_CODES
    expected.add("AGRIC")  # Current UTME label for brochure Agricultural Science.
    assert set(category) == expected
    assert len(category) < len(parser.UTME_CODES)


def test_olevel_any_n_science_or_social_science_keeps_the_source_scope():
    parsed = parser.parse_olevel(
        "Five (5) SSC credit passes in English Language, Mathematics, "
        "Chemistry and any two (2) Science/Social Science subjects."
    )

    assert parsed is not None
    assert parsed[0] == 5
    group = parsed[1][-1]
    assert group[0:2] == ("one_of", 2)
    assert set(group[2]) == set(parser.OLEVEL_SCIENCE + parser.SOCIAL) - {
        "ENG", "MATH", "CHEM"
    }
    assert parser.olevel_parts_are_matchable(
        "Five (5) SSC credit passes including English Language, Mathematics, "
        "Chemistry and any two (2) Science/Social Science subjects.",
        parsed,
    )


def test_olevel_science_category_matches_the_current_waec_subject_group():
    # WAEC's current WASSCE guidance lists these ten subjects in its Science
    # group. Keep this golden set independent of the parser's category list so
    # a catalogue edit cannot silently widen the meaning of "Science".
    waec_science_codes = {
        "BIO", "CHEM", "PHY", "AGRIC", "FMATH", "PE", "HSC", "FSN", "GEO", "TD",
    }

    assert set(parser.OLEVEL_SCIENCE) == waec_science_codes
    assert set(parser.category_codes("Science subjects", parser.OLEVEL_CODES)) == waec_science_codes
    assert {"CSCI", "CSC", "INTS", "PHE", "COMM", "ECON"}.isdisjoint(waec_science_codes)


def test_two_utme_groups_keep_category_and_named_alternatives_distinct():
    parsed = parser.parse_utme(
        "Any two (2) subjects from Arts, Social Sciences and one of "
        "History, Government and Geography."
    )

    assert parsed is not None
    assert parsed[0][0:2] == ("one_of", 2)
    assert set(parsed[0][2]) == set(parser.ARTS + parser.SOCIAL)
    assert parsed[1][0:2] == ("one_of", 1)
    assert set(parsed[1][2]) == {"HIS", "GOV", "GEO"}


def test_unknown_generic_religious_studies_label_is_not_conflated_with_crs_or_irs():
    assert parser.resolve_token("Religious Studies", parser.UTME_CODES) is None


def test_distinct_exam_subjects_resolve_to_distinct_catalogue_codes():
    # Separate source-listed subjects must not be silently counted as a
    # neighbouring subject merely because they share a broad discipline.
    supported = {
        "Home Management": "HMG", "Health Education": "HSC",
        "Health Science": "HSC", "Physical Education": "PE",
        "Physical and Health Education": "PHE",
        "Book Keeping": "BOOKKEEP", "Bookkeeping": "BOOKKEEP",
        "Computer Studies": "CSC", "Computer Science": "CSCI",
        "Data Processing": "DPR", "Integrated Science": "INTS",
        "Integrated Sciences": "INTS",
        "Textile": "TXT", "Nutrition": "NUTR", "Agriculture": "AGRIC",
        "Agricultural Science": "AGRIC",
        "Dyeing & Bleaching": "DYEB", "Clothing and Textile": "CLT",
    }
    for name, code in supported.items():
        assert parser.resolve_token(name, parser.OLEVEL_CODES) == [code], name
    for name in (
        "ICT",
        "Zoology",
        "Botany",
        "Agriculture/Science",
        "Creative Arts",
    ):
        assert parser.resolve_token(name, parser.OLEVEL_CODES) is None, name


def test_jamb_source_aliases_preserve_observed_labels_and_reject_unverified_merges():
    assert parser.resolve_token("Additional/Further Mathematics", parser.OLEVEL_CODES) == ["FMATH"]
    assert parser.resolve_token("Agriculture Science", parser.OLEVEL_CODES) == ["AGRIC"]
    assert parser.resolve_token("Dyeing & Bleaching", parser.OLEVEL_CODES) == ["DYEB"]
    assert parser.resolve_token("Catering Craft Practice", parser.OLEVEL_CODES) == ["CAT"]
    assert parser.resolve_token(
        "Ladies Garment Construction and Finishing", parser.OLEVEL_CODES
    ) == ["LADY_GARM"]
    assert parser.resolve_token("Dress Making", parser.OLEVEL_CODES) is None
    assert parser.resolve_token("Motor Vehicle Mechanics", parser.OLEVEL_CODES) is None


def test_brochure_pdf_token_joins_are_repaired_narrowly():
    assert parser.parse_utme("Catering CraftPractice") is None
    assert parser.parse_olevel(
        "Five credit passes including Catering CraftPractice."
    )[1][0] == ("required", "CAT")
    normalized = parser.preclean(
        "Five (5) SSC credit passes in English Language, Mathematics, "
        "Chemistry, Biology, and ladiesgarment construction andfinishing."
    )
    assert "ladies garment construction and finishing" in normalized.lower()
    assert parser.resolve_token(
        "Ladies Garment Construction and Finishing", parser.OLEVEL_CODES
    ) == ["LADY_GARM"]


def test_blank_olevel_cells_use_explicit_source_rules_without_leaking_exceptions():
    overrides_path = PARSER_DIR / "jamb" / "brochure_subject_overrides.json"
    overrides = json.loads(overrides_path.read_text(encoding="utf-8"))
    programmes = {
        name: {"institutions": [], "olevel_requirement": None}
        for name in (
            "German",
            "Marine Science and Technology",
            "Data Science",
            "Plant Breeding and Seed Technology",
            "Technology Education",
            "Robotics (Artificial Intelligence)",
        )
    }

    apply_brochure_subject_overrides(programmes, overrides)

    assert "French" in programmes["German"]["olevel_requirement"]
    assert "FUTA" in [
        waiver["institution"]
        for waiver in programmes["Marine Science and Technology"]["institution_waivers"]
    ]
    assert programmes["Marine Science and Technology"]["olevel_requirement"] is None
    assert "WIGWE" in [
        waiver["institution"]
        for waiver in programmes["Data Science"]["institution_waivers"]
    ]
    assert programmes["Data Science"]["olevel_requirement"] == (
        "Five (5) SSC credit passes to include English Language, Mathematics "
        "and at least three (3) subjects from Physics, Statistics, Chemistry, "
        "Further Mathematics, Economics and Geography."
    )
    assert "NDU" in [
        waiver["institution"]
        for waiver in programmes["Plant Breeding and Seed Technology"]["institution_waivers"]
    ]
    assert programmes["Plant Breeding and Seed Technology"]["olevel_requirement"] is None
    assert "ILORIN" in [
        waiver["institution"]
        for waiver in programmes["Technology Education"]["institution_waivers"]
    ]
    assert programmes["Technology Education"]["olevel_requirement"] is None
    assert "WIGWE" in [
        waiver["institution"]
        for waiver in programmes["Robotics (Artificial Intelligence)"]["institution_waivers"]
    ]
    assert programmes["Robotics (Artificial Intelligence)"]["olevel_requirement"] is None


def test_human_biology_utme_relevant_pool_uses_its_explicit_official_subject_list():
    overrides_path = PARSER_DIR / "jamb" / "brochure_subject_overrides.json"
    overrides = json.loads(overrides_path.read_text(encoding="utf-8"))
    programmes = {
        "HUMAN BIOLOGY": {
            "institutions": ["ABUAD"],
            "utme_subjects": "three (3) relevant Science subject. Biology, Chemistry and Physics or Mathematics.",
        }
    }

    apply_brochure_subject_overrides(programmes, overrides)
    parsed = parser.parse_utme(programmes["HUMAN BIOLOGY"]["utme_subjects"])

    assert parsed == [
        ("required", "BIO"),
        ("required", "CHEM"),
        ("one_of", 1, ["MATH", "PHY"]),
    ]


def test_mixed_school_subject_evidence_is_split_and_qualified_pool_stays_review_only():
    overrides_path = PARSER_DIR / "jamb" / "brochure_subject_overrides.json"
    overrides = json.loads(overrides_path.read_text(encoding="utf-8"))

    futa_entries = [
        row for row in overrides["Marine Science and Technology"]["add_institution_waivers"]
        if row["institution"] == "FUTA"
    ]
    futa_parsed = [parse_local_exception(row["note"]) for row in futa_entries]
    assert len(futa_entries) == 2
    assert {row["exam_type"] for row in futa_parsed} == {"olevel", "utme"}
    assert all(row["status"] == "parsed" for row in futa_parsed)

    minna_entries = [
        row for row in overrides["Information and Media Technology"]["add_institution_waivers"]
        if row["institution"] == "MINNA"
    ]
    minna_parsed = [parse_local_exception(row["note"]) for row in minna_entries]
    assert len(minna_entries) == 2
    assert minna_parsed[0] == {"status": "needs_review", "reason": "olevel_parse_failed"}
    assert minna_parsed[1]["status"] == "parsed"
    assert minna_parsed[1]["exam_type"] == "utme"

    futa_olevel = next(
        parse_local_exception(row["note"])
        for row in overrides["Marine Science and Technology"]["add_institution_waivers"]
        if row["institution"] == "FUTA" and "O'Level" in row["note"]
    )
    assert futa_olevel["rule_scope"] == "full"
    assert futa_olevel["min_required"] == 5

    kasu_olevel = next(
        parse_local_exception(row["note"])
        for row in overrides["Building Technology"]["add_institution_waivers"]
        if row["institution"] == "KASU" and "O'Level" in row["note"]
    )
    assert kasu_olevel["status"] == "parsed"
    assert kasu_olevel["rule_scope"] == "full"
    assert kasu_olevel["min_required"] == 5
    assert {"ENG", "MATH", "PHY", "CHEM"} <= {
        part[1] for part in kasu_olevel["parts"] if part[0] == "required"
    }
    alternatives = next(part for part in kasu_olevel["parts"] if part[0] == "one_of")
    assert alternatives[1] == 1
    assert {
        "ART", "GEO", "WWK", "BIO", "ECON", "TD", "FMATH", "BLD",
        "BRICK", "CONC", "WALL_FIN", "JOIN", "CARP", "DEC_PAINT",
        "LINING", "SIGN_DES", "WALL_HANG", "COLOR_GLAZE", "CERAM",
        "GRAPH_DES", "GRAPH_PRINT", "ELEC",
    } <= set(alternatives[2])


def test_named_subject_labels_do_not_expand_to_their_parent_category():
    assert parser.category_codes("Fine Art", parser.OLEVEL_CODES) is None
    assert parser.category_codes("Science subjects", parser.OLEVEL_CODES)


def test_relevant_suitable_and_appropriate_are_not_inferred_from_the_other_exam_layer():
    for qualifier in ("relevant", "suitable", "appropriate"):
        text = (
            "Five (5) SSC credit passes in English Language, Arabic and "
            f"three (3) other {qualifier} subjects."
        )
        assert parser.parse_olevel(text) is None
        assert parser.parse_olevel(text, context_codes={"ARA", "ART", "GOV"}) is None
        assert parser.parse_utme(
            f"English Language, Arabic and three other {qualifier} subjects"
        ) is None


def test_unresolved_qualifier_does_not_become_catalogue_wide():
    for qualifier in ("relevant", "suitable", "appropriate"):
        assert parser.parse_utme(
            f"English Language, Mathematics and one other {qualifier} subject"
        ) is None


def test_qualifier_attached_to_a_subject_category_stays_unresolved():
    for qualifier in ("relevant", "suitable", "appropriate", "related", "cognate", "pertinent"):
        assert parser.parse_utme(
            "English Language, Mathematics and any two "
            f"{qualifier} Arts or Social Science subjects"
        ) is None
        assert parser.parse_utme(
            "English Language, Mathematics, Physics and one "
            f"{qualifier} Science subject"
        ) is None
        assert parser.parse_olevel(
            "Five SSC credit passes in English Language, Mathematics and "
            f"any three {qualifier} Science subjects"
        ) is None

    # The same finite category is executable when the source does not add an
    # unresolved course-specific qualifier.
    assert parser.parse_utme(
        "English Language, Mathematics and any two Arts or Social Science subjects"
    ) is not None


def test_explicit_qualifier_scope_is_matchable():
    parsed = parser.parse_utme(
        "English Language, Mathematics and one other suitable subject "
        "from Government, History or Geography"
    )
    assert parsed == [
        ("required", "ENG"),
        ("required", "MATH"),
        ("one_of", 1, ["GEO", "GOV", "HIS"]),
    ]


def test_fixed_credit_minimum_with_named_inclusions_allows_unspecified_remainder():
    text = (
        "Five (5) SSC credits to include English Language, Mathematics, "
        "Physics and Chemistry"
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    assert parsed[0] == 5
    assert parsed[1][:4] == [
        ("required", "ENG"),
        ("required", "MATH"),
        ("required", "PHY"),
        ("required", "CHEM"),
    ]
    assert parsed[1][4][0:2] == ("one_of", 1)
    assert set(parsed[1][4][2]) == set(parser.OLEVEL_CODES) - {"ENG", "MATH", "PHY", "CHEM"}
    assert parser.olevel_parts_are_matchable(text, parsed)


def test_including_with_multiple_unstated_credits_uses_the_declared_total():
    text = (
        "Five (5) SSC credit passes including English Language, Mathematics "
        "and Economics."
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    assert parsed[0] == 5
    assert parsed[1][:3] == [
        ("required", "ENG"),
        ("required", "MATH"),
        ("required", "ECON"),
    ]
    assert parsed[1][3][0:2] == ("one_of", 2)
    assert set(parsed[1][3][2]) == set(parser.OLEVEL_CODES) - {"ENG", "MATH", "ECON"}
    assert parser.olevel_parts_are_matchable(text, parsed)


def test_category_qualified_subject_choice_resolves_only_the_listed_options():
    text = (
        "Five (5) SSC credit passes in English Language, Physics, Chemistry, "
        "Mathematics and any other Science subject from Further Mathematics "
        "and Biology or Agricultural Science."
    )
    parsed = parser.parse_olevel(text)

    assert parsed == (
        5,
        [
            ("required", "ENG"),
            ("required", "PHY"),
            ("required", "CHEM"),
            ("required", "MATH"),
            ("one_of", 1, ["AGRIC", "BIO", "FMATH"]),
        ],
    )
    assert parser.olevel_parts_are_matchable(text, parsed)


def test_olevel_override_json_has_no_duplicate_keys():
    overrides_path = PARSER_DIR / "jamb" / "brochure_subject_overrides.json"

    def unique_keys(pairs):
        result = {}
        for key, value in pairs:
            assert key not in result, f"duplicate override key: {key}"
            result[key] = value
        return result

    json.loads(
        overrides_path.read_text(encoding="utf-8"),
        object_pairs_hook=unique_keys,
    )


def test_explicit_olevel_as_in_reference_resolves_to_named_programme():
    programmes = {
        "Political Science": {
            "olevel_requirement": (
                "Five (5) SSC credit passes in English Language, Mathematics, "
                "Physics, Chemistry and Biology"
            ),
            "utme_subjects": "",
        },
        "Political Science and Diplomacy": {
            "olevel_requirement": "as in Political Science",
            "utme_subjects": "",
        },
    }

    rules = resolve_contextual_rules(programmes)

    assert rules["Political Science and Diplomacy"]["olevel"] == rules[
        "Political Science"
    ]["olevel"]


def test_relevant_olevel_pool_is_not_inferred_from_programme_utme_pool():
    programmes = {
        "Arabic": {
            "olevel_requirement": (
                "Five (5) SSC credit passes in English Language, Arabic and "
                "three (3) other relevant subjects."
            ),
            "utme_subjects": "Arabic and two other Arts or Social Science subjects",
        }
    }

    rules = resolve_contextual_rules(programmes)

    assert rules["Arabic"]["utme"] is not None
    assert rules["Arabic"]["olevel"] is None


def test_olevel_at_least_count_from_named_list_is_executable_but_pass_is_not():
    text = (
        "Five (5) SSC credit passes to include English Language, Mathematics "
        "and at least three (3) subjects from Physics, Statistics, Chemistry, "
        "Further Mathematics, Economics and Geography."
    )
    parsed = parser.parse_olevel(text)

    assert parsed == (
        5,
        [
            ("required", "ENG"),
            ("required", "MATH"),
            ("one_of", 3, ["CHEM", "ECON", "FMATH", "GEO", "PHY", "STAT"]),
        ],
    )
    assert parser.olevel_parts_are_matchable(text, parsed)
    pass_only = (
        "Five credits including English and Mathematics and at least a pass in Physics"
    )
    assert parser.parse_olevel(pass_only) == (
        5,
        [
            ("required", "ENG"),
            ("required", "MATH"),
            ("one_of", 3, sorted(set(parser.OLEVEL_CODES) - {"ENG", "MATH"})),
        ],
    )
    assert parser.olevel_pass_conditions(pass_only) == ["PHY"]


def test_olevel_fixed_credit_total_opens_unstated_slots_after_named_alternatives():
    text = (
        "Five (5) O'Level credit passes to include English Language, "
        "Government or History and Economics."
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    assert parsed[0] == 5
    assert ("required", "ENG") in parsed[1]
    assert ("required", "ECON") in parsed[1]
    choice = next(part for part in parsed[1] if part[0] == "one_of")
    assert choice[1] == 1 and set(choice[2]) == {"GOV", "HIS"}
    open_slots = [part for part in parsed[1] if part[0] == "one_of" and part != choice]
    assert open_slots and sum(part[1] for part in open_slots) == 2
    assert parser.olevel_parts_are_matchable(text, parsed)


def test_olevel_pass_only_conditions_stay_separate_from_credit_slots():
    for phrase in (
        "Five credits including English, Literature in English and Government plus a pass in Mathematics.",
        "Five credits including English, Government or History, Economics and any other two subjects and at least a pass in Mathematics.",
    ):
        parsed = parser.parse_olevel(phrase)
        assert parsed is not None
        assert parser.olevel_pass_conditions(phrase) == ["MATH"]
        assert parser.olevel_parts_are_matchable(phrase, parsed)
        rule = source_rule(phrase, "olevel")
        assert rule["rule_status"] == "matchable"
        assert rule["rule_json"]["passRequiredCodes"] == ["MATH"]


def test_olevel_arts_social_sciences_scope_and_relations_choice_resolve_exactly():
    text = (
        "Five (5) O'Level credit passes in Arts or Social Sciences to include "
        "English Language and Islamic Studies or Arabic."
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    assert parsed[0] == 5
    assert ("required", "ENG") in parsed[1]
    religious_or_arabic = next(
        part for part in parsed[1]
        if part[0] == "one_of" and set(part[2]) == {"ARA", "IRS"}
    )
    scoped_remainder = next(
        part for part in parsed[1]
        if part[0] == "one_of" and part[1] == 3
    )
    assert set(scoped_remainder[2]) == set(parser.OLEVEL_ARTS + parser.SOCIAL) - {"ENG"}
    assert religious_or_arabic[3] == scoped_remainder[3]
    assert parser.olevel_parts_are_matchable(text, parsed)


def test_olevel_one_of_the_following_resolves_religious_studies_to_jamb_choices():
    text = (
        "Five (5) SSC credit passes to include English Language and one of the following "
        "subjects, Religious Studies, Geography, Economics and History."
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    choice = next(part for part in parsed[1] if part[0] == "one_of")
    assert choice[1] == 1
    assert {"CRS", "IRS", "GEO", "ECON", "HIS"} <= set(choice[2])
    assert parser.olevel_parts_are_matchable(text, parsed)


def test_olevel_preferably_is_saved_as_advisory_not_a_required_subject():
    text = (
        "Five (5) credits at SSC in English, Mathematics, Chemistry, "
        "Agricultural Science or Biology or Home Economics, and any other "
        "Science subject, preferably Physics."
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    assert parsed[0] == 5
    assert parser.olevel_parts_are_matchable(text, parsed)
    assert parser.olevel_preferred_codes(text) == ["PHY"]
    rule = source_rule(text, "olevel")
    assert rule["rule_status"] == "matchable"
    assert rule["rule_json"]["preferredCodes"] == ["PHY"]
    science_group = next(
        part for part in parsed[1]
        if part[0] == "one_of" and part[1] == 1 and "PHY" in part[2]
    )
    assert science_group


def test_kanuri_utme_open_social_and_arts_group_is_executable():
    parsed = parser.parse_utme(
        "Literature in English; and any other two (2) subjects in Arts and the Social Sciences"
    )

    assert parsed is not None
    assert ("required", "LIT") in parsed
    group = next(part for part in parsed if part[0] == "one_of")
    assert group[1] == 2
    assert set(group[2]) == set(parser.ARTS + parser.SOCIAL) - {"LIT"}


def test_utme_numbered_category_with_an_exact_named_list_parses_all_choices():
    source = (
        "English Language, Biology and two other Science subjects from "
        "Chemistry, Physics, Mathematics and Geography."
    )
    parsed = parser.parse_utme(source)

    assert parsed == [
        ("required", "ENG"),
        ("required", "BIO"),
        ("one_of", 2, ["CHEM", "GEO", "MATH", "PHY"]),
    ]


def test_variable_sitting_counts_and_unscoped_relevance_remain_review_only():
    assert parser.parse_olevel(
        "Five (5)/six (6) SSC credit passes at one or two sittings to include English, Mathematics and any other Science subjects."
    ) is None
    assert parser.parse_olevel(
        "Five credits including English, Mathematics and three relevant subjects."
    ) is None


def test_utme_any_two_of_named_subjects_and_open_science_pool_is_complete():
    parsed = parser.parse_utme(
        "Biology and any two (2) of Physics, Chemistry and any other Science subject"
    )

    assert parsed is not None
    assert ("required", "BIO") in parsed
    group = next(part for part in parsed if part[0] == "one_of")
    assert group[1] == 2
    assert set(group[2]) == {"AGRIC", "CHEM", "GEO", "PHY"}


def test_arts_and_science_is_a_union_of_named_utme_categories():
    parsed = parser.parse_utme(
        "Government; and any other two (2) Arts and Science subjects"
    )

    assert parsed is not None
    assert ("required", "GOV") in parsed
    group = next(part for part in parsed if part[0] == "one_of")
    expected = set(
        parser.category_codes("Arts and Science", parser.UTME_CODES) or []
    )
    expected.discard("ENG")
    expected.discard("GOV")
    assert group[1] == 2
    assert set(group[2]) == expected


def test_olevel_required_alternative_and_category_slots_are_distinct_and_keep_pass_level():
    text = (
        "Five (5) SSC credit passes to include English Language, "
        "Government/History and any other three (3) subjects from Arts/Social Sciences "
        "with at least 'O' Level pass in Mathematics."
    )
    parsed = parser.parse_olevel(text)

    assert parsed is not None
    assert parsed[0] == 5
    groups = [part for part in parsed[1] if part[0] == "one_of"]
    assert len(groups) == 2
    assert {part[3] for part in groups} == {"olevel_distinct_credit_subjects"}
    assert parser.olevel_pass_conditions(text) == ["MATH"]
    assert parser.olevel_parts_are_matchable(text, parsed)
    rule = source_rule(text, "olevel")
    assert rule["rule_status"] == "matchable"
    assert rule["rule_json"]["passRequiredCodes"] == ["MATH"]


def test_olevel_apostrophe_and_pdf_spacing_repairs_are_lossless():
    apostrophe = parser.parse_olevel(
        "Five (5)'O' Level credit passes to include English Language, "
        "Literature in English and Mathematics."
    )
    assert apostrophe is not None and apostrophe[0] == 5
    assert {"ENG", "LIT", "MATH"} <= {
        part[1] for part in apostrophe[1] if part[0] == "required"
    }

    marine = parser.parse_olevel(
        "Five (5) SSC credit passes to include English, Language, Mathematics, "
        "Biology, Chemistry and any other Sciencesubject."
    )
    assert marine is not None and marine[0] == 5
    assert {"ENG", "MATH", "BIO", "CHEM"} <= {
        part[1] for part in marine[1] if part[0] == "required"
    }
    assert parser.olevel_parts_are_matchable(
        "Five (5) SSC credit passes to include English, Language, Mathematics, "
        "Biology, Chemistry and any other Sciencesubject.",
        marine,
    )


def test_missing_comma_does_not_make_english_an_alternative_to_government_or_history():
    source = (
        "Five (5) SSC credit passes including English Language Government or History "
        "and at least a pass in Mathematics"
    )
    rule = source_rule(source, "olevel")

    assert rule["rule_status"] == "matchable"
    assert "ENG" in rule["rule_json"]["required"]
    group = next(
        part for part in rule["rule_json"]["groups"]
        if {"GOV", "HIS"} <= set(part["subjects"])
    )
    assert set(group["subjects"]) == {"GOV", "HIS"}
    assert rule["rule_json"]["passRequiredCodes"] == ["MATH"]
