from __future__ import annotations

from build_d078_role_media_literature_resource_batch_2026_12_12 import (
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


def test_batch_closes_only_the_seven_open_media_and_literature_items() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 7
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 7}
    assert {target["target_id"] for target in ledger["targets"]} == set(TARGET_LINKS)
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert all(target["quality_review_status"] == "closed" for target in ledger["targets"])


def test_every_target_has_multiple_media_levels_and_local_context() -> None:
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


def test_nigerian_primary_law_and_courseware_are_directly_linked() -> None:
    resources = {resource["id"]: resource for resource in RESOURCES}
    act = resources["d078-role-media-ncc-copyright-act-2022"]
    code = resources["d078-role-media-nbc-code-sixth-edition"]
    noun = resources["d078-role-media-noun-mac324"]

    assert act["url"].startswith("https://www.copyright.gov.ng/CopyrightAct/")
    assert "Act No. 8" in act["targetName"]
    assert code["url"].startswith("https://www.nbc.gov.ng/assets/uploads/2026/")
    assert "does not grant rights to redistribute" in noun["sourceProvenance"]["access_terms"]
    assert noun["region"] == "nigeria"


def test_media_law_bundle_pairs_old_course_themes_with_current_authorities() -> None:
    target = next(target for target in build_batch()["targets"] if target["target_id"] == "role-item:31:media-law-optional")
    ids = {link["resource_id"] for link in target["resource_links"]}

    assert {
        "d078-role-media-noun-mac411",
        "d078-role-media-nigerian-press-code",
        "d078-role-media-nbc-code-sixth-edition",
        "d078-role-media-nbc-code-addendum-2026",
        "d078-role-media-nhrc-expression-advisory-2025",
        "d078-role-media-ncc-copyright-act-2022",
    }.issubset(ids)
    assert "current primary sources" in next(link["locator"] for link in target["resource_links"] if link["resource_id"] == "d078-role-media-noun-mac411")


def test_copyright_bundle_stages_concepts_then_nigerian_statute() -> None:
    target = next(target for target in build_batch()["targets"] if target["target_id"] == "role-item:114:copyright-legislation-optional")
    ids = [link["resource_id"] for link in target["resource_links"]]

    assert ids[0] == "d078-role-media-wipo-copyright-guide"
    assert ids[-1] == "d078-role-media-ncc-copyright-act-2022"
    assert "Nigerian Copyright Act" in next(link["locator"] for link in target["resource_links"] if link["resource_id"] == ids[-1])


def test_projection_preserves_role_ownership_and_sequencing() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}

    for target_id in TARGET_LINKS:
        projected = nodes[target_id]["resources"]
        assert len(projected) >= 3
        assert all(resource["ownershipScope"] == "role" for resource in projected)
        assert [resource["sequenceOrder"] for resource in projected] == sorted(resource["sequenceOrder"] for resource in projected)
        assert {resource["mediaType"] for resource in projected} >= {"book", "document", "video"}


def test_summary_counts_every_resource_and_attachment() -> None:
    ledger = build_batch()
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 7
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == sum(len(links) for links in TARGET_LINKS.values())
    assert summary["status"] == "locally_prepared_not_live"
    assert ledger["resource_standard"]["sequence_order_checked"] is True
