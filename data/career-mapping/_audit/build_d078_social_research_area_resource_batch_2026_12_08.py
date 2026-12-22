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


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_08_social_research.json"
AREA_ID = "D078:social-research-evaluation"
REVIEW_DATE = "2026-12-08"


NEW_RESOURCES = [
    {
        "id": "d078-area-sre-unicef-nigeria-gep3-final-evaluation",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "UNICEF Nigeria Girls' Education Project Phase 3 final evaluation",
        "provider": "UNICEF Nigeria / Oversee Advising Group",
        "region": "nigeria",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "advanced",
        "sequenceOrder": 151,
        "url": "https://www.unicef.org/nigeria/media/7856/file/GEP3%20Final%20Evaluation%20Report%20Full.pdf#page=17",
        "sourceUrl": "https://www.unicef.org/nigeria/media/7856/file/GEP3%20Final%20Evaluation%20Report%20Full.pdf",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "unicef-nigeria-gep3-final-evaluation-report-2012-2022",
            "source_type": "official UNICEF Nigeria programme evaluation report",
            "locator": "Evaluation purpose and objectives (report pp. 1-2; PDF viewer pp. 17-18): review of the programme theory of change, objectives, evaluation criteria, and methodology; mixed-methods design combines a longitudinal panel, household and school surveys, interviews, observation, document review and focus groups.",
            "access_terms": "Free public report access; link to the publisher-hosted report rather than rehosting it.",
            "accessed_on": REVIEW_DATE,
            "verification_status": "official_UNICEF_Nigeria_report_opened_and_theory_of_change_and_methodology_sections_checked",
        },
    },
    {
        "id": "d078-area-sre-ibm-spss-official-learning-resources",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "tool_learning",
        "targetName": "IBM SPSS Statistics official learning resources",
        "provider": "IBM",
        "region": "global",
        "accessType": "mixed",
        "mediaType": "webpage",
        "learningLevel": "beginner",
        "sequenceOrder": 152,
        "url": "https://www.ibm.com/products/spss-statistics/resources",
        "sourceUrl": "https://www.ibm.com/products/spss-statistics/resources",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "ibm-spss-statistics-official-learning-resources",
            "source_type": "official statistical-software learning resource page",
            "locator": "Getting Started section: installation and activation, loading sample data, Data View and Variable View, descriptive statistics and charting; the page also links a linear-regression tutorial and product-feature videos.",
            "access_terms": "The resource page is free to view. IBM SPSS Statistics requires a trial or applicable paid/student/faculty license for continued software use; current access and eligibility terms are set by IBM.",
            "accessed_on": REVIEW_DATE,
            "verification_status": "official_IBM_resources_page_opened_and_getting_started_tutorials_videos_and_license_links_checked",
        },
    },
]


TARGET_RESOURCES = {
    "area:d078-social-research-evaluation": [
        "d078-domain-noun-css331-social-research",
        "d078-domain-openstax-research-methods",
        "d078-method3-causal-unicef-videos",
        "d078-method2-nbs-ghs-panel",
        "d078-area-sre-unicef-nigeria-gep3-final-evaluation",
    ],
    "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence": [
        "d078-method3-causal-unicef-videos",
        "d078-method3-causal-worldbank-handbook",
        "d078-method4-appraisal-nigeria-survey",
        "d078-area-sre-unicef-nigeria-gep3-final-evaluation",
        "d078-method-nbs-time-use-catalog",
    ],
    "area_enrichment_item:d078-social-research-evaluation-field-and-document-method-choice": [
        "d078-domain-noun-css331-social-research",
        "d078-method2-open-qualitative-textbook",
        "d078-domain-openstax-research-methods",
        "d078-b21-mixed-methods-uva-design",
        "d078-method-nbs-time-use-methodology",
    ],
    "area_enrichment_item:d078-social-research-evaluation-kobo-electronic-collection": [
        "d078-b12-kobo-quickstart",
        "d078-b12-kobo-formbuilder",
        "d078-b12-kobo-video",
        "d078-method-kobo-xlsform-guide",
        "d078-method-nbs-time-use-household-questionnaire",
        "d078-cert-kobo-essentials",
    ],
    "area_enrichment_item:d078-social-research-evaluation-programme-theory-and-logic": [
        "d078-method3-causal-unicef-videos",
        "d078-method3-causal-worldbank-handbook",
        "d078-area-sre-unicef-nigeria-gep3-final-evaluation",
        "d078-method4-appraisal-nigeria-survey",
        "d078-method-nbs-time-use-catalog",
    ],
    "area_enrichment_item:d078-social-research-evaluation-qualitative-coding-options": [
        "d078-method-taguette-guide",
        "d078-b11-taguette-hands-on-exercise",
        "d078-b11-taguette-uvic-video",
        "d078-b11-nvivo-learning-hub",
        "d078-b11-nvivo-coding-video",
        "d078-domain-noun-css331-social-research",
    ],
    "area_enrichment_item:d078-social-research-evaluation-quantitative-analysis-choice": [
        "d078-domain-noun-css331-social-research",
        "d078-b11-quant-openintro-ims",
        "d078-method3-causal-jpal-analysis",
        "d078-method-ukds-weights-video",
        "d078-method-nbs-time-use-catalog",
    ],
    "area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship": [
        "d078-b10-archive-noun-ethics-policy",
        "d078-cert-nhrec-ethics-training",
        "d078-domain-openstax-ethics",
        "d078-method5-ethics-leicester-video",
        "d078-method4-data-nbs-privacy-policy",
    ],
    "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement": [
        "d078-domain-noun-css331-social-research",
        "d078-b11-quant-openintro-ims",
        "d078-method-ukds-weights-video",
        "d078-method-nbs-time-use-methodology",
        "d078-method-nbs-time-use-diary-questionnaire",
    ],
    "area_enrichment_item:d078-social-research-evaluation-spss-quantitative-tool": [
        "d078-area-sre-ibm-spss-official-learning-resources",
        "d078-b12-spss-beginner-video",
        "d078-b12-spss-gradpack",
        "d078-domain-noun-css331-social-research",
        "d078-method-nbs-time-use-catalog",
    ],
    "area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting": [
        "d078-domain-noun-css331-social-research",
        "d078-method3-causal-unicef-videos",
        "d078-method4-appraisal-campbell-video",
        "d078-area-sre-unicef-nigeria-gep3-final-evaluation",
        "d078-method-nbs-time-use-catalog",
    ],
    "area_enrichment_item:d078-social-research-evaluation-study-question-design": [
        "d078-domain-noun-css331-social-research",
        "d078-method5-rq-upv-video",
        "d078-b11-question-duke-sociology",
        "d078-method-pew-question-guide",
        "d078-method-nbs-time-use-household-questionnaire",
    ],
    "area-task:d078-social-research-evaluation-core-task-family": [
        "d078-domain-noun-css331-social-research",
        "d078-domain-openstax-research-methods",
        "d078-method3-causal-unicef-videos",
        "d078-method2-nbs-ghs-panel",
        "d078-area-sre-unicef-nigeria-gep3-final-evaluation",
    ],
    "area-task:d078-social-research-evaluation-design-social-study": [
        "d078-domain-noun-css331-social-research",
        "d078-domain-openstax-research-methods",
        "d078-method5-rq-upv-video",
        "d078-method-nbs-time-use-methodology",
    ],
    "area-task:d078-social-research-evaluation-programme-evaluation": [
        "d078-method3-causal-unicef-videos",
        "d078-method3-causal-worldbank-handbook",
        "d078-area-sre-unicef-nigeria-gep3-final-evaluation",
        "d078-method4-appraisal-nigeria-survey",
        "d078-method-nbs-time-use-catalog",
    ],
}


def build_batch() -> dict[str, Any]:
    area_inventory = _read_json(AREA_INVENTORY_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    expected_targets = {
        target["target_id"]: target
        for target in area_inventory.get("targets") or []
        if target.get("area_id") == AREA_ID
    }
    if len(expected_targets) != 15:
        raise ValueError(f"Social Research and Evaluation denominator changed; expected 15, found {len(expected_targets)}")
    if set(TARGET_RESOURCES) != set(expected_targets):
        raise ValueError("Social Research and Evaluation target map does not exactly match the frozen inventory")

    resource_catalog = _domain_resource_catalog(domain_inventory)
    resource_catalog.update({resource["id"]: resource for resource in NEW_RESOURCES})
    targets = []
    used_new_resource_ids: set[str] = set()
    for target_id, inventory_target in sorted(expected_targets.items()):
        target_name = inventory_target["target_name"]
        links = []
        for resource_id in TARGET_RESOURCES[target_id]:
            resource = resource_catalog.get(resource_id)
            if resource is None:
                raise ValueError(f"Resource ID is missing from the closed catalog or new source list: {resource_id}")
            source_locator = (resource.get("sourceProvenance") or {}).get("locator")
            if not source_locator:
                raise ValueError(f"Resource has no inspected source locator: {resource_id}")
            links.append({
                "resource_id": resource_id,
                "locator": f"{source_locator} Target: {target_name}.",
            })
            if resource_id in {item["id"] for item in NEW_RESOURCES}:
                used_new_resource_ids.add(resource_id)
        targets.append({
            "target_id": target_id,
            "target_name": target_name,
            "area_id": AREA_ID,
            "quality_review_status": "closed",
            "quality_reviewed_on": REVIEW_DATE,
            "nigeria_context_required": True,
            "resource_links": links,
        })

    unused_new = {resource["id"] for resource in NEW_RESOURCES} - used_new_resource_ids
    if unused_new:
        raise ValueError(f"Newly verified source records are unused: {sorted(unused_new)}")

    return {
        "schema_version": 1,
        "batch_id": "d078_social_research_evaluation_area_resources_2026_12_08",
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
