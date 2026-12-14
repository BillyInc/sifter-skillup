from __future__ import annotations

from build_d078_role_legal_research_resource_batch_2026_12_14 import (
    CRIMINOLOGIST_TARGET_ID,
    OUTPUT_PATH,
    RESOURCES,
    SOCIOLOGIST_TARGET_ID,
    build_batch,
)
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import (
    GRAPH_PATH,
    _role_resource_catalog,
    apply_role_resource_enrichment,
    role_resource_closure_summary,
)


def test_legal_research_batch_closes_only_the_two_frozen_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 2
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 2}
    assert {target["target_id"] for target in ledger["targets"]} == {
        CRIMINOLOGIST_TARGET_ID,
        SOCIOLOGIST_TARGET_ID,
    }
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])
    criminologist = next(target for target in ledger["targets"] if target["target_id"] == CRIMINOLOGIST_TARGET_ID)
    sociologist = next(target for target in ledger["targets"] if target["target_id"] == SOCIOLOGIST_TARGET_ID)
    assert criminologist["role_ids"] == ["role:D078:1:criminologist"]
    assert criminologist["area_ids"] == ["D078:psychology-social-behaviour", "D078:sociology-social-anthropology"]
    assert sociologist["role_ids"] == ["role:D078:3:sociologist"]
    assert sociologist["area_ids"] == ["D078:sociology-social-anthropology"]


def test_bundles_are_ordered_multiformat_multilevel_and_nigeria_aware() -> None:
    ledger = build_batch()
    catalog = _role_resource_catalog(_read_json(GRAPH_PATH))
    for prior_path in OUTPUT_PATH.parent.glob("d078_role_resource_enrichment_*.json"):
        if prior_path.resolve() == OUTPUT_PATH.resolve():
            continue
        catalog.update({resource["id"]: resource for resource in _read_json(prior_path)["resources"]})
    catalog.update({resource["id"]: resource for resource in ledger["resources"]})

    for target in ledger["targets"]:
        attached = [catalog[link["resource_id"]] for link in target["resource_links"]]
        assert len(attached) == 10
        assert {resource["mediaType"] for resource in attached} >= {"document", "video", "book", "webpage"}
        assert {resource["learningLevel"] for resource in attached} >= {"beginner", "intermediate", "advanced", "expert"}
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert all(link["locator"].strip() for link in target["resource_links"])
        assert [resource["sequenceOrder"] for resource in attached] == sorted(resource["sequenceOrder"] for resource in attached)
        assert all(resource["url"].startswith("https://") for resource in attached)


def test_access_limits_and_context_currency_are_explicit() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}
    assert "2006" in resources["d078-role-sociolegal-noun-law112-methods"]["sourceProvenance"]["access_terms"]
    assert "Login/Register" in resources["d078-role-sociolegal-noun-jil447-video"]["sourceProvenance"]["access_terms"]
    assert "CC BY-NC-ND 4.0" in resources["d078-role-sociolegal-lab-workbook"]["sourceProvenance"]["access_terms"]
    assert "CC BY-NC-ND 4.0" in resources["d078-role-sociolegal-legal-social-open-book"]["sourceProvenance"]["access_terms"]
    assert "OCR errors" in resources["d078-role-sociolegal-nigerialii-library"]["sourceProvenance"]["access_terms"]
    assert "not a claim that all full texts are free" in resources["d078-role-sociolegal-nigeria-law-reporting"]["sourceProvenance"]["access_terms"]


def test_role_projection_keeps_type_order_and_exact_target_ownership() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in (CRIMINOLOGIST_TARGET_ID, SOCIOLOGIST_TARGET_ID):
        projected = nodes[target_id]["resources"]
        assert len(projected) == 10
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert [resource["sequenceOrder"] for resource in projected] == sorted(resource["sequenceOrder"] for resource in projected)
        assert {resource["mediaType"] for resource in projected} >= {"document", "video", "book", "webpage"}
        assert all(resource["url"].startswith("https://") for resource in projected)


def test_summary_counts_all_legal_research_attachments() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 2
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == 20
    assert summary["status"] == "locally_prepared_not_live"
