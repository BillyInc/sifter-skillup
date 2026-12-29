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
    accessed_on: str = REVIEW_DATE,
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
            "accessed_on": accessed_on,
            "verification_status": verification,
        },
    }


NEW_RESOURCES = [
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
    _resource(
        "d078-b52-human-geography-qgis-download",
        "QGIS official download: latest and long-term-release builds",
        "QGIS Project",
        "https://qgis.org/download/",
        "software",
        "beginner",
        "global",
        "free",
        "Official platform page offers QGIS 4.4.0 latest and 3.44.16 long-term-release builds with platform-specific installers; select the long-term release when stability matters more than newest features.",
        "official QGIS software download and release page",
        "QGIS software downloaded from QGIS.org is free of charge; the page also invites optional donations. Check the operating-system installer and release notes before installation.",
        "official_qgis_download_page_opened_current_and_ltr_versions_and_free_access_checked",
        5,
        accessed_on="2026-12-25",
    ),
    _resource(
        "d078-b52-human-geography-qgis-user-guide-44",
        "QGIS 4.4 User Guide: layers, projections and processing",
        "QGIS Documentation Project",
        "https://docs.qgis.org/4.4/en/docs/user_manual/",
        "document",
        "intermediate",
        "global",
        "free",
        "Official 4.4 guide includes installation, coordinate reference systems, vector and raster data, map layout, processing tools, plugins and network/GPS workflows.",
        "official QGIS 4.4 user manual",
        "Free public documentation; document data sources, coordinate reference systems, boundary versions and scale when applying workflows to Nigerian social or population data.",
        "official_qgis_4_4_user_guide_opened_and_topic_index_checked",
        35,
        accessed_on="2026-12-25",
    ),
    _resource(
        "d078-b52-human-geography-qgis-training-manual-44",
        "QGIS 4.4 Training Manual: guided mapping and spatial analysis exercises",
        "QGIS Documentation Project",
        "https://docs.qgis.org/4.4/en/docs/training_manual/index.html",
        "document",
        "intermediate",
        "global",
        "free",
        "Follow the official exercises from basic maps and vector data to vector analysis, spatial statistics, processing workflows and assessment; examples use generic exercise datasets.",
        "official QGIS 4.4 training manual",
        "Free public training manual and exercises; its sample network and other data are generic rather than Nigerian, so pair with a documented local dataset for Nigerian applications.",
        "official_qgis_4_4_training_manual_opened_and_practical_module_index_checked",
        30,
        accessed_on="2026-12-25",
    ),
    _resource(
        "d078-b52-human-geography-qgis-network-analysis-44",
        "QGIS 4.4 Network Analysis: shortest paths and service areas",
        "QGIS Documentation Project",
        "https://docs.qgis.org/4.4/en/docs/training_manual/vector_analysis/network_analysis.html",
        "document",
        "advanced",
        "global",
        "free",
        "Sections 6.3.2–6.3.6 cover shortest versus fastest paths, road-specific speed limits and service areas. The supplied network is generic, not Nigerian; use documented local road and facility data for Nigerian applications.",
        "official QGIS training manual",
        "Free public QGIS documentation; hands-on exercises require QGIS and use generic sample network data. Local travel-time conclusions need locally appropriate network, speed, access and facility data.",
        "official_qgis_4_4_training_manual_opened_shortest_path_speed_limit_and_service_area_sections_checked",
        60,
        accessed_on="2026-12-25",
    ),
    _resource(
        "d078-area-human-geography-random-forest-statquest-video",
        "Random Forests Part 1: Building, Using and Evaluating (StatQuest)",
        "StatQuest / Josh Starmer",
        "https://www.youtube.com/watch?v=J4Wdy0Wc_xQ",
        "video",
        "beginner",
        "global",
        "free",
        "Beginner video explains bootstrap samples, building a forest from decision trees, prediction, out-of-bag evaluation and tuning. Take it before geographical random-forest methods; it teaches general random forests, not spatial validation, geographic transferability or causal inference.",
        "educator-authored statistics and machine-learning video",
        "Public YouTube video is free to view; platform playback and captions may vary. The video is an introduction and does not establish that a model is suitable for a particular Nigerian population or geography.",
        "StatQuest_video_listing_title_and_description_checked_beginner_topics_and_nonspatial_scope_recorded",
        5,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-human-geography-wpp2024-methodology",
        "World Population Prospects 2024: Methodology of UN population estimates and projections",
        "United Nations Department of Economic and Social Affairs, Population Division",
        "https://population.un.org/wpp/assets/Files/WPP2024_Methodology.pdf#page=10",
        "document",
        "advanced",
        "global",
        "free",
        "Advanced demographic reference for cohort-component estimation and projection, age/sex structure, fertility, mortality, migration, probabilistic assumptions, scenario variants and uncertainty. Use Chapters I-II after the population-measure and projection introductions; use Nigeria-specific inputs and do not present a global UN estimate as a national census count.",
        "United Nations Population Division technical methodology report",
        "Free direct public PDF. It documents the UN WPP 2024 global/national estimation framework; country outputs are modelled estimates/projections and may differ from national census or administrative series.",
        "official_UN_WPP_2024_methodology_PDF_opened_cohort_component_inputs_scenarios_and_uncertainty_checked",
        85,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-human-geography-iom-nigeria-dtm-methodology",
        "Nigeria Displacement Tracking Matrix: mobility tracking, flow monitoring and survey evidence",
        "International Organization for Migration, Displacement Tracking Matrix Nigeria",
        "https://dtm.iom.int/nigeria",
        "webpage",
        "advanced",
        "nigeria",
        "free",
        "Nigeria-specific applied migration and displacement source: inspect DTM data products and reports, then distinguish mobility tracking, flow monitoring, registration and surveys; document the round, geographic coverage, population and collection method before interpreting change. DTM coverage and access vary by state, round and population and are not a census of all Nigerian migration.",
        "IOM Nigeria displacement and mobility monitoring programme page",
        "Public reports and dashboards are free to access. IOM describes coverage and methods in each product; results apply to monitored settings and rounds and should not be generalized to all migrants or the whole country.",
        "official_IOM_Nigeria_DTM_page_and_method_framework_search_results_checked_coverage_scope_and_components_recorded",
        85,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-human-geography-gsgf-second-edition",
        "Global Statistical Geospatial Framework, Second Edition (2025)",
        "United Nations Expert Group on the Integration of Statistical and Geospatial Information",
        "https://ggim.un.org/documents/GSGF_v2%20GGIM.pdf#page=11",
        "document",
        "advanced",
        "global",
        "free",
        "Advanced reference for integrating statistical and location information: geocoding, geocoded unit-record data, common geographies, interoperability, accessible/usable outputs and institutional/data governance. Use for spatial provenance, unit/scale comparability and defensible communication; it is a framework, not a GIS software tutorial or a Nigerian boundary authority.",
        "United Nations statistical-geospatial framework and standards guidance",
        "Free direct public PDF. It is an international framework; align Nigerian applications with current national statistical and geospatial authority, privacy rules and source metadata.",
        "official_UN_GGIM_GSGF_second_edition_PDF_opened_five_principles_and_scope_checked",
        85,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-human-geography-unhabitat-urbanization-method",
        "World Cities Report 2022: Degree of Urbanization and the urban-rural continuum",
        "United Nations Human Settlements Programme (UN-Habitat)",
        "https://unhabitat.org/sites/default/files/2022/06/wcr_2022.pdf#page=68",
        "document",
        "advanced",
        "global",
        "free",
        "Read the Degree of Urbanization method and its population-grid classes to compare settlement definitions, city/town/rural categories, scale and density. Useful for advanced place, urbanization and spatial-comparison work; classifications are not interchangeable with Nigerian official definitions and should not be substituted for them.",
        "United Nations urbanization and human-settlement report",
        "Free public PDF. The report uses harmonized international classifications and global/regional evidence; verify Nigerian definitions and local source data before producing country or city claims.",
        "official_UN_Habitat_World_Cities_Report_2022_PDF_opened_degree_of_urbanization_classes_and_comparability_caveats_checked",
        85,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-human-geography-geoda-advanced-spatial-error-model",
        "GeoDa Workbook Exercise 25: Maximum-likelihood spatial error model",
        "GeoDa Center / University of Chicago Center for Spatial Data Science",
        "https://geodacenter.github.io/docs/geodaworkbook.pdf#page=231",
        "document",
        "advanced",
        "global",
        "free",
        "Advanced GeoDa worked exercise for specifying and estimating a spatial error model, interpreting fit and diagnostics, distinguishing predictions and residuals, and comparing the spatial-error and spatial-lag models. Requires prior regression and spatial-weights understanding. The PDF uses an older GeoDa interface; treat it as method instruction and check current software documentation for interface steps.",
        "GeoDa Center spatial-analysis workbook",
        "Free public PDF. The workbook interface is dated; the modelling concepts remain useful, but current GeoDa version behavior and available commands should be checked before reproducing the exercise.",
        "official_GeoDa_workbook_Exercise_25_PDF_opened_model_objectives_and_old_interface_caveat_checked",
        85,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-human-geography-geopandas-spatial-indexing",
        "GeoPandas advanced guide: spatial indexing and spatial predicates",
        "GeoPandas project",
        "https://geopandas.org/en/stable/docs/user_guide/spatial_indexing.html",
        "tutorial",
        "advanced",
        "global",
        "free",
        "Advanced GeoPandas workflow explains STRtree spatial indexes, bounding-box candidate filtering, geometry predicates, array queries and how joins/overlay/clip use indexing. Work through after the getting-started and user-guide material; examples use New York data, so replace them with well-documented Nigerian boundary and point datasets for local practice.",
        "official open-source geospatial Python documentation",
        "Free online documentation and open-source software. Python geospatial dependencies are required; example data are not Nigerian and must not be mistaken for Nigerian evidence.",
        "official_GeoPandas_stable_spatial_indexing_guide_opened_advanced_use_cases_and_examples_checked",
        85,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-human-geography-pysal-intro-workshop-video",
        "Spatial Data Analysis with PySAL: SciPy 2020 tutorial workshop",
        "Enthought / SciPy 2020; Sergio Rey and Elijah Knaap",
        "https://www.youtube.com/watch?v=i9TRi7r3NxM",
        "video",
        "beginner",
        "global",
        "free",
        "Beginner-to-foundation workshop introduces Python spatial data handling, importing and visualizing vector data, exploring spatial relationships, and moves toward geodemographics and segregation. Use before the existing ESDA installation and Local Moran tutorial; examples and software setup are from 2020 and need version checking.",
        "scientific-computing conference workshop video",
        "Public YouTube workshop is free to view. It is an older recorded tutorial; package versions and setup instructions may have changed, so use current PySAL documentation for installation and APIs.",
        "SciPy_2020_Enthought_workshop_listing_title_description_speakers_and_scope_checked_playback_not_independently_verified",
        5,
        accessed_on="2026-12-29",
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
    "AREA_OVERVIEW": ["d078-spatial-ucdavis-tutorial", "d078-spatial-qgis-training-manual", "d078-spatial-cessda-video", "d078-b27-nigeria-boundaries", "d078-area-human-geography-unhabitat-urbanization-method"],
    "RANDOM_FOREST": ["d078-spatial-pysal-models", "d078-spatial-worldpop-nigeria-v3", "d078-spatial-osgof-npc-circular", "d078-spatial-geoda-clustering-video", "d078-area-human-geography-random-forest-statquest-video"],
    "CENSUS_APPRAISAL": ["d078-b27-nbs-ghs-panel", "d078-b27-nbs-time-use", "d078-method-nbs-time-use-methodology", "d078-spatial-cessda-video"],
    "PROJECTIONS": ["d078-spatial-worldpop-nigeria-v3", "d078-b27-worldpop-nigeria", "d078-spatial-osgof-npc-circular", "d078-spatial-cessda-video", "d078-area-human-geography-wpp2024-methodology"],
    "MIGRATION": ["d078-b27-nbs-ghs-panel", "d078-spatial-un-nigeria-boundaries", "d078-spatial-ucdavis-tutorial", "d078-spatial-cessda-video", "d078-spatial-qgis-training-manual", "d078-area-human-geography-iom-nigeria-dtm-methodology", "d078-area-human-geography-unhabitat-urbanization-method"],
    "POPULATION_MEASURES": ["d078-spatial-worldpop-nigeria-v3", "d078-b27-nbs-ghs-panel", "d078-method-nbs-time-use-methodology", "d078-spatial-cessda-video", "d078-spatial-osgof-npc-circular"],
    "QGIS": ["d078-b52-human-geography-qgis-download", "d078-spatial-cessda-video", "d078-spatial-ucdavis-tutorial", "d078-b52-human-geography-qgis-training-manual-44", "d078-b52-human-geography-qgis-user-guide-44", "d078-b27-nigeria-boundaries", "d078-b52-human-geography-qgis-network-analysis-44"],
    "SPATIAL_ANALYSIS": ["d078-b27-geoda-global-moran", "d078-b27-geoda-global-video", "d078-spatial-worldpop-nigeria-v3", "d078-spatial-geoda-volume-1", "d078-spatial-ucdavis-tutorial", "d078-area-human-geography-gsgf-second-edition", "d078-area-human-geography-geoda-advanced-spatial-error-model"],
    "PLACE_SCALE": ["d078-spatial-geoda-volume-1", "d078-spatial-cessda-video", "d078-spatial-un-nigeria-boundaries", "d078-b27-worldpop-nigeria", "d078-area-human-geography-unhabitat-urbanization-method", "d078-area-human-geography-gsgf-second-edition"],
    "PROVENANCE": ["d078-spatial-qgis-training-manual", "d078-spatial-osgof-npc-circular", "d078-spatial-un-nigeria-boundaries", "d078-spatial-cessda-video", "d078-area-human-geography-gsgf-second-edition"],
    "COMMUNICATION": ["d078-b27-geoda-local-moran", "d078-b27-geoda-local-video", "d078-b27-nigeria-boundaries", "d078-spatial-geoda-volume-1", "d078-spatial-cessda-video", "d078-area-human-geography-gsgf-second-edition"],
    "ARCGIS": ["d078-b52-human-geography-qgis-download", "d078-b52-human-geography-qgis-training-manual-44", "d078-b52-human-geography-qgis-user-guide-44", "d078-area-human-geography-arcgis-analyst-guide", "d078-area-human-geography-arcgis-video", "d078-spatial-worldpop-nigeria-v3"],
    "GEODA": ["d078-area-human-geography-geoda-software", "d078-b27-geoda-global-moran", "d078-b27-geoda-global-video", "d078-b27-nigeria-boundaries", "d078-area-human-geography-geoda-advanced-spatial-error-model"],
    "GEOPANDAS": ["d078-area-human-geography-geopandas-install", "d078-area-human-geography-geopandas-intro", "d078-area-human-geography-geopandas-user-guide", "d078-spatial-un-nigeria-boundaries", "d078-area-human-geography-geopandas-spatial-indexing"],
    "PYSAL_ESDA": ["d078-area-human-geography-pysal-esda-install", "d078-area-human-geography-pysal-esda-local-moran", "d078-b27-geoda-local-video", "d078-spatial-worldpop-nigeria-v3", "d078-area-human-geography-pysal-intro-workshop-video"],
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
            if target_id == "area_tool_option:d078-hg-tool-arcgis-spatial-analyst" and resource_id in {
                "d078-b52-human-geography-qgis-download",
                "d078-b52-human-geography-qgis-training-manual-44",
                "d078-b52-human-geography-qgis-user-guide-44",
            }:
                source_locator = f"{source_locator} Free/open-source QGIS alternative for comparable spatial-analysis practice when ArcGIS access is unavailable."
            links.append({"resource_id": resource_id, "locator": f"{source_locator} Target: {target_name}."})
            used_resource_ids.add(resource_id)
        targets.append({
            "target_id": target_id,
            "target_name": target_name,
            "area_id": AREA_ID,
            "quality_review_status": "closed",
            "quality_reviewed_on": "2026-12-29" if target_id in {
                "area:d078-human-geography-population",
                "area_enrichment_item:d078-human-geography-geographical-random-forest",
                "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection",
                "area_enrichment_item:d078-human-geography-population-migration-urbanisation-interpretation",
                "area_enrichment_item:d078-human-geography-population-spatial-analysis-method",
                "area_enrichment_item:d078-human-geography-population-spatial-concepts-and-place",
                "area_enrichment_item:d078-human-geography-population-spatial-data-provenance-scale",
                "area_enrichment_item:d078-human-geography-population-spatial-pattern-communication",
                "area-task:d078-human-geography-population-core-task-family",
                "area-task:d078-human-geography-population-spatial-patterns",
                "area_tool_option:d078-hg-tool-geoda",
                "area_tool_option:d078-hg-tool-geopandas",
                "area_tool_option:d078-hg-tool-pysal-esda",
            } else "2026-12-26" if target_id in {
                "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool",
                "area_tool_option:d078-hg-tool-arcgis-spatial-analyst",
            } else REVIEW_DATE,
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
