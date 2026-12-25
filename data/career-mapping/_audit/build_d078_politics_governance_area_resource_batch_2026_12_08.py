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


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_08_politics_governance.json"
AREA_ID = "D078:politics-governance-public-policy"
REVIEW_DATE = "2026-12-08"


def _new_resource(
    resource_id: str,
    title: str,
    provider: str,
    region: str,
    media_type: str,
    level: str,
    url: str,
    source_id: str,
    source_type: str,
    locator: str,
    access_terms: str,
    verification_status: str,
    access_type: str = "free",
    confidence: str = "high",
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
        "sequenceOrder": 300 + len(NEW_RESOURCES),
        "url": url,
        "sourceUrl": url,
        "sourceConfidence": confidence,
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": source_id,
            "source_type": source_type,
            "locator": locator,
            "access_terms": access_terms,
            "accessed_on": REVIEW_DATE,
            "verification_status": verification_status,
        },
    }


NEW_RESOURCES: list[dict[str, Any]] = []
NEW_RESOURCES.extend([
    _new_resource(
        "d078-area-pol-openstax-political-science-textbook",
        "Introduction to Political Science (OpenStax)",
        "OpenStax / Rice University",
        "global",
        "book",
        "beginner",
        "https://openstax.org/books/introduction-political-science/pages/1-3-political-science-the-systematic-study-of-politics",
        "openstax-introduction-to-political-science-section-1-3",
        "open political-science textbook section",
        "Section 1.3, Political Science: The Systematic Study of Politics; follow the free book contents for institutions, political behaviour, policy and international relations.",
        "Free web/PDF access through OpenStax; the book page states CC BY-NC-SA 4.0. No fee for reading online; print copies may cost money.",
        "official_OpenStax_book_page_and_section_opened_scope_access_and_license_checked",
    ),
    _new_resource(
        "d078-area-pol-noun-pol111-elements-political-science",
        "POL 111: Elements of Political Science (NOUN)",
        "National Open University of Nigeria",
        "nigeria",
        "document",
        "intermediate",
        "https://nou.edu.ng/coursewarecontent/POL111.pdf#page=5",
        "noun-pol111-elements-of-political-science-courseware",
        "official Nigerian university courseware PDF",
        "Course guide and Module 1, including the course aims, political-science concepts and subfields; the contents also lead to public policy, political methodology, political institutions and Nigeria-relevant applications.",
        "The official NOUN PDF is publicly accessible online at no charge. It carries NOUN copyright; link to it rather than rehosting or describing it as a student's current prescribed course.",
        "official_NOUN_PDF_opened_and_course_guide_topics_and_contents_checked",
    ),
    _new_resource(
        "d078-area-pol-comparative-government-oer-textbook",
        "Introduction to Comparative Government and Politics (OER textbook)",
        "ASCCC Open Educational Resources Initiative contributors",
        "global",
        "book",
        "intermediate",
        "https://introcp.com/",
        "introcp-comparative-government-politics-oer",
        "open comparative-politics textbook",
        "Book preface and contents: thematic chapters pair comparative-government concepts with country case studies; use the chapter contents for institutions, political systems and comparative method.",
        "Free learner access; the publisher page states CC BY-NC. The site links a free PDF and LibreTexts edition.",
        "publisher_textbook_page_opened_and_learner_access_license_and_comparative_case_structure_checked",
    ),
    _new_resource(
        "d078-area-pol-nilds-legislative-oversight-manual",
        "Legislative Oversight Manual: Community Scorecard and Service Oversight",
        "National Institute for Legislative and Democratic Studies, Nigeria",
        "nigeria",
        "document",
        "advanced",
        "https://nilds.gov.ng/wp-content/uploads/2022/10/oversight_manual.pdf#page=58",
        "nilds-legislative-oversight-manual-community-scorecard",
        "official Nigerian legislative oversight manual",
        "Printed pp. 50-57 (PDF viewer approximately pp. 58-65), section 5.12: community scorecard rationale, features, six stages, participation, input-tracking matrix, community scoring and interface meeting; also see the manual contents for other oversight approaches.",
        "Free public PDF access. Link to the publisher; no reuse licence is asserted.",
        "official_NILDS_PDF_opened_and_scorecard_method_pages_50_to_57_checked",
    ),
    _new_resource(
        "d078-area-pol-budget-office-imonitor-portal",
        "Nigeria Budget Office I-Monitor Portal",
        "Budget Office of the Federation, Federal Republic of Nigeria",
        "nigeria",
        "webpage",
        "intermediate",
        "https://budgetoffice.gov.ng/imonitor/",
        "nigeria-budget-office-imonitor-portal",
        "official public budget-monitoring portal",
        "I-Monitor Portal landing page and links to share/view project stories; the page states that learners can track project implementation and report discrepancies.",
        "The portal landing page is publicly accessible. Posting, account and current service availability may depend on the live portal; it is a practice interface, not a substitute for verifying project evidence.",
        "official_Budget_Office_portal_opened_and_current_portal_functions_checked",
        access_type="dynamic",
    ),
    _new_resource(
        "d078-area-pol-budget-office-faq-budget-monitoring",
        "Nigeria Budget Info: Budget Process and Monitoring FAQs",
        "Budget Office of the Federation, Federal Republic of Nigeria",
        "nigeria",
        "webpage",
        "beginner",
        "https://budgetoffice.gov.ng/nbinfo/faqs",
        "nigeria-budget-office-budget-process-monitoring-faq",
        "official Nigerian public-budget learning page",
        "FAQ sections on budget preparation, citizen participation, capital/recurrent spending and monitoring allocations against expenditure and completed projects.",
        "Free public webpage. Budget examples and portal details can change; treat it as an official learning example and verify the relevant budget year before application.",
        "official_Budget_Office_FAQ_opened_and_budget_monitoring_and_citizen_participation_sections_checked",
    ),
    _new_resource(
        "d078-area-pol-nigeria-national-ai-strategy-2024-draft",
        "National Artificial Intelligence Strategy (Nigeria, 2024; document marked DRAFT)",
        "National Centre for Artificial Intelligence and Robotics / NITDA",
        "nigeria",
        "document",
        "advanced",
        "https://ncair.nitda.gov.ng/wp-content/uploads/2024/08/National-AI-Strategy_01082024-copy.pdf#page=39",
        "ncair-nitda-nigeria-national-ai-strategy-2024-document",
        "official Nigerian AI strategy document hosted by NCAIR/NITDA",
        "Pillar 4, AI ethics and assessment framework, and Pillar 5, AI governance, accountability, transparency and risk management (printed pp. 39-43; PDF viewer pp. 40-44). The document visibly carries DRAFT markings; use it as a Nigerian policy-source example, not as proof of enacted or current binding law.",
        "Free official-hosted PDF. The document is marked DRAFT; its legal status and subsequent policy updates must be checked before relying on it as current government policy.",
        "official_NCAIR_NITDA_PDF_opened_and_draft_watermark_and_ethics_governance_sections_checked",
    ),
    _new_resource(
        "d078-area-pol-ogp-ai-public-sector-impact-webinar",
        "Assessing the Impact of AI in the Public Sector (webinar recording)",
        "Open Government Partnership / Open Algorithms Network",
        "global",
        "video",
        "intermediate",
        "https://www.opengovpartnership.org/about/partnerships-and-coalitions/open-algorithms-network/public-webinars/",
        "ogp-open-algorithms-network-ai-public-sector-impact-webinar-2026",
        "public-sector AI-impact-assessment webinar recording",
        "Webinar dated 5 February 2026, section Assessing the Impact of AI in the Public Sector: recording link and key takeaways on human-rights-based impact assessment, lifecycle review and accountability. The page also documents Nigeria's NITDA/civil-society digital-governance collaboration.",
        "Free public event page with an embedded YouTube recording; player playback, captions and runtime were not independently verified. The page is global guidance, not Nigerian law.",
        "OGP_event_page_and_embedded_recording_metadata_opened_topic_and_Nigeria_example_checked_player_not_independently_verified",
        confidence="medium",
    ),
    _new_resource(
        "d078-area-pol-uk-algorithmic-transparency-standard-hub",
        "Algorithmic Transparency Recording Standard Hub",
        "UK Government Digital Service / Central Digital and Data Office",
        "global",
        "webpage",
        "advanced",
        "https://www.gov.uk/government/collections/algorithmic-transparency-recording-standard-hub",
        "uk-government-algorithmic-transparency-recording-standard-hub",
        "government transparency standard and example-record collection",
        "Hub overview, standard template and completion guidance; inspect the examples to see how a government documents an algorithmic tool's purpose, role, limitations and decision context.",
        "Free public UK government guidance. The standard is UK-specific and is not a Nigerian legal requirement or a universal audit certification.",
        "official_GOV_UK_hub_opened_and_standard_template_scope_and_UK_jurisdiction_checked",
    ),
    _new_resource(
        "d078-area-pol-uk-magenta-ai-impact-evaluation",
        "Guidance on the Impact Evaluation of AI Interventions",
        "HM Treasury / UK Evaluation Task Force",
        "global",
        "document",
        "expert",
        "https://www.gov.uk/government/publications/the-magenta-book/guidance-on-the-impact-evaluation-of-ai-interventions-html",
        "uk-magenta-book-guidance-impact-evaluation-ai-interventions",
        "government impact-evaluation guidance for AI interventions",
        "Sections 1-2 and linked annexes: select an evaluation approach, articulate theory of change and baseline, consider evolving systems, heterogeneity, public attitudes and AI-specific evaluation challenges.",
        "Free public UK government guidance. The source is UK-specific methodological guidance; it does not replace local Nigerian legal, ethical or institutional review.",
        "official_GOV_UK_guidance_opened_and_updated_date_scope_and_AI_evaluation_sections_checked",
    ),
    _new_resource(
        "d078-area-pol-oecd-citizen-participation-guidelines",
        "OECD Guidelines for Citizen Participation Processes",
        "Organisation for Economic Co-operation and Development",
        "global",
        "document",
        "advanced",
        "https://www.oecd.org/content/dam/oecd/en/publications/reports/2022/09/oecd-guidelines-for-citizen-participation-processes_63b34541/f765caf6-en.pdf",
        "oecd-guidelines-citizen-participation-processes-2022",
        "public-governance participation design guidance",
        "Full report: principles and step-by-step participation-process design, including when to use different participation methods, inclusion, integrity, evaluation and feedback to participants.",
        "Free public PDF. Link to the OECD source; reuse remains subject to OECD publication terms.",
        "official_OECD_PDF_opened_and_contents_and_participation_process_guidance_checked",
    ),
    _new_resource(
        "d078-area-pol-oecd-regulatory-impact-assessment",
        "Best Practice Principles for Regulatory Impact Analysis",
        "Organisation for Economic Co-operation and Development",
        "global",
        "document",
        "advanced",
        "https://www.oecd.org/en/publications/regulatory-impact-assessment_7a9638cb-en/full-report/component-5.html",
        "oecd-regulatory-impact-assessment-best-practice-principles",
        "regulatory-policy analysis guidance",
        "Best-practice-principles section: assess problem and objectives, compare feasible alternatives and impacts, consult affected parties, and connect analysis with implementation, monitoring and review.",
        "Free public report chapter. OECD recommendations are comparative guidance, not a Nigerian statute or a substitute for locally applicable procedures.",
        "official_OECD_report_chapter_opened_and_RIA_principles_consultation_and_review_sections_checked",
    ),
    _new_resource(
        "d078-area-pol-nsib-investigation-rulemaking-ria-handbook",
        "Investigation Rulemaking Handbook: Regulatory Impact Assessment Methodology",
        "Nigerian Safety Investigation Bureau",
        "nigeria",
        "document",
        "expert",
        "https://edoc.nsib.gov.ng/app/static/images/Uploaded/Investigation_RuleMaking_Handbook_Issue_01_Rev_01_Sept_2023.pdf#page=51",
        "nsib-investigation-rulemaking-handbook-ria-methodology-2023",
        "Nigerian agency rulemaking and RIA procedure handbook",
        "Chapter 6, printed pp. 51-52 (PDF viewer pp. 52-53): NSIB purpose, RIA scope, comparison with non-regulatory alternatives, anticipated benefits and costs, and RIA form. This describes NSIB's own rulemaking procedure and must not be generalized as a whole-of-government Nigerian RIA standard.",
        "Free public NSIB PDF. Agency- and sector-specific; do not represent it as a universal Nigerian procedure.",
        "official_NSIB_handbook_opened_and_RIA_methodology_and_agency_scope_checked",
    ),
    _new_resource(
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "Solving Public Policy Problems (free Stanford CDDRL course)",
        "Stanford University, Center on Democracy, Development and the Rule of Law",
        "global",
        "course",
        "intermediate",
        "https://cddrl.fsi.stanford.edu/news/reimagining-public-policy-education-stanford-and-beyond",
        "stanford-cddrl-solving-public-policy-problems-mooc",
        "free public-policy MOOC with case-based video modules",
        "Course overview and six modules: problem-solving framework, public-sector cases, policy change and evaluation; module pages provide free mini-lectures and case material for learners in different countries.",
        "Stanford describes the course as a free public MOOC. Embedded video pages may rely on YouTube availability; course access is not academic credit or a formal Stanford credential.",
        "official_Stanford_CDDRL_course_page_opened_and_free_access_audience_and_module_structure_checked",
    ),
    _new_resource(
        "d078-area-pol-stanford-policy-evaluation-video",
        "Evaluating Social Programs: Stanford CDDRL policy case-study videos",
        "Stanford University, Center on Democracy, Development and the Rule of Law",
        "global",
        "video",
        "intermediate",
        "https://cddrl.fsi.stanford.edu/news/module-2-cddrls-solving-public-policy-problems-online-course-out-now",
        "stanford-cddrl-policy-course-module-2-evaluating-social-programs-video",
        "university public-policy case-study video module",
        "Module 2 videos on unpacking a public problem, tracing its causes, selecting intervention points and interpreting a randomized evaluation of a health-delivery programme in Bihar, India; the page links the full lecture playlist.",
        "Free public course page with embedded videos; direct player playback, captions and runtime were not independently verified. The case is Indian and should be treated as a comparative example, not a Nigeria case.",
        "official_Stanford_module_page_opened_video_topics_case_context_and_playlist_link_checked_player_not_independently_verified",
        confidence="medium",
    ),
    _new_resource(
        "d078-area-pol-lse-public-policy-definition-video",
        "Defining Public Policy (LSE video)",
        "London School of Economics and Political Science",
        "global",
        "video",
        "beginner",
        "https://www.youtube.com/watch?v=yPgxNHGMVIM",
        "lse-public-policy-analysis-course-defining-public-policy-video",
        "university public-policy explainer video",
        "LSE Public Policy Analysis course video in which course convenor Daniel Berliner introduces core facets of public policy and policy decision-making; source metadata describes the lecture topic.",
        "Public YouTube video listing; playback, runtime and captions were not independently verified. The video is an introductory concept resource, not a Nigerian policy-law source.",
        "YouTube_title_description_and_LSE_course_attribution_checked_player_not_independently_verified",
        confidence="medium",
    ),
    _new_resource(
        "d078-area-pol-rayyan-official-getting-started-help",
        "Getting Started with Rayyan (official Help Center)",
        "Rayyan",
        "global",
        "tutorial",
        "beginner",
        "https://help.rayyan.ai/hc/en-us/articles/22697630697617-Getting-Started-with-Rayyan",
        "rayyan-official-getting-started-help-center-2026",
        "official systematic-review software help article",
        "Getting Started: create a review, import records, detect duplicates, screen titles/abstracts and full texts, extract data and export; use the plan table to identify free versus paid features.",
        "Public article is free to read; using Rayyan requires an account. The help page distinguishes all-plan features from paid and institutional features; free-plan limits may change.",
        "official_Rayyan_help_page_opened_and_workflow_and_free_paid_feature_table_checked",
        access_type="mixed",
    ),
    _new_resource(
        "d078-area-pol-rayyan-systematic-review-video",
        "How to do a Systematic Review: Rayyan tutorial video",
        "Learn Meta-Analysis",
        "global",
        "video",
        "beginner",
        "https://www.youtube.com/watch?v=1YWABilWWIg",
        "learn-meta-analysis-rayyan-systematic-review-tutorial-video",
        "systematic-review software tutorial video",
        "Video description and chapter list: set up a review, detect duplicates, screen titles/abstracts and full texts, and consider data extraction; the creator discusses workflow benefits and limitations.",
        "Public YouTube video listing; playback, runtime and captions were not independently verified. Rayyan's free and paid plan limits are documented separately in its official help/pricing pages.",
        "YouTube_title_description_and_chapters_reviewed_player_not_independently_verified",
        confidence="medium",
    ),
    _new_resource(
        "d078-area-pol-alma-nigeria-rmnca-s-scorecard-video",
        "Nigeria RMNCAH Scorecard: data-to-action case video",
        "African Leaders Malaria Alliance / UNICEF and Nigerian partners",
        "nigeria",
        "video",
        "intermediate",
        "https://scorecardhub.org/best-practices/video-nigeria-rmncah-scorecard/",
        "alma-nigeria-rmnca-scorecard-accountability-video",
        "Nigeria public-health scorecard case video",
        "Video and description: Nigerian use of RMNCAH scorecards to make health data visible across all 36 states and support action, accountability and advocacy; see the page's video player.",
        "Free public case page; video is embedded. Playback, captions and runtime were not independently verified; this is a health-sector case, not a generic scorecard standard.",
        "ALMA_page_opened_and_Nigeria_36_state_scope_and_video_description_checked_player_not_independently_verified",
        confidence="medium",
    ),
    _new_resource(
        "d078-area-pol-plac-nigeria-appropriation-process-video",
        "Nigeria's 2026 Appropriation Process: public-budget explainer",
        "Policy and Legal Advocacy Centre (PLAC)",
        "nigeria",
        "video",
        "intermediate",
        "https://www.youtube.com/watch?v=-H_xxVT_idg",
        "plac-nigeria-2026-appropriation-process-explainer-video",
        "Nigerian civic-education interview video",
        "Video description: House Public Accounts Committee Chair Bamidele Salam discusses Nigeria's 2026 appropriation process and legislative review/monitoring. Use as a dated public-finance example, not a timeless or current-year budget guide.",
        "Public YouTube listing; playback, runtime and captions were not independently verified. Content concerns the 2026 appropriation cycle and can become outdated.",
        "YouTube_title_description_speaker_affiliation_and_2026_budget_scope_checked_player_not_independently_verified",
        confidence="medium",
    ),
])
for sequence_order, resource in enumerate(NEW_RESOURCES, start=301):
    resource["sequenceOrder"] = sequence_order


TARGET_RESOURCES = {
    "area:d078-politics-governance-public-policy": [
        "d078-area-pol-noun-pol111-elements-political-science",
        "d078-area-pol-openstax-political-science-textbook",
        "d078-area-pol-comparative-government-oer-textbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-area-pol-nilds-legislative-oversight-manual",
    ],
    "area_enrichment_item:d078-a03-competency-ai-transparency-and-impact": [
        "d078-area-pol-uk-algorithmic-transparency-standard-hub",
        "d078-area-pol-nigeria-national-ai-strategy-2024-draft",
        "d078-area-pol-ogp-ai-public-sector-impact-webinar",
        "d078-area-pol-uk-magenta-ai-impact-evaluation",
        "d078-method4-digital-aoir-guidelines",
    ],
    "area_enrichment_item:d078-a03-competency-evaluation-judgement": [
        "d078-method3-evaluation-magenta-book",
        "d078-method3-causal-unicef-videos",
        "d078-method3-causal-worldbank-handbook",
        "d078-method4-appraisal-nigeria-survey",
        "d078-method-nbs-time-use-methodology",
    ],
    "area_enrichment_item:d078-a03-competency-review-auditability": [
        "d078-area-pol-uk-algorithmic-transparency-standard-hub",
        "d078-area-pol-ogp-ai-public-sector-impact-webinar",
        "d078-b26-codebook-llms-paper",
        "d078-area-pol-nigeria-national-ai-strategy-2024-draft",
        "d078-b26-naijasenti-data",
    ],
    "area_enrichment_item:d078-a03-knowledge-institutions-policy": [
        "d078-area-pol-noun-pol111-elements-political-science",
        "d078-area-pol-openstax-political-science-textbook",
        "d078-area-pol-comparative-government-oer-textbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-area-pol-budget-office-faq-budget-monitoring",
    ],
    "area_enrichment_item:d078-a03-method-ai-assisted-evidence-synthesis": [
        "d078-method4-appraisal-campbell-course",
        "d078-method4-appraisal-campbell-video",
        "d078-area-pol-rayyan-official-getting-started-help",
        "d078-area-pol-rayyan-systematic-review-video",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area_enrichment_item:d078-a03-method-evaluate-ai-public-intervention": [
        "d078-area-pol-uk-magenta-ai-impact-evaluation",
        "d078-area-pol-ogp-ai-public-sector-impact-webinar",
        "d078-area-pol-nigeria-national-ai-strategy-2024-draft",
        "d078-method3-causal-unicef-videos",
        "d078-method2-nbs-ghs-panel",
    ],
    "area_enrichment_item:d078-a03-method-policy-evidence-review": [
        "d078-method4-appraisal-campbell-course",
        "d078-method4-appraisal-campbell-video",
        "d078-method4-communication-reading-guide",
        "d078-method4-communication-toolkit",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area_enrichment_item:d078-a03-method-policy-foresight-scenarios": [
        "d078-method5-scenario-gov-toolkit",
        "d078-method5-scenario-tudelft-course",
        "d078-method5-scenario-finland-video",
        "d078-method5-scenario-oecd-toolkit",
        "d078-method5-scenario-nigeria2050",
    ],
    "area_enrichment_item:d078-a03-method-policy-text-as-data": [
        "d078-b9-sklearn-social-text-context",
        "d078-b26-text-analysis-basics-video",
        "d078-b26-naijasenti-paper",
        "d078-b26-naijasenti-data",
        "d078-b26-codebook-llms-paper",
    ],
    "area_enrichment_item:d078-a03-method-programme-evaluation": [
        "d078-method3-evaluation-magenta-book",
        "d078-method3-causal-unicef-videos",
        "d078-method3-causal-worldbank-handbook",
        "d078-area-pol-stanford-policy-evaluation-video",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area_enrichment_item:d078-a03-method-survey-sampling": [
        "d078-method-pew-question-guide",
        "d078-method-ukds-survey-data",
        "d078-method-ukds-weights-video",
        "d078-method-nbs-time-use-methodology",
        "d078-method-nbs-time-use-catalog",
    ],
    "area_enrichment_item:d078-a03-skill-policy-brief-writing": [
        "d078-method4-communication-reading-guide",
        "d078-method4-communication-video",
        "d078-method4-communication-toolkit",
        "d078-method4-communication-policy-brief-guide",
        "d078-area-pol-nilds-legislative-oversight-manual",
    ],
    "area_enrichment_item:d078-a03-skill-stakeholder-mapping": [
        "d078-area-pol-oecd-citizen-participation-guidelines",
        "d078-method2-openlearn-participation",
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-ogp-ai-public-sector-impact-webinar",
        "d078-area-pol-budget-office-imonitor-portal",
    ],
    "area_enrichment_item:d078-a03-skill-validate-text-measures": [
        "d078-b26-codebook-llms-paper",
        "d078-b26-naijasenti-paper",
        "d078-b26-naijasenti-data",
        "d078-b26-text-analysis-basics-video",
        "d078-b9-sklearn-social-text-context",
    ],
    "area_enrichment_item:d078-a03-tool-kobotoolbox-survey": [
        "d078-b12-kobo-quickstart",
        "d078-b12-kobo-formbuilder",
        "d078-b12-kobo-video",
        "d078-method-kobo-xlsform-guide",
        "d078-cert-kobo-essentials",
        "d078-method-nbs-time-use-household-questionnaire",
    ],
    "area_enrichment_item:d078-a03-tool-rayyan-screening": [
        "d078-area-pol-rayyan-official-getting-started-help",
        "d078-area-pol-rayyan-systematic-review-video",
        "d078-method4-appraisal-campbell-course",
        "d078-method4-appraisal-campbell-video",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area_enrichment_item:d078-a34-a03-competency-inclusion-response-accountability": [
        "d078-area-pol-oecd-citizen-participation-guidelines",
        "d078-method2-openlearn-participation",
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-alma-nigeria-rmnca-s-scorecard-video",
        "d078-area-pol-budget-office-imonitor-portal",
    ],
    "area_enrichment_item:d078-a34-a03-competency-options-impact-analysis": [
        "d078-area-pol-oecd-regulatory-impact-assessment",
        "d078-area-pol-nsib-investigation-rulemaking-ria-handbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-method3-evaluation-magenta-book",
    ],
    "area_enrichment_item:d078-a34-a03-knowledge-regulatory-policy-cycle": [
        "d078-area-pol-noun-pol111-elements-political-science",
        "d078-area-pol-openstax-political-science-textbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-area-pol-nsib-investigation-rulemaking-ria-handbook",
    ],
    "area_enrichment_item:d078-a34-a03-method-community-scorecard": [
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-alma-nigeria-rmnca-s-scorecard-video",
        "d078-area-pol-budget-office-imonitor-portal",
        "d078-area-pol-budget-office-faq-budget-monitoring",
        "d078-area-pol-oecd-citizen-participation-guidelines",
    ],
    "area_enrichment_item:d078-a34-a03-method-participation-design": [
        "d078-area-pol-oecd-citizen-participation-guidelines",
        "d078-method2-openlearn-participation",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-alma-nigeria-rmnca-s-scorecard-video",
        "d078-area-pol-nilds-legislative-oversight-manual",
    ],
    "area_enrichment_item:d078-a34-a03-method-ria": [
        "d078-area-pol-oecd-regulatory-impact-assessment",
        "d078-area-pol-nsib-investigation-rulemaking-ria-handbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-area-pol-openstax-political-science-textbook",
    ],
    "area_enrichment_item:d078-a34-a03-skill-public-evidence-tracking": [
        "d078-area-pol-budget-office-imonitor-portal",
        "d078-area-pol-budget-office-faq-budget-monitoring",
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-plac-nigeria-appropriation-process-video",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area_enrichment_item:d078-a34-a03-tool-budget-imonitor": [
        "d078-area-pol-budget-office-imonitor-portal",
        "d078-area-pol-budget-office-faq-budget-monitoring",
        "d078-area-pol-plac-nigeria-appropriation-process-video",
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-oecd-citizen-participation-guidelines",
    ],
    "area-task:d078-politics-governance-public-policy-ai-supported-policy-evidence-synthesis": [
        "d078-area-pol-rayyan-official-getting-started-help",
        "d078-area-pol-rayyan-systematic-review-video",
        "d078-method4-appraisal-campbell-course",
        "d078-area-pol-nigeria-national-ai-strategy-2024-draft",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area-task:d078-politics-governance-public-policy-citizen-participation-process": [
        "d078-area-pol-oecd-citizen-participation-guidelines",
        "d078-method2-openlearn-participation",
        "d078-area-pol-alma-nigeria-rmnca-s-scorecard-video",
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-budget-office-imonitor-portal",
    ],
    "area-task:d078-politics-governance-public-policy-computational-policy-text-analysis": [
        "d078-b9-sklearn-social-text-context",
        "d078-b26-text-analysis-basics-video",
        "d078-b26-naijasenti-paper",
        "d078-b26-naijasenti-data",
        "d078-b26-codebook-llms-paper",
    ],
    "area-task:d078-politics-governance-public-policy-core-task-family": [
        "d078-area-pol-noun-pol111-elements-political-science",
        "d078-area-pol-openstax-political-science-textbook",
        "d078-area-pol-comparative-government-oer-textbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-area-pol-nilds-legislative-oversight-manual",
    ],
    "area-task:d078-politics-governance-public-policy-evaluate-ai-enabled-public-interventions": [
        "d078-area-pol-uk-magenta-ai-impact-evaluation",
        "d078-area-pol-ogp-ai-public-sector-impact-webinar",
        "d078-area-pol-nigeria-national-ai-strategy-2024-draft",
        "d078-method3-causal-unicef-videos",
        "d078-method3-causal-worldbank-handbook",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area-task:d078-politics-governance-public-policy-institution-and-policy-analysis": [
        "d078-area-pol-noun-pol111-elements-political-science",
        "d078-area-pol-openstax-political-science-textbook",
        "d078-area-pol-comparative-government-oer-textbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-area-pol-budget-office-faq-budget-monitoring",
    ],
    "area-task:d078-politics-governance-public-policy-legislative-community-scorecard-oversight": [
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-alma-nigeria-rmnca-s-scorecard-video",
        "d078-area-pol-budget-office-imonitor-portal",
        "d078-area-pol-budget-office-faq-budget-monitoring",
        "d078-area-pol-plac-nigeria-appropriation-process-video",
    ],
    "area-task:d078-politics-governance-public-policy-monitoring-evaluation": [
        "d078-method3-causal-unicef-videos",
        "d078-method3-causal-worldbank-handbook",
        "d078-method3-evaluation-magenta-book",
        "d078-area-pol-stanford-policy-evaluation-video",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area-task:d078-politics-governance-public-policy-policy-evidence-brief": [
        "d078-method4-communication-reading-guide",
        "d078-method4-communication-video",
        "d078-method4-communication-toolkit",
        "d078-area-pol-nilds-legislative-oversight-manual",
        "d078-area-pol-budget-office-faq-budget-monitoring",
    ],
    "area-task:d078-politics-governance-public-policy-political-survey-opinion": [
        "d078-method-pew-question-guide",
        "d078-method-ukds-survey-data",
        "d078-method-ukds-weights-video",
        "d078-method-nbs-time-use-methodology",
        "d078-method4-appraisal-nigeria-survey",
    ],
    "area-task:d078-politics-governance-public-policy-regulatory-impact-assessment": [
        "d078-area-pol-oecd-regulatory-impact-assessment",
        "d078-area-pol-nsib-investigation-rulemaking-ria-handbook",
        "d078-area-pol-stanford-solving-public-policy-problems-course",
        "d078-area-pol-lse-public-policy-definition-video",
        "d078-area-pol-budget-office-faq-budget-monitoring",
    ],
    "area-task:d078-politics-governance-public-policy-responsible-ai-assisted-opinion-survey-workflow": [
        "d078-area-pol-nigeria-national-ai-strategy-2024-draft",
        "d078-area-pol-ogp-ai-public-sector-impact-webinar",
        "d078-b26-codebook-llms-paper",
        "d078-method-pew-question-guide",
        "d078-method-nbs-time-use-methodology",
    ],
    "area-task:d078-politics-governance-public-policy-strategic-foresight-and-policy-scenarios": [
        "d078-method5-scenario-gov-toolkit",
        "d078-method5-scenario-tudelft-course",
        "d078-method5-scenario-finland-video",
        "d078-method5-scenario-oecd-toolkit",
        "d078-method5-scenario-nigeria2050",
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
    if len(expected_targets) != 38:
        raise ValueError(f"Politics/Governance denominator changed; expected 38, found {len(expected_targets)}")
    if set(TARGET_RESOURCES) != set(expected_targets):
        missing = sorted(set(expected_targets) - set(TARGET_RESOURCES))
        extra = sorted(set(TARGET_RESOURCES) - set(expected_targets))
        raise ValueError(f"Politics/Governance target map differs from frozen inventory; missing={missing}, extra={extra}")

    resource_catalog = _domain_resource_catalog(domain_inventory)
    resource_catalog.update({resource["id"]: resource for resource in NEW_RESOURCES})
    new_resource_ids = {resource["id"] for resource in NEW_RESOURCES}
    targets = []
    used_new_resource_ids: set[str] = set()
    for target_id, inventory_target in sorted(expected_targets.items()):
        target_name = inventory_target["target_name"]
        links = []
        for resource_id in TARGET_RESOURCES[target_id]:
            resource = resource_catalog.get(resource_id)
            if resource is None:
                raise ValueError(f"Resource ID is missing from the closed catalog or new source list: {resource_id}")
            locator = (resource.get("sourceProvenance") or {}).get("locator")
            if not locator:
                raise ValueError(f"Resource has no inspected source locator: {resource_id}")
            links.append({
                "resource_id": resource_id,
                "locator": f"{locator} Target: {target_name}.",
            })
            if resource_id in new_resource_ids:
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

    unused_new = new_resource_ids - used_new_resource_ids
    if unused_new:
        raise ValueError(f"Newly verified source records are unused: {sorted(unused_new)}")

    return {
        "schema_version": 1,
        "batch_id": "d078_politics_governance_public_policy_area_resources_2026_12_08",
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
