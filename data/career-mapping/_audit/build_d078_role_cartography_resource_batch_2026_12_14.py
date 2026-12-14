from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_14_cartography.json"
ACCESS_DATE = "2026-12-14"
TARGET_ID = "role-item:78:cartography-optional"


def _resource(
    resource_id: str,
    title: str,
    provider: str,
    url: str,
    media_type: str,
    level: str,
    order: int,
    locator: str,
    source_type: str,
    region: str,
    access_terms: str,
    verification: str,
    source_url: str,
) -> dict[str, Any]:
    return {
        "id": resource_id,
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": title,
        "provider": provider,
        "region": region,
        "accessType": "free",
        "mediaType": media_type,
        "learningLevel": level,
        "sequenceOrder": order,
        "url": url,
        "sourceUrl": source_url,
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": resource_id,
            "source_type": source_type,
            "locator": locator,
            "access_terms": access_terms,
            "accessed_on": ACCESS_DATE,
            "verification_status": verification,
        },
    }


RESOURCES = [
    _resource(
        "d078-role-cartography-un-ica-open-book",
        "Mapping for a Sustainable World: UN–ICA Cartography Textbook (English PDF)",
        "United Nations and International Cartographic Association",
        "https://digitallibrary.un.org/record/3898826/files/MappingforaSustainableWorld20210603.pdf?ln=en",
        "book", "beginner", 10,
        "Read the sections on map purpose, scale, projection, visual hierarchy and thematic-map choice.",
        "open cartography textbook PDF", "global",
        "Free 64 MB English PDF; the book is open access under CC BY-NC. Follow its attribution and non-commercial reuse terms.",
        "UN Digital Library record confirms the English public PDF; ICA describes the book's cartographic content and CC BY-NC terms.",
        "https://digitallibrary.un.org/record/3898826?ln=en",
    ),
    _resource(
        "d078-role-cartography-qgis-download",
        "QGIS Desktop: Free Open-Source Mapping Software",
        "QGIS Project",
        "https://qgis.org/download/",
        "software", "beginner", 30,
        "Install QGIS from the official project page; choose the long-term release if stability is preferred.",
        "official open-source GIS software download", "global",
        "QGIS is free of charge from QGIS.org and released under the GNU General Public License.",
        "The QGIS download page states the software is free and lists current and long-term releases.",
        "https://qgis.org/download/",
    ),
    _resource(
        "d078-role-cartography-qgis-beginner-video",
        "Learn GIS: QGIS Full Course for Beginners (Video)",
        "Matt Forrest, YouTube",
        "https://www.youtube.com/watch?v=SovdBaus7pM",
        "video", "beginner", 50,
        "Follow the free video from project setup and data layers to map styling, print layouts and spatial tools.",
        "public beginner QGIS video course", "global",
        "Free public YouTube video, published 2024; ads, account prompts or regional availability may vary, and software screens can change.",
        "Video listing provides the course title, publication date and chapter sequence from setup through map export and analysis.",
        "https://www.youtube.com/watch?v=SovdBaus7pM",
    ),
    _resource(
        "d078-role-cartography-qgis-basic-map-course",
        "QGIS Training Manual: Creating and Exploring a Basic Map",
        "QGIS Documentation Project",
        "https://docs.qgis.org/3.44/en/docs/training_manual/basic_map/index.html",
        "course", "beginner", 55,
        "Work through the guided first-layer and symbology lessons, then complete the included practice tasks.",
        "official open QGIS course module", "global",
        "Free public QGIS training module with guided lessons and exercises; the linked manual version is QGIS 3.44 LTR.",
        "Official QGIS 3.44 manual lists beginner lessons for map setup, layers, navigation and symbology, plus exercises.",
        "https://docs.qgis.org/3.44/en/docs/training_manual/index.html",
    ),
    _resource(
        "d078-role-cartography-qgis-vector-classification",
        "QGIS Training Manual: Classifying Vector Data",
        "QGIS Documentation Project",
        "https://docs.qgis.org/3.44/en/docs/training_manual/vector_classification/index.html",
        "document", "intermediate", 70,
        "Practise attribute joins, labels and class breaks; compare how different classifications alter the map's message.",
        "official QGIS thematic-mapping guide", "global",
        "Free public QGIS training chapter with beginner, moderate and advanced lessons; use its principles with local data.",
        "Official QGIS 3.44 chapter covers attributes, labels, nominal and ratio classification, and rule-based styling.",
        "https://docs.qgis.org/3.44/en/docs/training_manual/vector_classification/index.html",
    ),
    _resource(
        "d078-role-cartography-uw-qgis-technical-supplement",
        "Mapping for a Sustainable World: QGIS Technical Supplement v2.0",
        "University of Wisconsin Cartography Lab",
        "https://github.com/uwcartlab/MappingSDGsTechnicalSupplement/tree/main/1_Choropleth",
        "tutorial", "advanced", 80,
        "Follow the choropleth workflow from data cleaning and classification through labels, layout, export and advanced styling.",
        "open QGIS cartographic design tutorial series", "global",
        "Free tutorials for personal/classroom use under CC BY-NC; examples use SDG data, so substitute Nigeria data and retain source caveats.",
        "The 2025 repository README documents the v2.0 sequence, advanced layout lessons, open-source QGIS use and CC BY-NC terms.",
        "https://github.com/uwcartlab/MappingSDGsTechnicalSupplement/blob/main/README.md",
    ),
    _resource(
        "d078-role-cartography-map-design-video",
        "Make a Static Map with QGIS: Accessible Design and Print Layout (Video)",
        "Rebecca Seifried, UMass Amherst Libraries, YouTube",
        "https://www.youtube.com/watch?v=sD93_VGVXzs",
        "video", "advanced", 90,
        "Review color accessibility, map elements and ethical choices, then follow the Print Layout export demonstration.",
        "university geospatial-library cartography workshop video", "global",
        "Free public YouTube workshop, recorded 2023; interface details may differ from current QGIS, while design principles remain applicable.",
        "Video listing identifies the UMass Amherst workshop, design topics, QGIS Print Layout walkthrough and export demonstration.",
        "https://www.youtube.com/watch?v=sD93_VGVXzs",
    ),
    _resource(
        "d078-role-cartography-qgis-print-layout-guide",
        "QGIS Training Manual: Laying out and Exporting Maps",
        "QGIS Documentation Project",
        "https://docs.qgis.org/3.44/en/docs/training_manual/map_composer/index.html",
        "document", "advanced", 100,
        "Finish with a legible print layout: map frame, title, legend, scale bar, dynamic elements and export.",
        "official QGIS map-layout reference and exercises", "global",
        "Free public QGIS 3.44 training chapter; basic and moderate lessons lead into a dynamic print layout exercise.",
        "Official QGIS manual lists basic composition, title, legend, export and dynamic-layout lessons.",
        "https://docs.qgis.org/3.44/en/docs/training_manual/map_composer/index.html",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    TARGET_ID: [
        ("d078-role-cartography-un-ica-open-book", "Build cartographic judgement before selecting a map design."),
        ("d078-role-cartography-qgis-download", "Install the free mapping tool used in the practical lessons."),
        ("d078-spatial-osgof-npc-circular", "Ground the Nigeria data search in the federal geospatial-data pathway."),
        ("d078-role-cartography-qgis-beginner-video", "See a complete guided QGIS workflow before practising."),
        ("d078-role-cartography-qgis-basic-map-course", "Practise layers and visual styling with the official beginner manual."),
        ("d078-spatial-worldpop-nigeria-v3", "Use a Nigeria-specific population raster while preserving its model caveats."),
        ("d078-role-cartography-qgis-vector-classification", "Practise classification, labeling and thematic symbology."),
        ("d078-role-cartography-uw-qgis-technical-supplement", "Create a thematic map using a detailed, reproducible design tutorial."),
        ("d078-role-cartography-map-design-video", "Study accessible design and follow a print-layout demonstration."),
        ("d078-role-cartography-qgis-print-layout-guide", "Refine map elements and export a final print-ready layout."),
    ]
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Cartography resources require the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Cartography resources require domain and area link closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if TARGET_ID not in inventory_by_id or inventory_by_id[TARGET_ID].get("source_node_kind") != "role_item_candidate":
        raise ValueError("Cartography batch target is outside the frozen role-item inventory")

    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_14_CARTOGRAPHY"
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if TARGET_ID not in open_target_ids | closed_by_this_batch:
        raise ValueError("Cartography target is not open in current role coverage")

    catalog = _role_resource_catalog(graph)
    for ledger_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        if ledger_path.resolve() == OUTPUT_PATH.resolve():
            continue
        prior_ledger = _read_json(ledger_path)
        for resource in prior_ledger.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Prior role resource ID has conflicting URLs: {resource_id}")
            catalog.setdefault(resource_id, resource)

    resource_ids = [resource["id"] for resource in RESOURCES]
    resource_urls = [resource["url"] for resource in RESOURCES]
    existing_urls = {str(resource.get("url") or "") for resource in catalog.values()}
    if len(resource_ids) != len(set(resource_ids)) or set(resource_ids).intersection(catalog):
        raise ValueError("Cartography batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Cartography batch repeats an existing or duplicate source URL")

    resources_by_id = {**catalog, **{resource["id"]: resource for resource in RESOURCES}}
    links = TARGET_LINKS[TARGET_ID]
    linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
    if len(links) < 5 or len({resource["mediaType"] for resource in linked_resources}) < 3:
        raise ValueError("Cartography target lacks sufficient links or media diversity")
    if len({resource["learningLevel"] for resource in linked_resources}) < 3:
        raise ValueError("Cartography target lacks beginner-to-advanced progression")
    if not any(resource["region"] == "nigeria" for resource in linked_resources):
        raise ValueError("Cartography target lacks a Nigeria-specific learning resource")
    orders = [resource["sequenceOrder"] for resource in linked_resources]
    if orders != sorted(orders) or len(orders) != len(set(orders)):
        raise ValueError("Cartography resources are not strictly sequenced")
    if any(not locator.strip() or len(locator) > 130 for _, locator in links):
        raise ValueError("Cartography target contains an empty or overlength source locator")

    expected = inventory_by_id[TARGET_ID]
    target = {
        "target_id": TARGET_ID,
        "target_name": expected["target_name"],
        "role_ids": expected["role_ids"],
        "area_ids": expected["area_ids"],
        "quality_review_status": "closed",
        "quality_reviewed_on": ACCESS_DATE,
        "nigeria_context_required": True,
        "resource_links": [
            {"resource_id": resource_id, "locator": locator}
            for resource_id, locator in links
        ],
    }
    if not set(resource_ids).issubset({resource_id for resource_id, _ in links}):
        raise ValueError("Cartography batch has unused or missing source records")

    return {
        "schema_version": 1,
        "batch_id": batch_id,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "target_count": 1,
        "target_count_by_source_node_kind": {"role_item_candidate": 1},
        "resource_standard": {
            "minimum_links_per_target": 5,
            "minimum_distinct_media_types": 3,
            "minimum_distinct_learning_levels": 3,
            "nigeria_context_required": True,
            "all_targets_have_source_locator": True,
            "sequence_order_checked": True,
        },
        "sources_reused_from": [
            "UN–ICA open cartography book and official QGIS training/documentation",
            "University of Wisconsin QGIS Technical Supplement and map-design workshop video",
            "WorldPop Nigeria population-grid dataset and Nigeria federal geospatial circular",
        ],
        "targets": [target],
        "resources": RESOURCES,
    }


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "batch_id": ledger["batch_id"],
        "target_count": ledger["target_count"],
        "resource_count": len(ledger["resources"]),
        "attachment_count": sum(len(target["resource_links"]) for target in ledger["targets"]),
        "output": str(OUTPUT_PATH.relative_to(AUDIT_DIR.parent.parent.parent)),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
