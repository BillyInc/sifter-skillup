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


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_07_sociology.json"
SOCIETY_AREA_ID = "D078:sociology-social-anthropology"

TARGET_GROUPS = {
    "area:d078-sociology-social-anthropology": "sociology_foundation",
    "area-foundation:d078-sociology-social-anthropology-social-concepts": "sociology_foundation",
    "area_enrichment_item:d078-soc-ai-survey-question-drafting": "ai_survey_drafting",
    "area_enrichment_item:d078-soc-caqdas-taguette-nvivo": "caqdas",
    "area_enrichment_item:d078-soc-digital-trace-ethics": "digital_ethics",
    "area_enrichment_item:d078-soc-document-analysis": "documentary",
    "area_enrichment_item:d078-soc-ethnographic-fieldwork": "fieldwork",
    "area_enrichment_item:d078-soc-interview-focusgroup": "interviews",
    "area_enrichment_item:d078-soc-kobo-survey-field": "survey_design",
    "area_enrichment_item:d078-soc-llm-assisted-coding": "ai_qualitative_analysis",
    "area_enrichment_item:d078-soc-llm-synthetic-pilot": "synthetic_pilot",
    "area_enrichment_item:d078-soc-quant-text-r": "computational_text",
    "area_enrichment_item:d078-soc-secondary-qual-analysis": "secondary_qualitative",
    "area_enrichment_item:d078-soc-social-network-analysis": "social_networks",
    "area_enrichment_item:d078-soc-survey-analysis-r": "survey_analysis",
    "area_enrichment_item:d078-soc-survey-design": "survey_design",
    "area_enrichment_item:d078-soc-thematic-analysis": "thematic_analysis",
    "area_enrichment_item:soc-c2": "interpretation",
    "area_enrichment_item:soc-m3": "agent_based",
    "area-task:d078-social-anthro-computational-social-inquiry": "computational_text",
    "area-task:d078-social-anthro-design-bounded-inquiry": "research_design",
    "area-task:d078-social-anthro-fieldwork-and-community-evidence": "fieldwork",
    "area-task:d078-social-anthro-qualitative-and-mixed-analysis": "qualitative_mixed",
    "area-task:d078-social-anthro-secondary-and-documentary-research": "documentary",
    "area-task:d078-social-anthro-survey-design-and-analysis": "survey_design",
    "area-task:d078-sociology-social-anthropology-core-task-family": "sociology_foundation",
    "area-task:d078-sociology-social-anthropology-interpret-social-evidence": "interpretation",
    "area-task:d078-sociology-social-anthropology-qualitative-interview": "interviews",
    "area-task:soc-01": "fieldwork",
    "area-task:soc-02": "qualitative_mixed",
    "area-task:soc-03": "computational_text",
    "area-task:soc-04": "ai_qualitative_analysis",
    "area-task:soc-05": "agent_based",
    "area-task:soc-06": "ai_survey_drafting",
}

GROUP_RESOURCES = {
    "sociology_foundation": [
        "d078-domain-noun-css111-intro-sociology",
        "d078-society-noun-video",
        "d078-domain-openstax-sociology-intro",
        "d078-domain-openlearn-social-world-video",
        "d078-domain-noun-css331-social-research",
    ],
    "research_design": [
        "d078-domain-noun-css331-social-research",
        "d078-domain-openstax-research-methods",
        "d078-method5-rq-upv-video",
        "d078-b11-question-noun-des311",
    ],
    "fieldwork": [
        "d078-area-noun-css132-ethnography-pdf",
        "d078-area-noun-css132-ethnography-video",
        "d078-b21-observation-ethnography-uva-intro",
        "d078-method2-open-qualitative-textbook",
        "d078-b21-qual-research-ethics-noun",
    ],
    "interviews": [
        "d078-method-openlearn-interviews",
        "d078-b10-interviews-yale-basics-video",
        "d078-method-noun-css331",
        "d078-b10-interviews-noun-ethics",
    ],
    "qualitative_mixed": [
        "d078-b11-qualitative-noun-des311",
        "d078-method-ukds-qualitative-data",
        "d078-method2-open-qualitative-textbook",
        "d078-b21-mixed-methods-uva-design",
        "d078-method-nih-mixed-methods",
        "d078-b21-qual-research-ethics-noun",
    ],
    "secondary_qualitative": [
        "d078-method2-ukds-secondary-guide",
        "d078-method2-ukds-secondary-video",
        "d078-method-ukds-qualitative-data",
        "d078-method2-open-qualitative-textbook",
        "d078-b11-qualitative-noun-des311",
        "d078-b21-qual-research-ethics-noun",
    ],
    "documentary": [
        "d078-b21-document-analysis-bowen-pdf",
        "d078-b21-content-analysis-corrigall-video",
        "d078-b21-nigeria-archives",
        "d078-method2-ukds-secondary-guide",
        "d078-method2-ukds-secondary-video",
        "d078-area-noun-css132-ethnography-pdf",
    ],
    "survey_design": [
        "d078-area-aapor-survey-best-practices-pdf",
        "d078-method-pew-question-guide",
        "d078-method-pew-question-video",
        "d078-method-noun-css331",
        "d078-method-nbs-time-use-methodology",
        "d078-method-kobo-xlsform-guide",
    ],
    "survey_analysis": [
        "d078-method-nbs-time-use-methodology",
        "d078-method-nbs-time-use-household-questionnaire",
        "d078-method-nbs-time-use-diary-questionnaire",
        "d078-method-ukds-survey-data",
        "d078-b12-secondary-nbs-method-video",
    ],
    "computational_text": [
        "d078-method4-css-ukds-video",
        "d078-method4-css-textbook",
        "d078-b26-naijasenti-paper",
        "d078-b26-naijasenti-data",
        "d078-method4-css-edinburgh-open-course",
    ],
    "social_networks": [
        "d078-b23-ncrm-sna-basics-video",
        "d078-network-gephi-quickstart",
        "d078-network-oyo-sna-case",
        "d078-network-barabasi-graph-theory",
        "d078-network-grandjean-gephi-video",
    ],
    "agent_based": [
        "d078-method4-abm-video",
        "d078-method4-abm-netlogo-tutorial",
        "d078-method4-abm-netlogo-procedures",
        "d078-method4-abm-social-research-course",
        "d078-method4-abm-validation-article",
        "d078-b27-lagos-abm-paper",
    ],
    "caqdas": [
        "d078-method-taguette-guide",
        "d078-b11-taguette-iassist-webinar",
        "d078-b18-qualcoder-docs",
        "d078-b18-qualcoder-video",
        "d078-method-noun-css331",
    ],
    "thematic_analysis": [
        "d078-method2-open-qualitative-textbook",
        "d078-method-ukds-qualitative-data",
        "d078-area-acm-human-ai-thematic-analysis-video",
        "d078-b26-llm-evaluation-primer",
        "d078-b21-qual-research-ethics-noun",
    ],
    "ai_qualitative_analysis": [
        "d078-area-acm-human-ai-thematic-analysis-video",
        "d078-b26-llm-evaluation-primer",
        "d078-b26-codebook-llms-paper",
        "d078-method2-open-qualitative-textbook",
        "d078-b21-qual-research-ethics-noun",
    ],
    "ai_survey_drafting": [
        "d078-area-aapor-responsible-ai-survey-pdf",
        "d078-area-aapor-survey-best-practices-pdf",
        "d078-method-pew-question-guide",
        "d078-method-pew-question-video",
        "d078-method-noun-css331",
    ],
    "synthetic_pilot": [
        "d078-area-aapor-responsible-ai-survey-pdf",
        "d078-area-pnas-synthetic-respondent-study",
        "d078-area-aapor-survey-best-practices-pdf",
        "d078-method-pew-question-guide",
        "d078-method-pew-question-video",
        "d078-method-nbs-time-use-methodology",
    ],
    "digital_ethics": [
        "d078-method4-digital-nigeria-law",
        "d078-method4-digital-aoir-guidelines",
        "d078-method4-digital-webscraping-ethics",
        "d078-method4-digital-course",
        "d078-method4-nigeria-gaid-2025",
    ],
    "interpretation": [
        "d078-method-ukds-qualitative-data",
        "d078-method2-open-qualitative-textbook",
        "d078-b21-observation-field-notes",
        "d078-area-noun-css132-ethnography-pdf",
        "d078-b21-qual-research-ethics-noun",
    ],
}

NEW_RESOURCES = [
    {
        "id": "d078-area-noun-css132-ethnography-pdf",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "NOUN CSS 132: Ethnography of Nigeria (courseware)",
        "provider": "National Open University of Nigeria",
        "region": "nigeria",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "intermediate",
        "sequenceOrder": 15,
        "url": "https://nou.edu.ng/coursewarecontent/CSS%20132%20Ethnography%20of%20Nigeria.pdf",
        "sourceUrl": "https://nou.edu.ng/coursewarecontent/CSS%20132%20Ethnography%20of%20Nigeria.pdf",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "noun-css132-ethnography-courseware-2004",
            "source_type": "Nigerian public university courseware",
            "locator": "Course guide, printed pages 1-4; Unit 1 Introduction to Ethnography of Nigeria; Unit 2 Socio-cultural Views and Concepts; Units 6-7 on social organisation and intergroup relations.",
            "access_terms": "Direct public PDF, free to read; NOUN courseware first published 2004. Source states the course was designed for BA Criminology and Security Studies and is also an elective in related programmes; do not represent it as a current required Sociology course.",
            "accessed_on": "2026-12-07",
            "verification_status": "official_pdf_opened_title_course_scope_and_unit_contents_checked",
        },
    },
    {
        "id": "d078-area-noun-css132-ethnography-video",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "NOUN CSS 132 lesson video: Ethnography",
        "provider": "National Open University of Nigeria Instructional Videos Library",
        "region": "nigeria",
        "accessType": "dynamic",
        "mediaType": "video",
        "learningLevel": "beginner",
        "sequenceOrder": 10,
        "url": "https://videos.nou.edu.ng/node/1836",
        "sourceUrl": "https://videos.nou.edu.ng/node/1836",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "noun-css132-ethnography-lesson-video",
            "source_type": "Nigerian university instructional video listing",
            "locator": "CSS132 lesson Ethnography (listed duration 06:05); the same lesson page lists socio-cultural views, Nigerian peoples, social structure and intergroup relations.",
            "access_terms": "Direct lesson page with a Vimeo embed. The NOUN video site displays login/register links; account and playback requirements or charges were not established. Kept as dynamic-access optional resource, not represented as confirmed free playback.",
            "accessed_on": "2026-12-07",
            "verification_status": "official_lesson_page_and_duration_checked_playback_and_account_terms_unverified",
        },
    },
    {
        "id": "d078-area-aapor-survey-best-practices-pdf",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "AAPOR Best Practices for Survey Research (direct PDF)",
        "provider": "American Association for Public Opinion Research",
        "region": "global",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "intermediate",
        "sequenceOrder": 20,
        "url": "https://aapor.org/wp-content/uploads/2023/06/Survey-Best-Practices.pdf",
        "sourceUrl": "https://aapor.org/standards-and-ethics/best-practices/",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "aapor-survey-best-practices-direct-pdf-2022",
            "source_type": "professional association survey-methods guidance",
            "locator": "Direct 9-page PDF, updated March 2022; sections 2-4 on sample design, questionnaire wording, pretesting and fielding; section 5 on analysis and reporting.",
            "access_terms": "Free direct PDF. Pair with Nigerian instruments and sampling context; the guide is not a Nigerian legal or population standard.",
            "accessed_on": "2026-12-07",
            "verification_status": "direct_pdf_opened_contents_and_pretesting_sections_checked",
        },
    },
    {
        "id": "d078-area-aapor-responsible-ai-survey-pdf",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "AAPOR Responsible AI Integration in Survey Research (direct PDF)",
        "provider": "American Association for Public Opinion Research",
        "region": "global",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "advanced",
        "sequenceOrder": 30,
        "url": "https://aapor.org/wp-content/uploads/2026/05/Responsible-AI-Integration-In-Survey-Research.pdf",
        "sourceUrl": "https://aapor.org/announcements/task-force-on-responsible-ai-integration-in-survey-research-report/",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "aapor-responsible-ai-in-survey-research-2026-direct-pdf",
            "source_type": "professional association task-force report",
            "locator": "Direct 101-page report: sections 3.4.1-3.4.3 on AI question writing/editing/translation; section 4 on validity, performance, sensitivity and reliability; section 6 on human-subject protections.",
            "access_terms": "Free direct PDF. Report is survey-specific; use alongside Nigerian courseware, institutional ethics review and applicable Nigerian data-protection requirements.",
            "accessed_on": "2026-12-07",
            "verification_status": "official_direct_pdf_opened_contents_and_relevant_sections_checked",
        },
    },
    {
        "id": "d078-area-acm-human-ai-thematic-analysis-video",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "ACM CHI 2024: Human-AI collaboration in thematic analysis",
        "provider": "ACM SIGCHI",
        "region": "global",
        "accessType": "free",
        "mediaType": "video",
        "learningLevel": "intermediate",
        "sequenceOrder": 25,
        "url": "https://www.youtube.com/watch?v=5NGWycmK4Nw",
        "sourceUrl": "https://www.youtube.com/watch?v=5NGWycmK4Nw",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "acm-chi-2024-human-ai-thematic-analysis-video",
            "source_type": "ACM CHI conference presentation",
            "locator": "Conference presentation by the authors of the CHI 2024 user study; findings and design recommendations on researcher collaboration with ChatGPT in thematic analysis.",
            "access_terms": "Public YouTube listing from the verified ACM SIGCHI channel. Listing and description checked; playback was not independently verified.",
            "accessed_on": "2026-12-07",
            "verification_status": "verified_acm_sigchi_channel_listing_and_description_checked_playback_unverified",
        },
    },
    {
        "id": "d078-area-pnas-synthetic-respondent-study",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Critical case study: LLM synthetic respondents and online survey integrity",
        "provider": "Proceedings of the National Academy of Sciences",
        "region": "global",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "expert",
        "sequenceOrder": 40,
        "url": "https://www.pnas.org/doi/10.1073/pnas.2518075122",
        "sourceUrl": "https://www.pnas.org/doi/10.1073/pnas.2518075122",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "pnas-2025-llm-synthetic-respondents-survey-integrity",
            "source_type": "peer-reviewed research article and methodological cautionary case study",
            "locator": "Use the results, methodological limitations, data/materials statement and integrity implications; this is a critical appraisal source, not an implementation guide for automating or disguising survey submissions.",
            "access_terms": "Free open-access article under CC BY-NC-ND 4.0; link to the article and do not redistribute or adapt the text.",
            "accessed_on": "2026-12-07",
            "verification_status": "publisher_article_opened_publication_and_license_checked",
        },
    },
]


def build_batch() -> dict[str, Any]:
    area_inventory = _read_json(AREA_INVENTORY_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    if area_inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("The Sociology resource batch requires the frozen area denominator")
    target_by_id = {target["target_id"]: target for target in area_inventory["targets"]}
    sociology_targets = {
        target_id: target for target_id, target in target_by_id.items()
        if target.get("area_id") == SOCIETY_AREA_ID
    }
    if set(sociology_targets) != set(TARGET_GROUPS):
        missing = sorted(set(sociology_targets) - set(TARGET_GROUPS))
        stale = sorted(set(TARGET_GROUPS) - set(sociology_targets))
        raise ValueError(f"Sociology target map is stale; missing mappings={missing}; stale IDs={stale}")

    domain_resources = _domain_resource_catalog(domain_inventory)
    new_resources = {resource["id"]: resource for resource in NEW_RESOURCES}
    resource_catalog = {**domain_resources, **new_resources}
    targets = []
    used_resource_ids = set()
    for target_id, inventory_target in sorted(sociology_targets.items()):
        group = TARGET_GROUPS[target_id]
        resource_ids = GROUP_RESOURCES[group]
        links = []
        for resource_id in resource_ids:
            resource = resource_catalog.get(resource_id)
            if resource is None:
                raise ValueError(f"Resource ID is missing from the closed catalog or new source list: {resource_id}")
            source_locator = (resource.get("sourceProvenance") or {}).get("locator")
            if not source_locator:
                raise ValueError(f"Resource has no inspected source locator: {resource_id}")
            locator = f"{source_locator} Target: {inventory_target['target_name']}."
            links.append({"resource_id": resource_id, "locator": locator})
            used_resource_ids.add(resource_id)
        targets.append({
            "target_id": target_id,
            "target_name": inventory_target["target_name"],
            "area_id": SOCIETY_AREA_ID,
            "quality_review_status": "closed",
            "quality_reviewed_on": "2026-12-07",
            "nigeria_context_required": True,
            "resource_links": links,
        })

    unused_new = set(new_resources) - used_resource_ids
    if unused_new:
        raise ValueError(f"Newly verified resource records are unused: {sorted(unused_new)}")

    return {
        "schema_version": 1,
        "batch_id": "d078_sociology_area_resources_2026_12_07",
        "content_scope": "resource_links_only",
        "area_id": SOCIETY_AREA_ID,
        "target_count": len(targets),
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed_for_this_bounded_batch",
        "merge_existing_resources": True,
        "sources_reused_from": "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json",
        "targets": targets,
        "resources": NEW_RESOURCES,
    }


def main() -> None:
    OUTPUT_PATH.write_text(
        json.dumps(build_batch(), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])}")


if __name__ == "__main__":
    main()
