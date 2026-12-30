from __future__ import annotations

from build_d078_role_political_international_resource_batch_2026_12_14 import (
    CAMPAIGN_LINKS,
    EUROPEAN_INTEGRATION_ID,
    EUROPEAN_LINKS,
    EUROPEAN_POLITICAL_STUDIES_IDS,
    FOREIGN_AFFAIRS_ID,
    FOREIGN_AFFAIRS_LINKS,
    INTERNATIONAL_SECURITY_ID,
    NIGERIA_CONTEXT_REQUIRED,
    OUTPUT_PATH,
    POLITICAL_CAMPAIGNING_ID,
    RESOURCES,
    SECURITY_LINKS,
    TARGET_LINKS,
    build_batch,
)
from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, ROLE_INVENTORY_PATH, apply_role_resource_enrichment
from sync_d078_role_resource_batch_to_ui_projection import project_role_resource_batch


def _ordered_links(links: list[tuple[str, str]]) -> list[tuple[str, str]]:
    resources = {resource["id"]: resource for resource in RESOURCES}
    return sorted(links, key=lambda link: (resources[link[0]]["sequenceOrder"], link[0]))


def test_batch_closes_only_six_frozen_open_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 6
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 6}
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])
    assert all(target["quality_reviewed_on"] == "2026-12-14" for target in ledger["targets"])


def test_each_bundle_is_multiformat_multilevel_and_ordered() -> None:
    ledger = build_batch()
    resources = {resource["id"]: resource for resource in ledger["resources"]}

    assert len(EUROPEAN_POLITICAL_STUDIES_IDS) == 2
    assert EUROPEAN_INTEGRATION_ID in TARGET_LINKS
    assert len(EUROPEAN_LINKS) == len(FOREIGN_AFFAIRS_LINKS) == len(SECURITY_LINKS) == len(CAMPAIGN_LINKS) == 10

    for target in ledger["targets"]:
        links = target["resource_links"]
        attached = [resources[link["resource_id"]] for link in links]
        assert len(links) == 10
        assert len({link["resource_id"] for link in links}) == 10
        assert len({resource["mediaType"] for resource in attached}) >= 4
        assert {"beginner", "intermediate", "advanced", "expert"} <= {
            resource["learningLevel"] for resource in attached
        }
        assert any(resource["region"] == "nigeria" for resource in attached) is NIGERIA_CONTEXT_REQUIRED.get(
            target["target_id"], False
        )
        assert [resource["sequenceOrder"] for resource in attached] == sorted(
            resource["sequenceOrder"] for resource in attached
        )
        assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)
        assert all(resource["url"].startswith("https://") for resource in attached)


def test_access_and_context_limits_are_explicit() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}

    mooc_terms = resources["d078-role-politics-eu-international-affairs-mooc"]["sourceProvenance"]["access_terms"].lower()
    assert "free to audit" in mooc_terms and "certificate" in mooc_terms and "paid" in mooc_terms
    assert "Login/Register" in resources["d078-role-politics-noun-nigeria-foreign-policy-videos"]["sourceProvenance"]["access_terms"]
    assert "CC BY-NC 4.0" in resources["d078-role-politics-nigeria-foreign-policy-open-article-2023"]["sourceProvenance"]["access_terms"]
    assert "2026" in resources["d078-role-politics-inec-party-regulations-2026"]["sourceProvenance"]["access_terms"]
    finance_terms = resources["d078-role-politics-idea-political-finance-database"]["sourceProvenance"]["access_terms"].lower()
    assert "not compliance" in finance_terms and "may lag" in finance_terms
    security_terms = resources["d078-role-security-unssc-pki-fundamentals-non-un"]["sourceProvenance"]["access_terms"].lower()
    assert "peacekeeping-intelligence" in security_terms and "law-enforcement intelligence" in security_terms


def test_role_graph_projection_assigns_exact_target_owned_resources() -> None:
    graph = _read_json(GRAPH_PATH)
    inventory = _read_json(ROLE_INVENTORY_PATH)
    projected = apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in projected.get("nodes") or [] if node.get("id")}
    inventory_by_id = {row["target_id"]: row for row in inventory["targets"]}
    resources = {resource["id"]: resource for resource in RESOURCES}

    for target_id, links in TARGET_LINKS.items():
        node = nodes[target_id]
        projected_resources = {resource["id"]: resource for resource in node.get("resources") or []}
        for resource_id, _ in links:
            assert resource_id in projected_resources
            projected_resource = projected_resources[resource_id]
            assert projected_resource["ownershipScope"] == "role"
            expected_role_ids = inventory_by_id[target_id]["role_ids"]
            expected_role_id = expected_role_ids[0] if len(expected_role_ids) == 1 else None
            assert projected_resource["roleId"] == expected_role_id
            assert projected_resource["mediaType"] == resources[resource_id]["mediaType"]

    assert len(inventory_by_id[EUROPEAN_INTEGRATION_ID]["role_ids"]) == 2
    assert nodes[EUROPEAN_INTEGRATION_ID]["resources"][0]["roleId"] is None


def test_student_projection_contains_each_typed_ordered_bundle() -> None:
    ui_projection = _read_json(
        OUTPUT_PATH.parents[3] / "src" / "data" / "d078MethodAwareUiData.json"
    )
    graph = _read_json(GRAPH_PATH)
    projected = project_role_resource_batch(ui_projection, graph, OUTPUT_PATH)
    ui_nodes = projected["nodes_by_id"]

    for target_id, links in TARGET_LINKS.items():
        node_resources = ui_nodes[target_id]["resources"]
        projected_by_id = {resource["id"]: resource for resource in node_resources}
        attached = [projected_by_id[resource_id] for resource_id, _ in _ordered_links(links)]
        assert len(attached) == 10
        assert all(resource["ownershipScope"] == "role" for resource in attached)
        assert [(resource["sequenceOrder"], resource["id"]) for resource in attached] == sorted(
            (resource["sequenceOrder"], resource["id"]) for resource in attached
        )
        assert {"video", "document", "book"} <= {resource["mediaType"] for resource in attached}
        assert len(ui_nodes[target_id]["learning_resource_ids"]) >= 10


def test_projection_replaces_stale_url_only_for_the_same_reviewed_source_identity() -> None:
    ui_projection = _read_json(
        OUTPUT_PATH.parents[3] / "src" / "data" / "d078MethodAwareUiData.json"
    )
    graph = _read_json(GRAPH_PATH)
    stale_resource = next(
        resource for resource in ui_projection["nodes_by_id"][POLITICAL_CAMPAIGNING_ID]["resources"]
        if resource.get("id") == "d078-role-politics-ndi-campaign-skills-handbook"
    )
    stale_resource["url"] = "https://www.ndi.org/sites/default/files/sites/default/files/Campaign%20Skills%20Handbook_EN_0.pdf"
    stale_resource["sourceUrl"] = stale_resource["url"]

    projected = project_role_resource_batch(ui_projection, graph, OUTPUT_PATH)
    corrected_resource = next(
        resource for resource in projected["nodes_by_id"][POLITICAL_CAMPAIGNING_ID]["resources"]
        if resource.get("id") == "d078-role-politics-ndi-campaign-skills-handbook"
    )
    assert corrected_resource["url"] == "https://www.ndi.org/sites/default/files/Campaign%20Skills%20Handbook_EN.pdf"
