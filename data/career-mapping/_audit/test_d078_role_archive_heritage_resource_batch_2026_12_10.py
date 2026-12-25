from __future__ import annotations

import copy

from build_d078_role_archive_heritage_resource_batch_2026_12_10 import (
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


PRIOR_BATCH_PATH = OUTPUT_PATH.parent / "d078_role_resource_enrichment_2026_12_09_batch1.json"


def test_archive_heritage_batch_uses_only_frozen_role_item_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 11
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 11}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_every_target_has_three_media_types_two_levels_and_nigerian_context() -> None:
    ledger = build_batch()
    graph = _read_json(GRAPH_PATH)
    resource_by_id = _role_resource_catalog(graph)
    resource_by_id.update({
        resource["id"]: resource
        for resource in _read_json(PRIOR_BATCH_PATH)["resources"]
    })
    resource_by_id.update({resource["id"]: resource for resource in ledger["resources"]})

    for target in ledger["targets"]:
        attached = [resource_by_id[link["resource_id"]] for link in target["resource_links"]]
        assert len({resource["mediaType"] for resource in attached}) >= 3
        assert len({resource["learningLevel"] for resource in attached}) >= 2
        assert target["nigeria_context_required"] is True
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert all(link["locator"].strip() for link in target["resource_links"])


def test_batch_projects_after_the_existing_role_bundle() -> None:
    graph = copy.deepcopy(_read_json(GRAPH_PATH))

    apply_role_resource_enrichment(graph, PRIOR_BATCH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)

    nodes_by_id = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}
    for target in _read_json(OUTPUT_PATH)["targets"]:
        attached = nodes_by_id[target["target_id"]]["resources"]
        assert len(attached) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in attached)
        assert all(
            resource.get("roleId") is None or resource["roleId"] in target["role_ids"]
            for resource in attached
        )


def test_batch_closure_summary_matches_the_ledger() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 11
    assert summary["resource_count"] == 14
    assert summary["resource_attachment_count"] == 51
    assert summary["status"] == "locally_prepared_not_live"
