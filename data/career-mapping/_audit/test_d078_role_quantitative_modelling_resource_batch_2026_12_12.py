from __future__ import annotations

from build_d078_role_quantitative_modelling_resource_batch_2026_12_12 import (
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


def test_batch_closes_only_eight_open_quantitative_role_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 8
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 8}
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


def test_nbs_data_access_and_scope_limits_are_recorded() -> None:
    ledger = build_batch()
    resources = {resource["id"]: resource for resource in ledger["resources"]}
    cpi = resources["d078-role-quant-nbs-cpi-october-2026"]
    ghs = _role_resource_catalog(_read_json(GRAPH_PATH))["d078-method3-longitudinal-nbs-panel"]

    assert ghs["accessType"] == "mixed"
    assert "registration" in ghs["sourceProvenance"]["access_terms"]
    assert any("free account" in link["locator"] for target in ledger["targets"] for link in target["resource_links"] if link["resource_id"] == ghs["id"])
    assert any("not customer transactions" in link["locator"] for target in ledger["targets"] for link in target["resource_links"] if link["resource_id"] == ghs["id"])
    assert "October 2026" in cpi["targetName"]
    assert "not household-level purchase" in cpi["sourceProvenance"]["access_terms"]
    assert cpi["sourceUrl"].endswith("/catalog/154/related-materials")


def test_marketing_analytics_includes_a_specialized_course_and_local_data() -> None:
    ledger = build_batch()
    resources = _role_resource_catalog(_read_json(GRAPH_PATH))
    for prior_path in OUTPUT_PATH.parent.glob("d078_role_resource_enrichment_*.json"):
        if prior_path.resolve() == OUTPUT_PATH.resolve():
            continue
        resources.update({resource["id"]: resource for resource in _read_json(prior_path)["resources"]})
    resources.update({resource["id"]: resource for resource in ledger["resources"]})
    target = next(row for row in ledger["targets"] if row["target_id"] == "role-item:168:marketing-analytics-optional")
    attached = [resources[link["resource_id"]] for link in target["resource_links"]]

    assert any(resource["id"] == "d078-role-quant-hubspot-marketing-reporting" for resource in attached)
    assert any(resource["region"] == "nigeria" and resource["mediaType"] == "dataset" for resource in attached)
    assert len({resource["mediaType"] for resource in attached}) >= 3


def test_quantitative_analysis_uses_nbs_gdp_rebasing_as_context_not_methods_training() -> None:
    ledger = build_batch()
    target = next(row for row in ledger["targets"] if row["target_id"] == "role-item:65:apply-statistical-analysis-techniques-optional")
    links = {link["resource_id"]: link["locator"] for link in target["resource_links"]}
    assert "d078-area-econ-nbs-gdp-rebasing-video" in links
    assert "not a quantitative-method tutorial" in links["d078-area-econ-nbs-gdp-rebasing-video"]
    assert "d078-area-econ-noun-national-income-video" not in links


def test_projection_preserves_all_eight_role_owned_bundles() -> None:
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

    assert summary["target_count"] == 8
    assert summary["resource_count"] == 2
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
