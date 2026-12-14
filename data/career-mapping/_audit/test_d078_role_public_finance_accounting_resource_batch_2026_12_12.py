from __future__ import annotations

from build_d078_role_public_finance_accounting_resource_batch_2026_12_12 import (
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


def test_batch_closes_only_seven_open_public_finance_and_accounting_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 7
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 7}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_bundles_have_media_variety_levels_locators_and_nigerian_evidence() -> None:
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
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in target["resource_links"])


def test_current_tax_laws_and_nigerian_sources_are_explicit() -> None:
    ledger = build_batch()
    resources = {resource["id"]: resource for resource in ledger["resources"]}

    assert "2025" in resources["d078-role-pf-nrs-tax-administration-act-2025"]["targetName"]
    assert "1 January 2026" in resources["d078-role-pf-nrs-tax-administration-act-2025"]["sourceProvenance"]["locator"]
    assert "Official Gazette" in resources["d078-role-pf-nigeria-tax-act-2025-gazette"]["targetName"]
    assert "not current tax-law guidance" in resources["d078-role-pf-noun-eco440-tax-fiscal-policy"]["sourceProvenance"]["access_terms"]
    assert "login" in resources["d078-role-pf-noun-bfn411-video-course"]["sourceProvenance"]["access_terms"]
    assert resources["d078-role-pf-noun-bfn411-video-course"]["accessType"] == "mixed"


def test_audit_bundle_separates_nigerian_rules_from_international_standards() -> None:
    ledger = build_batch()
    catalog = _role_resource_catalog(_read_json(GRAPH_PATH))
    catalog.update({resource["id"]: resource for resource in ledger["resources"]})
    target = next(row for row in ledger["targets"] if row["target_id"] == "role-item:69:audit-techniques-optional")
    attached = [catalog[link["resource_id"]] for link in target["resource_links"]]

    assert any(resource["region"] == "nigeria" and "Audit Regulations" in resource["targetName"] for resource in attached)
    assert any(resource["region"] == "global" and resource["id"] == "d078-role-pf-iaasb-current-standards-index" for resource in attached)
    assert any(resource["mediaType"] == "video" for resource in attached)


def test_projection_preserves_seven_role_owned_bundles() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        resources = nodes[target_id]["resources"]
        assert len(resources) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in resources)
        assert all(resource["url"].startswith("https://") for resource in resources)


def test_batch_summary_matches_target_link_counts() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 7
    assert summary["resource_count"] == 16
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
