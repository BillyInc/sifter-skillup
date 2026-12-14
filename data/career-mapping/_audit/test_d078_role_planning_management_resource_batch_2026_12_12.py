from __future__ import annotations

from build_d078_role_planning_management_resource_batch_2026_12_12 import (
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


def test_batch_closes_only_the_twelve_open_planning_and_management_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 12
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 12}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_every_bundle_has_multiple_media_types_levels_and_nigerian_sources() -> None:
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
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)


def test_nigerian_public_policy_scope_and_free_access_caveats_are_explicit() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert "August 2022" in resources["d078-role-plan-national-me-policy"]["sourceProvenance"]["access_terms"]
    assert "Federal Public Service" in resources["d078-role-plan-ohcsf-pms-policy"]["sourceProvenance"]["access_terms"]
    assert "account" in resources["d078-role-plan-ohcsf-pms-course"]["sourceProvenance"]["access_terms"]
    assert "published in 2017" in resources["d078-role-plan-noun-crd407-project-pme"]["sourceProvenance"]["access_terms"]
    assert "paid separately" in resources["d078-role-plan-pm4ngos-program-dpro-guide"]["sourceProvenance"]["access_terms"]
    assert "US-based" in resources["d078-role-plan-openstax-planning"]["sourceProvenance"]["access_terms"]


def test_project_and_programme_targets_include_distinct_open_guides_and_video() -> None:
    ledger = build_batch()
    links_by_target = {
        target["target_id"]: {link["resource_id"] for link in target["resource_links"]}
        for target in ledger["targets"]
    }

    assert "d078-role-plan-pm4ngos-project-dpro-guide" in links_by_target["role-item:10:project-management-optional"]
    assert "d078-role-plan-pm4ngos-program-dpro-guide" in links_by_target["role-item:163:manage-government-funded-programmes-optional"]
    assert "d078-role-plan-pm4ngos-project-dpro-video" in links_by_target["role-item:10:project-management-optional"]


def test_projection_keeps_role_ownership_and_resource_type_metadata() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert all(resource["mediaType"] in {"book", "document", "video", "course"} for resource in projected)
        assert all(resource["url"].startswith("https://") for resource in projected)


def test_summary_matches_batch_targets_sources_and_attachments() -> None:
    ledger = build_batch()
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 12
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
    assert ledger["resource_standard"]["minimum_distinct_media_types"] == 3
