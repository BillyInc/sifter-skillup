"""JS students compare their school's classes with programmes: national O-level
rules, the school's own list, and "needs checking" for everything uncertain.

Run through the real app and the real matcher, over an in-memory database.
"""

import pytest
from fastapi.testclient import TestClient

import main
from auth import Auth
from routes import class_subjects_routes as cs
from routes import provisioning_routes as prov
from routes import student_pipeline_routes as spr
from services import class_comparison
from services.class_comparison import _split_names, class_result

URL = "/api/student/class-subjects/compare"
pid = lambda n: f"00000000-0000-4000-8000-{n:012d}"  # noqa: E731
MEDICINE, ACCOUNTING, FARMING, SHARED, OPEN, LAW, VARIES, LINKED = (
    pid(n) for n in range(1, 9)
)
NAMES = {
    "ENG": "English Language",
    "MATH": "Mathematics",
    "PHY": "Physics",
    "CHEM": "Chemistry",
    "BIO": "Biology",
    "GEO": "Geography",
    "GOV": "Government",
    "LIT": "Literature in English",
    "BOOKKEEP": "Book Keeping",
    "ACC": "Principles of Accounts",
    "WALL": "Wall, Floor and Ceiling Finishing",
    "CIV": "Civic Education",
}
SCIENCE = ["ENG", "MATH", "PHY", "CHEM", "BIO", "CIV"]
ART = ["ENG", "MATH", "LIT", "GOV", "CIV"]


class Query:
    def __init__(self, db, name):
        self.db, self.name, self.filters, self.top = db, name, [], None

    def select(self, *_a, **_k):
        return self

    def order(self, *_a, **_k):
        return self

    def eq(self, key, value):
        self.filters.append(lambda r: r.get(key) == value)
        return self

    def in_(self, key, values):
        values = list(values)
        self.db.asked.append((self.name, key, values))
        self.filters.append(lambda r: r.get(key) in values)
        return self

    def contains(self, key, values):
        self.filters.append(lambda r: set(values) <= set(r.get(key) or []))
        return self

    def limit(self, n):
        self.top = n
        return self

    def execute(self):
        self.db.log.append(self.name)
        if self.name in self.db.broken:
            raise RuntimeError("connection reset")
        if self.name not in self.db.tables:
            raise RuntimeError(
                f"{{'code': 'PGRST205', 'message': 'Could not find the table skillup_dev.{self.name}'}}"
            )
        rows = [
            dict(r)
            for r in self.db.tables[self.name]
            if all(f(r) for f in self.filters)
        ]
        return type("Result", (), {"data": rows[: self.top]})


class Db:
    def __init__(self):
        self.log, self.asked, self.broken = [], [], set()
        self.tables = {
            "subject_catalog": [
                {
                    "id": code,
                    "code": code,
                    "name": name,
                    "aliases": [],
                    "active": True,
                    "exam_types": ["olevel"],
                }
                for code, name in NAMES.items()
            ],
            "schools": [
                {
                    "id": "sec",
                    "institution_type": "secondary_school",
                    "verification_status": "verified",
                }
            ],
            "student_affiliations": [
                {"student_id": "u1", "school_id": "sec", "created_at": "2026-01-01"}
            ],
            "student_starting_points": [],
            "school_class_subjects": [],
            "jamb_programmes": [],
            "programme_subject_requirements": [],
            "jamb_programme_requirement_sources": [],
            "programme_subject_options": [],
            "programme_subject_option_items": [],
            "programme_subject_rule_records": [],
            "v_jamb_programme_details": [],
        }
        self.rule(MEDICINE, "Medicine", ["ENG", "MATH", "PHY", "CHEM", "BIO"], 5)
        self.rule(ACCOUNTING, "Accounting", ["ENG", "MATH", "ACC"], 3)
        self.rule(
            FARMING, "Farming", ["ENG", "MATH"], 3, groups=[(["BIO", "GEO", "WALL"], 1)]
        )
        self.rule(SHARED, "Shared", ["ENG"], 1, status="inherited_shared")
        self.rule(OPEN, "Open", ["ENG"], 1, matchable=False)
        self.rule(LAW, "Law", ["ENG", "LIT", "GOV"], 5)
        self.rule(VARIES, "Varies", ["ENG"], 1, parse="needs_review")
        self.rule(
            LINKED,
            "Linked",
            ["ENG", "CHEM"],
            4,
            groups=[(["BIO", "MATH"], 1), (["GEO", "PHY", "GOV", "MATH"], 1)],
            linked="scope",
        )

    def rule(
        self,
        programme,
        name,
        required,
        minimum,
        *,
        groups=(),
        linked=None,
        status="exact",
        matchable=True,
        parse="parsed",
    ):
        text = f"credits in {name}"
        self.tables["jamb_programmes"].append({"id": programme, "jamb_name": name})
        self.tables["programme_subject_requirements"].append(
            {
                "id": f"req-{programme}",
                "jamb_programme_id": programme,
                "utme_subjects": "x",
                "olevel_requirement": text,
                "parse_status": parse,
                "parsed_at": "2026-09-11T08:00:00+00:00",
            }
        )
        self.tables["jamb_programme_requirement_sources"] += [
            {
                "jamb_programme_id": programme,
                "layer": "utme",
                "source_file": "Wrong layer.pdf",
                "source_status": "exact",
            },
            {
                "jamb_programme_id": programme,
                "layer": "olevel",
                "source_file": "Arts _ Humanities.pdf",
                "pdf_page": 118,
                "source_status": status,
                "requirement_text": text,
                "source_label": "Arts _ Humanities.pdf:p118:r4",
            },
        ]
        shared = {
            "jamb_programme_id": programme,
            "requirement_id": f"req-{programme}",
            "exam_type": "olevel",
            "source_text": text,
        }
        self.tables["programme_subject_options"].append(
            {"id": programme, "min_required": minimum, **shared}
        )
        self.tables["programme_subject_rule_records"].append(
            {
                "rule_status": "matchable" if matchable else "review_only",
                "rule_json": {},
                **shared,
            }
        )

        def item(code, **k):
            return {
                "option_id": programme,
                "subject_catalog": {"name": NAMES[code], "code": code},
                **k,
            }

        self.tables["programme_subject_option_items"] += [
            item(c, requirement_role="required") for c in required
        ] + [
            item(
                c,
                requirement_role="one_of",
                group_key=f"g{i}",
                min_from_group=n,
                distinct_group_key=linked,
            )
            for i, (codes, n) in enumerate(groups)
            for c in codes
        ]

    def school_list(self, key, codes, complete=True, offered=True):
        self.tables["school_class_subjects"].append(
            {
                "school_id": "sec",
                "class_key": key,
                "offered": offered,
                "subject_codes": codes,
                "list_complete": complete,
                "confirmed_by_role": "owner",
                "confirmed_at": "2026-12-23T10:00:00+00:00",
                "version": 1,
            }
        )

    def schema(self, _name):
        return self

    def table(self, name):
        return Query(self, name)


@pytest.fixture
def db(monkeypatch):
    fake = Db()
    for module in (cs, prov, spr, class_comparison):
        monkeypatch.setattr(module, "_svc", lambda: fake)
    cache = {}
    monkeypatch.setattr(spr, "get_json", cache.get)
    monkeypatch.setattr(
        spr, "set_json", lambda key, value, ttl: cache.update({key: value})
    )
    fake.cache = cache
    monkeypatch.setitem(
        main.app.dependency_overrides, Auth.get_current_user, lambda: {"id": "u1"}
    )
    return fake


@pytest.fixture
def compare(db):
    client = TestClient(main.app)

    def run(*ids):
        answer = client.get(URL, params={"programmeIds": ",".join(ids)})
        assert answer.status_code == 200, answer.text
        return answer.json()["data"]["data"]

    run.client = client
    return run


def by_class(programme):
    return {c["classKey"]: c for c in programme["classes"]}


def test_medicine_against_a_science_and_an_art_list(db, compare):
    db.school_list("science", SCIENCE)
    db.school_list("art", ART)
    data = compare(MEDICINE)
    assert data["state"] == "ready"
    [medicine] = data["programmes"]
    assert (medicine["name"], medicine["reason"], medicine["requirementStatus"]) == (
        "Medicine",
        None,
        "complete",
    )
    # The O-level page, not the first row found, and in words.
    assert medicine["sourceLabel"] == "JAMB brochure, Arts and Humanities, page 118 of the file"
    assert medicine["recordedOn"] == "2026-09-11"
    classes = by_class(medicine)
    assert list(classes) == ["science", "art"]
    assert (classes["science"]["result"], classes["science"]["missing"]) == (
        "all_listed",
        [],
    )
    assert classes["art"]["result"] == "some_missing"
    assert classes["art"]["missing"] == [
        {"kind": "subject", "name": n} for n in ("Physics", "Chemistry", "Biology")
    ]


def test_only_the_listed_classes_are_compared(db, compare):
    db.school_list("science", SCIENCE)
    db.school_list("art", [], complete=False, offered=False)
    db.school_list("commercial", [], complete=False)
    assert list(by_class(compare(MEDICINE)["programmes"][0])) == ["science"]


def test_an_unfinished_list_never_says_a_subject_is_absent(db, compare):
    db.school_list("art", ART, complete=False)
    db.school_list("science", SCIENCE, complete=False)
    classes = by_class(compare(MEDICINE)["programmes"][0])
    assert (
        classes["art"]["result"],
        classes["art"]["reason"],
        classes["art"]["missing"],
    ) == ("needs_checking", "list_not_finished", [])
    assert classes["science"]["result"] == "all_listed"


def test_choices_and_credit_totals(db, compare):
    db.school_list("art", ["ENG", "MATH", "LIT", "GOV"])
    farming, law = compare(FARMING, LAW)["programmes"]
    # A subject with a comma in its name stays one choice.
    assert by_class(farming)["art"]["missing"] == [
        {
            "kind": "choose",
            "count": 1,
            "from": ["Biology", "Geography", "Wall, Floor and Ceiling Finishing"],
        }
    ]
    # The rule holds only three of its five credits: it cannot be used.
    assert law["reason"] == "no_usable_rule"


def test_none_of_the_rule_on_the_list(db, compare):
    db.school_list("commercial", ["CIV", "GEO"])
    assert by_class(compare(MEDICINE)["programmes"][0])["commercial"]["missing"] == [
        {"kind": "all"}
    ]


def test_close_names_are_checked_with_the_school(db, compare):
    db.school_list("commercial", ["ENG", "MATH", "BOOKKEEP"])
    db.school_list("art", ["ENG", "BOOKKEEP", "GOV"])
    classes = by_class(compare(ACCOUNTING)["programmes"][0])
    assert (classes["commercial"]["result"], classes["commercial"]["reason"]) == (
        "needs_checking",
        "names_differ",
    )
    assert (classes["art"]["missing"], classes["art"]["namesDiffer"]) == (
        [{"kind": "subject", "name": "Mathematics"}],
        True,
    )


def test_two_programmes_in_one_request_each_get_their_own_answer(db, compare):
    db.school_list("science", SCIENCE)
    db.school_list("commercial", ["ENG", "MATH", "ACC"])
    programmes = compare(ACCOUNTING, SHARED, MEDICINE)["programmes"]
    assert [p["jambProgrammeId"] for p in programmes] == [ACCOUNTING, SHARED, MEDICINE]
    accounting, shared, medicine = map(by_class, programmes)
    assert shared == {}
    assert (accounting["science"]["missing"], accounting["commercial"]["result"]) == (
        [{"kind": "subject", "name": "Principles of Accounts"}],
        "all_listed",
    )
    assert (medicine["science"]["result"], medicine["commercial"]["missing"]) == (
        "all_listed",
        [{"kind": "subject", "name": n} for n in ("Physics", "Chemistry", "Biology")],
    )


def one_of(*names, **kw):
    return {"kind": "choose", "count": 1, "from": list(names), **kw}


def test_linked_groups_offer_only_what_is_still_open(db, compare):
    chemistry = {"kind": "subject", "name": "Chemistry"}
    db.school_list("science", ["ENG", "GOV"])
    db.school_list("art", ["ENG", "MATH"])
    db.school_list("commercial", ["ENG", "CIV"])
    classes = by_class(compare(LINKED)["programmes"][0])
    # Government fills the second group, so only the first one is open.
    assert classes["science"]["missing"] == [
        chemistry,
        one_of("Biology", "Mathematics"),
    ]
    # Mathematics can count for either group, so what is left can come from both.
    assert classes["art"]["missing"] == [
        chemistry,
        one_of("Biology", "Geography", "Government", "Physics"),
    ]
    # Mathematics fills one group only: the second choice is another subject.
    assert classes["commercial"]["missing"] == [
        chemistry,
        one_of("Biology", "Mathematics"),
        one_of("Geography", "Government", "Mathematics", "Physics", other=True),
    ]


def test_linked_groups_that_cannot_be_told_apart_need_checking(db, compare):
    # Three subjects short, and Mathematics may count for either group.
    for item in db.tables["programme_subject_option_items"]:
        if item["option_id"] == LINKED and item.get("group_key"):
            item["min_from_group"] = 2
    db.school_list("science", ["ENG", "MATH"])
    entry = by_class(compare(LINKED)["programmes"][0])["science"]
    assert (entry["result"], entry["reason"]) == ("needs_checking", "no_usable_rule")


def test_linked_groups_that_disagree_with_the_matcher_need_checking(
    db, compare, monkeypatch
):
    db.school_list("science", ["ENG", "GOV"])
    monkeypatch.setattr(class_comparison, "_linked_groups", lambda _id: [])
    entry = by_class(compare(LINKED)["programmes"][0])["science"]
    assert (entry["result"], entry["reason"]) == ("needs_checking", "no_usable_rule")


def test_two_rules_for_one_programme_need_checking(db, compare):
    # The groups read could belong to the other rule.
    db.tables["programme_subject_options"].append(
        {**db.tables["programme_subject_options"][-1], "id": pid(50)}
    )
    db.school_list("science", ["ENG", "GOV"])
    entry = by_class(compare(LINKED)["programmes"][0])["science"]
    assert (entry["result"], entry["reason"]) == ("needs_checking", "no_usable_rule")


def test_linked_groups_that_name_both_close_names(db, compare):
    for item in db.tables["programme_subject_option_items"]:
        if item["option_id"] == LINKED and item["subject_catalog"]["code"] == "BIO":
            item["subject_catalog"] = {"code": "ACC", "name": NAMES["ACC"]}
        if item["option_id"] == LINKED and item["subject_catalog"]["code"] == "PHY":
            item["subject_catalog"] = {"code": "BOOKKEEP", "name": "Book Keeping"}
    db.school_list("science", ["ENG", "CHEM", "BOOKKEEP"])
    entry = by_class(compare(LINKED)["programmes"][0])["science"]
    # The rule tells the two apart, so there is nothing to ask the school.
    assert (entry["missing"], entry["namesDiffer"]) == (
        [one_of("Mathematics", "Principles of Accounts")],
        False,
    )


def test_a_rule_that_no_o_level_list_can_meet_is_not_usable(db, compare):
    db.rule(pid(23), "Odd", ["ENG", "MATH", "GEO"], 3)
    row = next(r for r in db.tables["subject_catalog"] if r["code"] == "GEO")
    row["exam_types"] = ["utme"]
    db.school_list("science", SCIENCE)
    assert compare(pid(23))["programmes"][0]["reason"] == "no_usable_rule"


def test_a_close_name_in_a_linked_group(db, compare):
    for item in db.tables["programme_subject_option_items"]:
        if item["option_id"] == LINKED and item["subject_catalog"]["code"] == "BIO":
            item["subject_catalog"] = {"code": "ACC", "name": NAMES["ACC"]}
    db.school_list("science", ["ENG", "CHEM", "BOOKKEEP"])
    db.school_list("art", ["ENG", "CHEM", "BOOKKEEP", "GEO"])
    classes = by_class(compare(LINKED)["programmes"][0])
    assert (classes["science"]["missing"], classes["science"]["namesDiffer"]) == (
        [one_of("Geography", "Government", "Mathematics", "Physics")],
        True,
    )
    assert classes["art"]["reason"] == "names_differ"


def test_only_a_close_name_and_nothing_else_of_the_rule(db, compare):
    db.rule(pid(20), "Books", ["ACC"], 1)
    db.school_list("science", ["BOOKKEEP", "CIV"])
    db.school_list("art", ["BOOKKEEP", "ACC", "CIV"])
    classes = by_class(compare(pid(20))["programmes"][0])
    assert (classes["science"]["result"], classes["science"]["reason"]) == (
        "needs_checking",
        "names_differ",
    )
    assert classes["art"]["result"] == "all_listed"


def test_a_school_that_lists_both_close_names_has_nothing_to_ask(db, compare):
    db.school_list("commercial", ["ENG", "BOOKKEEP", "ACC"])
    entry = by_class(compare(ACCOUNTING)["programmes"][0])["commercial"]
    assert (entry["missing"], entry["namesDiffer"]) == (
        [{"kind": "subject", "name": "Mathematics"}],
        False,
    )
    db.rule(pid(22), "Physics only", ["PHY"], 1)
    entry = by_class(compare(pid(22))["programmes"][0])["commercial"]
    assert entry["missing"] == [{"kind": "all"}]


@pytest.mark.parametrize("status", ["source_blank", "source_row_not_found"])
def test_a_blank_or_missing_source_row_is_not_verified(db, compare, status):
    db.school_list("science", SCIENCE)
    db.rule(pid(21), "Blank", ["ENG"], 1, status=status)
    [entry] = compare(pid(21))["programmes"]
    assert (entry["requirementStatus"], entry["reason"]) == (
        "source_missing",
        "not_verified",
    )


@pytest.mark.parametrize(
    "programme, reason",
    [
        (SHARED, "not_verified"),
        (VARIES, "not_verified"),
        (OPEN, "no_usable_rule"),
        (pid(99), "no_record"),
        ("BSC-SOC", "no_record"),
    ],
)
def test_an_uncertain_record_needs_checking(db, compare, programme, reason):
    db.school_list("science", SCIENCE)
    [entry] = compare(programme)["programmes"]
    assert (entry["reason"], entry["classes"]) == (reason, [])


def test_a_curriculum_id_is_never_sent_to_the_id_column(db, compare):
    db.school_list("science", SCIENCE)
    answer = compare("BSC-SOC", MEDICINE)
    assert [p["reason"] for p in answer["programmes"]] == ["no_record", None]
    assert ("jamb_programmes", "id", [MEDICINE]) in db.asked


@pytest.mark.parametrize(
    "ids", ["", ",", "a,b,c,d,e,f", f"{MEDICINE},", "a b", "a;drop"]
)
def test_bad_ids_are_refused(db, compare, ids):
    assert compare.client.get(URL, params={"programmeIds": ids}).status_code == 422


def test_five_programmes_are_accepted_and_repeats_are_one(db, compare):
    db.school_list("science", SCIENCE)
    ids = [MEDICINE, ACCOUNTING, FARMING, SHARED, OPEN, MEDICINE]
    assert [p["jambProgrammeId"] for p in compare(*ids)["programmes"]] == ids[:5]


def _unverify(db):
    db.tables["schools"][0]["verification_status"] = "pending"


@pytest.mark.parametrize(
    "change",
    [
        _unverify,
        lambda db: db.tables["student_affiliations"].clear(),
        lambda db: db.tables["school_class_subjects"].clear(),
        lambda db: db.tables.pop("school_class_subjects"),
        lambda db: db.tables["schools"][0].update(institution_type="tutorial_centre"),
    ],
)
def test_no_confirmed_list_means_no_comparison(db, compare, change):
    db.school_list("science", SCIENCE)
    change(db)
    assert compare(MEDICINE) == {"state": "not_confirmed", "programmes": []}
    assert "programme_subject_options" not in db.log


def test_a_client_cannot_send_subjects_or_a_school(db, compare):
    db.school_list("art", ["ENG"])
    sent = compare.client.get(
        URL,
        params={
            "programmeIds": MEDICINE,
            "schoolId": "other",
            "subjects": "PHY,CHEM",
            "classKey": "science",
        },
    )
    assert list(by_class(sent.json()["data"]["data"]["programmes"][0])) == ["art"]


@pytest.mark.parametrize(
    "table",
    [
        "jamb_programmes",
        "programme_subject_requirements",
        "jamb_programme_requirement_sources",
        "programme_subject_options",
        "programme_subject_rule_records",
        "programme_subject_option_items",
    ],
)
def test_a_failed_read_is_an_error_and_is_not_kept(db, compare, table):
    db.school_list("science", SCIENCE)
    db.broken.add(table)
    answer = compare.client.get(URL, params={"programmeIds": MEDICINE})
    assert (answer.status_code, answer.json()["detail"]) == (
        503,
        "Could not check these programmes. Try again.",
    )
    assert db.cache == {}
    db.broken.clear()
    assert compare(MEDICINE)["programmes"][0]["reason"] is None


def test_the_kept_answer_changes_with_the_school_list(db, compare):
    db.school_list("science", ["ENG", "MATH"])
    assert (
        by_class(compare(MEDICINE)["programmes"][0])["science"]["result"]
        == "some_missing"
    )
    db.log.clear()
    compare(MEDICINE)
    assert "programme_subject_options" not in db.log
    db.tables["school_class_subjects"][0]["subject_codes"] = SCIENCE
    assert (
        by_class(compare(MEDICINE)["programmes"][0])["science"]["result"]
        == "all_listed"
    )


def test_a_source_of_another_wording_is_not_named(db, compare):
    db.school_list("art", ART)
    for row in db.tables["jamb_programme_requirement_sources"]:
        row["requirement_text"] = "The rule of another volume"
    assert compare(MEDICINE)["programmes"][0]["sourceLabel"] is None


def test_the_programme_page_requirement_block_is_unchanged(db, monkeypatch):
    for name in (
        "_programme_context_items_for_student",
        "_programme_resources_for_student",
        "_jamb_programme_resources_for_student",
    ):
        monkeypatch.setattr(spr, name, lambda *_a: [])
    db.tables["jamb_programme_requirement_sources"].append(
        {
            "jamb_programme_id": MEDICINE,
            "layer": "direct_entry",
            "source_status": "source_blank",
        }
    )

    def page(programme):
        return spr.get_jamb_programme(programme).data["data"]["requirements"]

    block = page(MEDICINE)
    # The row that holds the text on display comes first.
    assert [e["layer"] for e in block.pop("sourceEvidence")] == ["olevel", "utme"]
    assert block == {
        "utmeSubjects": "x",
        "olevelRequirement": "credits in Medicine",
        "parseStatus": "parsed",
        "variesByInstitution": False,
        "requirementStatus": "complete",
        "parsedAt": "2026-09-11T08:00:00+00:00",
    }
    assert page(SHARED)["requirementStatus"] == "review_only"
    # The page still shows the record when only its sources cannot be read.
    db.broken.add("jamb_programme_requirement_sources")
    assert (page(MEDICINE)["requirementStatus"], page(MEDICINE)["sourceEvidence"]) == (
        "complete",
        [],
    )


def test_the_matcher_is_unchanged_without_a_programme_filter(db):
    names = {spr._normalise_subject(NAMES[c]) for c in SCIENCE}
    every = spr._match_structured_subject_options(
        names, limit=50, exam_type="olevel", require_full=False
    )
    some = spr._match_structured_subject_options(
        names,
        limit=50,
        exam_type="olevel",
        require_full=False,
        programme_ids=[MEDICINE],
    )
    assert len(every) > 1 and some == [
        row for row in every if row["jambProgrammeId"] == MEDICINE
    ]
    db.tables["programme_subject_options"].clear()
    spr._match_structured_subject_options(names, limit=50, exam_type="olevel")
    assert spr._SUBJECT_MATCH_AUTHORITY_STATE == "unavailable"


def result(missing, subjects=("English Language",), **kw):
    return class_result(
        subjects=list(subjects),
        list_complete=True,
        meets_rule=False,
        partial={"missingSubjects": missing},
        known_names=list(NAMES.values()),
        **kw,
    )


def test_words_for_what_is_missing():
    # The credit total repeats the subjects already named.
    assert result(["Physics", "1 from: Biology, Geography", "2 more OLEVEL subjects"])[
        "missing"
    ] == [
        {"kind": "subject", "name": "Physics"},
        {"kind": "choose", "count": 1, "from": ["Biology", "Geography"]},
    ]
    assert result(["Physics", "3 more OLEVEL subjects"])["missing"][1] == {
        "kind": "more",
        "count": 2,
    }
    # A choice the class already lists is not offered again.
    assert result(["2 from: English Language, Biology, Geography"])["missing"] == [
        {"kind": "choose", "count": 2, "from": ["Biology", "Geography"]}
    ]
    # Both names of a pair in one choice are two choices, not a close name.
    both = result(
        ["1 from: Book Keeping, Principles of Accounts, Biology"], ("Book Keeping",)
    )
    assert (both["missing"][0]["from"], both["namesDiffer"]) == (
        ["Principles of Accounts", "Biology"],
        False,
    )
    # A close name may fill one of the choices, so only the rest are missing.
    near = result(
        ["2 from: Agriculture, Biology, Geography"], ("Agricultural Science",)
    )
    assert (near["missing"], near["namesDiffer"]) == (
        [{"kind": "choose", "count": 1, "from": ["Biology", "Geography"]}],
        True,
    )
    # Words that cannot be right are not shown.
    assert result(["2 from: Biology"])["reason"] == "no_usable_rule"
    assert result([])["reason"] == "no_usable_rule"
    assert _split_names(
        "Biology, Wall, Floor and Ceiling Finishing", list(NAMES.values())
    ) == ["Biology", "Wall, Floor and Ceiling Finishing"]
