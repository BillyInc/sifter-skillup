from __future__ import annotations

import copy
from pathlib import Path

from build_d078_role_heritage_archive_literature_resource_batch_2026_12_10 import (
    OUTPUT_PATH,
    TARGET_LINKS,
    build_batch,
)
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import (
    GRAPH_PATH,
    _role_resource_catalog,
    apply_role_resource_enrichment,
    role_resource_closure_summary,
)


PRIOR_BATCH_PATHS = [
    OUTPUT_PATH.parent / "d078_role_resource_enrichment_2026_12_09_batch1.json",
    OUTPUT_PATH.parent / "d078_role_resource_enrichment_2026_12_10_archive_heritage.json",
]


def test_batch_closes_only_six_frozen_role_item_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 6
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 6}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_each_target_has_varied_located_resources_and_nigerian_context() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    resources = _role_resource_catalog(graph)
    for prior_path in PRIOR_BATCH_PATHS:
        resources.update({resource["id"]: resource for resource in _read_json(prior_path)["resources"]})
    resources.update({resource["id"]: resource for resource in ledger["resources"]})

    for target in ledger["targets"]:
        attached = [resources[link["resource_id"]] for link in target["resource_links"]]
        assert len({resource["mediaType"] for resource in attached}) >= 3
        assert len({resource["learningLevel"] for resource in attached}) >= 2
        assert target["nigeria_context_required"] is True
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert all(link["locator"].strip() for link in target["resource_links"])


def test_reused_excavation_resources_project_as_role_owned() -> None:
    graph = copy.deepcopy(_read_json(GRAPH_PATH))
    for prior_path in PRIOR_BATCH_PATHS:
        apply_role_resource_enrichment(graph, prior_path)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)

    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}
    for target in _read_json(OUTPUT_PATH)["targets"]:
        attached = nodes[target["target_id"]]["resources"]
        assert len(attached) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in attached)
        assert all(
            resource.get("roleId") is None or resource["roleId"] in target["role_ids"]
            for resource in attached
        )


def test_batch_summary_matches_stored_targets_and_attachments() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 6
    assert summary["resource_count"] == 15
    assert summary["resource_attachment_count"] == 24
    assert summary["status"] == "locally_prepared_not_live"


def test_exported_ui_data_contains_all_six_role_owned_bundles() -> None:
    ui_path = Path(__file__).resolve().parents[3] / "src" / "data" / "d078MethodAwareUiData.json"
    nodes = _read_json(ui_path)["nodes_by_id"]

    for target_id in TARGET_LINKS:
        resources = nodes[target_id]["resources"]
        assert len(resources) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in resources)
        assert all(resource["url"].startswith("https://") for resource in resources)
