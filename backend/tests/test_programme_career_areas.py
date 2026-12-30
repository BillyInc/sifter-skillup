"""A programme shows its own reviewed career areas and its own themes."""

import asyncio
from collections import defaultdict

import pytest

from d078_guided_content import d078_sociology_programme_themes
from routes import career_routes as cr
from tests.review_database import ReviewDatabase
from tests.test_career_route_columns import MIGRATIONS, created

COLUMNS, _ = created(path.read_text(encoding="utf-8-sig") for path in MIGRATIONS)
SHARED_CODES = sorted({code for theme in d078_sociology_programme_themes() for code in theme["courseCodes"]})


class Database(ReviewDatabase):
    """Refuses a read that names a column no migration creates, as PostgreSQL does."""

    answers: list  # (table, text), set for each test

    def _answer(self, request):
        table = request.url.path.rsplit("/", 1)[-1]
        select = request.url.params.get("select", "*")
        asked = {c.split(":")[-1].split("->")[0] for c in select.split(",")} - {"*"}
        if asked - COLUMNS[table]:
            self.broken.add((request.method, table))
        answer = super()._answer(request)
        self.answers.append((table, answer.text))
        return answer


def _evidence(domain_id, **changes):
    return {
        "programme_id": "p", "domain_id": domain_id, "match_type": "direct", "course_anchor_quality": "strong",
        "course_anchor_count": 1, "course_anchors": [{"title": "Introduction", "code": "SOC 101"}],
        "transferable_evidence": [], "mapping_source": "scorer", "source_review_required": False,
        "review_required": False, "source_provenance": {}, **changes,
    }


@pytest.fixture
def database(monkeypatch):
    db = Database(**defaultdict(list, {
        "programmes": [{"id": "p", "name": "Sociology", "discipline": "Social Sciences"}],
        "programme_curriculum_outcomes": [
            {
                "programme_id": "p", "outcome_id": f"{code}:1", "course_code": code, "course_title": code,
                "course_level": 100, "outcome_index": 0, "source_text": "explain", "student_text": "You will learn",
                "source_locator": {}, "student_display": True, "data_state": "source_backed",
            }
            for code in SHARED_CODES
        ],
        "programme_domain": [
            {"programme_id": "p", "domain_id": f"d{n}", "match_type": "direct", "elite_flag": False} for n in (1, 2, 3, 4)
        ],
        "programme_domain_evidence": [
            _evidence("d1"),
            _evidence("d2", review_required=True),
            _evidence("d3", source_review_required=True),
            # d4 is linked but has no evidence row
        ],
        "domains": [{"id": f"d{n}", "domain_key": f"D00{n}", "name": f"Area {n}"} for n in (1, 2, 3, 4)],
    }))
    db.answers = []
    monkeypatch.setattr(cr, "_svc", lambda: db.client)
    return db


def _programme():
    return asyncio.run(cr.get_programme("p")).data


def _connection():
    return asyncio.run(cr.get_domain("D001", programme_id="p")).data["data"]["programmeConnection"]


def test_a_programme_lists_only_its_reviewed_areas(database):
    answer = _programme()
    assert [area["domainId"] for area in answer["data"]["domains"]] == ["D001"]
    assert answer["meta"] is None


def test_an_area_explains_its_link_to_the_programme(database):
    assert _connection()["relationship"] == "direct"
    database.tables["programme_domain_evidence"][0]["review_required"] = True
    assert _connection() is None


def test_a_failed_read_of_the_areas_is_not_an_empty_list(database):
    database.broken.add(("GET", "programme_domain_evidence"))
    answer = _programme()
    assert (answer["status"], answer["data"]) == ("coming_soon", None)
    assert answer["meta"]["notice"] == "Programme detail is temporarily unavailable."


@pytest.mark.parametrize(
    "name, discipline, themes",
    [
        ("Sociology", "Social Sciences", 14),
        ("Psychology", "Social Sciences", 0),
        ("Political Science", "Social Sciences", 0),
        ("Sociology", "Education", 0),
    ],
)
def test_only_sociology_gets_the_sociology_themes(database, name, discipline, themes):
    database.tables["programmes"][0].update(name=name, discipline=discipline)
    contract = _programme()["data"]["curriculumContract"]
    assert len(contract["programmeThemes"]) == themes
    assert len(contract["outcomes"]) == len(SHARED_CODES)  # its own courses stay
    assert bool(_connection()["programmeCurriculumThemes"]) == bool(themes)


def test_a_skill_search_answers(database):
    database.tables["domain_certifications"] = [{"id": "c", "domain_id": "d1", "name": "Statistics certificate"}]
    database.tables["domain_roles"] = [{
        "id": "r", "domain_id": "d1", "role_key": "D001|analyst", "role_name": "Analyst",
        "essential_skills": ["statistics"], "data_state": "source_backed",
    }]
    answer = asyncio.run(cr.discover_by_skills_post({"skills": ["statistics"]})).data
    assert answer["status"] == "real"
    assert [role["name"] for role in answer["data"]["roles"]] == ["Analyst"]
    assert answer["data"]["certifications"] == []  # no recorded review state, so not shown


def _search_with_role(database, provenance, skill="statistics"):
    database.tables["domain_roles"] = [{
        "id": "r", "domain_id": "d1", "role_key": "D001|analyst", "role_name": "Analyst",
        "essential_skills": ["statistics"], "optional_skills": ["drawing"], "data_state": "source_backed",
        "source_provenance": provenance,
    }]
    return asyncio.run(cr.discover_by_skills_post({"skills": [skill]})).data


REVIEWED = {"selectedEssential": ["sampling"], "selectedOptional": ["mapping"]}


@pytest.mark.parametrize(
    "provenance, found, missing",
    [
        ({"student_skill_selection": REVIEWED}, ("sampling", "mapping"), ("statistics", "drawing")),
        # Without a usable reviewed selection the role's own skills count.
        ({"student_skill_selection": {"selectedEssential": []}}, ("statistics", "drawing"), ("sampling",)),
        ({"student_skill_selection": "sampling"}, ("statistics", "drawing"), ("sampling",)),
        ({"student_skill_selection": None}, ("statistics", "drawing"), ("sampling",)),
        ({}, ("statistics", "drawing"), ("sampling",)),
        (None, ("statistics", "drawing"), ("sampling",)),
    ],
)
def test_a_skill_search_uses_the_reviewed_skills_of_a_role(database, provenance, found, missing):
    for skill in found:
        answer = _search_with_role(database, provenance, skill)
        assert [role["name"] for role in answer["data"]["roles"]] == ["Analyst"], skill
    for skill in missing:
        answer = _search_with_role(database, provenance, skill)
        assert (answer["status"], answer["data"]["roles"]) == ("real", []), skill


def test_a_skill_search_leaves_the_background_records_of_roles_in_the_database(database):
    background = {"nigerian_context": "long background record", "student_skill_selection": REVIEWED}
    assert _search_with_role(database, background, "sampling")["data"]["roles"]
    sent = [text for table, text in database.answers if table == "domain_roles"]
    assert sent and "sampling" in "".join(sent)
    assert "long background record" not in "".join(sent)


def test_a_failed_read_of_the_roles_is_not_an_empty_search(database):
    database.broken.add(("GET", "domain_roles"))
    answer = _search_with_role(database, {})
    assert (answer["status"], answer["data"]) == ("coming_soon", None)
    assert answer["meta"]["notice"] == "Skill discovery is temporarily unavailable."
