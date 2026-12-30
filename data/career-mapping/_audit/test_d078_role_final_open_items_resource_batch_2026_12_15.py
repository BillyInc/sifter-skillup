from __future__ import annotations

from build_d078_role_final_open_items_resource_batch_2026_12_15 import (
    ACCESS_DATE,
    OUTPUT_PATH,
    TARGET_IDS,
    build_batch,
    resource_catalog,
)
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, ROLE_INVENTORY_PATH, apply_role_resource_enrichment
from sync_d078_role_resource_batch_to_ui_projection import project_role_resource_batch


def test_batch_closes_only_the_nine_remaining_role_item_targets() -> None:
    ledger = build_batch()
    coverage = _read_json(OUTPUT_PATH.parent / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    inventory = _read_json(ROLE_INVENTORY_PATH)
    inventory_by_id = {target["target_id"]: target for target in inventory["targets"]}

    assert ledger["target_count"] == 9
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_IDS)
    assert set(TARGET_IDS) <= set(coverage["open_target_ids"])
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])
    assert all(target["quality_reviewed_on"] == ACCESS_DATE for target in ledger["targets"])
    assert all(inventory_by_id[target_id]["source_node_kind"] == "role_item_candidate" for target_id in TARGET_IDS)


def test_every_bundle_has_multiformat_direct_links_in_beginner_to_expert_order() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    catalog = resource_catalog(graph, include_new=True)
    level_order = {"beginner": 0, "intermediate": 1, "advanced": 2, "expert": 3}

    assert len(ledger["resources"]) >= 30
    for target in ledger["targets"]:
        links = target["resource_links"]
        resources = [catalog[link["resource_id"]] for link in links]
        assert len(links) >= 10
        assert len({link["resource_id"] for link in links}) == len(links)
        assert len({resource["mediaType"] for resource in resources}) >= 4
        assert {"beginner", "intermediate", "advanced", "expert"} <= {
            resource["learningLevel"] for resource in resources
        }
        if target["nigeria_context_required"]:
            assert any(resource["region"] == "nigeria" for resource in resources)
        assert [link["sequence_order"] for link in links] == sorted(
            {link["sequence_order"] for link in links}
        )
        levels = [level_order[resource["learningLevel"]] for resource in resources]
        assert levels == sorted(levels), target["target_id"]
        assert all(resource["url"].startswith("https://") for resource in resources)
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)


def test_biometrics_and_legal_scope_boundaries_are_explicit() -> None:
    ledger = build_batch()
    targets = {target["target_id"]: target for target in ledger["targets"]}

    biometrics = targets["role-item:72:biometrics-optional"]["resource_links"]
    assert all("biological or health data" in link["locator"].lower() for link in biometrics)
    assert all("not fingerprint or face recognition" in link["locator"].lower() or "not identity recognition" in link["locator"].lower() for link in biometrics)

    genealogist = targets["role-item:59:analyse-legislation-essential"]["resource_links"]
    assert all("historical record context only" in link["locator"].lower() for link in genealogist)

    for target_id in (
        "role-item:79:civil-law-optional",
        "role-item:98:civil-law-optional",
        "role-item:80:commercial-law-essential",
    ):
        assert all("legal literacy only" in link["locator"].lower() for link in targets[target_id]["resource_links"])


def test_projection_keeps_contextual_order_urls_and_item_ownership() -> None:
    ledger = _read_json(OUTPUT_PATH)
    graph = _read_json(GRAPH_PATH)
    projected_graph = apply_role_resource_enrichment(graph, OUTPUT_PATH)
    graph_nodes = {node["id"]: node for node in projected_graph["nodes"] if node.get("id")}
    ui = _read_json(OUTPUT_PATH.parents[3] / "src" / "data" / "d078MethodAwareUiData.json")
    projected_ui = project_role_resource_batch(ui, graph, OUTPUT_PATH)

    for target in ledger["targets"]:
        target_id = target["target_id"]
        graph_resources = {resource["id"]: resource for resource in graph_nodes[target_id]["resources"]}
        ui_node = projected_ui["nodes_by_id"][target_id]
        ui_resources = {resource["id"]: resource for resource in ui_node["resources"]}
        expected_ids = [link["resource_id"] for link in target["resource_links"]]
        expected_orders = [link["sequence_order"] for link in target["resource_links"]]
        assert [graph_resources[resource_id]["sequenceOrder"] for resource_id in expected_ids] == expected_orders
        assert [ui_resources[resource_id]["sequenceOrder"] for resource_id in expected_ids] == expected_orders
        assert all(ui_resources[resource_id]["ownershipScope"] == "role" for resource_id in expected_ids)
        assert all(ui_resources[resource_id]["url"].startswith("https://") for resource_id in expected_ids)
        assert set(expected_ids) <= set(ui_node["learning_resource_ids"])
