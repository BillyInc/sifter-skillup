from __future__ import annotations

from build_d078_role_research_proposal_reporting_resource_batch_2026_12_12 import (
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


def test_batch_closes_only_the_five_open_research_and_reporting_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 5
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 5}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_every_target_has_located_links_across_types_levels_and_nigeria_context() -> None:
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


def test_nigerian_courseware_links_research_reports_and_proposals_directly() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}
    noun = resources["d078-role-research-noun-des311-methodology"]

    assert noun["url"].startswith("https://nou.edu.ng/coursewarecontent/")
    assert noun["mediaType"] == "document"
    assert noun["region"] == "nigeria"
    assert "proposal" in noun["sourceProvenance"]["locator"].casefold()
    assert "redistribution rights" in noun["sourceProvenance"]["access_terms"]


def test_proposal_bundle_uses_social_science_guides_and_two_direct_videos() -> None:
    proposal_ids = {
        link["resource_id"]
        for target in build_batch()["targets"]
        if target["target_id"] == "role-item:52:write-research-proposals-optional"
        for link in target["resource_links"]
    }

    assert {
        "d078-role-research-ubc-proposal-components",
        "d078-role-research-um-proposal-video",
        "d078-role-research-fccu-grant-proposal-video",
        "d078-role-research-noun-des311-methodology",
    }.issubset(proposal_ids)
    resources = {resource["id"]: resource for resource in RESOURCES}
    assert resources["d078-role-research-um-proposal-video"]["url"] == "https://www.youtube.com/watch?v=j-dKeU3RbbM"
    assert resources["d078-role-research-fccu-grant-proposal-video"]["url"] == "https://www.youtube.com/watch?v=sI5bzl58ePI"
    assert all("playback was not independently verified" in resources[resource_id]["sourceProvenance"]["access_terms"] for resource_id in (
        "d078-role-research-um-proposal-video",
        "d078-role-research-fccu-grant-proposal-video",
    ))


def test_reporting_bundle_is_direct_and_has_document_book_and_video_formats() -> None:
    ledger = build_batch()
    target = next(target for target in ledger["targets"] if target["target_id"] == "role-item:107:write-work-related-reports-essential")
    catalog = _role_resource_catalog(_read_json(GRAPH_PATH))
    catalog.update({resource["id"]: resource for resource in RESOURCES})
    attached = [catalog[link["resource_id"]] for link in target["resource_links"]]

    assert {resource["mediaType"] for resource in attached} >= {"book", "document", "video"}
    assert "d078-role-research-iitm-report-writing-video" in {resource["id"] for resource in attached}
    assert "d078-role-research-ubc-effective-academic-writing" in {resource["id"] for resource in attached}
    assert "Modules 3-4" in next(link["locator"] for link in target["resource_links"] if link["resource_id"] == "d078-role-research-noun-des311-methodology")


def test_multidisciplinary_bundle_includes_method_comparison_and_advanced_synthesis() -> None:
    target = next(target for target in build_batch()["targets"] if target["target_id"] == "role-item:8:multidisciplinary-research-optional")
    resource_ids = {link["resource_id"] for link in target["resource_links"]}

    assert "d078-role-research-ncrm-methods-transcript" in resource_ids
    assert "d078-role-research-ncrm-cumulative-knowledge-video" in resource_ids
    methods = next(resource for resource in RESOURCES if resource["id"] == "d078-role-research-ncrm-methods-transcript")
    assert "mixed methods" in methods["sourceProvenance"]["locator"]
    assert "mixed-method evidence" in next(link["locator"] for link in target["resource_links"] if link["resource_id"] == methods["id"])


def test_projection_preserves_role_ownership_types_and_learning_sequence() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        sequences = [resource["sequenceOrder"] for resource in projected]
        assert sequences == sorted(sequences)
        assert {resource["mediaType"] for resource in projected} >= {"book", "document", "video"}


def test_batch_summary_counts_all_new_resources_and_attachments() -> None:
    ledger = build_batch()
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 5
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
    assert ledger["resource_standard"]["minimum_distinct_learning_levels"] == 2
