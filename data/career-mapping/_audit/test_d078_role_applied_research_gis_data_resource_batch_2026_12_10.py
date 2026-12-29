from __future__ import annotations

from pathlib import Path

from build_d078_role_applied_research_gis_data_resource_batch_2026_12_10 import (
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


def test_batch_closes_only_fifteen_frozen_role_item_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 15
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 15}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_every_bundle_has_three_media_types_two_levels_and_nigerian_evidence() -> None:
    ledger = build_batch()
    resources = _role_resource_catalog(_read_json(GRAPH_PATH))
    for prior_path in OUTPUT_PATH.parent.glob("d078_role_resource_enrichment_*.json"):
        if prior_path.resolve() == OUTPUT_PATH.resolve():
            continue
        resources.update({resource["id"]: resource for resource in _read_json(prior_path)["resources"]})
    resources.update({resource["id"]: resource for resource in ledger["resources"]})

    for target in ledger["targets"]:
        attached = [resources[link["resource_id"]] for link in target["resource_links"]]
        assert len({resource["mediaType"] for resource in attached}) >= 3
        assert len({resource["learningLevel"] for resource in attached}) >= 2
        assert target["nigeria_context_required"] is True
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert all(link["locator"].strip() for link in target["resource_links"])


def test_qualitative_research_targets_gain_free_advanced_book_with_software_caveat() -> None:
    ledger = build_batch()
    resources = _role_resource_catalog(_read_json(GRAPH_PATH))
    for prior_path in OUTPUT_PATH.parent.glob("d078_role_resource_enrichment_*.json"):
        if prior_path.resolve() != OUTPUT_PATH.resolve():
            resources.update({
                row["id"]: row
                for row in _read_json(prior_path).get("resources") or []
            })
    resource = resources["d078-psych-nvivo-advanced-open-access-book"]
    targets = {
        target["target_id"]: target
        for target in ledger["targets"]
        if target["target_id"] in {
            "role-item:110:conduct-qualitative-research-essential",
            "role-item:84:conduct-qualitative-research-essential",
        }
    }

    assert resource["mediaType"] == "book"
    assert resource["learningLevel"] == "advanced"
    assert resource["accessType"] == "free"
    assert resource["url"].endswith("/content/pdf/10.1007/978-3-031-66014-6.pdf")
    assert resource["sourceProvenance"]["access_terms"].startswith("Publisher-hosted full PDF is open access")
    assert "NVivo itself is proprietary" in resource["sourceProvenance"]["access_terms"]
    assert set(targets) == {
        "role-item:110:conduct-qualitative-research-essential",
        "role-item:84:conduct-qualitative-research-essential",
    }
    assert all(
        any(link["resource_id"] == resource["id"] for link in target["resource_links"])
        for target in targets.values()
    )
    assert all(target["quality_reviewed_on"] == "2026-12-29" for target in targets.values())


def test_role_projection_preserves_owned_direct_links() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target in _read_json(OUTPUT_PATH)["targets"]:
        resources = nodes[target["target_id"]]["resources"]
        assert len(resources) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in resources)
        assert all(resource["url"].startswith("https://") for resource in resources)


def test_exported_ui_graph_contains_all_fifteen_role_bundles() -> None:
    ui_path = Path(__file__).resolve().parents[3] / "src" / "data" / "d078MethodAwareUiData.json"
    nodes = _read_json(ui_path)["nodes_by_id"]

    for target_id in TARGET_LINKS:
        resources = nodes[target_id]["resources"]
        assert len(resources) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in resources)
        assert all(resource["url"].startswith("https://") for resource in resources)


def test_batch_closure_summary_matches_record_counts() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 15
    assert summary["resource_count"] == 7
    assert summary["resource_attachment_count"] == 67
    assert summary["status"] == "locally_prepared_not_live"
