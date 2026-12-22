from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    AUDIT_DIR,
    DOMAIN_INVENTORY_PATH,
    _domain_resource_catalog,
    _read_json,
)


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_07_human_geography.json"
AREA_ID = "D078:human-geography-population"
REVIEW_DATE = "2026-12-07"


def _resource(
    resource_id: str,
    title: str,
    provider: str,
    url: str,
    media_type: str,
    level: str,
    region: str,
    access: str,
    locator: str,
    source_type: str,
    access_terms: str,
    verification: str,
    order: int,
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
        "accessType": access,
        "mediaType": media_type,
        "learningLevel": level,
        "sequenceOrder": order,
        "url": url,
        "sourceUrl": url,
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": resource_id,
            "source_type": source_type,
            "locator": locator,
            "access_terms": access_terms,
            "accessed_on": REVIEW_DATE,
            "verification_status": verification,
        },
    }


NEW_RESOURCES = [
    _resource(
        "d078-area-human-geography-arcgis-spatial-analyst",
        "Esri ArcGIS Spatial Analyst: product and license information",
        "Esri",
        "https://www.esri.com/en-us/arcgis/products/arcgis-spatial-analyst/overview",
        "software",
        "intermediate",
        "global",
        "paid",
        "Product overview and purchase/licence section; identifies raster analysis, suitability modelling, density, spatial patterns and extension licensing.",
        "official GIS software product and license page",
        "Spatial Analyst is a licensed extension and Esri states the product is included with a Professional Plus user-type license; do not imply that a free license is available.",
        "official_esri_product_page_and_current_license_notice_checked",
        40,
    ),
    _resource(
        "d078-area-human-geography-arcgis-analyst-guide",
        "ArcGIS Pro documentation: Get started with Spatial Analyst",
        "Esri ArcGIS Pro Documentation",
        "https://pro.arcgis.com/en/pro-app/3.4/help/analysis/spatial-analyst/basics/get-started-with-spatial-analyst-in-arcgis-pro.htm",
        "document",
        "advanced",
        "global",
        "free",
        "Introduction and toolset summary for raster/vector analysis, suitability, interpolation, hydrology and statistical analysis; the page marks the capabilities as requiring a Spatial Analyst license.",
        "official GIS software technical documentation",
        "Documentation is publicly readable; using Spatial Analyst tools requires the relevant Esri license.",
        "official_esri_documentation_opened_and_license_requirement_checked",
        41,
    ),
    _resource(
        "d078-area-human-geography-arcgis-video",
        "Esri video: ArcGIS Spatial Analyst overview",
        "Esri",
        "https://www.youtube.com/watch?v=_SBLBkP9O9I",
        "video",
        "beginner",
        "global",
        "free",
        "Esri overview of Spatial Analyst modelling, visualization and statistical-analysis capabilities; older video, so pair it with current documentation and license details.",
        "official GIS software training video",
        "Free public Esri YouTube video; it predates current ArcGIS Pro licensing and should not be treated as current product/pricing guidance.",
        "official_esri_video_listing_and_description_checked_playback_not_independently_verified",
        42,
    ),
    _resource(
        "d078-area-human-geography-geoda-software",
        "GeoDa: free spatial data science software and downloads",
        "GeoDa Center / University of Chicago Center for Spatial Data Science",
        "https://geodacenter.github.io/download/",
        "software",
        "beginner",
        "global",
        "free",
        "Download page lists current GeoDa release and Windows, macOS and Linux builds; the project identifies GeoDa as free/open-source software under GPL v3.",
        "official open-source spatial software download page",
        "Free software under GPL v3; check the current release notes and platform requirements before installing.",
        "official_geoda_download_page_and_release_license_information_checked",
        43,
    ),
    _resource(
        "d078-area-human-geography-geopandas-install",
        "GeoPandas installation and software requirements",
        "GeoPandas project",
        "https://geopandas.org/en/stable/getting_started/install.html",
        "software",
        "beginner",
        "global",
        "free",
        "Installation instructions for conda/conda-forge, pip and dependencies; the project recommends conda to reduce geospatial dependency problems.",
        "official open-source Python software documentation",
        "Free open-source software and documentation; local Python and geospatial dependencies are required.",
        "official_geopandas_installation_docs_opened_and_dependency_advice_checked",
        44,
    ),
    _resource(
        "d078-area-human-geography-geopandas-intro",
        "GeoPandas getting-started tutorial",
        "GeoPandas project",
        "https://docs.geopandas.org/en/stable/getting_started/introduction.html",
        "tutorial",
        "beginner",
        "global",
        "free",
        "Introduction tutorial: read/write vector files, GeoDataFrame/GeoSeries, geometry relations, map plotting and spatial operations.",
        "official open-source geospatial Python tutorial",
        "Free online tutorial; example data are not Nigerian and should be replaced with documented Nigerian boundaries/population data for local analysis.",
        "official_geopandas_tutorial_opened_and_examples_checked",
        45,
    ),
    _resource(
        "d078-area-human-geography-geopandas-user-guide",
        "GeoPandas user guide: projections, maps and spatial joins",
        "GeoPandas project",
        "https://geopandas.org/en/stable/docs/user_guide.html",
        "document",
        "intermediate",
        "global",
        "free",
        "User-guide sections for reading/writing spatial data, CRS/projections, map-making, spatial joins, aggregation, geometric operations and indexing.",
        "official open-source geospatial Python documentation",
        "Free documentation; follow the versioned stable guide and use the companion installation instructions for compatible dependencies.",
        "official_geopandas_user_guide_opened_and_topic_index_checked",
        46,
    ),
    _resource(
        "d078-area-human-geography-pysal-esda-install",
        "PySAL ESDA: installation and exploratory spatial analysis software",
        "PySAL project",
        "https://esda.readthedocs.io/en/latest/installation.html",
        "software",
        "intermediate",
        "global",
        "free",
        "Official ESDA installation page; covers released PyPI and conda-forge packages and distinguishes development installs from stable releases.",
        "official open-source spatial-statistics software documentation",
        "Free open-source Python package; requires a Python environment and compatible spatial-data dependencies.",
        "official_pysal_esda_installation_docs_opened_and_install_commands_checked",
        47,
    ),
    _resource(
        "d078-area-human-geography-pysal-esda-local-moran",
        "PySAL ESDA: Local Spatial Autocorrelation with Moran’s I",
        "PySAL project",
        "https://pysal.org/esda/stable/user-guide/local_spatial_autocorrelation.html",
        "tutorial",
        "advanced",
        "global",
        "free",
        "Worked notebook for spatial weights, local Moran’s I, permutation inference, Moran scatterplots and LISA cluster/outlier mapping.",
        "official open-source spatial-statistics tutorial",
        "Free online tutorial and open-source package; understand spatial weights and multiple-testing/inference cautions before interpreting local clusters.",
        "official_pysal_tutorial_opened_and_code_and_inference_topics_checked",
        48,
    ),
]


TARGET_GROUPS = {
    "area:d078-human-geography-population": "AREA_OVERVIEW",
    "area_enrichment_item:d078-human-geography-geographical-random-forest": "RANDOM_FOREST",
    "area_enrichment_item:d078-human-geography-population-census-survey-admin-appraisal": "CENSUS_APPRAISAL",
    "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection": "PROJECTIONS",
    "area_enrichment_item:d078-human-geography-population-migration-urbanisation-interpretation": "MIGRATION",
    "area_enrichment_item:d078-human-geography-population-population-measures": "POPULATION_MEASURES",
    "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool": "QGIS",
    "area_enrichment_item:d078-human-geography-population-spatial-analysis-method": "SPATIAL_ANALYSIS",
    "area_enrichment_item:d078-human-geography-population-spatial-concepts-and-place": "PLACE_SCALE",
    "area_enrichment_item:d078-human-geography-population-spatial-data-provenance-scale": "PROVENANCE",
    "area_enrichment_item:d078-human-geography-population-spatial-pattern-communication": "COMMUNICATION",
    "area-task:d078-human-geography-population-core-task-family": "AREA_OVERVIEW",
    "area-task:d078-human-geography-population-population-change": "POPULATION_MEASURES",
    "area-task:d078-human-geography-population-spatial-patterns": "SPATIAL_ANALYSIS",
    "area_tool_option:d078-hg-tool-arcgis-spatial-analyst": "ARCGIS",
    "area_tool_option:d078-hg-tool-geoda": "GEODA",
    "area_tool_option:d078-hg-tool-geopandas": "GEOPANDAS",
    "area_tool_option:d078-hg-tool-pysal-esda": "PYSAL_ESDA",
}


GROUP_RESOURCES = {
    "AREA_OVERVIEW": ["d078-spatial-ucdavis-tutorial", "d078-spatial-qgis-training-manual", "d078-spatial-cessda-video", "d078-b27-nigeria-boundaries"],
    "RANDOM_FOREST": ["d078-spatial-pysal-models", "d078-spatial-worldpop-nigeria-v3", "d078-spatial-osgof-npc-circular", "d078-spatial-geoda-clustering-video"],
    "CENSUS_APPRAISAL": ["d078-b27-nbs-ghs-panel", "d078-b27-nbs-time-use", "d078-method-nbs-time-use-methodology", "d078-spatial-cessda-video"],
    "PROJECTIONS": ["d078-spatial-worldpop-nigeria-v3", "d078-b27-worldpop-nigeria", "d078-spatial-osgof-npc-circular", "d078-spatial-cessda-video"],
    "MIGRATION": ["d078-b27-nbs-ghs-panel", "d078-spatial-un-nigeria-boundaries", "d078-spatial-ucdavis-tutorial", "d078-spatial-cessda-video", "d078-spatial-qgis-training-manual"],
    "POPULATION_MEASURES": ["d078-spatial-worldpop-nigeria-v3", "d078-b27-nbs-ghs-panel", "d078-method-nbs-time-use-methodology", "d078-spatial-cessda-video", "d078-spatial-osgof-npc-circular"],
    "QGIS": ["d078-spatial-ucdavis-tutorial", "d078-spatial-qgis-training-manual", "d078-spatial-cessda-video", "d078-b27-nigeria-boundaries"],
    "SPATIAL_ANALYSIS": ["d078-b27-geoda-global-moran", "d078-b27-geoda-global-video", "d078-spatial-worldpop-nigeria-v3", "d078-spatial-geoda-volume-1", "d078-spatial-ucdavis-tutorial"],
    "PLACE_SCALE": ["d078-spatial-geoda-volume-1", "d078-spatial-cessda-video", "d078-spatial-un-nigeria-boundaries", "d078-b27-worldpop-nigeria"],
    "PROVENANCE": ["d078-spatial-qgis-training-manual", "d078-spatial-osgof-npc-circular", "d078-spatial-un-nigeria-boundaries", "d078-spatial-cessda-video"],
    "COMMUNICATION": ["d078-b27-geoda-local-moran", "d078-b27-geoda-local-video", "d078-b27-nigeria-boundaries", "d078-spatial-geoda-volume-1", "d078-spatial-cessda-video"],
    "ARCGIS": ["d078-area-human-geography-arcgis-spatial-analyst", "d078-area-human-geography-arcgis-analyst-guide", "d078-area-human-geography-arcgis-video", "d078-spatial-worldpop-nigeria-v3"],
    "GEODA": ["d078-area-human-geography-geoda-software", "d078-b27-geoda-global-moran", "d078-b27-geoda-global-video", "d078-b27-nigeria-boundaries"],
    "GEOPANDAS": ["d078-area-human-geography-geopandas-install", "d078-area-human-geography-geopandas-intro", "d078-area-human-geography-geopandas-user-guide", "d078-spatial-un-nigeria-boundaries"],
    "PYSAL_ESDA": ["d078-area-human-geography-pysal-esda-install", "d078-area-human-geography-pysal-esda-local-moran", "d078-b27-geoda-local-video", "d078-spatial-worldpop-nigeria-v3"],
}


def build_batch() -> dict[str, Any]:
    area_inventory = _read_json(AREA_INVENTORY_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    expected_targets = {
        target["target_id"]: target
        for target in area_inventory.get("targets") or []
        if target.get("area_id") == AREA_ID
    }
    if len(expected_targets) != 18:
        raise ValueError(f"Human Geography target denominator changed; expected 18, found {len(expected_targets)}")
    if set(TARGET_GROUPS) != set(expected_targets):
        raise ValueError("Human Geography target map does not exactly match the frozen area inventory")

    resource_catalog = _domain_resource_catalog(domain_inventory)
    resource_catalog.update({resource["id"]: resource for resource in NEW_RESOURCES})
    used_resource_ids: set[str] = set()
    targets = []
    for target_id, inventory_target in sorted(expected_targets.items()):
        target_name = inventory_target["target_name"]
        links = []
        for resource_id in GROUP_RESOURCES[TARGET_GROUPS[target_id]]:
            resource = resource_catalog.get(resource_id)
            if resource is None:
                raise ValueError(f"Resource ID is missing from the closed catalog or new source list: {resource_id}")
            source_locator = (resource.get("sourceProvenance") or {}).get("locator")
            if not source_locator:
                raise ValueError(f"Resource has no inspected source locator: {resource_id}")
            links.append({"resource_id": resource_id, "locator": f"{source_locator} Target: {target_name}."})
            used_resource_ids.add(resource_id)
        targets.append({
            "target_id": target_id,
            "target_name": target_name,
            "area_id": AREA_ID,
            "quality_review_status": "closed",
            "quality_reviewed_on": REVIEW_DATE,
            "nigeria_context_required": True,
            "resource_links": links,
        })

    unused_new = {resource["id"] for resource in NEW_RESOURCES} - used_resource_ids
    if unused_new:
        raise ValueError(f"Newly verified resource records are unused: {sorted(unused_new)}")

    return {
        "schema_version": 1,
        "batch_id": "d078_human_geography_area_resources_2026_12_07",
        "content_scope": "resource_links_only",
        "area_id": AREA_ID,
        "target_count": len(targets),
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed_for_this_bounded_batch",
        "merge_existing_resources": True,
        "sources_reused_from": "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json",
        "targets": targets,
        "resources": NEW_RESOURCES,
    }


def main() -> None:
    OUTPUT_PATH.write_text(json.dumps(build_batch(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])}")


if __name__ == "__main__":
    main()
