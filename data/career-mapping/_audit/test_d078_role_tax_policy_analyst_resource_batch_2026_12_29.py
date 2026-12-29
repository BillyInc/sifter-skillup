from __future__ import annotations

import json
import tempfile
from pathlib import Path

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, _role_resource_catalog, apply_role_resource_enrichment
from build_d078_role_tax_policy_analyst_resource_batch_2026_12_29 import (
    ACCESS_DATE,
    NEW_RESOURCE_LINK_LOCATORS,
    OUTPUT_PATH,
    RESOURCE_ORDER_BY_TARGET,
    RESOURCES,
    TARGET_IDS,
    build_batch,
)
from sync_d078_role_resource_batch_to_ui_projection import (
    UI_PROJECTION_PATH,
    project_role_resource_batch,
)


def test_batch_closes_only_the_tax_policy_analyst_role_and_task() -> None:
    ledger = build_batch()
    targets = {target["target_id"]: target for target in ledger["targets"]}

    assert ledger["target_count"] == 38
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    for target_id in TARGET_IDS:
        target = targets[target_id]
        assert target["nigeria_context_required"] is True
        assert target["quality_review_status"] == "closed"
        assert target["quality_reviewed_on"] == ACCESS_DATE
        assert [link["sequence_order"] for link in target["resource_links"]] == list(
            RESOURCE_ORDER_BY_TARGET[target_id].values()
        )
        assert {link["resource_id"] for link in target["resource_links"]} == set(
            RESOURCE_ORDER_BY_TARGET[target_id]
        )


def test_resources_cover_tax_incidence_policy_and_current_nigerian_statute() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}
    assert len(resources) == 4
    assert all(resource["accessType"] == "free" for resource in resources.values())
    assert all(resource["url"].startswith("https://") for resource in resources.values())
    assert resources["d078-role-taxpolicy-nrs-policy-laws-revenue-video"]["learningLevel"] == "beginner"
    assert resources["d078-role-taxpolicy-openstax-elasticity-incidence"]["mediaType"] == "book"
    assert resources["d078-role-taxpolicy-ifs-taxdev-nigeria-evidence-video"]["region"] == "nigeria"
    act = resources["d078-role-taxpolicy-nrs-nigeria-tax-act-2025"]
    assert act["region"] == "nigeria"
    assert act["mediaType"] == "document"
    assert "1 January 2026" in act["sourceProvenance"]["locator"]
    assert "verify amendments" in act["sourceProvenance"]["access_terms"]
    assert "before the Nigeria Tax Act 2025 took effect" in resources[
        "d078-role-taxpolicy-nrs-policy-laws-revenue-video"
    ]["sourceProvenance"]["access_terms"]


def test_each_target_is_explicitly_ordered_and_reaches_advanced_material() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    catalog = _role_resource_catalog(graph)
    catalog.update({resource["id"]: resource for resource in ledger.get("resources") or []})
    catalog.update({resource["id"]: resource for resource in RESOURCES})
    targets = {target["target_id"]: target for target in ledger["targets"]}
    level_rank = {"beginner": 0, "intermediate": 1, "advanced": 2, "expert": 3}

    for target_id in TARGET_IDS:
        links = targets[target_id]["resource_links"]
        attached = [catalog[link["resource_id"]] for link in links]
        levels = [level_rank[resource["learningLevel"]] for resource in attached]
        assert levels == sorted(levels)
        assert any(resource["mediaType"] == "book" for resource in attached)
        assert any(resource["mediaType"] == "video" for resource in attached)
        assert any(resource["mediaType"] == "document" for resource in attached)
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert max(levels) >= level_rank["advanced"]
        for resource_id in NEW_RESOURCE_LINK_LOCATORS[target_id]:
            assert 1 <= len(NEW_RESOURCE_LINK_LOCATORS[target_id][resource_id]) <= 130


def test_graph_and_ui_keep_direct_resources_in_target_specific_order() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    ui = _read_json(UI_PROJECTION_PATH)

    with tempfile.TemporaryDirectory() as temp_dir:
        ledger_path = Path(temp_dir) / "tax-policy-analyst-resources.json"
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
            assert resources == sorted(resources, key=lambda resource: resource["sequenceOrder"])
            attached_ids = set(RESOURCE_ORDER_BY_TARGET[target_id])
            attached = [resource for resource in resources if resource["id"] in attached_ids]
            assert [resource["sequenceOrder"] for resource in attached] == list(
                RESOURCE_ORDER_BY_TARGET[target_id].values()
            )
            for resource_id in NEW_RESOURCE_LINK_LOCATORS[target_id]:
                resource = next(item for item in resources if item["id"] == resource_id)
                assert resource["url"].startswith("https://")
                assert resource["sourceProvenance"]["locator"] == NEW_RESOURCE_LINK_LOCATORS[target_id][resource_id]


def test_generated_canonical_ledger_matches_the_builder_result() -> None:
    assert _read_json(OUTPUT_PATH) == build_batch()
