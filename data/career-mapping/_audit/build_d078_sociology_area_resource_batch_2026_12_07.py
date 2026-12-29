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
SUPPLEMENTAL_RESOURCE_LEDGER_PATHS = [
    AUDIT_DIR / "d078_area_resource_enrichment_2026_12_08_psychology.json",
]
SUPPLEMENTAL_RESOURCE_IDS = {
    "d078-psych-digital-trace-introduction-video",
    "d078-psych-nvivo-advanced-open-access-book",
}
SUPERSEDED_RESOURCE_IDS_BY_TARGET = {
    "area-task:d078-social-anthro-fieldwork-and-community-evidence": [
        "d078-area-noun-css132-ethnography-video",
    ],
    "area-task:soc-01": ["d078-area-noun-css132-ethnography-video"],
    "area_enrichment_item:d078-soc-ethnographic-fieldwork": [
        "d078-area-noun-css132-ethnography-video",
    ],
}

TARGET_DEPTH_REVIEW_IDS = {
    "area_enrichment_item:d078-soc-digital-trace-ethics",
    "area_enrichment_item:d078-soc-document-analysis",
    "area_enrichment_item:d078-soc-ethnographic-fieldwork",
    "area_enrichment_item:d078-soc-interview-focusgroup",
    "area_enrichment_item:d078-soc-secondary-qual-analysis",
    "area_enrichment_item:d078-soc-survey-analysis-r",
    "area_enrichment_item:d078-soc-thematic-analysis",
    "area-task:d078-social-anthro-design-bounded-inquiry",
    "area-task:d078-social-anthro-fieldwork-and-community-evidence",
    "area-task:d078-social-anthro-secondary-and-documentary-research",
    "area-task:d078-sociology-social-anthropology-core-task-family",
    "area-task:d078-sociology-social-anthropology-interpret-social-evidence",
    "area-task:d078-sociology-social-anthropology-qualitative-interview",
    "area-task:soc-01",
}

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

TARGET_RESOURCE_ADDITIONS = {
    "area_enrichment_item:d078-soc-kobo-survey-field": ["d078-area-soc-kobocollect-field-guide"],
    "area_enrichment_item:d078-soc-caqdas-taguette-nvivo": [
        "d078-b11-taguette-app",
        "d078-b11-nvivo-learning-hub",
        "d078-b11-nvivo-coding-video",
    ],
    "area_enrichment_item:d078-soc-quant-text-r": [
        "d078-b19-nltk-intro-book",
        "d078-b44-spacy-linguistic-features",
        "d078-b26-quanteda-quickstart",
        "d078-b26-quanteda-cran",
        "d078-b26-quanteda-tutorials",
    ],
}

GROUP_RESOURCES = {
    "sociology_foundation": [
        "d078-domain-noun-css111-intro-sociology",
        "d078-society-noun-video",
        "d078-domain-openstax-sociology-intro",
        "d078-domain-openlearn-social-world-video",
        "d078-domain-noun-css331-social-research",
        "d078-area-soc-open-qualitative-research-practical-guide",
    ],
    "research_design": [
        "d078-domain-noun-css331-social-research",
        "d078-domain-openstax-research-methods",
        "d078-method5-rq-upv-video",
        "d078-b11-question-noun-des311",
        "d078-area-soc-open-qualitative-research-practical-guide",
    ],
    "fieldwork": [
        "d078-area-noun-css132-ethnography-pdf",
        "d078-b21-observation-ethnography-uva-intro",
        "d078-method2-open-qualitative-textbook",
        "d078-b21-qual-research-ethics-noun",
        "d078-area-soc-open-qualitative-research-practical-guide",
    ],
    "interviews": [
        "d078-method-openlearn-interviews",
        "d078-b10-interviews-yale-basics-video",
        "d078-method-noun-css331",
        "d078-b10-interviews-noun-ethics",
        "d078-area-soc-open-qualitative-research-practical-guide",
    ],
    "qualitative_mixed": [
        "d078-b11-qualitative-noun-des311",
        "d078-method-ukds-qualitative-data",
        "d078-method2-open-qualitative-textbook",
        "d078-b21-mixed-methods-uva-design",
        "d078-method-nih-mixed-methods",
        "d078-b21-qual-research-ethics-noun",
        "d078-area-soc-open-qualitative-research-practical-guide",
    ],
    "secondary_qualitative": [
        "d078-method2-ukds-secondary-guide",
        "d078-method2-ukds-secondary-video",
        "d078-method-ukds-qualitative-data",
        "d078-method2-open-qualitative-textbook",
        "d078-b11-qualitative-noun-des311",
        "d078-b21-qual-research-ethics-noun",
        "d078-area-soc-open-qualitative-research-practical-guide",
        "d078-psych-nvivo-advanced-open-access-book",
    ],
    "documentary": [
        "d078-b21-document-analysis-bowen-pdf",
        "d078-b21-content-analysis-corrigall-video",
        "d078-b21-nigeria-archives",
        "d078-method2-ukds-secondary-guide",
        "d078-method2-ukds-secondary-video",
        "d078-area-noun-css132-ethnography-pdf",
        "d078-area-soc-open-qualitative-research-practical-guide",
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
        "d078-area-soc-r-for-data-science",
        "d078-area-soc-r-survey-weights-video",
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
        "d078-area-soc-open-qualitative-research-practical-guide",
        "d078-psych-nvivo-advanced-open-access-book",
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
        "d078-area-soc-data-ethics-introduction-video",
        "d078-psych-digital-trace-introduction-video",
    ],
    "interpretation": [
        "d078-method-ukds-qualitative-data",
        "d078-method2-open-qualitative-textbook",
        "d078-b21-observation-field-notes",
        "d078-area-noun-css132-ethnography-pdf",
        "d078-b21-qual-research-ethics-noun",
        "d078-area-soc-open-qualitative-research-practical-guide",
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
        "id": "d078-area-soc-kobocollect-field-guide",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "KoboCollect field collection: Android and offline workflow",
        "provider": "KoboToolbox Help Center",
        "region": "global",
        "accessType": "free",
        "mediaType": "tutorial",
        "learningLevel": "intermediate",
        "sequenceOrder": 80,
        "url": "https://support.kobotoolbox.org/data_collection_kobocollect.html",
        "sourceUrl": "https://support.kobotoolbox.org/data_collection_kobocollect.html",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "kobotoolbox-kobocollect-offline-guide-2026-12",
            "source_type": "official KoboToolbox help-center guide",
            "locator": "KoboCollect Android field workflow: download deployed forms, complete/save/finalize submissions offline, send queued forms, update instruments, and clear device-held data safely after upload.",
            "access_terms": "Free public documentation; the KoboToolbox Help Center page is licensed CC BY-NC 4.0. KoboCollect is described by KoboToolbox as a free open-source Android app. Link to the original documentation rather than rehosting it.",
            "accessed_on": "2026-12-23",
            "verification_status": "official_help_center_page_opened_android_offline_collection_submission_sync_and_device_data_workflow_checked",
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
    {
        "id": "d078-area-soc-open-qualitative-research-practical-guide",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Qualitative Research: A Practical Guide for Researchers and Practitioners (open textbook)",
        "provider": "Monash University / Council of Australian University Librarians OER Collective",
        "region": "global",
        "accessType": "free",
        "mediaType": "book",
        "learningLevel": "advanced",
        "sequenceOrder": 85,
        "url": "https://oercollective.caul.edu.au/qualitative-research/open/download?type=print_pdf#page=2",
        "sourceUrl": "https://oercollective.caul.edu.au/qualitative-research/",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "caul-oer-qualitative-research-practical-guide-2023",
            "source_type": "peer-reviewed open educational research-methods textbook",
            "locator": "Advanced applied extension across research design, ethnography, mixed methods, interviews, focus groups, participant observation, social media research, coding/content/thematic/discourse/narrative analysis, rigor, positionality, triangulation, ethics, privacy, data access and communicating findings. It is written for health and social-care practice; transfer the methods thoughtfully rather than importing its local examples or treating it as Nigerian ethics guidance.",
            "access_terms": "Free direct full-PDF access. Licensed CC BY-NC 4.0 except where otherwise noted; link to the publisher's OER copy and retain attribution. Some examples concern Australian health/social care and should not be treated as Nigerian context evidence.",
            "accessed_on": "2026-12-29",
            "verification_status": "publisher_OER_PDF_opened_contents_scope_and_CC_BY_NC_4_0_license_checked",
        },
    },
    {
        "id": "d078-area-soc-r-for-data-science",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "R for Data Science, Second Edition (free online book)",
        "provider": "Hadley Wickham, Mine Çetinkaya-Rundel and Garrett Grolemund / Posit Open Source",
        "region": "global",
        "accessType": "free",
        "mediaType": "book",
        "learningLevel": "beginner",
        "sequenceOrder": 5,
        "url": "https://r4ds.hadley.nz/",
        "sourceUrl": "https://opensource.posit.co/resources/books/r-for-data-science/",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "r-for-data-science-second-edition-official-free-book",
            "source_type": "official free online programming and data-analysis textbook",
            "locator": "Start with the data-science workflow and R foundations, then import, tidy, transform, visualize and communicate data. The publisher says it assumes no prior programming experience; complete this foundation before the target's survey-design-weight methods and package-specific survey analysis. It does not teach complex survey inference by itself.",
            "access_terms": "The full second-edition book is free to read online. R and the main tidyverse tools are open source; software installation and computer access are needed to execute the exercises. Link to the original book rather than mirroring its text.",
            "accessed_on": "2026-12-29",
            "verification_status": "Posit_official_book_page_opened_free_online_access_no_programming_prerequisite_and_coverage_checked",
        },
    },
    {
        "id": "d078-area-soc-r-survey-weights-video",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "R tutorial: What survey weights are and why they matter",
        "provider": "Statistics Learning Centre",
        "region": "global",
        "accessType": "free",
        "mediaType": "video",
        "learningLevel": "intermediate",
        "sequenceOrder": 50,
        "url": "https://www.youtube.com/watch?v=8iMV7ei61IM",
        "sourceUrl": "https://www.youtube.com/watch?v=8iMV7ei61IM",
        "sourceConfidence": "medium",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "statistics-learning-centre-r-survey-weights-video",
            "source_type": "survey-methods teaching video",
            "locator": "Explains what a survey weight represents and why weighted estimates differ from treating sample observations as equally representative; use after the R for Data Science beginner book and before the current NBS survey methodology and questionnaire resources. It is a conceptual introduction, not instruction in the survey package or a substitute for strata, cluster, finite-population and variance-design details.",
            "access_terms": "Public YouTube video is free to view; playback, captions and current platform conditions were not independently verified. Its worked example is not Nigerian survey evidence.",
            "accessed_on": "2026-12-29",
            "verification_status": "YouTube_listing_title_and_description_checked_weight_concept_and_limits_recorded_player_not_independently_verified",
        },
    },
    {
        "id": "d078-area-soc-data-ethics-introduction-video",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Data Ethics: An Introduction (Statistics Canada video)",
        "provider": "Statistics Canada",
        "region": "global",
        "accessType": "free",
        "mediaType": "video",
        "learningLevel": "beginner",
        "sequenceOrder": 5,
        "url": "https://www.statcan.gc.ca/en/wtc/data-literacy/catalogue/892000062022001",
        "sourceUrl": "https://www.statcan.gc.ca/en/wtc/data-literacy/catalogue/892000062022001",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "statistics-canada-data-ethics-introduction-video-2022",
            "source_type": "national statistics agency data-literacy video and transcript",
            "locator": "Beginner 10:54 video introduces data ethics across the data journey and six principles, including privacy/security, transparency/accountability, data quality and fairness/do no harm; use as a first orientation before the linked Nigerian law, Association of Internet Researchers guidance and Nigeria GAID source. Canadian principles/examples do not define Nigerian law or institutional ethics requirements.",
            "access_terms": "Free public video and transcript on the Statistics Canada page. Examples and institutional principles are Canadian; apply Nigerian data-protection law, local community context and the relevant research ethics committee requirements separately.",
            "accessed_on": "2026-12-29",
            "verification_status": "official_Statistics_Canada_page_and_transcript_opened_beginner_length_principles_and_scope_checked",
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
    supplemental_catalog = {}
    for ledger_path in SUPPLEMENTAL_RESOURCE_LEDGER_PATHS:
        supplemental = _read_json(ledger_path)
        supplemental_catalog.update({
            resource["id"]: resource
            for resource in supplemental.get("resources") or []
            if resource.get("id") in SUPPLEMENTAL_RESOURCE_IDS
        })
    missing_supplemental = SUPPLEMENTAL_RESOURCE_IDS - set(supplemental_catalog)
    if missing_supplemental:
        raise ValueError(f"Supplemental source records are missing: {sorted(missing_supplemental)}")
    new_resources = {resource["id"]: resource for resource in NEW_RESOURCES}
    resource_catalog = {**domain_resources, **supplemental_catalog, **new_resources}
    targets = []
    used_resource_ids = set()
    for target_id, inventory_target in sorted(sociology_targets.items()):
        group = TARGET_GROUPS[target_id]
        resource_ids = [
            *GROUP_RESOURCES[group],
            *TARGET_RESOURCE_ADDITIONS.get(target_id, []),
        ]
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
            "quality_reviewed_on": (
                "2026-12-29" if target_id in TARGET_DEPTH_REVIEW_IDS
                else
                "2026-12-25" if target_id in {
                    "area_enrichment_item:d078-soc-caqdas-taguette-nvivo",
                    "area_enrichment_item:d078-soc-quant-text-r",
                }
                else "2026-12-24" if target_id in TARGET_RESOURCE_ADDITIONS
                else "2026-12-07"
            ),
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
        "superseded_resource_ids_by_target": SUPERSEDED_RESOURCE_IDS_BY_TARGET,
        "merge_existing_resources": True,
        "sources_reused_from": "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json",
        "targets": targets,
        "resources": [*NEW_RESOURCES, *supplemental_catalog.values()],
        "supplemental_sources_reused_from": [str(path.relative_to(path.parents[3])).replace("\\", "/") for path in SUPPLEMENTAL_RESOURCE_LEDGER_PATHS],
    }


def main() -> None:
    OUTPUT_PATH.write_text(
        json.dumps(build_batch(), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])}")


if __name__ == "__main__":
    main()
