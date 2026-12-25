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
    layers = {"career_context_items": "learning items", "career_learning_resources": "learning resources"}
    for place, table in enumerate(requests):
        database.asked.clear()
        log.reset_mock()
        database.refused = {place: failures[place % len(failures)]}
        assert _is_unavailable(_search(**asked)), (place, table)
        assert log.error.call_count == 1
        named = [call.kwargs["layer"] for call in log.warning.call_args_list]
        assert named == ([layers[table]] if table in layers else []), (place, table)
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


@pytest.mark.parametrize("refusal", FAILED)
def test_the_clusters_do_not_need_the_learning_items(database, refusal):
    whole = _search(skills=[])
    assert (whole["status"], whole["data"]["categories"], whole["data"]["domains"]) == ("real", ["Science"], [])
    database.refused = {"career_context_items": refusal}
    assert _search(skills=[]) == whole
    # The fields of a chosen cluster are shown with their learning items.
    assert _is_unavailable(_search(skills=[], category="Science"))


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
        domain_roles=[{
            "id": "r", "domain_id": "d", "role_key": "D001|r", "role_name": "Role", "data_state": "source_backed",
        }],
    )
    monkeypatch.setattr(cr, "_svc", lambda: db.client)
    return db


def _programme_page():
    return asyncio.run(cr.get_programme("p")).data


def _field_page():
    return asyncio.run(cr.get_domain("D001", programme_id="p")).data


def _role_page():
    return asyncio.run(cr.get_role("D001|r", programme_id="p", area_id=None)).data


@pytest.fixture
def log(monkeypatch):
    log = MagicMock()
    monkeypatch.setattr(cr, "log", log)
    return log


UNREAD = [*FAILED, httpx.ReadTimeout("statistics")]
LAYERS = {
    "programme_curriculum_outcomes": "programme curriculum",
    "programme_abilities": "programme abilities",
    "programme_theme_guidance": "programme theme guidance",
    "programme_theme_relationships": "programme theme relationships",
    "programme_domain_evidence": "programme-domain evidence",
}
FIELD_FAILED = {
    "status": "error", "data": None, "meta": {"notice": "We couldn't load this domain right now. Try again."},
}


def _assert_logged(log, table):
    assert [call.kwargs["layer"] for call in log.warning.call_args_list] == [LAYERS[table]]
    assert log.error.call_count == 1
    assert "statistics" not in str(log.mock_calls)


@pytest.mark.parametrize("refusal", UNREAD)
@pytest.mark.parametrize("table", LAYERS)
def test_a_programme_whose_curriculum_could_not_be_read_does_not_say_it_has_no_fields(programme, log, table, refusal):
    assert [field["domainId"] for field in _programme_page()["data"]["domains"]] == ["D001"]
    programme.refused = {table: refusal}
    assert _programme_page() == cr._coming_soon("Programme detail is temporarily unavailable.")
    _assert_logged(log, table)


@pytest.mark.parametrize("refusal", UNREAD)
@pytest.mark.parametrize("table", ["programme_curriculum_outcomes", "programme_domain_evidence"])
def test_a_field_whose_link_to_the_programme_could_not_be_read_can_be_tried_again(programme, log, table, refusal):
    assert _field_page()["data"]["programmeConnection"]["relationship"] == "direct"
    programme.refused = {table: refusal}
    # The app shows "Try again" on this page for the status "error" only.
    assert _field_page() == FIELD_FAILED
    _assert_logged(log, table)


@pytest.mark.parametrize("refusal", UNREAD)
@pytest.mark.parametrize("table", CURRICULUM[1:])
def test_a_field_does_not_need_what_only_the_programme_page_shows(programme, table, refusal):
    field, role = _field_page(), _role_page()
    assert field["data"]["programmeConnection"]["relationship"] == "direct"
    assert role["data"]["programmeConnection"] == field["data"]["programmeConnection"]
    programme.refused = {table: refusal}
    assert _field_page() == field
    assert _role_page() == role


@pytest.mark.parametrize("refusal", UNREAD)
def test_without_outcomes_the_abilities_decide_whether_a_field_shows_the_link(programme, refusal):
    programme.tables["programme_curriculum_outcomes"] = []
    assert _field_page()["data"]["programmeConnection"] is None
    programme.tables["programme_abilities"] = [{
        "programme_id": "p", "ability_id": "a", "display_title": "Count", "source_text": "count",
        "student_text": "Count", "source_locator": {}, "student_display": True, "data_state": "source_backed",
    }]
    assert _field_page()["data"]["programmeConnection"]["relationship"] == "direct"
    programme.refused = {"programme_abilities": refusal}
    assert _field_page() == FIELD_FAILED


@pytest.mark.parametrize("exc", [ValueError("statistics"), KeyError("statistics"), RuntimeError("statistics")])
def test_only_a_failed_read_offers_to_try_a_field_again(programme, log, monkeypatch, exc):
    """Trying again does not help when the records themselves are wrong."""
    monkeypatch.setattr(cr, "_programme_curriculum_contract", MagicMock(side_effect=exc))
    assert _field_page() == {**FIELD_FAILED, "status": "coming_soon"}
    assert "statistics" not in str(log.mock_calls)


@pytest.mark.parametrize("refusal", UNREAD)
@pytest.mark.parametrize("page, table", [("programme", "programmes"), ("field", "domains")])
def test_the_log_does_not_repeat_what_the_database_said(programme, log, page, table, refusal):
    programme.refused = {table: refusal}
    assert (_programme_page if page == "programme" else _field_page)()["status"] != "real"
    failed = refusal[0] if isinstance(refusal, tuple) else ""
    assert [call.kwargs.get("error_code") for call in log.error.call_args_list] == [failed]
    assert "statistics" not in str(log.mock_calls)


@pytest.mark.parametrize("refusal", NOT_CREATED)
@pytest.mark.parametrize("table", LAYERS)
def test_the_pages_go_on_without_a_curriculum_layer_that_is_not_created_yet(programme, log, table, refusal):
    programme.refused = {table: refusal}
    needed = table in {"programme_curriculum_outcomes", "programme_domain_evidence"}
    field, page = _field_page(), _programme_page()
    assert (field["status"], page["status"]) == ("real", "real")
    assert (field["data"]["programmeConnection"] is None) == needed
    assert (page["data"]["domains"] == []) == needed
    log.warning.assert_not_called()
    log.error.assert_not_called()
