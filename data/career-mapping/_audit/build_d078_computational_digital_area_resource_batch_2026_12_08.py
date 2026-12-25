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


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_08_computational_digital.json"
AREA_ID = "D078:computational-digital-social-science"
REVIEW_DATE = "2026-12-08"


NEW_RESOURCES = [{
    "id": "d078-area-css-datacarpentry-r-socialsci-course",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "Data Carpentry: R for Social Scientists",
    "provider": "The Carpentries / Data Carpentry",
    "region": "global",
    "accessType": "free",
    "mediaType": "course",
    "learningLevel": "beginner",
    "sequenceOrder": 49,
    "url": "https://datacarpentry.github.io/r-socialsci/",
    "sourceUrl": "https://datacarpentry.github.io/r-socialsci/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "datacarpentry-r-socialsci-learner-course",
        "source_type": "open social-science data-literacy course",
        "locator": "Learner View episode sequence: Introduction to R; Starting with Data; dplyr/tidyr data wrangling; ggplot2 visualization; optional R Markdown and JSON. No prior programming is required.",
        "access_terms": "Free learner-facing materials; CC BY 4.0. Requires R, RStudio, tidyverse and here packages. Includes a SAFI sample dataset, which is not a Nigerian dataset.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "official_learner_view_opened_episodes_prerequisites_dataset_and_license_checked",
    },
}]


TARGET_GROUPS = {
    "area:d078-computational-digital-social-science": "AREA_OVERVIEW",
    "area_enrichment_item:d078-computational-digital-social-science-agent-based-social-simulation": "AGENT_BASED",
    "area_enrichment_item:d078-computational-digital-social-science-computational-question-formulation": "QUESTION_FORMULATION",
    "area_enrichment_item:d078-computational-digital-social-science-content-analysis-and-text-classification": "TEXT_ANALYSIS",
    "area_enrichment_item:d078-computational-digital-social-science-data-provenance-and-digital-ethics": "DIGITAL_ETHICS",
    "area_enrichment_item:d078-computational-digital-social-science-digital-trace-construct-and-sampling": "DIGITAL_TRACE",
    "area_enrichment_item:d078-computational-digital-social-science-interpretable-statistical-modeling": "STATISTICAL_MODELING",
    "area_enrichment_item:d078-computational-digital-social-science-jupyter-reproducible-environment": "JUPYTER",
    "area_enrichment_item:d078-computational-digital-social-science-network-analysis-method": "NETWORK_ANALYSIS",
    "area_enrichment_item:d078-computational-digital-social-science-networkx-or-gephi": "NETWORK_TOOL",
    "area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data": "PANDAS",
    "area_enrichment_item:d078-computational-digital-social-science-predictive-text-modeling": "PREDICTIVE_TEXT",
    "area_enrichment_item:d078-computational-digital-social-science-python-social-data-workflow": "PYTHON_WORKFLOW",
    "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow": "R_WORKFLOW",
    "area_enrichment_item:d078-computational-digital-social-science-reproducible-data-cleaning": "REPRODUCIBLE",
    "area-task:d078-computational-digital-social-science-core-task-family": "AREA_OVERVIEW",
    "area-task:d078-computational-digital-social-science-digital-trace-content-analysis": "DIGITAL_TRACE_ANALYSIS",
    "area-task:d078-computational-digital-social-science-reproducible-social-data": "REPRODUCIBLE",
}


GROUP_RESOURCES = {
    "AREA_OVERVIEW": ["d078-method4-css-textbook", "d078-method4-css-ukds-video", "d078-method4-css-edinburgh-open-course", "d078-b26-naijasenti-paper"],
    "AGENT_BASED": ["d078-b9-mesa-first-model", "d078-b9-mesa-complexity-course", "d078-b9-mesa-session1-video", "d078-b27-lagos-abm-paper"],
    "QUESTION_FORMULATION": ["d078-method4-css-edinburgh-open-course", "d078-method4-css-textbook", "d078-method4-css-ukds-video", "d078-b26-naijasenti-paper"],
    "TEXT_ANALYSIS": ["d078-b26-naijasenti-paper", "d078-b26-naijasenti-data", "d078-b26-quanteda-video", "d078-b26-quanteda-quickstart", "d078-b19-spacy-training"],
    "DIGITAL_ETHICS": ["d078-method4-digital-aoir-guidelines", "d078-method4-digital-course", "d078-method4-digital-nigeria-law", "d078-method4-digital-webscraping-ethics", "d078-method4-data-nbs-privacy-policy"],
    "DIGITAL_TRACE": ["d078-method4-digital-course", "d078-method4-css-textbook", "d078-method4-digital-aoir-guidelines", "d078-method4-digital-nigeria-law", "d078-method4-digital-webscraping-ethics"],
    "STATISTICAL_MODELING": ["d078-method4-css-edinburgh-open-course", "d078-b20-openstax-regression-equation", "d078-b20-simple-regression-r-video", "d078-b20-r-lm", "d078-b27-nbs-ghs-panel"],
    "JUPYTER": ["d078-b9-jupyter-notebook-basics", "d078-b9-jupyter-notebook-manual", "d078-b9-jupyter-microsoft-video", "d078-b27-nbs-ghs-panel"],
    "NETWORK_ANALYSIS": ["d078-network-hanneman-data", "d078-b23-ukds-sna-slides", "d078-network-turing-structural-video", "d078-network-oyo-sna-case", "d078-network-networkx-tutorial"],
    "NETWORK_TOOL": ["d078-network-networkx-tutorial", "d078-network-networkx-pydata-video", "d078-network-gephi-lite-app", "d078-network-gephi-lite-docs", "d078-network-oyo-sna-case"],
    "PANDAS": ["d078-b9-pandas-datacarpentry-socialsci", "d078-b9-pandas-intro-tutorials", "d078-b9-pandas-sicss-video", "d078-b27-nbs-ghs-panel"],
    "PREDICTIVE_TEXT": ["d078-b26-naijasenti-paper", "d078-b26-naijasenti-data", "d078-b9-sklearn-text-data", "d078-b19-spacy-training", "d078-b19-spacy-video"],
    "PYTHON_WORKFLOW": ["d078-b9-pandas-datacarpentry-socialsci", "d078-b13-python-py4e-book", "d078-b13-python-video", "d078-b26-naijasenti-data", "d078-b9-pandas-intro-tutorials"],
    "R_WORKFLOW": ["d078-area-css-datacarpentry-r-socialsci-course", "d078-b26-quanteda-quickstart", "d078-b26-quanteda-video", "d078-b26-quanteda-cran", "d078-b26-naijasenti-data", "d078-b26-quanteda-joss-paper"],
    "REPRODUCIBLE": ["d078-method4-data-ukds-guide", "d078-method4-data-ukds-documenting-module", "d078-method4-data-ukds-workshop-video", "d078-b27-nbs-ghs-panel", "d078-method4-data-nbs-privacy-policy"],
    "DIGITAL_TRACE_ANALYSIS": ["d078-method4-digital-course", "d078-method4-digital-webscraping-ethics", "d078-b26-naijasenti-data", "d078-b26-quanteda-video", "d078-method4-digital-nigeria-law", "d078-method4-digital-aoir-guidelines"],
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
        raise ValueError(f"Computational/Digital Social Science denominator changed; expected 18, found {len(expected_targets)}")
    if set(TARGET_GROUPS) != set(expected_targets):
        raise ValueError("Computational/Digital Social Science target map does not exactly match the frozen inventory")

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
        raise ValueError(f"Newly verified source records are unused: {sorted(unused_new)}")

    return {
        "schema_version": 1,
        "batch_id": "d078_computational_digital_area_resources_2026_12_08",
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
