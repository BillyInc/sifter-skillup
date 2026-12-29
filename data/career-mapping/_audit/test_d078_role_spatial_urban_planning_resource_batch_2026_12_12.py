from __future__ import annotations

from build_d078_role_spatial_urban_planning_resource_batch_2026_12_12 import (
    OUTPUT_PATH,
    RESOURCES,
    TARGET_LINKS,
    build_batch,
)
from export_d078_method_aware_ui_data_2026_10_19 import _is_student_learning_resource
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import (
    GRAPH_PATH,
    _role_resource_catalog,
    apply_role_resource_enrichment,
    role_resource_closure_summary,
)
from sync_d078_role_resource_batch_to_ui_projection import UI_PROJECTION_PATH, project_role_resource_batch


def test_batch_closes_only_the_two_open_spatial_and_urban_planning_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 2
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 2}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_each_target_has_located_resources_across_formats_levels_and_nigeria() -> None:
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
        assert all(resource["url"].startswith("https://") for resource in attached)


def test_current_nigerian_policy_and_urban_planning_courseware_are_distinguished() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    policy = resources["d078-role-plan-nigeria-nudp-revised-2023"]
    assert "approved by FEC in June 2025" in policy["sourceProvenance"]["access_terms"]
    assert "replaces the 2012 edition" in policy["sourceProvenance"]["access_terms"]
    assert "land-use policy" in resources["d078-role-plan-noun-ehs413-urban-sustainable-development"]["sourceProvenance"]["locator"]
    assert "map digitisation" in resources["d078-role-plan-noun-tpm105-practical-geography"]["sourceProvenance"]["locator"]
    assert "not the official gazette" in resources["d078-role-plan-plac-nigerian-urban-regional-planning-act"]["sourceProvenance"]["access_terms"]


def test_video_and_guides_keep_direct_destinations_and_access_limitations() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert resources["d078-role-plan-unhabitat-planned-urbanization-video"]["url"] == "https://www.youtube.com/watch?v=MFHAGrCKAzk"
    assert resources["d078-role-plan-unhabitat-compact-cities-video"]["url"] == "https://www.youtube.com/watch?v=9Y9Run_COnI"
    assert "playback was not independently verified" in resources["d078-role-plan-unhabitat-planned-urbanization-video"]["sourceProvenance"]["access_terms"]
    assert "dated 2013" in resources["d078-role-plan-unhabitat-city-leaders-guide"]["sourceProvenance"]["access_terms"]


def test_spatial_bundle_teaches_map_methods_and_urban_planning_in_context() -> None:
    ledger = build_batch()
    spatial_ids = {link["resource_id"] for link in next(target for target in ledger["targets"] if target["target_id"] == "role-item:6:spatial-planning-optional")["resource_links"]}
    urban_ids = {link["resource_id"] for link in next(target for target in ledger["targets"] if target["target_id"] == "role-item:50:urban-planning-optional")["resource_links"]}

    assert {"d078-spatial-ucdavis-tutorial", "d078-spatial-qgis-training-manual", "d078-spatial-cessda-video"}.issubset(spatial_ids)
    assert {"d078-role-plan-noun-ehs413-urban-sustainable-development", "d078-role-plan-nigeria-nudp-revised-2023", "d078-role-plan-unhabitat-compact-cities-video"}.issubset(urban_ids)
    assert {
        "d078-b52-human-geography-qgis-download",
        "d078-b52-human-geography-qgis-training-manual-44",
        "d078-b52-human-geography-qgis-user-guide-44",
    }.issubset(urban_ids)
    assert "d078-area-human-geography-arcgis-spatial-analyst" not in urban_ids
    assert ledger["superseded_resource_ids_by_target"]["role-item:50:urban-planning-optional"] == [
        "d078-area-human-geography-arcgis-spatial-analyst"
    ]


def test_projection_preserves_role_ownership_and_typed_resources() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert all(resource["mediaType"] in {"book", "document", "video", "tutorial", "software"} for resource in projected)


def test_role_projection_refreshes_the_typed_resource_metadata_gate() -> None:
    ui_projection = _read_json(UI_PROJECTION_PATH)
    graph = _read_json(GRAPH_PATH)
    projected = project_role_resource_batch(ui_projection, graph, OUTPUT_PATH)
    actual_count = sum(
        _is_student_learning_resource(resource)
        for node in projected["nodes_by_id"].values()
        for resource in node.get("resources", [])
    )

    assert projected["learning_resource_metadata_gate"]["typed_student_resource_records"] == actual_count
    assert projected["learning_resource_metadata_gate"]["open_candidate_count"] == 0


def test_batch_summary_counts_all_direct_resources_and_attachments() -> None:
    ledger = build_batch()
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 2
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
    assert ledger["resource_standard"]["minimum_distinct_learning_levels"] == 2
