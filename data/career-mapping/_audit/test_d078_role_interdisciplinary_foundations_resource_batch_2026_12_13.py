from __future__ import annotations

from build_d078_role_interdisciplinary_foundations_resource_batch_2026_12_13 import (
    OUTPUT_PATH,
    RESOURCES,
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


def test_batch_closes_only_the_eight_interdisciplinary_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 8
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 8}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_each_target_has_ordered_multiformat_links_and_local_context() -> None:
    ledger = build_batch()
    catalog = _role_resource_catalog(_read_json(GRAPH_PATH))
    for prior_path in OUTPUT_PATH.parent.glob("d078_role_resource_enrichment_*.json"):
        if prior_path.resolve() == OUTPUT_PATH.resolve():
            continue
        catalog.update({resource["id"]: resource for resource in _read_json(prior_path)["resources"]})
    catalog.update({resource["id"]: resource for resource in ledger["resources"]})

    for target in ledger["targets"]:
        links = target["resource_links"]
        attached = [catalog[link["resource_id"]] for link in links]
        assert len({resource["mediaType"] for resource in attached}) >= 3
        assert len({resource["learningLevel"] for resource in attached}) >= 2
        assert any(resource["region"] in {"nigeria", "africa"} for resource in attached)
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)
        assert [resource["sequenceOrder"] for resource in attached] == sorted(resource["sequenceOrder"] for resource in attached)
        assert all(resource["url"].startswith("https://") for resource in attached)


def test_nigerian_courseware_and_free_access_caveats_are_preserved() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert "NOUN" in resources["d078-role-noun-crs173-study-of-religion"]["provider"]
    assert "must not be redistributed" in resources["d078-role-noun-crs173-study-of-religion"]["sourceProvenance"]["access_terms"]
    assert "free" in resources["d078-role-harvard-religious-literacy-course"]["sourceProvenance"]["access_terms"]
    assert "paid" in resources["d078-role-harvard-religious-literacy-course"]["sourceProvenance"]["access_terms"]
    assert "Britain" in resources["d078-role-openlearn-religious-diversity-course"]["sourceProvenance"]["access_terms"]
    assert "not Nigerian-specific" in resources["d078-role-cec-sociology-of-religion-video"]["sourceProvenance"]["access_terms"]


def test_projection_preserves_role_ownership_order_and_media_labels() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert [resource["sequenceOrder"] for resource in projected] == sorted(resource["sequenceOrder"] for resource in projected)
        assert len({resource["mediaType"] for resource in projected}) >= 3


def test_summary_counts_all_new_resources_and_attachments() -> None:
    ledger = build_batch()
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 8
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
    assert ledger["resource_standard"]["sequence_order_checked"] is True
