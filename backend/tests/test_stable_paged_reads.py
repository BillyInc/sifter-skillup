"""A list read page by page has every row once, whatever order the database reads its rows in.

PostgreSQL promises no order unless asked, and each page is its own request. The
stand-in below therefore keeps its rows in a different order for every request.
"""

import asyncio
import random

import pytest

from routes import career_routes as cr
from routes import feed_routes, missing_routes
from tests.review_database import ReviewDatabase
from tests.test_career_route_columns import MIGRATIONS, created

COLUMNS, _ = created(path.read_text(encoding="utf-8-sig") for path in MIGRATIONS)
USER = {"id": "u", "guild_id": "g"}


class RestlessDatabase(ReviewDatabase):
    def __init__(self, **tables):
        super().__init__(**tables)
        self.orders = []  # (table, the columns its rows were ordered by)
        self._shuffle = random.Random(7).shuffle

    def _answer(self, request):
        table = request.url.path.rsplit("/", 1)[-1]
        order = [rule.split(".")[0] for rule in request.url.params.get("order", "").split(",") if rule]
        self.orders.append((table, order))
        if set(order) - COLUMNS[table]:
            self.broken.add((request.method, table))
        self._shuffle(self.tables.setdefault(table, []))
        return super()._answer(request)

    @staticmethod
    def _shape(rows, params):
        # Rows joined from another table are not modelled: such a read gets whole rows.
        whole = {"select": "*"} if "(" in params.get("select", "") else {}
        return ReviewDatabase._shape(rows, {**params, **whole})


def _items(count):
    source = {"source_references": ["a"], "source_locators": ["b"]}
    claims = dict.fromkeys(("item_identity", "checkpoint_fit", "plain_meaning", "contextual_use"), source)
    return [
        {
            "id": f"{n:05}", "context_level": "domain", "context_key": f"D{n % 3}", "domain_key": f"D{n % 3}",
            "item_type": "competency", "item_key": f"k{n}", "name": f"Statistics part {n}", "priority": "optional",
            "data_state": "source_backed", "claim_review_state": "approved", "guidance_owner": "domain", **source,
            "claim_evidence": {"claims": claims}, "link_state": "linked", "link_url": "https://example.com/a",
            "link_accessed_at": "2026-12-01", "link_source_reference": {"a": 1}, "link_evidence": {"a": 1},
        }
        for n in range(count)
    ]


@pytest.mark.parametrize("count", [0, 999, 1000, 2500])
def test_every_row_is_read_once(count):
    db = RestlessDatabase(career_context_items=_items(count))
    rows = cr._paged_rows(lambda start, end: db.client.table("career_context_items").select("id, item_key"))
    assert [row["item_key"] for row in rows] == [f"k{n}" for n in range(count)]


def test_the_same_skill_search_gives_the_same_answer(monkeypatch):
    db = RestlessDatabase(
        domains=[{"id": f"d{n}", "domain_key": f"D{n}", "name": f"Field {n}"} for n in range(3)],
        career_context_items=_items(2500),
    )
    monkeypatch.setattr(cr, "_svc", lambda: db.client)
    answers = [asyncio.run(cr.discover_by_skills_post({"skills": ["statistics"]})).data for _ in range(3)]
    assert answers[0]["status"] == "real"
    assert len({item["name"] for item in answers[0]["data"]["competencies"]}) == 2500
    assert answers[1:] == answers[:1] * 2
    # Every table was read in the order of its own ``id``, which the migrations give it.
    assert len({table for table, _ in db.orders}) >= 6
    assert [table for table, order in db.orders if order != ["id"]] == []
    assert db.broken == set()


@pytest.mark.parametrize("read, table, when", [
    (feed_routes.get_feed, "feed_items", "published_at"),
    (missing_routes.get_posts, "posts", "created_at"),
])
def test_pages_of_things_from_the_same_moment_do_not_overlap(monkeypatch, read, table, when):
    rows = [
        {"id": f"{n:02}", when: "2026-12-01" if n < 30 else "2026-12-02", "track_id": "t", "is_published": True, "guild_id": "g"}
        for n in range(40)
    ]
    db = RestlessDatabase(**{table: rows})
    monkeypatch.setattr(feed_routes.db, "get_service_client", lambda: db.client)
    monkeypatch.setattr(missing_routes.db, "get_client", lambda: db.client)
    asked = {"track_id": "t"} if table == "feed_items" else {}
    pages = [
        asyncio.run(read(**asked, limit=10, offset=start, current_user=USER)).data for start in range(0, 40, 10)
    ]
    # Newest first, as before.
    assert [row["id"] for page in pages for row in page] == [f"{n:02}" for n in [*range(30, 40), *range(30)]]
