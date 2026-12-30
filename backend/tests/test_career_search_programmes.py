"""Search finds each JAMB programme by its own name, checked on every programme of the committed seed."""
from collections import Counter
from functools import lru_cache

import pytest

import routes.career_routes as career
from tests.test_career_search_groups import Client, names, search
from tests.test_held_university_rules import _rows


@lru_cache(maxsize=None)
def seeded():
    return {table: _rows("seed_career_pilot", table) for table in ("programmes", "jamb_programmes", "programme_mapping")}


@pytest.fixture
def client(monkeypatch):
    fake = Client()
    fake.tables.update(seeded())
    monkeypatch.setattr(career, "_svc", lambda: fake)
    monkeypatch.setattr(career, "_known_jamb_programme_labels", lambda _svc: [])
    return fake


def found(client, name):
    return career._search_programmes(client, (name,), None)


def test_every_jamb_programme_is_found_first_by_its_name_and_opens_its_own_page(client):
    jamb = seeded()["jamb_programmes"]
    assert len(jamb) == 420
    catalogue = {row["id"]: row["name"] for row in seeded()["programmes"]}
    twins = Counter(row["jamb_name"].casefold() for row in jamb)
    recorded = {(row["jamb_programme_id"], row["programme_id"]) for row in seeded()["programme_mapping"]}
    for row in jamb:
        rows = found(client, row["jamb_name"])
        same = [hit for hit in rows if hit["name"].casefold() == row["jamb_name"].strip().casefold()]
        assert same and rows[: len(same)] == same, row["jamb_name"]
        own = [
            hit for hit in same
            if hit["id"] == row["id"] or (row["id"], hit["id"]) in recorded
            # The page of a curriculum programme shows the JAMB programme of its very name.
            or career._own_programme_name(catalogue.get(hit["id"])).casefold() == row["jamb_name"].strip().casefold()
        ]
        assert own, row["jamb_name"]
        # The curriculum has a few names twice itself, under two disciplines.
        name = row["jamb_name"].strip().casefold()
        in_curriculum = sum(career._own_programme_name(value).casefold() == name for value in catalogue.values())
        assert len(same) <= max(twins[row["jamb_name"].casefold()], in_curriculum), "listed twice: " + row["jamb_name"]


def test_every_curriculum_programme_is_still_found_once(client):
    for row in seeded()["programmes"]:
        assert names(found(client, career._own_programme_name(row["name"])), "id").count(row["id"]) == 1, row["name"]


def test_programmes_of_one_name_say_what_tells_them_apart(client):
    rows = [row for row in found(client, "library science") if row["name"].casefold() == "library science"]
    assert len(rows) == 2 and len({row["id"] for row in rows}) == 2
    assert len({row["discipline"] for row in rows}) == 2
    assert all(row["discipline"].startswith("JAMB lists this one ") for row in rows)


def test_the_second_programme_of_a_name_keeps_its_own_page(client):
    """The curriculum's Anthropology belongs to one of JAMB's two; the other is listed as itself."""
    ids = {row["id"] for row in seeded()["jamb_programmes"] if row["jamb_name"].casefold() == "anthropology"}
    linked = {row["programme_id"]: row["jamb_programme_id"] for row in seeded()["programme_mapping"] if row["jamb_programme_id"] in ids}
    rows = [row["id"] for row in found(client, "anthropology") if row["name"].casefold() == "anthropology"]
    assert len(rows) == 2 and {linked.get(value, value) for value in rows} == ids


def test_a_curriculum_programme_that_stands_for_both_is_listed_alone(client):
    """Its page asks which of JAMB's two Meteorology programmes is meant."""
    curriculum = {row["id"] for row in seeded()["programmes"]}
    rows = [row for row in found(client, "meteorology") if row["name"].casefold() == "meteorology"]
    assert len(rows) == 1 and rows[0]["id"] in curriculum


def test_jamb_programmes_stay_when_the_links_cannot_be_read(client):
    client.broken = {"programme_mapping"}
    assert "Civil Engineering" in names(found(client, "civil engineering"))
    ids = {row["id"] for row in seeded()["jamb_programmes"]}
    assert "Medicine and Surgery (Human Medicine)" in names(found(client, "medicine"))
    assert len([row for row in found(client, "anthropology") if row["id"] in ids and row["name"].casefold() == "anthropology"]) == 2


def test_the_exact_name_comes_before_names_that_only_contain_it(client):
    assert names(found(client, "economics"))[0] == "Economics"
    assert "Agricultural Economics" in names(found(client, "economics"))


def test_of_two_curriculum_programmes_with_one_name_the_linked_one_is_first(client):
    assert [row["discipline"] for row in found(client, "physics")[:2]] == ["Sciences", "Education"]


def test_no_name_ends_in_page_codes(client):
    rows = found(client, "mass communication")
    assert rows and not [name for name in names(rows) if " P1" in name]


def test_a_name_with_in_is_searched_whole(client, monkeypatch):
    monkeypatch.setattr(career, "_search_terms", lambda _term: ("nothing of that name", "english"))
    assert names(search("Literature in English")["programmes"])[0] == "Literature in English"


def test_an_undergraduate_finds_only_what_their_university_offers(client, monkeypatch):
    civil = next(row for row in seeded()["jamb_programmes"] if row["jamb_name"].casefold() == "civil engineering")
    monkeypatch.setattr(career, "_offered_jamb_ids", lambda _svc, _school: {civil["id"]})
    assert names(career._search_programmes(client, ("engineering",), "u-1")) == ["Civil Engineering"]
    monkeypatch.setattr(career, "_offered_jamb_ids", lambda _svc, _school: set())
    assert career._search_programmes(client, ("engineering",), "u-1") == []


def test_the_curriculum_programmes_stay_when_the_jamb_list_cannot_be_read(client):
    client.broken = {"jamb_programmes"}
    assert "Economics" in names(found(client, "economics"))


# ── Names that only JAMB lists take no place of the curriculum's ─

def lost(client, term):
    """Curriculum programmes with the word in their name that a search leaves out."""
    listed = {career._plain_name(name) for name in names(found(client, term))}
    own = {career._own_programme_name(row["name"]) for row in seeded()["programmes"] if term in row["name"].casefold()}
    return sorted(name for name in own if career._plain_name(name) not in listed)


@pytest.mark.parametrize("term, name", [("physics", "Medical Physics"), ("biology", "Microbiology")])
def test_no_curriculum_programme_loses_its_place_to_a_jamb_name(client, term, name):
    assert lost(client, term) == []
    assert name.casefold() in [row.casefold() for row in names(found(client, term))]


def test_a_wide_word_lists_at_most_twenty_of_each_register(client):
    curriculum = {row["id"] for row in seeded()["programmes"]}
    rows = [row["id"] in curriculum for row in found(client, "management")]
    assert Counter(rows) == {True: 20, False: 20}


def test_the_two_registers_are_one_list_with_the_closest_name_first(client):
    rows = [career._plain_name(name) for name in names(found(client, "management"))]
    begins = [name.startswith("management") for name in rows]
    assert begins == sorted(begins, reverse=True) and True in begins and False in begins


@pytest.mark.parametrize("typed", [
    "Library-Science", "library  science", " library science ", "LIBRARY - SCIENCE", "library \u2013 science",
])
def test_spaces_and_hyphens_may_differ(client, typed):
    assert names(found(client, typed), "id") == names(found(client, "library science"), "id") != []


def test_words_apart_in_a_name_are_not_taken_for_the_name(client):
    client.tables["programmes"] = [
        {"id": key, "name": name, "institution_type": "university", "discipline": None}
        for key, name in (("a", "Medical-Laboratory  Science"), ("b", "Medical and Laboratory Science"))
    ]
    client.tables["jamb_programmes"] = []
    assert names(found(client, "medical laboratory"), "id") == ["a"]
    assert names(found(client, "medical-laboratory science"), "id") == ["a"]
