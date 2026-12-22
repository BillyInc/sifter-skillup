from __future__ import annotations

from build_d078_role_environmental_economics_resource_batch_2026_12_14 import (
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


def test_batch_closes_only_the_two_open_environmental_economics_targets() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 2
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 2}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_bundles_are_ordered_multiformat_multilevel_and_nigeria_aware() -> None:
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
        assert len(links) == 8
        assert {resource["mediaType"] for resource in attached} >= {"book", "course", "video", "document", "software"}
        assert {resource["learningLevel"] for resource in attached} >= {"beginner", "intermediate", "advanced"}
        assert any(resource["region"] == "nigeria" for resource in attached)
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)
        assert [resource["sequenceOrder"] for resource in attached] == sorted(resource["sequenceOrder"] for resource in attached)
        assert all(resource["url"].startswith("https://") for resource in attached)


def test_free_access_and_nigeria_scope_caveats_are_explicit() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    assert "U.S. policy and emissions examples" in resources["d078-role-env-econ-openstax-pollution-chapter"]["sourceProvenance"]["access_terms"]
    assert "optional paid certificate" in resources["d078-role-env-econ-alison-introduction-course"]["sourceProvenance"]["access_terms"]
    assert "Published 2014" in resources["d078-role-env-econ-csf-cost-benefit-video"]["sourceProvenance"]["access_terms"]
    assert "not Nigeria-specific advice" in resources["d078-role-env-econ-mit-externalities-video"]["sourceProvenance"]["access_terms"]
    assert "some assigned readings are copyrighted or may require payment" in resources["d078-role-env-econ-mit-policy-course"]["sourceProvenance"]["access_terms"]
    assert "revised 2016" in resources["d078-role-env-econ-nigeria-environment-policy-2016"]["sourceProvenance"]["access_terms"]
    assert "not monetary damages" in resources["d078-role-env-econ-world-bank-nigeria-climate-portal"]["sourceProvenance"]["access_terms"]
    report = resources["d078-role-env-econ-nigeria-ccdr-2026"]
    assert "/bitstreams/0a281033-2819-43ff-9444-7e07b8a42594/content" in report["url"]
    assert "CC BY-NC-ND 3.0 IGO" in report["sourceProvenance"]["access_terms"]
    assert "not deterministic forecasts" in report["sourceProvenance"]["access_terms"]


def test_role_projection_keeps_sequence_and_media_types() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) == 8
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert [resource["sequenceOrder"] for resource in projected] == sorted(resource["sequenceOrder"] for resource in projected)
        assert len({resource["mediaType"] for resource in projected}) >= 5


def test_summary_counts_the_new_targets_and_all_attachments() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 2
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
