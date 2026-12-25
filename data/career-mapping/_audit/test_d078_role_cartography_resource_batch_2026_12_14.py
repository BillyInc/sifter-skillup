from __future__ import annotations

from build_d078_role_cartography_resource_batch_2026_12_14 import (
    OUTPUT_PATH,
    RESOURCES,
    TARGET_ID,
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


def test_cartography_batch_closes_only_the_frozen_geographer_target() -> None:
    ledger = build_batch()

    assert ledger["target_count"] == 1
    assert ledger["target_count_by_source_node_kind"] == {"role_item_candidate": 1}
    assert {target["target_id"] for target in ledger["targets"]} == {TARGET_ID}
    assert ledger["content_scope"] == "resource_links_only"
    assert ledger["status"] == "locally_prepared_not_live"
    assert ledger["targets"][0]["role_ids"] == ["role:D078:22:geographer"]
    assert ledger["targets"][0]["area_ids"] == ["D078:human-geography-population"]
    assert ledger["targets"][0]["quality_review_status"] == "closed"


def test_cartography_bundle_is_ordered_multiformat_multilevel_and_nigeria_aware() -> None:
    ledger = build_batch()
    catalog = _role_resource_catalog(_read_json(GRAPH_PATH))
    for prior_path in OUTPUT_PATH.parent.glob("d078_role_resource_enrichment_*.json"):
        if prior_path.resolve() == OUTPUT_PATH.resolve():
            continue
        catalog.update({resource["id"]: resource for resource in _read_json(prior_path)["resources"]})
    catalog.update({resource["id"]: resource for resource in ledger["resources"]})

    links = ledger["targets"][0]["resource_links"]
    attached = [catalog[link["resource_id"]] for link in links]
    assert len(links) == 10
    assert {resource["mediaType"] for resource in attached} >= {
        "book", "course", "video", "document", "software", "dataset", "tutorial",
    }
    assert {resource["learningLevel"] for resource in attached} >= {"beginner", "intermediate", "advanced"}
    assert any(resource["region"] == "nigeria" for resource in attached)
    assert all(link["locator"].strip() and len(link["locator"]) <= 130 for link in links)
    assert [resource["sequenceOrder"] for resource in attached] == sorted(resource["sequenceOrder"] for resource in attached)
    assert all(resource["url"].startswith("https://") for resource in attached)


def test_nigeria_and_open_access_caveats_are_recorded() -> None:
    resources = _role_resource_catalog(_read_json(GRAPH_PATH))
    resources.update({resource["id"]: resource for resource in RESOURCES})
    book = resources["d078-role-cartography-un-ica-open-book"]
    assert "CC BY-NC" in book["sourceProvenance"]["access_terms"]
    qgis = resources["d078-role-cartography-qgis-download"]
    assert "GNU General Public License" in qgis["sourceProvenance"]["access_terms"]
    population = resources["d078-spatial-worldpop-nigeria-v3"]
    assert "not official government statistics" in population["sourceProvenance"]["scope_note"]
    assert "CC BY 4.0" in population["sourceProvenance"]["access_terms"]
    assert "/NGA_population_v3_0_gridded.zip" in population["url"]
    assert "geospatial repository context" in resources["d078-spatial-osgof-npc-circular"]["targetName"].lower()
    assert "CC BY-NC" in resources["d078-role-cartography-uw-qgis-technical-supplement"][
        "sourceProvenance"]["access_terms"]


def test_role_projection_keeps_all_ten_links_and_ordered_media_types() -> None:
    graph = _read_json(GRAPH_PATH)
    apply_role_resource_enrichment(graph, OUTPUT_PATH)
    nodes = {node["id"]: node for node in graph.get("nodes") or [] if node.get("id")}
    projected = nodes[TARGET_ID]["resources"]

    assert len(projected) == 10
    assert all(resource["ownershipScope"] == "role" for resource in projected)
    assert [resource["sequenceOrder"] for resource in projected] == sorted(resource["sequenceOrder"] for resource in projected)
    assert len({resource["mediaType"] for resource in projected}) >= 7
    assert all(resource["url"].startswith("https://") for resource in projected)


def test_summary_counts_all_cartography_attachments() -> None:
    summary = role_resource_closure_summary(OUTPUT_PATH)

    assert summary["target_count"] == 1
    assert summary["resource_count"] == len(RESOURCES)
    assert summary["resource_attachment_count"] == len(TARGET_LINKS[TARGET_ID])
    assert summary["status"] == "locally_prepared_not_live"
