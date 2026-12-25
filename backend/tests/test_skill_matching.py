"""The whole-word rule of the Skills Matcher, and the order of its answers."""

import pytest

import routes.career_routes as cr
from skill_matching import (
    _EVERYDAY_NAMES, _EVERYDAY_SAME, _SAYS_WORD_IS_THE_PRODUCT, INSIDE, LISTED, PART, SkillMatcher, match_strength,
    search_texts, share_of,
)
from tests.test_skill_discovery_matcher import (
    DOMAIN_ID, _discover, _FakeQuery, _python_competency, _role, _service_mock,
)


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


@pytest.mark.parametrize("one, other", [
    ("Security", "securities"),
    ("Security", "trade securities"),
    ("Security guard", "securities"),
    ("Security guard", "manage securities"),
    ("Cyber security", "securities"),
    ("Cybersecurity", "securities"),
    ("Securities", "security threats"),
    ("Securities trading", "security"),
    ("News", "develop new products"),
    ("New", "work closely with news teams"),
    ("Goods", "good governance"),
    ("Good", "consumer goods industry"),
    ("Medicine", "biomedicine"),
    ("Glasses", "cut glass"),
    ("Trust", "maintain trusts"),
    ("Shares", "document sharing procedures"),
    ("Canva", "paint on canvas"),
    ("Means", "words, observations and meaning"),
    ("Ethics", "work ethic"),
    ("Economics", "analyse economic trends"),
    ("Electronics", "electronic communication"),
    ("Logistic regression", "logistics"),
    ("Mechanic", "fluid mechanics"),
    ("Mechanic", "material mechanics"),
    ("Mechanic", "gameplay systems and mechanics"),
    ("Mechanic", "mechanical engineering"),
    ("Mechanical", "aircraft mechanics"),
])
def test_two_words_that_only_look_like_one_and_its_plural_never_meet(one, other):
    assert match_strength(one, other) == 0.0


@pytest.mark.parametrize("term, listed, strength", [
    ("Securities", "securities", LISTED),
    ("Securities", "trade securities", INSIDE),
    ("Security", "security threats", INSIDE),
    ("Security guard", "security", PART),
    ("News", "news analytics", INSIDE),
    ("Goods", "consumer goods industry", INSIDE),
    ("Medicine", "general medicine", INSIDE),
    ("Medicine", "medicines", PART),
    ("Medicine", "dispense medicines", PART),
    ("Medicines", "general medicine", PART),
    ("Medicines", "medicines", LISTED),
    ("Patent medicine", "medicines", PART),
    ("Medicine sales", "medicines", PART),
    ("Mechanic", "mechanics", PART),
    ("Mechanic", "mechanics of motor vehicles", INSIDE),
    ("Mechanic", "aircraft mechanics", INSIDE),
    ("Mechanics", "aircraft mechanics", INSIDE),
    ("Aircraft mechanic", "aircraft mechanics", LISTED),
    ("Car mechanic", "mechanics of motor vehicles", LISTED),
    ("Auto mechanics", "mechanics of motor vehicles", LISTED),
    ("Motorcycle mechanic", "mechanics", PART),
    ("Graphics design", "graphic design", LISTED),
    ("Fabric", "embroider fabrics", INSIDE),
    ("Fabrics", "fabric types", INSIDE),
    ("Hydraulics", "operate hydraulic pumps", INSIDE),
    ("Plastics", "types of plastic", INSIDE),
    ("Fibre optic", "fibre optics", LISTED),
    ("Electronic", "electronics", LISTED),
    ("Electronic repair", "electronics", PART),
    ("Logistic", "military logistics", INSIDE),
    ("Logistic management", "logistics", PART),
    ("API", "health data APIs", INSIDE),
    ("Menu", "plan menus", INSIDE),
    ("Bus", "mechanics of trolley buses", INSIDE),
    ("Lens", "prescribe corrective lenses", INSIDE),
    ("Knife", "replace knives", INSIDE),
    ("Tooth", "apply antibacterial substance to teeth", INSIDE),
])
def test_a_word_meets_its_own_plural_whatever_its_ending(term, listed, strength):
    assert match_strength(term, listed) == strength


@pytest.mark.parametrize("listed", [
    "securities", "security", "cyber security", "Cybersecurity", "cybersecurity training", "cyber risks",
    "information security strategy", "cloud security and compliance",
])
def test_cybersecurity_reads_the_same_together_and_apart(listed):
    found = {match_strength(term, listed) for term in ("Cybersecurity", "Cyber security", "cyber-security")}
    assert len(found) == 1
    assert search_texts("Cybersecurity") == search_texts("Cyber security")


@pytest.mark.parametrize("listed, strength", [
    ("use Excel", LISTED),
    ("use Excel for charts", INSIDE),
    ("Excel for charts", INSIDE),
    ("use the room to excel", 0.0),
    ("staff Excel for the team", 0.0),
])
def test_a_product_after_a_doing_verb_is_still_the_product(listed, strength):
    assert match_strength("Excel", listed) == strength


@pytest.mark.parametrize("trade, product", [
    ("Chef", "Chef (tools for software configuration management)"),
    ("Chef", "chef (tools for software configuration management)"),
    ("Chef", "Chef"),
    ("Pastry chef", "Chef"),
    ("Chef", "Puppet and Chef"),
    ("Puppet", "Puppet"),
    ("Postman", "Postman"),
    ("Eclipse", "Eclipse (integrated development environment software)"),
    ("Absorb", "Absorb (learning management systems)"),
    ("Blackberry", "BlackBerry"),
    ("Gramps", "Gramps"),
])
def test_a_trade_or_an_ordinary_word_does_not_meet_the_product_of_that_name(trade, product):
    assert match_strength(trade, product) == 0.0
    assert not SkillMatcher([trade]).already_has(product)


@pytest.mark.parametrize("term, listed, strength", [
    ("Chef software", "Chef (tools for software configuration management)", LISTED),
    ("Chef configuration management", "Chef", LISTED),
    ("Eclipse IDE", "Eclipse (integrated development environment software)", LISTED),
    ("Chef (tools for software configuration management)", "Chef (tools for software configuration management)", LISTED),
    ("Chef", "chef", LISTED),
    ("Chef", "assist the head chef", INSIDE),
    ("Puppet", "develop puppet shows", INSIDE),
    ("Ruby", "Ruby (computer programming)", LISTED),
])
def test_the_product_is_met_when_it_is_clearly_meant(term, listed, strength):
    assert match_strength(term, listed) == strength


EVERYDAY = [
    # Another word for exactly the listed skill
    ("Crypto", "cryptocurrency", LISTED),
    ("Agric", "agriculture", LISTED),
    ("Agric", "agricultural equipment", INSIDE),
    ("Agriculture", "agricultural equipment", INSIDE),
    ("Telecoms", "telecommunications", LISTED),
    ("Telecom", "telecommunication industry", INSIDE),
    ("Telecommunications", "telecom regulations", INSIDE),
    ("Lab", "laboratory techniques", INSIDE),
    ("Agric business management", "agricultural business management", LISTED),
    ("Crypto trading", "cryptocurrency", PART),
    # Can be read in more than one way
    ("Admin", "administration", INSIDE),
    ("Admin", "office administration", INSIDE),
    ("Admin", "manage administrative systems", INSIDE),
    ("Office admin", "office administration", INSIDE),
    ("Administration", "administrative tasks in a medical environment", INSIDE),
    ("Photo", "photography", INSIDE),
    ("Photo", "photograph crime scenes", INSIDE),
    ("Customer relations", "customer relationship management", INSIDE),
    ("Customer relations", "maintain relationship with customers", INSIDE),
    ("Client relations", "client relationship management", INSIDE),
    ("Vet", "veterinary terminology", INSIDE),
    ("Vet", "work with veterinarians", INSIDE),
    ("Clinic", "clinical reports", INSIDE),
    ("Rehab", "rehabilitation", INSIDE),
    ("Advert", "advertising techniques", INSIDE),
    ("Decor", "home decoration techniques", INSIDE),
    ("Auto", "mechanics of motor vehicles", INSIDE),
    ("Auto", "automotive engineering", INSIDE),
    ("Bio", "biology", INSIDE),
    ("Chem", "chemistry", INSIDE),
    ("Physio", "manage physiotherapy staff", INSIDE),
    ("Psych", "psychological theories", INSIDE),
    ("Quantity survey", "quantity surveying", INSIDE),
    ("Music", "musical instruments", INSIDE),
    ("Maths", "mathematical modelling", INSIDE),
    ("Environment", "environmental policy", INSIDE),
    ("Diet", "dietetics", INSIDE),
    ("Invest", "investment analysis", INSIDE),
    ("Procure", "procurement legislation", INSIDE),
    ("Rail", "railway law", INSIDE),
    ("Art", "artistic direction", INSIDE),
    ("Biochem", "clinical biochemistry", INSIDE),
    ("Cloth", "clothing sizes", INSIDE),
    ("Dye", "dyeing technology", INSIDE),
    ("Electric", "electrical engineering", INSIDE),
    ("Robot", "robotics", INSIDE),
    # The person for the skill
    ("Baker", "bakery ingredients", INSIDE),
    ("Baker", "bake goods", INSIDE),
    ("Chemist", "chemistry", INSIDE),
    ("Textile chemist", "textile chemistry", INSIDE),
    ("Textile chemist", "chemistry", PART),
    ("Leader", "leadership principles", INSIDE),
    ("Potter", "types of pottery material", INSIDE),
    ("Nutritionist", "nutrition", INSIDE),
    ("Researcher", "research", INSIDE),
    ("Hairdresser", "hair", INSIDE),
    ("Hair dresser", "style hair", INSIDE),
    ("Hairdressing", "wash hair", INSIDE),
    ("Singer", "sing", INSIDE),
    ("Engineer", "engineering principles", INSIDE),
    ("Civil engineer", "civil engineering", INSIDE),
    ("Architect", "architectural design", INSIDE),
    ("Artist", "artistic direction", INSIDE),
    ("Confectioner", "nutrients of confectionery", INSIDE),
    ("Dentist", "dental anatomy", INSIDE),
    ("Diplomat", "diplomatic principles", INSIDE),
    ("Editor", "editorial standards", INSIDE),
    ("Entrepreneur", "entrepreneurship", INSIDE),
    ("Jeweller", "repair jewellery", INSIDE),
    ("Mason", "inspect masonry work", INSIDE),
    ("Graphic designer", "graphic design", INSIDE),
    ("Graphics designer", "graphic design", INSIDE),
    ("Freelance graphic designer", "graphic design", PART),
    ("First aider", "first aid", INSIDE),
    ("First aider", "provide first aid", INSIDE),
    ("Linguist", "linguistics", INSIDE),
    ("System designer", "system design", INSIDE),
    ("Systems designer", "system design", INSIDE),
    ("Biochemist", "clinical biochemistry", INSIDE),
]


@pytest.mark.parametrize("term, listed, strength", EVERYDAY)
def test_an_everyday_name_meets_the_skill_it_means(term, listed, strength):
    assert match_strength(term, listed) == strength
    assert any(text in listed.casefold() for text in search_texts(term))


def test_every_everyday_name_in_the_written_list_is_covered():
    tested = {term.casefold() for term, _listed, _strength in EVERYDAY} | {"mathematics", "telecom"}
    for name in {**_EVERYDAY_SAME, **_EVERYDAY_NAMES}:
        assert name in tested or f"{name}s" in tested, name


@pytest.mark.parametrize("term, listed", [
    ("Crypto", "cryptography"),
    ("Agric", "agroforestry"),
    ("Admin", "administer appointments"),
    ("Admin", "admit patients"),
    ("Photo", "photovoltaic systems"),
    ("Photo", "Adobe Photoshop"),
    ("Telecom", "communication"),
    ("Customer relations", "custom orders"),
    ("Customer relations", "public relations"),
    ("Baker", "bookkeeping"),
    ("Vet", "support veterans"),
    ("Clinic", "clinch sales"),
    ("Chemist", "chemical processes"),
    ("Leader", "lead police investigations"),
    ("Nutritionist", "nutrients of confectionery"),
    ("Auto", "automation technology"),
    ("Bio", "biosecurity"),
    ("Art", "sew textile-based articles"),
    ("Electric", "electronics"),
    ("Lab", "labour legislation"),
    ("Physio", "physiology of animals"),
    ("Photo frames", "photography"),
    ("Medicine cabinet", "dispense medicines"),
    ("Chef", "chef (tools for software configuration management)"),
    ("Graphic designer", "fashion design"),
    ("Graphic designer", "design graphics"),
    ("First aider", "financial aid"),
    ("Linguist", "linguistic diversity"),
    ("System designer", "design system architecture"),
    ("Biochemist", "chemistry"),
])
def test_an_everyday_name_never_meets_a_word_that_only_starts_the_same(term, listed):
    assert match_strength(term, listed) == 0.0


@pytest.mark.parametrize("term, listed, strength", [
    ("Team", "lead a team", INSIDE),
    ("Teams", "lead a team", INSIDE),
    ("team", "manage sales teams", INSIDE),
    ("Team", "Team building", INSIDE),
    ("Teams", "Teams", LISTED),
    ("Team management", "team management", LISTED),
    ("Team", "teamwork principles", 0.0),
    ("Team", "Microsoft Teams", 0.0),
    ("Teams", "Microsoft Teams", 0.0),
    ("Teams", "Teams software", 0.0),
    ("Teams", "use Teams for meetings", 0.0),
    ("Microsoft Teams", "lead a team", 0.0),
    ("Microsoft Teams", "Teams", 0.0),
    ("Teams software", "manage sales teams", 0.0),
    ("Microsoft Teams", "Microsoft Teams", LISTED),
    ("microsoft teams", "MS Teams", LISTED),
    ("MS Teams", "Microsoft Teams", LISTED),
    ("MSTeams", "Microsoft Teams", LISTED),
    ("Microsoft Team", "Microsoft Teams", LISTED),
    ("Teams software", "Microsoft Teams", LISTED),
    ("Teams app", "Microsoft Teams", LISTED),
    ("Microsoft Teams", "Teams (software)", LISTED),
    ("MS Teams", "use Teams for meetings", INSIDE),
    ("Microsoft Teams", "use Teams", LISTED),
    ("teams software", "Microsoft Teams", 0.0),
])
def test_a_team_is_people_and_microsoft_teams_is_the_product(term, listed, strength):
    assert match_strength(term, listed) == strength
    if strength:
        assert any(text in listed.casefold() for text in search_texts(term))


@pytest.mark.parametrize("term, listed, strength", [
    ("Excel", "use spreadsheets software", INSIDE),
    ("Excel", "spreadsheets", INSIDE),
    ("MS Excel", "use spreadsheets software", INSIDE),
    ("Advanced Excel", "use spreadsheets software", INSIDE),
    ("Google Sheets", "use spreadsheets software", INSIDE),
    ("Microsoft Word", "use word processing software", INSIDE),
    ("Microsoft Word", "word processing", INSIDE),
    ("MS Word", "use word processing software", INSIDE),
    ("Word software", "use word processing software", INSIDE),
    ("Word", "use word processing software", 0.0),
    ("Word knowledge", "use word processing software", 0.0),
    ("Google Sheets", "Microsoft Excel", 0.0),
    ("Google Sheets", "Google Sheets", LISTED),
    ("Spreadsheets", "Microsoft Excel", 0.0),
    ("PowerPoint", "use spreadsheets software", 0.0),
])
def test_excel_and_word_meet_the_kind_of_work_they_are_made_for(term, listed, strength):
    assert match_strength(term, listed) == strength


def test_every_word_that_makes_word_the_product_does_so_in_front_of_it():
    for word in _SAYS_WORD_IS_THE_PRODUCT:
        assert match_strength(f"{word} Word", "use word processing software") == INSIDE, word
    assert match_strength("Document Word", "use word processing software") == 0.0


def test_the_three_strengths_are_the_documented_ones():
    typed = (("Python", "Python"), ("Drawing", "technical drawings"), ("Business communication", "communication"))
    assert [match_strength(term, listed) for term, listed in typed] == [1.0, 0.6, 0.3]


def test_the_card_of_a_subfield_also_says_what_the_listed_skill_is_about():
    service = _service_mock(roles=[], context_rows=[])
    base = service.table
    group = {**base("domain_subgroups")._rows[0], "cluster_skills": ["use spreadsheets software"]}
    service.table = lambda name: _FakeQuery([group]) if name == "domain_subgroups" else base(name)
    card = _discover(service=service, skills="Excel").data["data"]["subgroups"][0]
    assert card["matchLabel"] == "Partial match"
    assert card["matchExplanation"].endswith(" For Excel, the listed skill is about spreadsheets.")
    group["cluster_skills"] = ["use spreadsheets software", "Excel for charts"]
    card = _discover(service=service, skills="Excel").data["data"]["subgroups"][0]
    assert card["matchLabel"] == "Partial match"
    assert "spreadsheets" not in card["matchExplanation"]


def test_the_answer_says_that_the_listed_skill_is_about_spreadsheets_or_word_processing():
    roles = [_with(_role("a", "Clerk"), ["use spreadsheets software", "use word processing software"])]
    service = _service_mock(roles=roles, context_rows=[])
    data = _discover(service=service, skills="Excel,Microsoft Word").data["data"]
    note = " For Excel, the listed skill is about spreadsheets. For Microsoft Word, the listed skill is about word processing."
    for row, text in ((data["roles"][0], "matchExplanation"), (data["paths"][0], "explanation"),
                      (data["domains"][0], "matchExplanation")):
        assert row["matchLabel"] == "Partial match"
        assert row[text].endswith(note)
    assert data["paths"][0]["gaps"] == ["use spreadsheets software", "use word processing software"]


def test_a_field_that_also_lists_excel_does_not_speak_of_spreadsheets():
    roles = [_with(_role("a", "Clerk"), ["use spreadsheets software"]), _with(_role("b", "Analyst"), ["Excel for charts"])]
    data = _discover(service=_service_mock(roles=roles, context_rows=[]), skills="Excel").data["data"]
    assert "spreadsheets" not in data["domains"][0]["matchExplanation"]
    assert {path["roleName"]: "about spreadsheets" in path["explanation"] for path in data["paths"]} == {
        "Clerk": True, "Analyst": False,
    }


def test_the_answer_does_not_speak_of_spreadsheets_when_excel_itself_is_listed():
    matcher = SkillMatcher(["Excel", "Google Sheets", "Python"])
    for listed in (["Microsoft Excel", "use spreadsheets software"], ["Excel for charts", "spreadsheets"], ["Google Docs"]):
        assert "Excel" not in matcher.product_notes(matcher.best(listed), listed)
    assert matcher.product_notes(matcher.best(["Python", "Excel"]), ["Python", "Excel"]) == ""


@pytest.mark.parametrize("term, listed", [
    ("Class", "classes"), ("Mattress", "clean mattresses"), ("Box", "boxes"), ("Dish", "wash dishes"),
    ("Watch", "repair watches"),
])
def test_a_plural_in_es_meets_its_singular(term, listed):
    assert match_strength(term, listed) > 0


@pytest.mark.parametrize("field", [
    "classical", "fluid", "fracture", "game", "gameplay", "game rules and", "material", "quantum", "rock", "soil",
    "solid", "statistical", "structural",
])
def test_a_mechanic_does_not_meet_a_field_of_study(field):
    assert match_strength("Mechanic", f"{field} mechanics") == 0.0


@pytest.mark.parametrize("vehicle", ["Auto", "Automobile", "Automotive", "Car", "Motor", "Motor vehicle", "Vehicle"])
def test_every_word_for_a_car_names_the_same_mechanic(vehicle):
    assert match_strength(f"{vehicle} mechanic", "mechanics of motor vehicles") == LISTED


@pytest.mark.parametrize("term, listed", [
    *((f"Medicine {word}", "medicines") for word in ("dispensing", "sales", "seller", "selling", "shop", "store", "vendor")),
    ("Patent medicine", "medicines"),
    *((f"Electronic {word}", "electronics") for word in (
        "coordination", "engineer", "engineering", "installation", "maintenance", "management", "manager", "officer",
        "planning", "repair", "repairing", "service", "technician", "technology", "work",
    )),
])
def test_a_seller_or_a_field_said_short_meets_the_listed_word(term, listed):
    assert match_strength(term, listed) == PART


def test_letters_of_separate_words_join_into_a_name_only_from_four_letters():
    assert match_strength("ASA", "work as a team") == 0.0
    assert match_strength("Database", "maintain data base records") == INSIDE


def test_the_same_long_phrase_is_the_skill_itself_not_a_part_of_it():
    for phrase in ("use communication skills", "apply technical communication skills", "Computer skills"):
        assert match_strength(phrase, phrase) == LISTED


def test_nothing_is_rounded_up_to_a_full_match():
    assert (share_of(1), share_of(0.99999), share_of(0.6), share_of(2 / 3)) == (1.0, 0.999, 0.6, 0.667)
    matcher = SkillMatcher([f"skill{number}" for number in range(3000)])
    found = {term: LISTED for term in matcher.terms}
    assert matcher.score(found) == 1.0
    assert matcher.score({**found, "skill0": INSIDE}) == 0.999


def test_a_listed_part_of_a_longer_typed_skill_is_the_weakest_link():
    assert match_strength("Business communication", "communication") == PART
    assert match_strength("React Native", "React") == 0.0
    assert match_strength("Vitamin C", "C") == 0.0


@pytest.mark.parametrize("term, listed", [
    ("Excel", "Microsoft Excel"), ("SQL", "Structured query language"), ("SQL", "MySQL and SQL"),
    ("Node js", "Node.js"), ("ecommerce", "E-commerce"), ("Baking", "bake goods"), ("Planning", "plan events"),
    ("organizing", "organise events"), ("Data analysis", "analyse scientific data"), ("studies", "Study design"),
    ("Cybersecurity", "Cyber Security"), ("human resources", "HR"), ("Sizing", "Sizing"), ("sising", "Sizing"),
    ("Database", "Data base"), ("Data base", "Database"), ("Website", "Web site"), ("R & D", "R & D"),
    ("R&D", "R & D"), ("R & D", "R&D"), ("Color mixing", "Colour mixing"), ("Color TV", "Colour TV"), ("Dry", "Dries"),
    ("Teeth", "tooth"), ("Tooth", "Teeth care"), ("Business communication", "Business"),
    ("AutoCAD drafting", "AutoCAD"), ("Mechanic", "Aircraft mechanics"), ("Car mechanic", "mechanics of motor vehicles"),
    ("Electronic repair", "Electronics"), ("NWjs", "NW.js"), ("Excel", "Spreadsheets"), ("MS Word", "Word processing"), ("Chef software", "Chef"),
    ("Baker", "Bake goods"), ("Customer relations", "Client relationship"), ("Auto", "Motor vehicles"),
    ("Soil chemist", "Chemistry"), ("Lab", "Laboratory"), ("Hairdresser", "Hair"), ("Medicine", "Medicines"),
])
def test_the_first_catalogue_search_is_never_narrower_than_the_rule(term, listed):
    assert match_strength(term, listed) > 0
    assert any(text in listed.casefold() for text in search_texts(term))


def test_the_first_catalogue_search_stays_short():
    assert search_texts("Excel") == ["exce", "spre"]
    assert search_texts("Design") == ["desi"]
    assert search_texts("Data analysis") == ["analy", "data"]
    assert search_texts("Contract negotiation") == ["contr", "negot"]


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


def test_the_reason_names_the_role_only_when_every_skill_is_listed():
    data = _discover(service=_two_fields(), skills="Python").data["data"]
    assert data["roles"][0]["matchExplanation"] == "Matches every selected skill in this role."
    assert data["domains"][0]["matchExplanation"] == "Matches every selected skill."


def test_the_best_field_and_the_closest_role_give_the_first_next_steps():
    service = _two_fields()
    roles = service.table("domain_roles")._rows
    roles[0]["essential_skills"] = ["bookbinding"]                  # first by name, no match
    roles[2]["essential_skills"] = ["Python", "budgeting"]          # listed by name
    roles[4]["essential_skills"] = ["Python", "archiving"]          # in the best field
    data = _discover(service=service, skills="Python").data["data"]
    steps = [row["name"] for row in data["suggestedNext"]]
    assert steps.index("archiving") < steps.index("budgeting") < steps.index("bookbinding")


def test_a_cook_is_not_sent_to_the_software_chef():
    roles = [_with(_role("a", "Configuration Manager"), ["Chef (tools for software configuration management)"])]
    data = _discover(service=_service_mock(roles=roles, context_rows=[]), skills="Chef").data["data"]
    assert data["roles"] == data["paths"] == data["domains"] == []


def test_a_word_that_only_starts_the_same_finds_no_field():
    service = _service_mock(roles=[_with(_role("a", "Food Maker"), ["pursue excellence"])], context_rows=[])
    data = _discover(service=service, skills="Excel").data["data"]
    assert data["domains"] == data["paths"] == data["roles"] == []


def test_tools_are_found_by_any_known_name_and_the_named_tool_leads():
    def tool(name):
        return {
            "id": name, "domain_id": DOMAIN_ID, "scope": "domain", "tool_name": name, "tool_group": "common",
            "guidance_owner": "domain", "source_provenance": {}, "data_state": "source_backed",
        }

    service = _service_mock(roles=[], context_rows=[])
    base = service.table
    tools = [tool("Excel for charts"), tool("Excellence tracker"), tool("Microsoft Excel")]
    service.table = lambda name: _FakeQuery(tools) if name == "domain_tools" else base(name)
    for typed in ("Excel", "MS Excel"):
        found = _discover(service=service, skills=typed).data["data"]["tools"]
        assert [(row["name"], row["matchLabel"]) for row in found] == [
            ("Microsoft Excel", "Direct match"), ("Excel for charts", "Partial match"),
        ]


def test_direct_match_needs_every_skill_and_is_never_reached_by_rounding(monkeypatch):
    # The stored lists are shortened to a dozen skills today; the label must not depend on that.
    monkeypatch.setattr(cr, "_student_role_skill_lists", lambda role: (role["essential_skills"], []))
    monkeypatch.setattr(cr, "_student_layer_skills", lambda skills, *_args, **_kwargs: list(skills or []))
    typed = [f"skill{number}" for number in range(300)]
    role = _with(_role("a", "Nearly All"), [*typed[1:], f"{typed[0]} planning"])
    service = _service_mock(roles=[role], context_rows=[])
    base = service.table
    field = [{**base("domains")._rows[0], "foundation_skills": typed}]
    group = [{**base("domain_subgroups")._rows[0], "cluster_skills": [*typed[1:], f"{typed[0]} planning"]}]
    replaced = {"domains": field, "domain_subgroups": group}
    service.table = lambda name: _FakeQuery(replaced[name]) if name in replaced else base(name)
    data = _discover(service=service, skills=",".join(typed)).data["data"]
    for row in (data["roles"][0], data["paths"][0], data["subgroups"][0]):
        assert (row["matchScore"], row["matchLabel"]) == (0.999, "Strong match")
    # The field itself lists all of them.
    assert (data["domains"][0]["matchScore"], data["domains"][0]["matchLabel"]) == (1.0, "Direct match")

    # The field lists all but one by name, and its role lists that one.
    field[0]["foundation_skills"] = group[0]["cluster_skills"]
    role["essential_skills"] = typed
    data = _discover(service=service, skills=",".join(typed)).data["data"]
    assert (data["domains"][0]["matchScore"], data["domains"][0]["matchLabel"]) == (0.999, "Strong match")
    assert data["roles"][0]["matchLabel"] == "Direct match"


def test_a_guard_is_not_sent_to_the_securities_market():
    roles = [_with(_role("a", "Asset Manager"), ["securities"]), _with(_role("b", "Site Guard"), ["security threats"])]
    service = _service_mock(roles=roles, context_rows=[])
    data = _discover(service=service, skills="Security").data["data"]
    assert [row["name"] for row in data["roles"]] == ["Site Guard"]
    assert [(path["roleName"], path["matchLabel"]) for path in data["paths"]] == [
        ("Site Guard", "Partial match"), ("Asset Manager", "Related addition"),
    ]
    assert data["paths"][1]["gaps"] == ["securities"]


def test_a_skill_the_person_has_is_no_gap_of_a_role_and_no_next_step():
    roles = [_with(_role("a", "Analyst"), ["Python", "Python with pandas", "statistics"])]
    rows = [_python_competency(), _python_competency(item_key="statistics", name="Statistics")]
    data = _discover(service=_service_mock(roles=roles, context_rows=rows), skills="Python").data["data"]
    assert data["roles"][0]["gaps"] == ["Python with pandas", "statistics"]
    assert data["paths"][0]["gaps"] == ["Python with pandas", "statistics"]
    assert data["subgroups"][0]["gaps"] == []
    suggested = [row["name"] for row in data["suggestedNext"]]
    assert "Python" not in suggested
    assert "Statistics" in suggested and "Python with pandas" in suggested
