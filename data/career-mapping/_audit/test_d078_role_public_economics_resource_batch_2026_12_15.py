from __future__ import annotations

from build_d078_role_public_economics_resource_batch_2026_12_15 import (
    ACCESS_DATE,
    OUTPUT_PATH,
    TARGET_IDS,
    build_batch,
    resource_catalog,
)
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, ROLE_INVENTORY_PATH, apply_role_resource_enrichment
from sync_d078_role_resource_batch_to_ui_projection import project_role_resource_batch


def test_batch_closes_only_five_open_economics_and_policy_role_items() -> None:
    ledger = build_batch()
    coverage = _read_json(OUTPUT_PATH.parent / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    inventory = _read_json(ROLE_INVENTORY_PATH)
    targets = {target["target_id"]: target for target in ledger["targets"]}

    assert ledger["target_count"] == 5
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert set(targets) == set(TARGET_IDS)
    assert set(TARGET_IDS) <= set(coverage["open_target_ids"])
    assert all(target["quality_review_status"] == "closed" for target in targets.values())
    assert all(target["quality_reviewed_on"] == ACCESS_DATE for target in targets.values())
    assert all(target["nigeria_context_required"] for target in targets.values())

    inventory_by_id = {target["target_id"]: target for target in inventory["targets"]}
    assert all(
        inventory_by_id[target_id]["source_node_kind"] == "role_item_candidate"
        for target_id in TARGET_IDS
    )


def test_each_target_has_direct_multiformat_links_in_learning_order() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    catalog = resource_catalog(graph, include_new=True)
    levels = {"beginner": 0, "intermediate": 1, "advanced": 2, "expert": 3}

    assert len(ledger["resources"]) >= 20
    for target in ledger["targets"]:
        links = target["resource_links"]
        attached = [catalog[link["resource_id"]] for link in links]
        assert len(links) >= 10
        assert len({link["resource_id"] for link in links}) == len(links)
        assert len({resource["mediaType"] for resource in attached}) >= 4
        assert {"beginner", "intermediate", "advanced", "expert"} <= {
            resource["learningLevel"] for resource in attached
        }
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert [link["sequence_order"] for link in links] == sorted(
            {link["sequence_order"] for link in links}
        )
        ordered_levels = [levels[resource["learningLevel"]] for resource in attached]
        assert ordered_levels == sorted(ordered_levels)
        assert all(resource["url"].startswith("https://") for resource in attached)
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)


def test_contextual_access_and_jurisdiction_caveats_are_retained() -> None:
    resources = {resource["id"]: resource for resource in build_batch()["resources"]}

    assert "Fabric workspace" in resources["d078-public-econ-microsoft-fraud-r-tutorial"]["sourceProvenance"]["access_terms"]
    assert "not automatically findings of fraud" in resources["d078-public-econ-oaugf-2024-vol1"]["sourceProvenance"]["access_terms"]
    assert "may require sign-in or enrollment" in resources["d078-public-econ-cfa-financial-analysis-2026"]["sourceProvenance"]["access_terms"]
    assert "Applies only to Lagos State" in resources["d078-public-econ-lagos-egis"]["sourceProvenance"]["access_terms"]
    assert "survey licence" in resources["d078-public-econ-osgof-cadastral-surveys"]["sourceProvenance"]["access_terms"]
    assert "not a nationwide rule" in resources["d078-public-econ-lagos-land-use-charge-law-index"]["sourceProvenance"]["access_terms"]
    assert "not causal evidence" in resources["d078-public-econ-nptel-regression-video"]["sourceProvenance"]["access_terms"]
    assert "not automatically findings of fraud" in resources["d078-public-econ-oaugf-2024-vol2"]["sourceProvenance"]["access_terms"]


def test_graph_and_ui_projection_keep_target_specific_beginner_to_expert_order() -> None:
    ledger = _read_json(OUTPUT_PATH)
    graph = _read_json(GRAPH_PATH)
    projected_graph = apply_role_resource_enrichment(graph, OUTPUT_PATH)
    graph_nodes = {node["id"]: node for node in projected_graph["nodes"] if node.get("id")}
    ui = _read_json(OUTPUT_PATH.parents[3] / "src" / "data" / "d078MethodAwareUiData.json")
    projected_ui = project_role_resource_batch(ui, graph, OUTPUT_PATH)
    ui_nodes = projected_ui["nodes_by_id"]

    for target in ledger["targets"]:
        target_id = target["target_id"]
        graph_resources = {resource["id"]: resource for resource in graph_nodes[target_id]["resources"]}
        ui_resources = {resource["id"]: resource for resource in ui_nodes[target_id]["resources"]}
        expected = [link["resource_id"] for link in target["resource_links"]]
        assert [graph_resources[resource_id]["sequenceOrder"] for resource_id in expected] == [
            link["sequence_order"] for link in target["resource_links"]
        ]
        assert [ui_resources[resource_id]["sequenceOrder"] for resource_id in expected] == [
            link["sequence_order"] for link in target["resource_links"]
        ]
        assert all(ui_resources[resource_id]["url"].startswith("https://") for resource_id in expected)
        assert all(
            ui_resources[link["resource_id"]]["sourceProvenance"]["locator"] == link["locator"]
            for link in target["resource_links"]
        )
        assert set(expected) <= set(ui_nodes[target_id]["learning_resource_ids"])
