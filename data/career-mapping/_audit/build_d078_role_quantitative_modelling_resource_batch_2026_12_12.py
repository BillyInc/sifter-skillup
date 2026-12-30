from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z6_quantitative_modelling.json"
ACCESS_DATE = "2026-12-12"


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
    access_type: str = "free",
    source_url: str | None = None,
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
        "accessType": access_type,
        "mediaType": media_type,
        "learningLevel": level,
        "sequenceOrder": order,
        "url": url,
        "sourceUrl": source_url or url,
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
        "d078-role-quant-nbs-cpi-october-2026",
        "NBS Consumer Price Index: October 2026 tables and report archive",
        "National Bureau of Statistics Nigeria",
        "https://microdata.nigerianstat.gov.ng/index.php/catalog/154/download/1441",
        "dataset", "intermediate", 881,
        "October 2026 release ZIP preview: CPI_OCTOBER_2026.pdf and cpi_1New_October2026.xlsx; monthly CPI catalogue lists prior releases.",
        "official NBS CPI monthly data release", "nigeria",
        "Public ZIP release from the NBS Microdata Catalog. This is a dated macro price-index vintage, not household-level purchase or individual-consumer data; the catalog links subsequent monthly releases.",
        "Official NBS catalog and October 2026 release record opened; report date, ZIP contents, monthly frequency, coverage and CPI rebasing metadata checked.",
        source_url="https://microdata.nigerianstat.gov.ng/index.php/catalog/154/related-materials",
    ),
    _resource(
        "d078-role-quant-hubspot-marketing-reporting",
        "HubSpot Reporting Certification: marketing, attribution and customer-journey analytics",
        "HubSpot Academy",
        "https://academy.hubspot.com/courses/hubspot-reporting",
        "course", "intermediate", 882,
        "Course curriculum: traffic and custom reports, attribution reporting, customer-journey analytics and marketing-performance measures.",
        "official HubSpot Academy marketing-reporting course", "global",
        "Course lessons are free with a HubSpot Academy account. Product features, hands-on exercises and certification conditions may depend on a HubSpot account or plan.",
        "Official HubSpot Academy course page opened; audience, course topics, lesson and video counts, duration and free-course statement checked.",
        access_type="mixed",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:15:apply-statistical-analysis-techniques-essential": [
        ("d078-role-applied-noun-fss211-statistics", "FSS211 courseware: data, variables and statistical analysis of social data."),
        ("d078-role-applied-openintro-statistics-book", "OpenIntro book contents, exercises and companion data/software materials."),
        ("d078-role-applied-statquest-histogram-video", "Video: Histograms, clearly explained."),
        ("d078-b13-statsmodels-start", "Getting started: dataset loading, OLS estimation, output and diagnostic checks."),
        ("d078-method3-longitudinal-nbs-panel", "GHS-Panel Wave 5 study record: modules, sample design and weights; data download via free account."),
        ("d078-area-econ-cbn-statistics", "CBN Data and Statistics index: Nigerian macroeconomic series and metadata links."),
    ],
    "role-item:167:market-research-optional": [
        ("d078-role-applied-noun-fss211-statistics", "FSS211 courseware: statistical analysis of social-science data."),
        ("d078-role-applied-openintro-statistics-book", "OpenIntro book contents and exercises on exploratory analysis and inference."),
        ("d078-method3-longitudinal-nbs-panel", "Wave 5 scope: household expenditure, non-farm enterprises and community prices; download via free account."),
        ("d078-role-quant-nbs-cpi-october-2026", "October 2026 CPI tables and report; monthly price-index release archive."),
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: applied economic datasets and analysis projects."),
    ],
    "role-item:168:marketing-analytics-optional": [
        ("d078-role-quant-hubspot-marketing-reporting", "Course lessons: attribution reporting, customer journeys and marketing reports."),
        ("d078-role-applied-openintro-statistics-book", "OpenIntro book contents and exercises on data exploration and inference."),
        ("d078-method3-longitudinal-nbs-panel", "Wave 5 expenditure and community-price modules; free-account download; not customer transactions."),
        ("d078-role-quant-nbs-cpi-october-2026", "October 2026 CPI tables: national, urban/rural, food, goods and services indices."),
        ("d078-role-applied-statquest-histogram-video", "Video: Histograms, clearly explained."),
    ],
    "role-item:169:mathematical-modelling-essential": [
        ("d078-b27-islr-book", "Official book page and chapter labs: regression, classification, resampling and trees."),
        ("d078-b13-statsmodels-start", "Getting started: load data, specify and fit OLS, inspect results and diagnostics."),
        ("d078-b13-statsmodels-video", "Video chapters: simple/multiple regression, OLS output and model evaluation."),
        ("d078-b9-sklearn-first-model", "First numerical-data model: prediction workflow, evaluation exercise and solution."),
        ("d078-method3-longitudinal-nbs-panel", "Wave 5 study record: survey scope, sample design and analysis weights; download via free account."),
    ],
    "role-item:170:mathematical-modelling-optional": [
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: applied economic-data projects and software materials."),
        ("d078-area-econ-fpp3", "Contents: time-series patterns, forecasting methods, regression and accuracy."),
        ("d078-area-econ-noun-advanced-macro", "ECO442 course guide and modules on macroeconomic modelling and measurement."),
        ("d078-role-quant-nbs-cpi-october-2026", "October 2026 CPI workbook and report; monthly national price-index series."),
        ("d078-area-econ-cbn-statistics", "CBN Data and Statistics index: GDP, prices, exchange rates and interest rates."),
        ("d078-area-econ-core-data-video", "Video: Piketty and Heckman: why economics needs data."),
    ],
    "role-item:171:mathematics-optional": [
        ("d078-role-applied-noun-fss211-statistics", "FSS211 courseware: variables, data and statistical calculations in social science."),
        ("d078-role-applied-openintro-statistics-book", "OpenIntro introductory statistics text, exercises and companion materials."),
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: quantitative work with data and software."),
        ("d078-role-quant-nbs-cpi-october-2026", "October 2026 CPI data tables and report archive."),
        ("d078-area-econ-cbn-statistics", "CBN Data and Statistics index: Nigerian economic indicators and linked series."),
    ],
    "role-item:43:scientific-modelling-essential": [
        ("d078-role-applied-cambridge-qgis-archaeology-guide", "Tutorial: QGIS setup, coordinate systems, vector/GeoJSON layers and map export."),
        ("d078-role-applied-noun-esm421-surveying-courseware", "ESM421 units: field measurement, calculations, recording and error sources."),
        ("d078-b27-pysal-ml-lag", "Notebook: spatial-lag specification, diagnostics, spatial weights and estimation."),
        ("d078-b27-geoda-lag-video", "GeoDa lecture: maximum-likelihood spatial-lag model."),
        ("d078-method3-longitudinal-nbs-panel", "Wave 5 geographic coverage and household, plot and community modules; free-account download."),
    ],
    "role-item:65:apply-statistical-analysis-techniques-optional": [
        ("d078-role-applied-noun-fss211-statistics", "FSS211 courseware: social-science data and statistical analysis."),
        ("d078-role-applied-openintro-statistics-book", "OpenIntro contents and exercises on exploratory analysis, regression and inference."),
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: applied data work and analysis tasks."),
        ("d078-area-econ-cbn-statistics", "CBN Data and Statistics index: Nigerian economic data series."),
        ("d078-area-econ-nbs-gdp-rebasing-video", "NBS Data Dive: GDP rebasing context for Nigerian measurement; not a quantitative-method tutorial."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Quantitative batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Quantitative batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Quantitative batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Quantitative batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_QUANTITATIVE_MODELLING"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Quantitative batch includes a target that is not open in current role coverage")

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

    existing_urls = {str(resource.get("url") or "") for resource in catalog.values()}
    resource_ids = [resource["id"] for resource in RESOURCES]
    resource_urls = [resource["url"] for resource in RESOURCES]
    if len(resource_ids) != len(set(resource_ids)) or set(resource_ids).intersection(catalog):
        raise ValueError("Quantitative batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Quantitative batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Quantitative batch references unknown resources: {missing}")

    resources_by_id = {resource["id"]: resource for resource in [*catalog.values(), *RESOURCES]}
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Quantitative bundle has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Quantitative bundle has fewer than two learning levels: {target_id}")
        if not any(resource["region"] == "nigeria" for resource in linked_resources):
            raise ValueError(f"Quantitative bundle has no Nigerian source: {target_id}")
        ledger_targets.append({
            "target_id": target_id,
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
        })

    new_ids = set(resource_ids)
    used_new_ids = {resource_id for links in TARGET_LINKS.values() for resource_id, _ in links if resource_id in new_ids}
    if used_new_ids != new_ids:
        raise ValueError(f"Quantitative batch contains unused sources: {sorted(new_ids - used_new_ids)}")

    return {
        "schema_version": 1,
        "batch_id": batch_id,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "target_count": len(ledger_targets),
        "target_count_by_source_node_kind": {"role_item_candidate": len(ledger_targets)},
        "resource_standard": {
            "minimum_links_per_target": 3,
            "minimum_distinct_media_types": 3,
            "minimum_distinct_learning_levels": 2,
            "nigeria_specific_source_required": True,
            "all_targets_have_source_locator": True,
        },
        "sources_reused_from": [
            "closed D078 methods, economics-area and role-resource batches",
            "official NBS datasets and Nigerian university courseware",
            "OpenIntro, statsmodels, Inria, PySAL and GeoDa learning resources",
        ],
        "targets": ledger_targets,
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
        "media_types": dict(sorted(Counter(resource["mediaType"] for resource in ledger["resources"]).items())),
        "output": str(OUTPUT_PATH.relative_to(Path.cwd())).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
