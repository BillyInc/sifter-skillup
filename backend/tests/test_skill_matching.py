"""The whole-word rule of the Skills Matcher, and the order of its answers."""

import pytest

from skill_matching import INSIDE, LISTED, PART, SkillMatcher, match_strength, search_texts
from tests.test_skill_discovery_matcher import DOMAIN_ID, _discover, _FakeQuery, _role, _service_mock


@pytest.mark.parametrize("term, listed", [
    ("Excel", "pursue excellence in the creation of food products"),
    ("excellence", "Microsoft Excel"),
    ("R", "create solutions to problems"),
    ("R", "R&D"),
    ("R&D", "R"),
    ("C", "class C licence"),
    ("C", "C-level reporting"),
    ("C", "C++"),
    ("C++", "C#"),
    ("Java", "JavaScript"),
    ("CAD", "draft scientific or academic papers"),
    ("React", "react to events in time-critical environments"),
    ("React", "React to events"),
    ("Access", "monitor guest access"),
    ("Access control", "Microsoft Access"),
    ("Word", "Qualitative methods (working with words, observations and meaning)"),
    ("Go", "go to market planning"),
    ("sing", "advertising techniques"),
    ("Nursing", "sing"),
    ("Communication", "telecommunication industry"),
    ("Accounting", "accept own accountability"),
    ("Accounting", "manage accounts"),
    ("Marketing", "financial markets"),
    ("Networking", "network standards"),
    ("Typing", "types of fabric"),
    ("Typing", "types and models"),
    ("Data analysis", "analyse market trends"),
    ("Driving", "maritime electric drives"),
    ("Drawing", "draw up risk assessment"),
    ("Planning", "plane wood"),
    ("Data analysis", "analysis of ship data"),
    ("Time management", "simplify communication in maritime management"),
    ("Computer skills", "computer equipment"),
    ("and", "health and safety"),
    ("+", "C++"),
    ("", "Python"),
    ("Python", ""),
])
def test_part_of_a_word_or_another_meaning_never_meets(term, listed):
    assert match_strength(term, listed) == 0.0


@pytest.mark.parametrize("term, listed", [
    ("python", "Python"),
    ("Python", "Python (computer programming)"),
    ("Python programming", "Python"),
    ("SAS", "SAS language"),
    ("Data analysis", "data-analysis"),
    ("Data analysis", "perform data analysis"),
    ("Data analysis", "data analysis; time-series analytics; Python/R; IoT data pipelines"),
    ("R", "data analysis; time-series analytics; Python/R; IoT data pipelines"),
    ("C#", "c# / c++ programming"),
    ("C++", "c# / c++ programming"),
    (".net", ".NET"),
    ("Node js", "Node.js"),
    ("NodeJS", "Node.js"),
    ("ReactJS", "React"),
    ("Excel", "Microsoft Excel"),
    ("MS Excel", "Excel"),
    ("Advanced Excel", "Microsoft Excel"),
    ("Photoshop", "Adobe Photoshop"),
    ("SQL", "Structured query language SQL"),
    ("CAD", "use CAD software"),
    ("maths", "mathematics"),
    ("Cybersecurity", "cyber security"),
    ("Power Point", "Microsoft PowerPoint"),
    ("ecommerce", "e-commerce"),
    ("Technical drawing", "technical drawings"),
    ("Organizational analyses", "organisational analysis"),
    ("resume writing", "résumé writing"),
    ("Eja", "Ẹja"),
    ("Communication skills", "communication"),
    ("Health & Safety", "health and safety"),
    ("R & D", "R&D"),
    ("Customer’s needs", "customer's needs"),
])
def test_the_skill_itself_is_listed(term, listed):
    assert match_strength(term, listed) == LISTED


@pytest.mark.parametrize("term, listed", [
    ("drawing", "technical drawings"),
    ("Drawing", "draw stage layouts"),
    ("Teaching", "teach writing"),
    ("Auditing", "conduct financial audits"),
    ("Negotiation", "negotiate sales contracts"),
    ("Typing", "type error-free documents"),
    ("Data analysis", "analyse scientific data"),
    ("Project management", "Agile project management"),
    ("Python", "Python with pandas"),
    ("R", "R for statistical computing"),
    ("C", "embedded C/C++"),
    (".NET", "ASP.NET"),
    ("Excel", "Excel for organizing and summarising structured data"),
    ("React", "React development"),
    ("Procurement", "e-procurement"),
    ("Cybersecurity", "cyber security training"),
    ("Power Point", "make PowerPoint slides"),
])
def test_the_words_stand_inside_a_wider_listed_skill(term, listed):
    assert match_strength(term, listed) == INSIDE


def test_a_listed_part_of_a_longer_typed_skill_is_the_weakest_link():
    assert match_strength("Business communication", "communication") == PART
    assert match_strength("React Native", "React") == 0.0
    assert match_strength("Vitamin C", "C") == 0.0


@pytest.mark.parametrize("term, listed", [
    ("Excel", "Microsoft Excel"), ("SQL", "Structured query language"), ("SQL", "MySQL and SQL"),
    ("Node js", "Node.js"), ("ecommerce", "E-commerce"), ("Baking", "bake goods"), ("Planning", "plan events"),
    ("organizing", "organise events"), ("Data analysis", "analyse scientific data"), ("studies", "Study design"),
    ("Cybersecurity", "Cyber Security"), ("human resources", "HR"),
])
def test_the_first_catalogue_search_is_never_narrower_than_the_rule(term, listed):
    assert match_strength(term, listed) > 0
    assert any(text in listed.casefold() for text in search_texts(term))


def test_a_term_without_a_word_reads_nothing_from_the_catalogue():
    assert search_texts("%") == [] and search_texts("the") == []


def test_only_a_skill_listed_by_name_is_already_had():
    matcher = SkillMatcher(["drawing", "Python"])
    assert matcher.already_has("Python (computer programming)")
    assert not matcher.already_has("technical drawings")
    assert not matcher.already_has("Python/R")
    assert SkillMatcher(["Python", "R"]).already_has("Python/R")
    assert not SkillMatcher([]).already_has("Python")


def _with(role, essential, name=None):
    return {**role, "essential_skills": essential, "role_name": name or role["role_name"]}


def _two_fields():
    """The weak field is stored first, as the strong one may well be in the real table."""
    roles = [
        _with(_role("a", "Aardvark Keeper"), ["pursue excellence"]),
        _with(_role("b", "Zoo Planner"), ["Python with pandas"]),
        _with(_role("c", "Yard Analyst"), ["Python"]),
        _with(_role("d", "Beach Analyst"), ["Python"]),
        {**_with(_role("e", "Quality Archivist"), ["Python"]), "domain_id": "domain-2", "subgroup_id": None},
    ]
    service = _service_mock(roles=roles, context_rows=[])
    first, base = service.table("domains")._rows[0], service.table
    fields = [
        {**first, "foundation_skills": ["logic"]},
        {**first, "id": "domain-2", "domain_key": "D002", "name": "Records", "foundation_skills": ["Python"]},
    ]
    groups = [{**base("domain_subgroups")._rows[0], "cluster_skills": ["logic"]}]
    replaced = {"domains": fields, "domain_subgroups": groups}
    service.table = lambda name: _FakeQuery(replaced[name]) if name in replaced else base(name)
    return service


def test_the_closest_routes_lead_and_ties_keep_a_plain_order():
    data = _discover(service=_two_fields(), skills="Python").data["data"]
    assert [(path["roleName"], path["matchLabel"]) for path in data["paths"]] == [
        ("Quality Archivist", "Direct match"),       # the field lists the skill too
        ("Beach Analyst", "Direct match"),
        ("Yard Analyst", "Direct match"),
        ("Zoo Planner", "Partial match"),
        ("Aardvark Keeper", "Related addition"),
    ]
    assert [row["name"] for row in data["roles"]] == [
        "Beach Analyst", "Quality Archivist", "Yard Analyst", "Zoo Planner",
    ]
    assert [(row["name"], row["matchLabel"]) for row in data["domains"]] == [
        ("Records", "Direct match"), ("Autonomous Systems", "Partial match"),
    ]
    assert data["suggestedNext"][0]["name"] == "logic"


def test_a_weaker_link_says_so_and_stays_a_gap():
    service = _service_mock(roles=[_with(_role("a", "Drafter"), ["technical drawings"])], context_rows=[])
    path = _discover(service=service, skills="Drawing").data["data"]["paths"][0]
    assert (path["matchLabel"], path["matchedSkills"], path["matchScore"]) == ("Partial match", ["Drawing"], INSIDE)
    assert path["gaps"] == ["technical drawings"]
    assert "not the exact ones" in path["explanation"]


def test_every_typed_skill_counts_towards_the_strength():
    roles = [
        _with(_role("a", "One Of Two"), ["Python", "design drawings"]),
        _with(_role("b", "Two Of Two"), ["Python", "drawing"]),
    ]
    data = _discover(service=_service_mock(roles=roles, context_rows=[]), skills="Python,Drawing").data["data"]
    assert [(row["name"], row["matchScore"], row["matchLabel"]) for row in data["roles"]] == [
        ("Two Of Two", 1.0, "Direct match"), ("One Of Two", 0.8, "Strong match"),
    ]
    assert data["roles"][1]["matchExplanation"].startswith("Lists 1 of 2 selected skills")
    assert [path["explanation"].split(";")[0] for path in data["paths"]] == [
        "Your selected skills are used in this route",
        "This route lists some of your selected skills, and others related to them",
    ]


def test_a_word_that_only_starts_the_same_finds_no_field():
    service = _service_mock(roles=[_with(_role("a", "Food Maker"), ["pursue excellence"])], context_rows=[])
    data = _discover(service=service, skills="Excel").data["data"]
    assert data["domains"] == data["paths"] == data["roles"] == []


def test_tools_are_found_by_any_known_name_and_the_named_tool_leads():
    def tool(name):
        return {
            "domain_id": DOMAIN_ID, "scope": "domain", "tool_name": name, "tool_group": "common",
            "guidance_owner": "domain", "source_provenance": {}, "data_state": "source_backed",
        }

    service = _service_mock(roles=[], context_rows=[])
    base = service.table
    tools = [tool("Excel for charts"), tool("Microsoft Excel"), tool("Excellence tracker")]
    service.table = lambda name: _FakeQuery(tools) if name == "domain_tools" else base(name)
    for typed in ("Excel", "MS Excel"):
        found = _discover(service=service, skills=typed).data["data"]["tools"]
        assert [(row["name"], row["matchLabel"]) for row in found] == [
            ("Microsoft Excel", "Direct match"), ("Excel for charts", "Partial match"),
        ]
