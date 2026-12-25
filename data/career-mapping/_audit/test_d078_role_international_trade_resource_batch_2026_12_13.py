from __future__ import annotations

from build_d078_role_international_trade_resource_batch_2026_12_13 import (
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


def test_batch_closes_only_the_five_open_trade_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 5
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 5}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_every_trade_bundle_is_ordered_multiformat_and_nigeria_aware() -> None:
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
        assert len(links) >= 5
        assert len({resource["mediaType"] for resource in attached}) >= 3
        assert len({resource["learningLevel"] for resource in attached}) >= 2
        assert any(resource["region"] in {"nigeria", "africa"} for resource in attached)
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)
        assert [resource["sequenceOrder"] for resource in attached] == sorted(resource["sequenceOrder"] for resource in attached)
        assert all(resource["url"].startswith("https://") for resource in attached)


def test_dates_access_limits_and_legal_scope_are_not_overstated() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert "2012" in resources["d078-role-trade-saylor-trade-policy-book"]["sourceProvenance"]["access_terms"]
    assert "not a current tariff briefing" in resources["d078-role-trade-wto-lets-talk-tariffs-video"]["sourceProvenance"]["access_terms"]
    assert "not a live tariff schedule" in resources["d078-role-trade-fmiti-afcfta-2025-report"]["sourceProvenance"]["access_terms"]
    assert "not a complete duty-rate schedule" in resources["d078-role-trade-ncs-valuation-guide-2026"]["sourceProvenance"]["access_terms"]
    assert "predates the 18 July circular" in resources["d078-role-trade-ncs-cet-tariff-workbook-2026"]["sourceProvenance"]["access_terms"]
    assert "not a substitute for the complete paid rulebook" in resources["d078-role-trade-icc-incoterms-introduction-2020"]["sourceProvenance"]["access_terms"]
    assert "not exhaustive or Nigeria-specific legal advice" in resources["d078-role-trade-uncitral-commercial-contracts-guide"]["sourceProvenance"]["access_terms"]
    assert "not Nigerian advice" in resources["d078-role-trade-viac-cisg-overview-video"]["sourceProvenance"]["access_terms"]
    assert "officials-only" in resources["d078-role-trade-wto-introduction-course"]["sourceProvenance"]["access_terms"]
    assert "free account" in resources["d078-role-trade-saylor-advanced-business-course"]["sourceProvenance"]["access_terms"]


def test_role_projection_keeps_sequence_and_badge_media_types() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) >= 5
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert [resource["sequenceOrder"] for resource in projected] == sorted(resource["sequenceOrder"] for resource in projected)
        assert len({resource["mediaType"] for resource in projected}) >= 3


def test_summary_counts_all_new_sources_and_attachments() -> None:
    ledger = build_batch()
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 5
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
    assert ledger["resource_standard"]["sequence_order_checked"] is True
