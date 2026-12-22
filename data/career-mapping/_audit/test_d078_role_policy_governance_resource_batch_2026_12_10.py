from __future__ import annotations

from build_d078_role_policy_governance_resource_batch_2026_12_10 import (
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


def test_batch_closes_only_nineteen_open_role_item_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 19
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 19}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_each_bundle_has_varied_resources_levels_and_nigerian_evidence() -> None:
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
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert all(link["locator"].strip() for link in target["resource_links"])


def test_target_locators_are_source_locations_not_teaching_copy() -> None:
    ledger = build_batch()

    for target in ledger["targets"]:
        for link in target["resource_links"]:
            locator = link["locator"]
            assert len(locator) <= 130
            assert not locator.startswith(("Use ", "Watch ", "Study ", "Apply ", "Learn "))


def test_role_projection_preserves_all_nineteen_role_owned_bundles() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        resources = nodes[target_id]["resources"]
        assert len(resources) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in resources)
        assert all(resource["url"].startswith("https://") for resource in resources)


def test_batch_closure_summary_matches_ledger_counts() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 19
    assert summary["resource_count"] == 3
    assert summary["resource_attachment_count"] == 84
    assert summary["status"] == "locally_prepared_not_live"
