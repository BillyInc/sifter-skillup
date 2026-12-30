from __future__ import annotations

from build_d078_role_finance_economics_resource_batch_2026_12_12 import (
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


def test_batch_closes_only_fourteen_finance_and_economics_role_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 14
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 14}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_each_bundle_has_varied_media_levels_and_nigerian_evidence() -> None:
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
        assert all(link["locator"].strip() for link in target["resource_links"])


def test_market_analysis_uses_the_verified_direct_nbs_video_instead_of_gated_noun_lessons() -> None:
    ledger = build_batch()
    for target_id in ("role-item:165:market-analysis-essential", "role-item:60:analyse-market-financial-trends-optional"):
        target = next(row for row in ledger["targets"] if row["target_id"] == target_id)
        resource_ids = {link["resource_id"] for link in target["resource_links"]}
        assert "d078-area-econ-nbs-gdp-rebasing-video" in resource_ids
        assert "d078-area-econ-noun-national-income-video" not in resource_ids
        assert all("GDP Rebasing" in link["locator"] for link in target["resource_links"] if link["resource_id"] == "d078-area-econ-nbs-gdp-rebasing-video")


def test_new_finance_video_links_are_direct_and_source_attributed() -> None:
    ledger = build_batch()
    resources = {resource["id"]: resource for resource in ledger["resources"]}

    for resource_id in (
        "d078-role-finance-cfi-three-statement-video",
        "d078-role-finance-fed-capital-markets-video",
        "d078-role-finance-ngx-investor-education-video",
    ):
        resource = resources[resource_id]
        assert resource["mediaType"] == "video"
        assert resource["url"].startswith("https://www.youtube.com/watch?v=")
        assert resource["sourceProvenance"]["verification_status"]

    assert resources["d078-role-finance-ngx-investor-education-video"]["region"] == "nigeria"
    assert resources["d078-role-finance-fed-capital-markets-video"]["sourceUrl"].startswith(
        "https://www.federalreserveeducation.org/"
    )


def test_target_locators_are_source_locations_not_teaching_copy() -> None:
    ledger = build_batch()

    for target in ledger["targets"]:
        for link in target["resource_links"]:
            locator = link["locator"]
            assert len(locator) <= 130
            assert not locator.startswith(("Use ", "Watch ", "Study ", "Apply ", "Learn "))


def test_projection_preserves_role_owned_resource_bundles() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        resources = nodes[target_id]["resources"]
        assert len(resources) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in resources)
        assert all(resource["url"].startswith("https://") for resource in resources)


def test_batch_closure_summary_matches_ledger() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 14
    assert summary["resource_count"] == len(build_batch()["resources"])
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
