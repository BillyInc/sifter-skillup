"""The printed report lists every Social Sciences item a learner saved, under its
own area, role or field, and nothing they did not save."""
import io
import re
import zipfile

import pytest

from services import report_gen
from services.report_gen import (
    ReportContext, _d078_route_data, _d078_saved_route, build_login_card_html, build_report_docx, build_report_html,
)

INTERVIEWS = "domain-item:d078-interviews"
SOCIOLOGY = "D078:sociology-social-anthropology"
POLITICS = "D078:politics-governance-public-policy"
SOCIOLOGIST = "role:D078:3:sociologist"


def _data():
    return _d078_route_data()


def _label(item_id):
    return _data()["nodes_by_id"][item_id]["label"]


def _path(**selection):
    return {"programme": {"id": "sociology", "name": "Sociology"}, "learningPlanSnapshot": {
        "dataVersion": "guided-experience-d078-v1",
        "d078SelectionsByRoute": {"sociology::D078": {
            "methodIds": [INTERVIEWS], "combinationIds": [], "componentMethodIds": {}, "addedItemIds": [], **selection,
        }},
    }}


def _groups(**selection):
    path = _path(**selection)
    return dict(_d078_saved_route(path)["added_groups"])


def _documents(path):
    ctx = ReportContext(student_name="Ada Student", full_path=path)
    with zipfile.ZipFile(io.BytesIO(build_report_docx(ctx))) as docx:
        document = docx.read("word/document.xml").decode("utf-8")
    return build_report_html(ctx), document


def _layer_items(*layers):
    return [item for layer in _data()["domain_learning_layers"] if layer["layer"] in layers for item in layer["item_ids"]]


def test_saved_field_learning_and_area_foundation_are_printed_under_their_owner():
    foundation = _data()["area_foundation_contract"]["foundation_ids_by_area"][SOCIOLOGY][0]
    # Layer 2 and layer 3 items, and the area's foundation.
    saved = [report_gen._D078_SOCIETY_ITEM, "domain-item:reference-and-literature-management",
             "domain-item:d078-responsible-research", foundation]
    path = _path(areaId=SOCIOLOGY, addedItemIds=saved)
    html, document = _documents(path)
    for text in (html, document):
        assert "Items you added for the whole field" in text
        assert "Items you added in Sociology and Social Anthropology" in text
        assert "Items you added:" not in text
        for item in saved:
            assert report_gen._xml(_label(item)) in text
    groups = _groups(areaId=SOCIOLOGY, addedItemIds=saved)
    assert groups["Items you added for the whole field"] == [_label(item) for item in saved[:3]]
    assert groups["Items you added in Sociology and Social Anthropology"] == [_label(foundation)]


def test_the_report_adds_nothing_the_learner_did_not_save():
    html, document = _documents(_path(areaId=SOCIOLOGY))
    assert "Items you added:</strong> None selected or recorded." in html
    foundation = _data()["area_foundation_contract"]["foundation_ids_by_area"][SOCIOLOGY][0]
    for item in [*_layer_items(2, 3), foundation]:
        assert report_gen._xml(_label(item)) not in document
        assert report_gen._xml(_label(item)) not in html
    assert "Work focus" not in html and "Area and role in your plan" not in html


@pytest.mark.parametrize("method", _d078_route_data()["method_node_ids"])
def test_every_method_keeps_its_layer_items_and_the_foundation_of_each_area(method):
    data = _data()
    layers = [layer for layer in data["domain_learning_layers"] if layer["layer"] in (2, 3)]
    offered = [item for layer in layers for item in layer["item_ids"]
               if method in layer["route_applicability_by_item"].get(item, [])]
    assert offered
    for route in (row for row in data["method_area_routes"] if row["method_id"] == method):
        saved = [*offered, *data["area_foundation_contract"]["foundation_ids_by_area"].get(route["area_id"], [])]
        printed = _d078_saved_route({**_path()}, {
            "methodIds": [method], "areaId": route["area_id"], "addedItemIds": saved})["added_items"]
        assert printed == [_label(item) for item in saved]


def test_layer_items_follow_the_methods_of_the_chosen_design():
    data = _data()
    layer = next(row for row in data["domain_learning_layers"] if row["layer"] == 3)
    checked = 0
    for item, by_design in layer["route_applicability_by_combination"].items():
        for design in data["combination_designs"]:
            linked = {row["method_id"] for row in by_design.get(design["id"], [])}
            if not design["area_routes"]:
                continue
            printed = _d078_saved_route(_path(), {
                "combinationIds": [design["id"]], "areaId": design["area_routes"][0]["area_id"], "addedItemIds": [item],
            })["added_items"]
            if linked & set(design["required_method_ids"]):
                assert printed == [_label(item)]
                checked += 1
    assert checked
    # Linked to interviews on their own, but not when the design is interviews with observation.
    secondary_data = "domain-item:d078-secondary-data"
    assert _groups(methodIds=[], combinationIds=["combo:interview-and-observation"], addedItemIds=[secondary_data]) == {}


def test_a_design_keeps_what_each_of_its_methods_brings():
    data = _data()
    checked = 0
    for route in data["combination_area_routes"]:
        own = {item for key in report_gen_fields() for item in route.get(key) or []}
        for contribution in route["method_contributions"]:
            for item in contribution.get("domain_downstream_item_ids") or []:
                if item in own or not data["nodes_by_id"][item].get("student_visible"):
                    continue
                printed = _d078_saved_route(_path(), {
                    "combinationIds": [route["combination_id"]], "areaId": route["area_id"], "addedItemIds": [item],
                })["added_items"]
                assert printed == [_label(item)]
                checked += 1
    assert checked


def report_gen_fields():
    return ("area_item_ids", "task_linked_domain_item_ids", "available_item_ids",
            "domain_downstream_item_ids", "tool_ids", "domain_tool_ids")


def test_area_tools_extensions_and_earlier_learning_are_kept():
    tool = "area_tool_option:d078-a04-tool-nvivo"
    assert _groups(areaId="D078:psychology-social-behaviour", addedItemIds=[tool]) == {
        "Items you added in Social Behaviour and Interaction": [_label(tool)]}
    extension = "domain-method:social-network-analysis"
    assert _groups(methodIds=["domain-method:network-analysis"], addedItemIds=[extension]) == {
        "Items you added for the whole field": [_label(extension)]}
    earlier = "area_enrichment_item:d078-econ-applied-econometrics"
    assert list(_groups(methodIds=["domain-item:case-study-and-comparative-case-design"],
                        areaId="D078:economics-applied-analysis", addedItemIds=[earlier]).values()) == [[_label(earlier)]]


def test_an_item_stays_under_its_own_area_when_another_area_is_open():
    ids = _data()["area_foundation_contract"]["foundation_ids_by_area"]
    politics, sociology = ids[POLITICS][0], ids[SOCIOLOGY][0]
    expected = {
        "Items you added in Politics, Governance and Public Policy": [_label(politics)],
        "Items you added in Sociology and Social Anthropology": [_label(sociology)],
    }
    assert _groups(areaId=SOCIOLOGY, addedItemIds=[politics, sociology]) == expected
    assert _groups(addedItemIds=[politics, sociology]) == expected


def test_saved_role_items_and_tools_are_listed_under_the_role_that_is_open():
    data = _data()
    roles_by_item = {}
    for row in data["method_area_role_routes"]:
        for item in row["role_item_ids"]:
            roles_by_item.setdefault(item, set()).add(row["role_id"])
    route, item = next((row, item) for row in data["method_area_role_routes"]
                       if row["method_id"] == INTERVIEWS and row["role_id"] == SOCIOLOGIST
                       for item in row["role_item_ids"] if roles_by_item[item] == {SOCIOLOGIST})
    area = route["area_id"]
    other_role = next(row["role_id"] for row in data["method_area_role_routes"]
                      if row["method_id"] == INTERVIEWS and row["area_id"] == area and row["role_id"] != SOCIOLOGIST)
    assert _groups(areaId=area, roleId=SOCIOLOGIST, addedItemIds=[item]) == {"Items you added for Sociologist": [_label(item)]}
    # Another role, or none, is open now: the saved item is still in the report.
    assert _groups(areaId=area, roleId=other_role, addedItemIds=[item]) == {"Items you added for other roles": [_label(item)]}
    assert _groups(areaId=area, addedItemIds=[item]) == {"Items you added for roles": [_label(item)]}
    # Not when no method on the route leads to that role.
    without = next(m for m in data["method_node_ids"] if not any(
        row["method_id"] == m and row["role_id"] == SOCIOLOGIST for row in data["method_area_role_routes"]))
    assert _groups(methodIds=[without], addedItemIds=[item]) == {}


def test_a_saved_role_tool_stays_with_a_role_the_route_leads_to():
    data = _data()
    route, tool = next((row, tool) for row in data["method_area_role_routes"] for tool in data["role_tool_routes"]
                       if row["role_id"] == tool["role_id"] and row["area_id"] in tool["area_ids"]
                       and data["nodes_by_id"][tool["tool_node_id"]]["kind"] == "tool")
    item, saved = tool["tool_node_id"], {"methodIds": [route["method_id"]], "addedItemIds": [tool["tool_node_id"]]}
    role = data["nodes_by_id"][route["role_id"]]["label"].title()
    assert _groups(areaId=route["area_id"], roleId=route["role_id"], **saved) == {f"Items you added for {role}": [_label(item)]}
    assert _groups(**saved) == {"Items you added for roles": [_label(item)]}
    without = next(m for m in data["method_node_ids"] if not any(
        row["method_id"] == m and row["role_id"] == owner["role_id"] and row["area_id"] in owner["area_ids"]
        for owner in data["role_tool_routes"] if owner["tool_node_id"] == item for row in data["method_area_role_routes"]))
    assert _groups(methodIds=[without], addedItemIds=[item]) == {}


def test_items_from_a_method_that_is_not_on_the_route_are_left_out():
    data = _data()
    everything = list(data["nodes_by_id"])
    assert _groups(methodIds=[], addedItemIds=everything) == {}
    assert _groups(areaId="D078:not-an-area", addedItemIds=everything) == {}


def test_work_focus_and_plan_choices_are_printed_without_internal_codes():
    data = _data()
    route = next(row for row in data["method_area_routes"] if row["method_id"] == INTERVIEWS and row["area_id"] == SOCIOLOGY)
    focus = route["task_family_ids"][0]
    path = _path(areaId=POLITICS, planAreaId=SOCIOLOGY, planRoleId=SOCIOLOGIST,
                 taskFamilyIdsByArea={SOCIOLOGY: [focus, INTERVIEWS, "gone"], POLITICS: [focus], "D078:not-an-area": [focus]})
    saved = _d078_saved_route(path)
    assert saved["work_focus"] == [("Work focus in Sociology and Social Anthropology", [_label(focus)])]
    assert saved["in_plan"] == ["Sociology and Social Anthropology", "Sociologist"]
    for text in _documents(path):
        assert report_gen._xml(_label(focus)) in text
        assert "Area and role in your plan" in text
        assert "Saved route 1" in text and "D078" not in text


def test_malformed_saved_values_do_not_break_the_report():
    saved = _d078_saved_route(_path(planAreaId=["x"], planRoleId={"a": 1}, taskFamilyIdsByArea=[1], addedItemIds=[None, {}]))
    assert (saved["in_plan"], saved["work_focus"], saved["added_groups"]) == ([], [], [])


STARTED = "You already have partial preparation from your programme"
COMPLETED = "The programme you completed may already cover part of this preparation"
WORKING = "Your work and training may already cover part of this preparation"
NOT_STARTED = "You have not started a university programme yet"


@pytest.mark.parametrize("academic, said", [
    *(({"userType": t}, NOT_STARTED) for t in ("js1", "js3", "senior_secondary", "ss3_secondary", "jamb", "SS2")),
    ({"userType": "student"}, STARTED), ({"userType": "graduate"}, COMPLETED), ({"userType": "professional"}, WORKING),
    # Guidance started by a school stores no user type: the class answers.
    *(({"class": c}, NOT_STARTED) for c in ("SS1", "ss2", "SSS 3 Gold", "JSS 1A", "Basic 8", "JAMB")),
    ({"class": None, "recordedStage": "jamb"}, NOT_STARTED),
    ({"class": "Gold", "recordedStage": "ss3"}, NOT_STARTED),
    ({"recordedStage": "undergraduate"}, STARTED),
    # What the learner says about themselves beats an old class.
    ({"userType": "student", "class": "SS3", "recordedStage": "ss3"}, STARTED),
    # Nothing recorded: the report claims neither.
    ({}, None), ({"class": "Gold"}, None), ({"class": 2}, None),
])
def test_only_someone_who_started_a_programme_is_told_it_prepared_them(academic, said):
    html = build_report_html(ReportContext(student_name="Ada", full_path={
        "academicContext": academic, "programme": {"name": "Nursing"},
        "domains": [{"name": "Nursing and Midwifery", "intent": "primary", "skills": ["Care planning"]}],
    }))
    assert [text for text in (STARTED, COMPLETED, WORKING, NOT_STARTED) if text in html] == ([said] if said else [])
    assert "These are the additional skills you need." in html


def test_a_full_length_claim_code_fits_the_printed_card():
    # The longest code the school side makes: 18 + 8 + 12 characters.
    code = "STMARYSVILLESECOND-ACADEMIC-0123456789AB"
    html = build_login_card_html("Ada", code, school_name="St Mary's", student_class="JS1")
    rule = re.search(r"\.code \{(.*?)\}", html, re.S).group(1)
    size, spacing = (float(re.search(rf"{name}: ([\d.]+)px", rule).group(1)) for name in ("font-size", "letter-spacing"))
    inner = 420 - 2 * 28 - 2 * 2
    longest_part = max(len(part) + 1 for part in code.split("-"))
    assert longest_part * (size * 0.6 + spacing) < inner
    assert "overflow-wrap: anywhere" in rule
    assert code in html
