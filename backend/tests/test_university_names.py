"""The approved university list, checked against all 690 rows of the committed seed."""

import asyncio
import re
from collections import Counter, defaultdict
from functools import lru_cache
from types import SimpleNamespace

import pytest

import routes.admission_routes as ar
import routes.institutions_routes as ir
import routes.organisation_registration_routes as orr
import routes.student_pipeline_routes as spr
import university_names as un
from tests.test_seed_load_integrity import seed

NOT_SURE = {"AUS", "FUTIO", "KUMO", "KWASCOE", "MSU"}
CODE_ONLY = {"MCF-DEG", "SAUED"}
PAGE = 1000  # the most rows one request returns


def _text(value):
    return value.strip("'").replace("''", "'")


@lru_cache(maxsize=None)
def _tables():
    rows = seed("seed_career_pilot")
    courses = {_text(row["id"]): _text(row["jamb_name"]) for row in rows["jamb_programmes"]}
    return {
        "schools": [
            {"id": _text(r["id"]), "name": _text(r["name"]), "institution_type": _text(r["institution_type"])}
            for r in rows["schools"]
        ],
        "school_programmes": [
            {column: _text(r[column]) for column in ("id", "school_id", "jamb_programme_id")}
            for r in rows["school_programmes"]
        ],
        "jamb_programmes": [{"id": key, "jamb_name": name} for key, name in courses.items()],
        # Each course reaches one field of its own.
        "programme_mapping": [{"jamb_programme_id": key, "programme_id": f"p-{key}"} for key in courses],
        "programmes": [{"id": f"p-{key}", "name": name} for key, name in courses.items()],
        "programme_domain": [
            {"id": key, "programme_id": f"p-{key}", "domain_id": f"d-{key}", "match_type": "direct"} for key in courses
        ],
    }


def _ids():
    return {row["name"]: row["id"] for row in _tables()["schools"]}


def _courses():
    """{stored name: course names}"""
    school = {row["id"]: row["name"] for row in _tables()["schools"]}
    course = {row["id"]: row["jamb_name"] for row in _tables()["jamb_programmes"]}
    found = defaultdict(set)
    for row in _tables()["school_programmes"]:
        found[school[row["school_id"]]].add(course[row["jamb_programme_id"]])
    return found


class Query:
    def __init__(self, table):
        self.table, self.rows, self.start, self.new = table, list(table), 0, None

    def select(self, *_a, **_k):
        return self

    def eq(self, key, value):
        self.rows = [r for r in self.rows if str(r.get(key)) == str(value)]
        return self

    def in_(self, key, values):
        wanted = set(map(str, values))
        self.rows = [r for r in self.rows if str(r.get(key)) in wanted]
        return self

    def ilike(self, key, pattern):
        wanted = re.compile(re.escape(pattern).replace("%", ".*"), re.I)
        self.rows = [r for r in self.rows if wanted.fullmatch(str(r.get(key) or ""))]
        return self

    def order(self, key, **_k):
        self.rows.sort(key=lambda r: str(r.get(key)))
        return self

    def range(self, start, end):
        self.rows = self.rows[start : end + 1]
        return self

    def limit(self, count):
        self.rows = self.rows[:count]
        return self

    def insert(self, row):
        self.new = {"id": "new-row", **row}
        return self

    def update(self, changes):
        self.changes = changes
        return self

    def execute(self):
        if self.new:
            self.table.append(self.new)
            return SimpleNamespace(data=[self.new])
        return SimpleNamespace(data=[dict(r) for r in self.rows[:PAGE]])


class Service:
    def __init__(self, **tables):
        self.tables = {**{name: list(rows) for name, rows in _tables().items()}, **tables}

    def table(self, name):
        return Query(self.tables.setdefault(name, []))


def _run(answer):
    return asyncio.run(answer)


# --- the list itself --------------------------------------------------------


def test_every_seed_name_is_in_one_group_and_no_other_name_is():
    stored = set(_ids())
    assert len(stored) == len(_tables()["schools"]) == 690
    assert (len(un.HIDDEN_NAMES), len(un.SECOND_SPELLINGS), len(un.FULL_NAMES)) == (254 + 33, 30, 366)
    groups = [un.HIDDEN_NAMES, set(un.SECOND_SPELLINGS), set(un.FULL_NAMES), NOT_SURE, CODE_ONLY]
    assert Counter(name for group in groups for name in group) == Counter(stored)


def test_a_main_school_is_a_real_school():
    real = set(un.FULL_NAMES) | CODE_ONLY
    assert set(un.SECOND_SPELLINGS.values()) <= real


def test_full_names_are_different_from_each_other():
    assert len(set(un.FULL_NAMES.values())) == 366


def test_no_course_loses_its_last_university():
    courses = _courses()
    listed = {name for name in courses if name not in un.HIDDEN_NAMES}
    assert set().union(*(courses[name] for name in listed)) == set().union(*courses.values())


@pytest.mark.parametrize("institution_type", ["secondary_school", "tutorial_centre", "jamb_cafe", None])
def test_only_universities_are_affected(institution_type):
    for name in _ids():
        row = {"id": "x", "name": name, "institution_type": institution_type}
        assert not un.is_hidden(row)
        assert un.main_name(row) is None
        assert un.full_name(row) == name
        assert un.unlisted_message(row) is None
        assert un.listed_ids([row]) == {"x": "x"}


def test_only_the_exact_stored_name_counts():
    for name in ("Technology", "TECHNOLOGY ", "BUK 2", "Covenant"):
        row = {"id": "x", "name": name, "institution_type": "university"}
        assert un.listed_ids([row]) == {"x": "x"}
        assert un.full_name(row) == name


# --- school search ----------------------------------------------------------


@pytest.fixture(autouse=True)
def student_cache(monkeypatch):
    kept = {}
    monkeypatch.setattr(spr, "get_json", kept.get)
    monkeypatch.setattr(spr, "set_json", lambda key, value, _ttl: kept.__setitem__(key, value))
    return kept


@pytest.fixture
def cache(monkeypatch):
    kept = {}
    monkeypatch.setattr(ar, "get_json", kept.get)
    monkeypatch.setattr(ar, "set_json", lambda key, value, _ttl: kept.__setitem__(key, value))
    return kept


def _search(monkeypatch, q, service=None, limit=20, institution_type="university"):
    service = service or Service()
    monkeypatch.setattr(ar.db, "get_service_client", lambda: SimpleNamespace(schema=lambda _name: service))
    answer = _run(ar.search_schools(q=q, limit=limit, institution_type=institution_type)).data
    assert answer["status"] == "real"
    return answer["data"]


def test_the_full_list_has_each_school_once(monkeypatch):
    options = ar._university_options(_tables()["schools"], "")
    names = [row["name"] for row in options]
    assert len(names) == len(set(names)) == 368 + 5
    assert not [name for name in names if "second course list" in name]
    by_id = {row["id"]: row["name"] for row in options}
    ids = _ids()
    assert not {ids[name] for name in un.HIDDEN_NAMES} & set(by_id)
    for name in set(un.FULL_NAMES) | CODE_ONLY | NOT_SURE:
        assert by_id[ids[name]] == un.FULL_NAMES.get(name, name)


def test_every_school_is_found_by_its_code_and_by_its_full_name():
    rows, ids = _tables()["schools"], _ids()
    for name in set(un.FULL_NAMES) | CODE_ONLY | NOT_SURE:
        for words in {name, name.lower(), un.FULL_NAMES.get(name, name)}:
            assert ar._university_options(rows, words)[0]["id"] == ids[name], words


def test_every_second_spelling_finds_its_main_school():
    rows, ids = _tables()["schools"], _ids()
    for name, main in un.SECOND_SPELLINGS.items():
        assert ar._university_options(rows, name)[0]["id"] == ids[main], name


def test_no_search_for_a_hidden_name_returns_it():
    rows, ids = _tables()["schools"], _ids()
    hidden = {ids[name] for name in un.HIDDEN_NAMES}
    for name in un.HIDDEN_NAMES:
        assert not hidden & {row["id"] for row in ar._university_options(rows, name)}


@pytest.mark.parametrize("typed, stored", [
    ("unilag", "LAGOS"), ("lagos", "LAGOS"), ("lasu", "LASU"), ("ui", "IBADAN"), ("abu", "ABU"), ("unn", "UNN"),
    ("oau", "OAU"), ("uniben", "BENIN"), ("uniport", "PHC"), ("unical", "CALABAR"), ("unilorin", "ILORIN"),
    ("unijos", "JOS"), ("futo", "FUTO"), ("futa", "FUTA"), ("abuad", "ABUAD"), ("covenant", "COVENANT"),
    ("unimaid", "MAIDUGURI"), ("uniuyo", "UYO"), ("buk", "BAYERO"), ("redeemers univ", "REDEEMERS"),
])
def test_short_names_put_the_school_first(typed, stored):
    assert ar._university_options(_tables()["schools"], typed)[0]["id"] == _ids()[stored]


def test_the_search_answers_with_full_names_in_the_same_shape(monkeypatch, cache):
    found = _search(monkeypatch, "Bayero")
    assert found[0]["name"] == "Bayero University, Kano"
    # Then the colleges that name it as their partner.
    assert len(found) > 1 and all("degree programme with Bayero University" in row["name"] for row in found[1:])
    assert set(found[0]) == {"id", "name", "institutionType", "address", "city", "state", "country"}


def test_lists_kept_by_the_old_version_are_not_served(monkeypatch, cache):
    old = [{"id": "old", "name": "LASU", "institution_type": "university"}]
    cache["admission:schools:v6:university:lagos:20"] = old
    cache["admission:university-registry:v5"] = old
    assert "old" not in {row["id"] for row in _search(monkeypatch, "lagos")}


def test_a_school_or_centre_registered_under_such_a_name_is_still_found(monkeypatch, cache):
    for institution_type in ("secondary_school", "tutorial_centre"):
        mine = {"id": "mine", "name": "TECHNOLOGY", "institution_type": institution_type}
        found = _search(monkeypatch, "techn", Service(schools=[mine]), institution_type=institution_type)
        assert [(row["id"], row["name"]) for row in found] == [("mine", "TECHNOLOGY")]


@pytest.mark.parametrize("typed, stored", [(short, name) for short, name in un.SHORT_NAMES.items()])
def test_every_short_name_puts_its_school_first(typed, stored):
    letters = iter(un.search_key(stored))
    assert all(letter in letters for letter in typed), "the letters of the short name are not in the full name"
    first = ar._university_options(_tables()["schools"], typed)[0]
    assert first["name"] == stored


def test_the_name_before_the_comma_is_that_school():
    rows, heads = _tables()["schools"], Counter(un.before_town(name) for name in un.FULL_NAMES.values())
    for name in un.FULL_NAMES.values():
        first = ar._university_options(rows, un.before_town(name))[0]["name"]
        assert first == name or (heads[un.before_town(name)] > 1 and un.before_town(first) == un.before_town(name))
    for name in ("Lagos State University", "Ahmadu Bello University"):
        assert un.before_town(ar._university_options(rows, name)[0]["name"]) == name


def _mistakes(word):
    """The word with one letter missing near its start, twice in the middle, and two swapped near its end."""
    yield word[:1] + word[2:]
    middle, end = len(word) // 2, len(word) - 2
    yield word[:middle] + word[middle] + word[middle:]
    yield word[:end] + word[end + 1] + word[end]


def test_a_typing_mistake_in_any_full_name_still_puts_that_school_first():
    ties = []
    rows, heads = _tables()["schools"], Counter(un.before_town(name) for name in un.FULL_NAMES.values())
    for name in un.FULL_NAMES.values():
        head = un.before_town(name)
        if heads[head] > 1:
            continue
        for typed in _mistakes(head):
            found = ar._university_options(rows, typed)
            if found and found[0]["name"] != name:  # "Achi Polytechnic" is one letter from Ashi and from Auchi
                near = {row["name"]: ar._mistyped_rank(typed, un._BY_FULL_NAME[row["name"]]) for row in found}
                assert near[found[0]["name"]] == near[name], typed
                ties.append(name)
            assert found, typed
    assert len(ties) < 5, ties


@pytest.mark.parametrize("typed, stored", [
    ("unliag", "LAGOS"), ("covenent", "COVENANT"), ("babcok", "BABCOCK"), ("Univeristy of Lagos", "LAGOS"),
    ("univ of lagos", "LAGOS"), ("fed uni lafia", "FED-LAFIA"), ("nnamdi azikwe", "UNIZIK"), ("madona", "MADONNA"),
])
def test_common_mistakes_find_the_school(typed, stored):
    assert ar._university_options(_tables()["schools"], typed)[0]["id"] == _ids()[stored]


@pytest.mark.parametrize("typed", ["abx", "uix", "sociology", "zzzzzz", "\u0644\u063a\u0629", "***"])
def test_a_search_that_fits_no_school_is_not_answered_with_another(typed):
    assert ar._university_options(_tables()["schools"], typed) == []


def test_a_search_that_fits_is_never_widened_with_mistakes():
    rows = _tables()["schools"]
    for name in un.FULL_NAMES:
        for row in ar._university_options(rows, name):
            assert ar._university_search_rank(name, next(r["name"] for r in rows if r["id"] == row["id"])) is not None or any(
                ar._university_search_rank(name, other) is not None
                for other, main in un.SECOND_SPELLINGS.items() if un.full_name({**row, "name": main}) == row["name"]
            )


def test_a_second_spelling_without_its_main_school_is_offered_itself():
    rows = [{"id": "a", "name": "BUK", "institution_type": "university"}]
    assert [row["name"] for row in ar._university_options(rows, "kano")] == ["Bayero University, Kano"]


# --- setting up or claiming an organisation ---------------------------------

ADDRESS = "1 University Road, Kano"


def _claim(name, organization_id=None, organization_type="university"):
    return ir.VerificationClaim(
        method="document", organization_name=name, organization_type=organization_type,
        organization_id=organization_id, address=ADDRESS,
    )


def _claiming(monkeypatch, *schools, members=()):
    service = Service(schools=list(schools), institution_members=list(members))
    monkeypatch.setattr(ir, "_svc", lambda: service)
    monkeypatch.setattr(ir, "_require_school_identity_schema", lambda _svc: None)
    monkeypatch.setattr(ir, "_org_from_school", lambda school_id, strict=False: school_id)
    return service


def test_a_hidden_or_second_name_is_neither_matched_nor_created(monkeypatch):
    for name in [*un.HIDDEN_NAMES, *un.SECOND_SPELLINGS]:
        for typed in (name, name.lower()):
            row = {"id": "row", "name": name, "institution_type": "university", "address": ADDRESS}
            service = _claiming(monkeypatch, row)
            with pytest.raises(ir.HTTPException) as refused:
                ir._find_or_create_school(_claim(typed), {"id": "me"})
            assert refused.value.status_code == 409
            assert service.tables["schools"] == [row]
            assert orr._claimed_school(_claim(typed)) is None
            main = un.SECOND_SPELLINGS.get(name)
            assert (un.FULL_NAMES.get(main, main) if main else "full name") in refused.value.detail


def test_a_secondary_school_with_such_a_name_can_be_set_up(monkeypatch):
    service = _claiming(monkeypatch)
    assert ir._find_or_create_school(_claim("TECHNOLOGY", organization_type="secondary_school"), {"id": "me"}) == "new-row"
    assert service.tables["schools"][0]["name"] == "TECHNOLOGY"


@pytest.mark.parametrize("name", ["TECHNOLOGY", "ABUAD AND OOU", "BEYARO"])
def test_a_row_chosen_from_an_old_list_is_refused_to_a_new_claimant(monkeypatch, name):
    row = {"id": "row", "name": name, "institution_type": "university", "school_code": "X"}
    _claiming(monkeypatch, row, members=[{"school_id": "row", "user_id": "other", "seat_status": "revoked"}])
    with pytest.raises(ir.HTTPException) as refused:
        ir._find_or_create_school(_claim(name, "row"), {"id": "me"})
    assert refused.value.status_code == 409


@pytest.mark.parametrize("seat_status, opens", [("active", True), ("invited", False), ("revoked", False)])
def test_a_row_with_an_active_admin_is_left_to_the_joining_rules(monkeypatch, seat_status, opens):
    row = {"id": "row", "name": "BEYARO", "institution_type": "university", "school_code": "X"}
    _claiming(monkeypatch, row, members=[{"school_id": "row", "user_id": "other", "seat_status": seat_status}])
    asked = []
    monkeypatch.setattr(ir, "_authorize_join", lambda *args: asked.append(args[1]))
    if opens:
        assert ir._find_or_create_school(_claim("BEYARO", "row"), {"id": "me"}) == "row"
        assert asked == ["row"]
    else:
        with pytest.raises(ir.HTTPException) as refused:
            ir._find_or_create_school(_claim("BEYARO", "row"), {"id": "me"})
        assert refused.value.status_code == 409 and asked == []


def test_the_people_of_such_a_row_can_still_open_it(monkeypatch):
    row = {"id": "row", "name": "BEYARO", "institution_type": "university", "school_code": "X"}
    _claiming(monkeypatch, row, members=[{"school_id": "row", "user_id": "me", "seat_status": "invited"}])
    assert ir._find_or_create_school(_claim("BEYARO", "row"), {"id": "me"}) == "row"


@pytest.mark.parametrize("name, shown", [
    ("COVENANT", "Covenant University, Ota"), ("CONVENAT", "Covenant University, Ota"),
    ("TECHNOLOGY", "TECHNOLOGY"), ("KUMO", "KUMO"),
])
def test_an_organisation_read_by_id_has_a_true_name(monkeypatch, name, shown):
    service = Service()
    monkeypatch.setattr(ir, "_svc", lambda: service)
    assert ir._org_from_school(_ids()[name], strict=True).name == shown


# --- admin comparison and rank ----------------------------------------------


def _as_admin_of(monkeypatch, name, service=None):
    service = service or Service()
    own = _ids()[name]
    monkeypatch.setattr(ir, "_svc", lambda: service)
    monkeypatch.setattr(ir, "_assert_own_institution", lambda _path, _user: own)
    monkeypatch.setattr(ir, "_resolve_org", lambda _user: own)
    return own


def test_comparison_lists_every_university_once_and_no_hidden_row(monkeypatch):
    own = _as_admin_of(monkeypatch, "COVENANT")
    rows = _run(ir.get_peers("me", {"id": "admin"})).data
    names = [row["institutionName"] for row in rows]
    assert len(rows) == len(set(names)) == 368 + 5
    ids, courses = _ids(), _courses()
    by_id = {row["institutionId"]: row for row in rows}
    for name in set(un.FULL_NAMES) | CODE_ONLY | NOT_SURE:
        spellings = [name, *(other for other, main in un.SECOND_SPELLINGS.items() if main == name)]
        joined = set().union(*(courses[spelling] for spelling in spellings))
        assert by_id[ids[name]]["programmesAccessible"] == len(joined), name
    assert [row["institutionId"] for row in rows if row["isSelf"]] == [own]
    assert "Lagos State University, Ojo (LASU)" in names


@pytest.mark.parametrize("own_name", ["CONVENAT", "TECHNOLOGY"])
def test_an_admin_of_an_unlisted_row_is_still_in_the_comparison(monkeypatch, own_name):
    own = _as_admin_of(monkeypatch, own_name)
    rows = _run(ir.get_peers("me", {"id": "admin"})).data
    mine = [row for row in rows if row["isSelf"]]
    assert [row["institutionId"] for row in mine] == [own]
    # The second spelling speaks for its school; the hidden row is only the admin's own.
    assert len(rows) == 373 + (own_name == "TECHNOLOGY")


def _compare(peer, compare=None):
    return _run(ir.get_peer_programme_comparison(peer, compare, {"id": "admin"}))


def test_two_universities_are_compared_with_the_courses_of_both_spellings(monkeypatch):
    _as_admin_of(monkeypatch, "LAGOS")
    ids, courses = _ids(), _courses()
    result = _compare(ids["PEACELAND-UNI"]).data
    assert result["peer"]["institutionName"] == "Peaceland University, Enugu State"
    assert {row["programmeName"] for row in result["peer"]["offerings"]} == courses["PEACELAND-UNI"] | courses["PEACELAND UNI"]
    assert result["current"]["institutionName"] == "University of Lagos"


def test_a_course_that_both_spellings_have_is_listed_and_counted_once(monkeypatch):
    ids, courses = _ids(), _courses()
    shared = {name: courses[name] & courses[main] for name, main in un.SECOND_SPELLINGS.items()}
    assert sum(map(len, shared.values())) > 5
    _as_admin_of(monkeypatch, "LAGOS")
    for main in {un.SECOND_SPELLINGS[name] for name, both in shared.items() if both}:
        spellings = [main, *(name for name, of in un.SECOND_SPELLINGS.items() if of == main)]
        peer = _compare(ids[main]).data["peer"]
        listed = [row["programmeName"] for row in peer["offerings"]]
        assert len(listed) == len(set(listed)) == len(set().union(*(courses[name] for name in spellings))), main
        assert peer["programmesAccessible"] == len(listed)


@pytest.mark.parametrize("own_name", ["COVENANT", "CONVENAT", "ESUT", "LAGOS", "TECHNOLOGY"])
def test_an_admins_own_totals_use_the_rows_of_the_rank(monkeypatch, own_name):
    own, courses = _as_admin_of(monkeypatch, own_name), _courses()
    main = un.SECOND_SPELLINGS.get(own_name, own_name)
    spellings = {main, *(name for name, of in un.SECOND_SPELLINGS.items() if of == main)}
    joined = set().union(*(courses[name] for name in spellings))
    assert len(ir._institution_programme_ids(own)) == len(ir._school_programmes({"id": "admin"}, cap=2000)) == len(joined)
    audit = _run(ir.get_domain_reach("me", {"id": "admin"})).data
    assert (audit["programmeCount"], audit["totalDomains"]) == (len(joined), len(joined))
    reach, _schools = ir._national_reach_index()
    if own_name != "TECHNOLOGY":
        assert len(reach[_ids()[main]]["all"]) == audit["totalDomains"]
        mine = [row for row in _run(ir.get_peers("me", {"id": "admin"})).data if row["isSelf"]]
        assert [row["programmesAccessible"] for row in mine] == [len(joined)]


@pytest.mark.parametrize("own_name", ["KSUSTA", "KSUSTAA"])
def test_programme_intelligence_has_every_course_of_both_rows_once(monkeypatch, own_name):
    _as_admin_of(monkeypatch, own_name)
    courses = _courses()
    assert courses["KSUSTA"] & courses["KSUSTAA"]
    joined = set().union(*(courses[name] for name in ("KSUSTA", *un.SECOND_SPELLINGS) if un.SECOND_SPELLINGS.get(name, name) == "KSUSTA"))
    rows = _run(ir.get_programme_skill_coverage("me", None, {"id": "admin"})).data
    assert sorted(row["jambProgrammeName"] for row in rows) == sorted(joined)


def test_a_university_is_not_compared_with_itself(monkeypatch):
    _as_admin_of(monkeypatch, "COVENANT")
    with pytest.raises(ir.HTTPException) as refused:
        _compare(_ids()["CONVENAT"])
    assert refused.value.status_code == 422


def test_rank_is_out_of_the_real_universities(monkeypatch):
    ids, courses = _ids(), _courses()
    _as_admin_of(monkeypatch, "COVENANT")
    reach, schools = ir._national_reach_index()
    assert len(schools) == 690
    assert set(reach) == {ids[name] for name in set(un.FULL_NAMES) | CODE_ONLY | NOT_SURE}
    assert len(reach[ids["PEACELAND-UNI"]]["all"]) == len(courses["PEACELAND-UNI"] | courses["PEACELAND UNI"])
    audit = _run(ir.get_domain_reach("me", {"id": "admin"})).data
    assert audit["totalInstitutions"] == 373


@pytest.mark.parametrize("own_name, listed", [("ESUT", "ESUTECH"), ("TECHNOLOGY", None)])
def test_rank_of_an_unlisted_row(monkeypatch, own_name, listed):
    _as_admin_of(monkeypatch, own_name)
    answer = _run(ir.get_domain_reach("me", {"id": "admin"}))
    board = _run(ir.get_domain_reach_leaderboard("me", "all", {"id": "admin"})).data
    assert answer.data["totalInstitutions"] == 373
    names = {row["institutionId"]: row["institutionName"] for row in board}
    assert names[_ids()["LAGOS"]] == "University of Lagos"
    if listed:
        _as_admin_of(monkeypatch, listed)
        assert answer.data["nationalRank"] == _run(ir.get_domain_reach("me", {"id": "admin"})).data["nationalRank"]
    else:
        assert answer.data["nationalRank"] is None and "not one university" in answer.message
    assert [row["institutionId"] for row in board if row["isSelf"]] == ([_ids()[listed]] if listed else [])
    assert not {row["institutionName"] for row in board} & un.HIDDEN_NAMES
