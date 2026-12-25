"""The optional groups of the career search return rows, under their own rules.

The client here behaves like the hosted one: a query has no rows until it is
executed, one request returns at most what was asked for, and a missing column
or table is an error.
"""

import asyncio
import re

import pytest

from routes import career_routes as career
from routes import student_pipeline_routes

DOMAIN, SOCIAL, HIDDEN = "dom-1", "dom-78", "dom-x"
CLAIM = {"source_references": ["a source"], "source_locators": ["a place"]}


def card(name, **changes):
    return {
        "id": f"card-{name}", "context_level": "domain", "context_key": "D001", "domain_key": "D001",
        "item_type": "skill", "name": name, "theme_label": "Foundations", "guidance_owner": "domain",
        "data_state": "source_backed", "claim_review_state": "approved", "link_state": "linked",
        "link_url": "https://example.test/a", "link_accessed_at": "2026-10-01",
        "link_source_reference": {"id": "x"}, "link_evidence": {"id": "x"},
        "claim_evidence": {"claims": {
            key: CLAIM for key in ("item_identity", "checkpoint_fit", "plain_meaning", "contextual_use")
        }},
        "priority": None, "expected_output": None, **changes,
    }


def tool(name, **changes):
    return {
        "id": f"tool-{name}", "domain_id": DOMAIN, "subgroup_id": None, "scope": "domain", "tool_name": name,
        "tool_group": "common", "element_name": "Analytical software", "guidance_owner": "domain",
        "source_provenance": {}, "data_state": "source_backed", **changes,
    }


def certificate(name, **changes):
    return {
        "id": f"cert-{name}", "domain_id": DOMAIN, "name": name, "level": "entry", "region": "global",
        "guidance_owner": "domain", "review_status": "reviewed", "retain_in_catalogue": True,
        "current_recommendation": True, "data_state": "source_backed", **changes,
    }


def jamb(row_id, name, faculty=None, award=None):
    return {"id": row_id, "jamb_name": name, "jamb_faculty": faculty, "degree_type": award}


def tables():
    return {
        "domains": [
            {"id": DOMAIN, "domain_key": "D001", "name": "Data work", "cluster": "ICT", "excluded": False},
            {"id": SOCIAL, "domain_key": "D078", "name": "Social field", "cluster": "Social", "excluded": False},
            {"id": HIDDEN, "domain_key": "D900", "name": "Left out", "cluster": "Other", "excluded": True},
        ],
        "domain_roles": [], "career_role_families": [], "career_role_family_aliases": [], "programmes": [],
        "jamb_programmes": [jamb("j-arts", "Creative Arts"), jamb("j-wild", "Forestry and Wildlife")],
        "programme_mapping": [],
        "domain_subgroups": [
            {"id": "sg-1", "domain_id": DOMAIN, "label": "Survey analysis", "data_state": "source_backed"},
            {"id": "sg-2", "domain_id": DOMAIN, "label": "Survey audit", "data_state": "audit_only"},
            {"id": "sg-3", "domain_id": SOCIAL, "label": "Survey social research", "data_state": "source_backed"},
            {"id": "sg-4", "domain_id": HIDDEN, "label": "Survey left out", "data_state": "source_backed"},
        ],
        "domain_tools": [
            tool("Survey kit"),
            tool("Survey kit", id="tool-again"),
            tool("Survey area kit", scope="subgroup", guidance_owner="subgroup", subgroup_id="sg-1"),
            tool("Survey hidden area kit", scope="subgroup", guidance_owner="subgroup", subgroup_id="sg-2"),
            tool("Survey role kit", scope="role", guidance_owner="role"),
            tool("Survey count", guidance_owner="role_aggregated"),
            tool("Survey draft", data_state="review_only"),
            tool("Survey staff kit", source_provenance={"student_visibility": "review_only"}),
            tool("Survey social kit", domain_id=SOCIAL),
        ],
        "domain_certifications": [
            certificate("Survey certificate"),
            certificate("Survey unread", review_status="unverified"),
            certificate("Survey ended", current_recommendation=False),
            certificate("Survey unowned", guidance_owner=None, data_state=None),
        ],
        "career_context_items": [
            card("Survey design"),
            card("Survey design", id="card-again"),
            card("Survey pending", claim_review_state="pending"),
            card("Survey unlinked", link_state="no_link"),
            card("Survey app", item_type="tool"),
            card("Survey theory", item_type="knowledge"),
        ],
        "schools": [
            {"id": "u-1", "name": "LAGOS", "institution_type": "university"},
            {"id": "u-2", "name": "LASU", "institution_type": "university"},
            {"id": "u-3", "name": "ARTS", "institution_type": "university"},
            {"id": "u-4", "name": "AND HORTICULTURE", "institution_type": "university"},
            {"id": "s-1", "name": "Lagos Secondary School", "institution_type": "secondary_school"},
        ],
        "opportunities": [
            {"id": "o-1", "title": "Survey internship", "opp_type": "internship", "scope": "local", "region": "Oyo", "active": True},
            {"id": "o-2", "title": "Survey closed", "opp_type": "internship", "scope": "local", "region": "Oyo", "active": False},
        ],
    }


class Query:
    def __init__(self, client, name):
        self.client, self.name, self.tests, self.count, self.key = client, name, [], None, None

    def select(self, columns):
        self.columns = columns
        return self

    def eq(self, column, value):
        self.tests.append(lambda row: row.get(column) == value)
        return self

    def in_(self, column, values):
        self.tests.append(lambda row: row.get(column) in list(values))
        return self

    def ilike(self, column, pattern):
        rule = re.compile(".*".join(re.escape(part) for part in re.split(r"[%*]", pattern)), re.I)
        self.tests.append(lambda row: bool(rule.fullmatch(str(row.get(column) or ""))))
        return self

    def order(self, column):
        self.key = column
        return self

    def limit(self, count):
        self.count = count
        return self

    def execute(self):
        self.client.log.append((self.name, self.count))
        if self.name in self.client.broken:
            raise RuntimeError("could not run ilike.%survey%")
        rows = [row for row in self.client.tables[self.name] if all(test(row) for test in self.tests)]
        if self.key:
            rows.sort(key=lambda row: str(row.get(self.key)))
        if self.columns != "*":
            names = [name.strip() for name in self.columns.split(",")]
            for row in self.client.tables[self.name][:1]:
                assert set(names) <= set(row), (self.name, set(names) - set(row))
            rows = [{name: row.get(name) for name in names} for row in rows]
        return type("Result", (), {"data": [dict(row) for row in rows[: self.count]]})()


class Client:
    def __init__(self):
        self.tables, self.broken, self.log = tables(), set(), []

    def table(self, name):
        return Query(self, name)


@pytest.fixture
def client(monkeypatch):
    fake = Client()
    monkeypatch.setattr(career, "_svc", lambda: fake)
    monkeypatch.setattr(career, "_known_jamb_programme_labels", lambda _svc: ["creative arts", "forestry and wildlife"])
    return fake


@pytest.fixture
def warnings(monkeypatch):
    seen = []
    monkeypatch.setattr(career.log, "warning", lambda message, **fields: seen.append((message, fields)))
    return seen


def search(q, user_type=None):
    envelope = asyncio.run(career.search_career(q=q, intent=None, user_type=user_type, school_id=None)).data
    assert envelope["status"] == "real"
    return envelope["data"]


def names(rows, key="name"):
    return [row[key] for row in rows]


def test_a_query_has_no_rows_before_it_is_executed(client):
    assert not hasattr(client.table("schools").select("id"), "data")


def test_every_group_returns_what_its_own_page_shows(client):
    found = search("survey")
    assert found["subgroups"] == [{"id": "sg-1", "name": "Survey analysis", "domainId": "D001", "domainName": "Data work"}]
    assert names(found["tools"]) == ["Survey app", "Survey area kit", "Survey kit"]
    assert found["tools"][2] == {
        "id": "tool-Survey kit", "name": "Survey kit", "domainId": "D001", "domainName": "Data work", "group": "common",
    }
    assert found["certifications"] == [{
        "id": "cert-Survey certificate", "name": "Survey certificate", "domainId": "D001",
        "domainName": "Data work", "level": "entry", "region": "global",
    }]
    assert found["skills"] == [{
        "id": "card-Survey design", "name": "Survey design", "domainId": "D001",
        "domainName": "Data work", "context": "Foundations",
    }]
    assert found["opportunities"] == [{
        "id": "o-1", "title": "Survey internship", "type": "internship", "scope": "local", "region": "Oyo",
    }]


def test_the_reviewed_social_areas_replace_the_older_stored_ones(client):
    found = search("social")["subgroups"]
    assert "Social Research and Evaluation" in names(found)
    assert {row["domainId"] for row in found} == {"D078"}
    assert all(row["id"].startswith("D078:") for row in found)


@pytest.mark.parametrize("q", ["lagos", "University of Lagos", "UNILAG", "Accounting at Unilag"])
def test_a_university_is_found_and_shown_by_its_full_name(client, q):
    found = search(q)["universities"]
    assert {"id": "u-1", "name": "University of Lagos", "institutionType": "university"} in found
    assert "Lagos Secondary School" not in names(found)


def test_a_typing_mistake_is_not_answered_with_a_university(client):
    # The words can be about anything here, so only the school search guesses.
    assert search("lagoos")["universities"] == []


def test_a_row_that_is_not_a_school_is_left_out(client):
    # Part of a programme title on record.
    assert search("arts")["universities"] == []
    client.tables["schools"].append({"id": "u-new", "name": "CREATIVE", "institution_type": "university"})
    assert search("creative")["universities"] == []
    # On the approved list of names that are not schools.
    assert search("horticulture")["universities"] == []


@pytest.mark.parametrize("user_type", ["js1", "js2", "js3"])
def test_universities_are_not_searched_for_a_js_learner(client, user_type):
    assert search("lagos", user_type)["universities"] == []
    assert "schools" not in {name for name, _ in client.log}
    assert names(search("survey", user_type)["skills"]) == ["Survey design"]


GROUPS = {
    "domain_subgroups": "subgroups", "domain_certifications": "certifications",
    "career_context_items": "skills", "opportunities": "opportunities",
}


@pytest.mark.parametrize("table", GROUPS)
def test_one_unreadable_group_leaves_the_others(client, warnings, table):
    client.broken.add(table)
    found = search("survey")
    for name, group in GROUPS.items():
        assert bool(found[group]) == (name != table), group
    [(message, fields)] = [row for row in warnings if row[1]["group"] != "tool areas"]
    assert message == "optional career search group unavailable"
    assert fields["error_type"] == "RuntimeError"


def test_a_logged_failure_never_repeats_what_was_typed(client, warnings):
    client.broken |= {"domain_tools", "schools", *GROUPS}
    search("survey")
    assert {fields["group"] for _, fields in warnings} >= {"subgroups", "tools", "certifications", "learning cards", "universities", "opportunities"}
    assert "survey" not in str(warnings).lower()


def test_nothing_is_shown_without_the_domain_its_rules_depend_on(client):
    client.tables["domains"] = []
    found = search("survey")
    assert [found[group] for group in ("subgroups", "tools", "certifications", "skills")] == [[], [], [], []]


def test_each_group_is_bounded_and_hidden_rows_do_not_use_up_the_places(client):
    client.tables["domain_subgroups"] = [
        *({"id": f"h{n}", "domain_id": DOMAIN, "label": f"Survey {n:03}", "data_state": "excluded"} for n in range(60)),
        *({"id": f"v{n}", "domain_id": DOMAIN, "label": f"Survey {n:03} open", "data_state": "source_backed"} for n in range(60, 100)),
    ]
    client.tables["career_context_items"] = [card(f"Survey {n:03}") for n in range(40)]
    result = search("survey")
    assert len(result["skills"]) == len(result["subgroups"]) == career._PUBLIC_SEARCH_LIMIT
    assert result["subgroups"][0]["name"] == "Survey 060 open"
    assert all(count for name, count in client.log if name not in {"domains", "career_role_family_domains", "domain_subgroups"})


@pytest.mark.parametrize("q", ["**", "%_", "*a*", "\\\\", " a% "])
def test_wildcards_alone_are_not_a_query(client, q):
    assert search(q)["domains"] == []
    assert client.log == []


@pytest.mark.parametrize("q", ["a,b)(\"'", "c++ & r", "o'level; --", "\u0644\u063a\u0629", "x" * 3000])
def test_other_characters_are_only_text(client, warnings, q):
    found = search(q)
    assert found["skills"] == [] and found["universities"] == []
    assert warnings == []


@pytest.mark.parametrize("school_id", ["main", "second"])
def test_an_undergraduate_finds_the_courses_of_both_rows_of_their_university(client, monkeypatch, school_id):
    monkeypatch.setattr(student_pipeline_routes, "get_json", lambda _key: None)
    monkeypatch.setattr(student_pipeline_routes, "set_json", lambda *_args: None)
    client.tables["schools"] = [
        {"id": "main", "name": "ESUTECH", "institution_type": "university"},
        {"id": "second", "name": "ESUT", "institution_type": "university"},
        {"id": "other", "name": "LAGOS", "institution_type": "university"},
    ]
    client.tables["school_programmes"] = [
        {"school_id": school, "jamb_programme_id": f"j-{number}"}
        for number, school in ((1, "main"), (2, "second"), (3, "other"))
    ]
    client.tables["programme_mapping"] = [
        {"jamb_programme_id": f"j-{number}", "programme_id": f"p-{number}"} for number in (1, 2, 3)
    ]
    client.tables["programmes"] = [
        {"id": f"p-{number}", "name": f"Law {number}", "institution_type": "university", "discipline": None}
        for number in (1, 2, 3)
    ]
    envelope = asyncio.run(career.search_career(q="law", intent=None, user_type="student", school_id=school_id)).data
    assert names(envelope["data"]["programmes"]) == ["Law 1", "Law 2"]
