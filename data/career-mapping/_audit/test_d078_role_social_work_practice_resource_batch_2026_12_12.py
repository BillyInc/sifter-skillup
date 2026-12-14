from __future__ import annotations

from build_d078_role_social_work_practice_resource_batch_2026_12_12 import (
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


def test_batch_closes_only_the_five_open_social_work_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 5
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 5}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_each_target_has_staged_links_and_multiple_resource_types() -> None:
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


def test_action_research_uses_nigerian_courseware_and_practice_methods() -> None:
    ids = [link["resource_id"] for link in next(
        target for target in build_batch()["targets"]
        if target["target_id"] == "role-item:54:action-research-essential"
    )["resource_links"]]

    assert "d078-role-socialwork-noun-des311-action-research" in ids
    assert "d078-method3-par-reading-toolkit" in ids
    assert "d078-role-socialwork-scientific-inquiry-book" in ids
    assert "d078-b14-par-ncrm-video" in ids


def test_legal_bundle_separates_nigerian_authority_from_comparative_course() -> None:
    target = next(target for target in build_batch()["targets"] if target["target_id"] == "role-item:154:legal-requirements-in-the-social-sector-essential")
    ids = {link["resource_id"] for link in target["resource_links"]}
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert "d078-role-socialwork-nigeria-council-act" in ids
    assert "d078-role-socialwork-nigeria-alternative-care-guidelines" in ids
    assert "d078-role-socialwork-ifsw-africa-regulation-webinar" in ids
    assert "UK" in resources["d078-role-socialwork-openlearn-law"]["sourceProvenance"]["access_terms"]
    assert resources["d078-role-socialwork-nigeria-council-act"]["sourceConfidence"] == "medium"


def test_quality_bundle_has_nigeria_guidance_and_a_direct_assessment_tool() -> None:
    target = next(target for target in build_batch()["targets"] if target["target_id"] == "role-item:64:apply-quality-standards-in-social-services-essential")
    ids = {link["resource_id"] for link in target["resource_links"]}
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert "d078-role-socialwork-nigeria-alternative-care-guidelines" in ids
    assert "d078-role-socialwork-nigeria-alternative-care-implementation" in ids
    assert "d078-role-socialwork-alliance-quality-assessment-framework" in ids
    assert resources["d078-role-socialwork-alliance-quality-assessment-framework"]["url"].endswith("qaf_english.zip")


def test_projection_preserves_role_ownership_order_and_media_types() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert [resource["sequenceOrder"] for resource in projected] == sorted(resource["sequenceOrder"] for resource in projected)
        assert len({resource["mediaType"] for resource in projected}) >= 3


def test_summary_counts_every_resource_and_attachment() -> None:
    ledger = build_batch()
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 5
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
    assert ledger["resource_standard"]["sequence_order_checked"] is True
