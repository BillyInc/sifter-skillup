from __future__ import annotations

import json
import tempfile
from pathlib import Path

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, _role_resource_catalog, apply_role_resource_enrichment
from build_d078_role_economic_development_coordinator_resource_batch_2026_12_29 import (
    ACCESS_DATE,
    NEW_RESOURCE_LINK_LOCATORS,
    OUTPUT_PATH,
    RESOURCE_ORDER,
    RESOURCES,
    TARGET_IDS,
    build_batch,
)
from sync_d078_role_resource_batch_to_ui_projection import (
    UI_PROJECTION_PATH,
    project_role_resource_batch,
)


def test_batch_enriches_only_the_coordinator_role_and_task_family() -> None:
    ledger = build_batch()
    targets = {target["target_id"]: target for target in ledger["targets"]}

    assert ledger["target_count"] == 38
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert set(TARGET_IDS).issubset(targets)
    for target_id in TARGET_IDS:
        target = targets[target_id]
        assert target["quality_review_status"] == "closed"
        assert target["quality_reviewed_on"] == ACCESS_DATE
        assert [link["sequence_order"] for link in target["resource_links"]] == list(
            RESOURCE_ORDER.values()
        )
        assert {link["resource_id"] for link in target["resource_links"]} == set(RESOURCE_ORDER)
        assert all(
            sum(link["resource_id"] == resource_id for link in target["resource_links"]) == 1
            for resource_id in NEW_RESOURCE_LINK_LOCATORS[target_id]
        )


def test_new_sources_are_free_direct_and_contextually_qualified() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}
    assert len(resources) == 4
    assert all(resource["accessType"] == "free" for resource in resources.values())
    assert all(resource["url"].startswith("https://") for resource in resources.values())
    assert resources["d078-role-economic-development-worldbank-led-primer"]["mediaType"] == "document"
    assert resources["d078-role-economic-development-worldbank-led-primer"]["learningLevel"] == "beginner"
    assert resources["d078-role-economic-development-arc-led-course-video"]["mediaType"] == "video"
    assert resources["d078-role-economic-development-arc-led-course-video"]["learningLevel"] == "beginner"
    assert resources["d078-role-economic-development-kano-planning-budget-guideline"]["region"] == "nigeria"
    assert "draft wording" in resources[
        "d078-role-economic-development-kano-planning-budget-guideline"
    ]["sourceProvenance"]["access_terms"]
    assert resources["d078-role-economic-development-cped-leeds-methodology"]["region"] == "nigeria"
    assert "historical methodology" in resources[
        "d078-role-economic-development-cped-leeds-methodology"
    ]["sourceProvenance"]["access_terms"]
    assert "South African and Ghanaian examples" in resources[
        "d078-role-economic-development-arc-led-course-video"
    ]["sourceProvenance"]["locator"]


def test_target_bundles_are_ordered_beginner_to_advanced_and_multiformat() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    catalog = _role_resource_catalog(graph)
    catalog.update({resource["id"]: resource for resource in RESOURCES})
    targets = {target["target_id"]: target for target in ledger["targets"]}
    level_rank = {"beginner": 0, "intermediate": 1, "advanced": 2, "expert": 3}

    for target_id in TARGET_IDS:
        links = targets[target_id]["resource_links"]
        attached = [catalog[link["resource_id"]] for link in links]
        levels = [level_rank[resource["learningLevel"]] for resource in attached]
        assert levels == sorted(levels)
        assert {resource["mediaType"] for resource in attached} >= {"document", "video", "course"}
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert [link["sequence_order"] for link in links] == [
            RESOURCE_ORDER[link["resource_id"]] for link in links
        ]
        assert all(1 <= len(locator) <= 130 for locator in NEW_RESOURCE_LINK_LOCATORS[target_id].values())


def test_graph_and_student_projection_keep_direct_links_in_target_order() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    ui = _read_json(UI_PROJECTION_PATH)

    with tempfile.TemporaryDirectory() as temp_dir:
        ledger_path = Path(temp_dir) / "economic-development-role-resources.json"
        ledger_path.write_text(json.dumps(ledger, ensure_ascii=False), encoding="utf-8")
        projected_graph = apply_role_resource_enrichment(graph, ledger_path)
        projected_ui = project_role_resource_batch(ui, graph, ledger_path)

    graph_nodes = {
        str(node["id"]): node
        for node in projected_graph.get("nodes") or []
        if isinstance(node, dict) and node.get("id")
    }
    ui_nodes = projected_ui["nodes_by_id"]
    for target_id in TARGET_IDS:
        for node in (graph_nodes[target_id], ui_nodes[target_id]):
            resources = node["resources"]
            ordered = sorted(resources, key=lambda resource: resource["sequenceOrder"])
            assert resources == ordered
            assert [resource["sequenceOrder"] for resource in resources if resource["id"] in RESOURCE_ORDER] == list(
                RESOURCE_ORDER.values()
            )
            for resource_id in NEW_RESOURCE_LINK_LOCATORS[target_id]:
                resource = next(item for item in resources if item["id"] == resource_id)
                assert resource["url"].startswith("https://")
                assert resource["sourceProvenance"]["locator"] == NEW_RESOURCE_LINK_LOCATORS[target_id][resource_id]


def test_generated_canonical_ledger_matches_the_builder_result() -> None:
    assert _read_json(OUTPUT_PATH) == build_batch()
