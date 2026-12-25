"""A career answer that is missing rows because a read failed or was cut short never looks complete.

A layer whose migration is not applied yet is different: the page goes on without it.
"""

import asyncio
from unittest.mock import MagicMock

import httpx
import pytest

from routes import career_routes as cr
from tests import review_database
from tests.review_database import ReviewDatabase

SOURCE = {"source_references": ["a"], "source_locators": ["b"]}
NOT_CREATED = [("PGRST205", 404), ("42P01", 404), ("42703", 400)]
FAILED = [("57014", 500), ("PGRST002", 503), ("42501", 403)]


class Database(ReviewDatabase):
    """Refuses chosen requests: by their place in the order they arrive, or by table."""

    def __init__(self, **tables):
        super().__init__(**tables)
        self.asked = []
        self.refused = {}  # place or table -> (code, status), or an exception

    def _answer(self, request):
        table = request.url.path.rsplit("/", 1)[-1]
        self.asked.append(table)
        refusal = self.refused.get(len(self.asked) - 1) or self.refused.get(table)
        if isinstance(refusal, Exception):
            raise refusal
        if refusal:
            code, status = refusal
            message = "statistics: a database message can repeat what was typed"
            return httpx.Response(status, json={"code": code, "message": message, "hint": None, "details": None})
        return super()._answer(request)


def _card(n, level, key, domain):
    claims = dict.fromkeys(("item_identity", "checkpoint_fit", "plain_meaning", "contextual_use", "priority"), SOURCE)
    return {
        "id": f"c{n}", "context_level": level, "context_key": key, "domain_key": domain, "item_type": "competency",
        "item_key": f"k{n}", "name": f"Statistics part {n}", "priority": "optional", "data_state": "source_backed",
        "claim_review_state": "approved", "guidance_owner": level, **SOURCE, "claim_evidence": {"claims": claims},
        "link_state": "linked", "link_url": "https://example.com/a", "link_accessed_at": "2026-12-01",
        "link_source_reference": {"a": 1}, "link_evidence": {"a": 1},
    }


@pytest.fixture
def database(monkeypatch):
    domains = ["D001", "D002", "D078"]
    db = Database(
        domains=[{"id": f"d{key}", "domain_key": key, "name": f"Field {key}", "cluster": "Science"} for key in domains],
        domain_roles=[
            {
                "id": f"r{n}", "domain_id": f"d{key}", "role_key": f"{key}|r", "role_name": f"Role {n}",
                "essential_skills": ["statistics"], "data_state": "source_backed",
            }
            for n, key in enumerate(domains)
        ],
        domain_subgroups=[{"id": f"s{n}", "domain_id": "dD001", "label": f"Area {n}"} for n in range(3)],
        domain_tools=[
            {
                "id": f"t{n}", "domain_id": "dD001", "scope": "domain", "tool_name": f"Statistics tool {n}",
                "tool_group": "common", "guidance_owner": "domain", "data_state": "source_backed",
            }
            for n in range(5)
        ],
        domain_certifications=[{"id": f"q{n}", "domain_id": "dD001", "name": f"Statistics exam {n}"} for n in range(3)],
        career_context_items=[
            *(_card(n, "domain", "D002", "D002") for n in range(3)),
            *(_card(n, "role", "D078|r", "D078") for n in range(3, 6)),
        ],
        career_learning_resources=[
            {
                "id": f"l{n}", "domain_id": "dD001", "resource_type": "domain_overview", "target_name": f"Book {n}",
                "url": f"https://example.com/{n}", "ownership_scope": "domain", "review_status": "approved_guidance_v1",
                "data_state": "source_backed",
            }
            for n in range(3)
        ],
    )
    monkeypatch.setattr(cr, "_svc", lambda: db.client)
    return db


SEARCHES = [{"skills": ["statistics"]}, {"skills": [], "category": "Science"}]


def _search(**asked):
    return asyncio.run(cr.discover_by_skills_post(asked)).data


def _is_unavailable(answer):
    return answer == cr._coming_soon("Skill discovery is temporarily unavailable.")


@pytest.mark.parametrize("cap", [1, 500, 1000])
def test_a_server_that_sends_smaller_pages_still_gives_every_row(monkeypatch, cap):
    count = 2001 if cap > 1 else 5
    monkeypatch.setattr(review_database, "MOST_ROWS", cap)
    db = Database(domain_tools=[{"id": f"{n:05}"} for n in range(count)])
    rows = cr._paged_rows(lambda start, end: db.client.table("domain_tools").select("id"))
    assert [row["id"] for row in rows] == [f"{n:05}" for n in range(count)]
    assert len(db.asked) == -(-count // cap) + 1  # one request more than there are pages


@pytest.mark.parametrize("asked", SEARCHES)
def test_a_skill_search_is_the_same_whatever_the_page_size(database, monkeypatch, asked):
    whole = _search(**asked)
    assert whole["status"] == "real"
    data = whole["data"]
    assert (len(data["domains"]), len(data["roles"]), len(data["tools"]), len(data["resources"])) == (3, 3, 5, 3)
    monkeypatch.setattr(review_database, "MOST_ROWS", 2)  # every table now takes several pages
    assert _search(**asked) == whole


@pytest.mark.parametrize("asked", SEARCHES)
def test_a_skill_search_with_any_failed_read_is_unavailable(database, monkeypatch, asked):
    log = MagicMock()
    monkeypatch.setattr(cr, "log", log)
    monkeypatch.setattr(review_database, "MOST_ROWS", 2)
    assert _search(**asked)["status"] == "real"
    requests = list(database.asked)
    assert {name: requests.count(name) > 1 for name in database.tables} == dict.fromkeys(database.tables, True)
    failures = [*FAILED, httpx.ReadTimeout("statistics")]
    for place, table in enumerate(requests):
        database.asked.clear()
        database.refused = {place: failures[place % len(failures)]}
        assert _is_unavailable(_search(**asked)), (place, table)
    assert log.error.call_count == len(requests)
    assert "statistics" not in str(log.mock_calls)


@pytest.mark.parametrize("refusal", NOT_CREATED)
@pytest.mark.parametrize("table", ["career_context_items", "career_learning_resources"])
def test_a_skill_search_goes_on_without_a_layer_that_is_not_created_yet(database, refusal, table):
    database.refused = {table: refusal}
    answer = _search(skills=["statistics"], match="either")
    assert answer["status"] == "real"
    assert len(answer["data"]["tools"]) == 5
    assert bool(answer["data"]["resources"]) == (table != "career_learning_resources")
    assert bool(answer["data"]["competencies"]) == (table != "career_context_items")


def test_a_skill_search_without_its_main_tables_is_unavailable(database):
    for table in ("domains", "domain_roles", "domain_subgroups", "domain_tools", "domain_certifications"):
        database.refused = {table: NOT_CREATED[0]}
        assert _is_unavailable(_search(skills=["statistics"])), table


CURRICULUM = [
    "programme_curriculum_outcomes", "programme_abilities", "programme_theme_guidance", "programme_theme_relationships",
]


@pytest.fixture
def programme(monkeypatch):
    db = Database(
        programmes=[{"id": "p", "name": "Statistics", "discipline": "Science"}],
        programme_curriculum_outcomes=[{
            "programme_id": "p", "outcome_id": "o", "course_code": "STA 101", "course_title": "Counting",
            "course_level": 100, "outcome_index": 0, "source_text": "count", "student_text": "You will count",
            "source_locator": {}, "student_display": True, "data_state": "source_backed",
        }],
        programme_domain=[{"programme_id": "p", "domain_id": "d", "match_type": "direct"}],
        programme_domain_evidence=[{
            "programme_id": "p", "domain_id": "d", "match_type": "direct", "course_anchor_quality": "strong",
            "course_anchor_count": 1, "course_anchors": [{"title": "Counting", "code": "STA 101"}],
            "transferable_evidence": [], "mapping_source": "scorer", "source_review_required": False,
            "review_required": False, "source_provenance": {},
        }],
        domains=[{"id": "d", "domain_key": "D001", "name": "Field"}],
    )
    monkeypatch.setattr(cr, "_svc", lambda: db.client)
    return db


def _programme_page():
    return asyncio.run(cr.get_programme("p")).data


def _field_page():
    return asyncio.run(cr.get_domain("D001", programme_id="p")).data


@pytest.mark.parametrize("refusal", FAILED)
@pytest.mark.parametrize("table", CURRICULUM)
def test_a_programme_whose_curriculum_could_not_be_read_does_not_say_it_has_no_fields(programme, table, refusal):
    assert [field["domainId"] for field in _programme_page()["data"]["domains"]] == ["D001"]
    programme.refused = {table: refusal}
    assert _programme_page() == cr._coming_soon("Programme detail is temporarily unavailable.")


@pytest.mark.parametrize("refusal", [*FAILED, httpx.ReadTimeout("no answer")])
@pytest.mark.parametrize("table", [*CURRICULUM, "programme_domain_evidence"])
def test_a_field_whose_link_to_the_programme_could_not_be_read_can_be_tried_again(programme, table, refusal):
    assert _field_page()["data"]["programmeConnection"]["relationship"] == "direct"
    programme.refused = {table: refusal}
    # The app shows "Try again" on this page for the status "error" only.
    assert _field_page() == {
        "status": "error", "data": None, "meta": {"notice": "We couldn't load this domain right now. Try again."},
    }


@pytest.mark.parametrize("refusal", NOT_CREATED)
@pytest.mark.parametrize("table", [*CURRICULUM, "programme_domain_evidence"])
def test_the_pages_go_on_without_a_curriculum_layer_that_is_not_created_yet(programme, table, refusal):
    programme.refused = {table: refusal}
    needed = table in {"programme_curriculum_outcomes", "programme_domain_evidence"}
    field = _field_page()
    assert field["status"] == "real"
    assert (field["data"]["programmeConnection"] is None) == needed
    if table != "programme_domain_evidence":
        page = _programme_page()
        assert page["status"] == "real"
        assert (page["data"]["domains"] == []) == needed
