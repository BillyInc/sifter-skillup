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


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_08_psychology.json"
AREA_ID = "D078:psychology-social-behaviour"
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


SOURCE_ROWS = [
    (
        "d078-psych-noun-pad251-courseware",
        "PAD 251: Introduction to Social Psychology (NOUN courseware)",
        "National Open University of Nigeria",
        "nigeria",
        "document",
        "intermediate",
        "https://nou.edu.ng/coursewarecontent/PAD%20251.pdf#page=7",
        "noun-pad251-introduction-to-social-psychology-courseware",
        "official Nigerian university courseware PDF",
        "Course contents and Units 1-5, including social psychology, social cognition, social perception, attitudes, persuasion, stereotypes, prejudice, groups, social influence, behaviour modification and research; PDF viewer pp. 7-9 and relevant module sections.",
        "Free public PDF access from NOUN. Publisher copyright applies; link to the source rather than rehosting. Course material is an open learning resource, not a claim about a student's current prescribed syllabus.",
        "official_NOUN_PDF_opened_contents_and_social_psychology_units_checked",
    ),
    (
        "d078-psych-noun-pad251-video-library",
        "PAD251: Introduction to Social Psychology (NOUN instructional-video listing)",
        "National Open University of Nigeria",
        "nigeria",
        "video",
        "beginner",
        "https://videos.nou.edu.ng/product/249",
        "noun-videos-pad251-introduction-to-social-psychology",
        "official Nigerian university video-course listing",
        "PAD251 listing describes the instructional-video material-review for social psychology, attitudes and behaviour in communities and identifies the NOUN course and learning outcomes.",
        "The listing is public. Full video playback, sign-in requirements, enrollment and any fee were not independently verified; access may be mixed. No claim of free full-video access is made.",
        "official_NOUN_video_listing_opened_course_scope_checked_playback_and_price_not_verified",
        "mixed",
        "medium",
    ),
    (
        "d078-psych-unn-psychology-course-modules",
        "Psychology Course Modules: research design, social psychology and ethnicity (UNN)",
        "University of Nigeria, Nsukka",
        "nigeria",
        "webpage",
        "intermediate",
        "https://socialscs.unn.edu.ng/psychology-course-modules-2/",
        "unn-psychology-course-modules-social-psychology-ethnicity",
        "official Nigerian university course-module page",
        "Psychology course descriptions include research variables, sampling and experimental designs, PSY 241 Introduction to Social Psychology, and PSY 242 Psychology of Ethnicity and Ethnic Groups with Nigeria-specific group-relations applications.",
        "Free public university webpage. It describes course modules; it is not a full textbook, current national curriculum, or a claim that every Nigerian university uses the same syllabus.",
        "official_UNN_course_page_opened_research_design_and_Nigeria_ethnicity_modules_checked",
    ),
    (
        "d078-psych-openstax-social-psychology",
        "Social Psychology (Psychology 2e, OpenStax)",
        "OpenStax / Rice University",
        "global",
        "book",
        "beginner",
        "https://openstax.org/books/psychology-2e/pages/12-1-what-is-social-psychology",
        "openstax-psychology-2e-chapter-12-social-psychology",
        "open licensed introductory psychology textbook section",
        "Chapter 12, sections 12.1-12.7: social psychology, self-presentation, attitudes and persuasion, conformity and obedience, aggression, prosocial behaviour, attraction and relationships; use the free book contents to move across sections.",
        "Free web/PDF access. OpenStax textbook licensing applies; check the displayed license before adapting or redistributing. Examples are not Nigerian population evidence.",
        "official_OpenStax_chapter_and_access_page_opened_topics_and_free_book_access_checked",
    ),
    (
        "d078-psych-spsp-intro-video",
        "What Is Social Psychology? (Society for Personality and Social Psychology video)",
        "Society for Personality and Social Psychology",
        "global",
        "video",
        "beginner",
        "https://www.youtube.com/watch?v=CEw23EFu4rc",
        "spsp-what-is-social-psychology-video",
        "professional-society introductory video listed in OpenStax teaching guide",
        "OpenStax Psychology 2e Video Guide, Chapter 12, section 12.1, lists this SPSP professor-led introduction and suggests relating social-psychology principles to social media and behavioural economics.",
        "Public YouTube link. Playback, runtime and captions were not independently verified; examples are general, not Nigeria-specific.",
        "OpenStax_video_guide_and_SPSP_video_metadata_checked_player_not_independently_verified",
        "free",
        "medium",
    ),
    (
        "d078-psych-noba-introduction",
        "An Introduction to the Science of Social Psychology (Noba)",
        "Noba Project",
        "global",
        "course",
        "beginner",
        "https://nobaproject.com/textbooks/new-textbook-bfe1570f-0515-472b-baba-22b5acd2d15f/modules/an-introduction-to-the-science-of-social-psychology",
        "noba-introduction-science-social-psychology",
        "open social-psychology learning module",
        "Module sections on the scientific study of social influence, social context, attitudes, group processes and relations with sociology and political science.",
        "Free learner access on the Noba site. Its examples and theory are not Nigerian population evidence.",
        "Noba_module_opened_learning_scope_and_access_checked",
    ),
    (
        "d078-psych-itc-test-adaptation-guidelines",
        "ITC Guidelines for Translating and Adapting Tests (Second Edition)",
        "International Test Commission",
        "global",
        "document",
        "advanced",
        "https://www.intestcom.org/files/guideline_test_adaptation_2ed.pdf#page=1",
        "itc-guidelines-translating-adapting-tests-second-edition",
        "professional commission test-adaptation guideline PDF",
        "Second-edition guideline sections for preconditions, test development, confirmation, administration, score interpretation and documentation when adapting tests across languages and cultures.",
        "Public PDF link; the document is copyrighted by the International Test Commission. Use for learning and cite the source; permission may be needed for reproduction or adaptation. It is general guidance, not Nigerian legal or licensing advice.",
        "official_ITC_document_opened_version_and_copyright_notice_checked",
    ),
    (
        "d078-psych-nigeria-health-swap-sbcc-manual",
        "Nigeria HOPE-PHC Programme Operations Manual: Social Behavioural Change Communications Strategy",
        "Federal Ministry of Health and Social Welfare / Nigeria HOPE-PHC Programme",
        "nigeria",
        "document",
        "advanced",
        "https://swap.gov.ng/assets/NHSRII%20POM_version_Final_Sept_2026-C0K-m8Y0.pdf#page=183",
        "nigeria-hope-phc-operations-manual-sbcc-strategy-2026",
        "official Nigerian health-programme operations manual",
        "Chapter 6, section 6.4.3, Social Behavioural Change Communications Strategy (PDF viewer around p. 183): audience segmentation, demand creation, health-service uptake and coordination across national and state implementation. Use as a dated programme-design example, not an evaluation result.",
        "Free official-hosted PDF. This is a programme-specific operations manual dated September 2026, not a universal behaviour-change standard or evidence that the described intervention caused outcomes.",
        "official_Nigeria_programme_manual_opened_section_6_4_3_and_dated_scope_checked",
    ),
    (
        "d078-psych-pic-nigeria-behavioural-insights-video",
        "Evidence to Action: Unlocking Access to Credit and Capital for Women-Owned Businesses in Nigeria",
        "Policy Innovation Centre / Nigeria Economic Summit Group",
        "nigeria",
        "video",
        "intermediate",
        "https://www.youtube.com/watch?v=brVHV5euTUo",
        "pic-gender-inclusion-summit-2026-evidence-to-action-credit-video",
        "Nigerian policy-centre public event video",
        "Policy Innovation Centre video listing for the 2026 Gender and Inclusion Summit session on improving access to credit and capital for women-owned businesses in Nigeria; use as an applied policy discussion and inspect its evidence and proposals critically.",
        "Public YouTube listing; playback, captions and session contents were not independently verified. It is an event discussion, not a controlled evaluation or proof of intervention impact.",
        "official_Policy_Innovation_Centre_video_listing_title_date_and_Nigeria_scope_checked_player_not_independently_verified",
        "free",
        "medium",
    ),
    (
        "d078-psych-pmi-nigeria-campaign-video",
        "Strengthening the Outcomes of Net Distribution Campaigns in Nigeria (PMI video)",
        "U.S. President's Malaria Initiative",
        "nigeria",
        "video",
        "intermediate",
        "https://www.youtube.com/watch?v=M51A_4eItAc",
        "pmi-nigeria-net-distribution-campaign-sbc-video",
        "public-health programme case video",
        "Video description identifies social and behaviour-change activities in 18 mass-distribution campaigns across 11 Nigerian states; use as an implementation case and ask what outcome measures and comparison evidence would be needed to evaluate impact.",
        "Public YouTube listing. Playback, runtime and captions were not independently verified. The description alone does not establish causal impact or intervention effectiveness.",
        "PMI_video_listing_description_and_Nigeria_campaign_scope_checked_player_not_independently_verified",
        "free",
        "medium",
    ),
    (
        "d078-psych-hitl-thematic-analysis-paper",
        "Qualitative Research in the Age of LLMs: A Human-in-the-Loop Approach to Hybrid Thematic Analysis",
        "International Conference of the Learning Sciences repository",
        "global",
        "document",
        "advanced",
        "https://repository.isls.org/bitstream/1/11227/1/ICLS2025_1123-1131.pdf#page=1",
        "icls-2025-human-in-loop-hybrid-thematic-analysis",
        "open research-methods conference paper",
        "ICLS 2025 paper, abstract and methods: six-stage hybrid human-in-the-loop thematic-analysis framework, human interpretation and decision-making, transparency, triangulation and an engineering-student motivation example.",
        "Free public conference-paper PDF. The worked example is not a Nigerian sample; use its process as a methodological proposal to critique and validate, not as proof that LLM coding is generally valid.",
        "ICLS_repository_PDF_opened_abstract_framework_and_example_checked",
    ),
    (
        "d078-psych-llm-qualitative-coding-guide",
        "Scaling Hermeneutics: A Guide to Qualitative Coding with LLMs for Reflexive Content Analysis",
        "EPJ Data Science / Springer Nature",
        "global",
        "document",
        "advanced",
        "https://link.springer.com/article/10.1140/epjds/s13688-025-00548-8",
        "epj-data-science-llm-qualitative-coding-guide-2025",
        "open research article and practical methods guide",
        "Methods and discussion sections present a human-led codebook workflow, model-specific fidelity checks, uncertain-case review and limits; the authors explicitly do not endorse automated coding universally and advise task-specific validation.",
        "Public article page and open text were available when checked. Research conclusions are task- and model-specific; do not upload confidential or identifiable participant data to an external model without authorization and safeguards.",
        "publisher_article_opened_workflow_limitations_and_validation_guidance_checked",
    ),
    (
        "d078-psych-llm-social-simulation-validation-review",
        "Validation Is the Central Challenge for Generative Social Simulation: A Critical Review of LLMs in Agent-Based Modeling",
        "Artificial Intelligence Review / Springer Nature",
        "global",
        "document",
        "expert",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC12627210/",
        "llm-agent-based-social-simulation-validation-critical-review-2025",
        "open peer-reviewed methodological review",
        "Review sections on empirical grounding, calibration, face-validity limitations, stochastic variation and reproducibility; use as a critique checklist for exploratory LLM-agent simulations and distinguish plausible text from validated social behaviour.",
        "Free full-text article via PubMed Central. This is an evolving research frontier, not a settled universal standard; verify the date and later evidence before making strong claims about current models.",
        "PMC_full_text_opened_title_and_validation_limitations_checked",
    ),
    (
        "d078-psych-stanford-simulation-validation-video",
        "Replication Strategies for More Robust Human Simulation (Stanford seminar video)",
        "Stanford Online / Stanford HCI Seminar",
        "global",
        "video",
        "advanced",
        "https://www.youtube.com/watch?v=377qf1tLAy4",
        "stanford-seminar-replication-strategies-human-simulation-2024",
        "university seminar recording",
        "Stanford seminar listing identifies replication strategies for LLM-based human simulation, including perturbation and iteration as robustness checks; the research talk describes risks to validity and robustness.",
        "Public YouTube listing; playback, runtime and captions were not independently verified. The talk is a research seminar, not a beginner software tutorial or evidence that synthetic agents represent Nigerians.",
        "Stanford_Online_video_listing_title_speaker_date_and_topic_checked_player_not_independently_verified",
        "free",
        "medium",
    ),
    (
        "d078-psych-unsdg-conflict-sensitivity-guide",
        "Good Practice Note on Conflict Sensitivity, Peacebuilding and Sustaining Peace",
        "United Nations Sustainable Development Group",
        "global",
        "document",
        "advanced",
        "https://unsdg.un.org/sites/default/files/2022-05/UNSDG%20Good%20Practice%20Note%20Conflict%20Sensitivity%20Peacebuilding%20Sustaining%20Peace.pdf#page=3",
        "unsdg-conflict-sensitivity-peacebuilding-good-practice-note-2022",
        "United Nations practice note and programming guide",
        "Executive summary and conflict-sensitive programming steps: understand context, analyse activity-context interaction, adapt/manage risks, leverage peacebuilding opportunities, and monitor/evaluate; use alongside local context evidence.",
        "Free public PDF. It is UN-system practice guidance, not Nigerian law or a substitute for local safety advice; do not generalize its examples as evidence about a particular Nigerian community.",
        "official_UNSDG_note_opened_scope_and_five_step_guidance_checked",
    ),
    (
        "d078-psych-perl-conflict-sensitivity-video",
        "Overview of Conflict Sensitivity: A Do No Harm Approach to Programming (PERL Nigeria)",
        "Partnership to Engage, Reform and Learn (PERL Nigeria)",
        "nigeria",
        "video",
        "beginner",
        "https://www.youtube.com/watch?v=w5CzlcE08Fg",
        "perl-nigeria-conflict-sensitivity-do-no-harm-video",
        "Nigeria-focused development-programming explainer video",
        "PERL Nigeria video description frames how development programmes can unintentionally worsen conflict and introduces conflict-sensitive programming and Do No Harm questions.",
        "Public YouTube listing dated 2018; playback, runtime and captions were not independently verified. Treat as introductory Nigerian programming context, not as current security guidance or a substitute for updated local analysis.",
        "PERL_Nigeria_video_listing_title_description_and_date_checked_player_not_independently_verified",
        "free",
        "medium",
    ),
    (
        "d078-psych-nigeriawatch-database",
        "Nigeria Watch: Database and Methodological Notes on Lethal Violence and Conflict",
        "Nigeria Watch / IFRA-Nigeria and partner research network",
        "nigeria",
        "dataset",
        "advanced",
        "https://nigeriawatch.org/index.php?html=15",
        "nigeria-watch-database-methodology-faq",
        "Nigeria-focused conflict-event database and methodology page",
        "Database FAQ explains event coverage and that reporting is based on analysis of ten national daily newspapers, supplemented by human-rights and police reports where available; use for event-pattern exploration and inspect source, coverage and reporting limits.",
        "Public site access was listed. Database export, current update cadence and reuse terms were not independently verified. Media-derived event counts are not a complete census, individual-level measure, causal estimate, or neutral measure of all violence.",
        "Nigeria_Watch_methodology_FAQ_search_listing_checked_newspaper_basis_and_scope_recorded_access_cadence_not_verified",
        "mixed",
        "medium",
    ),
    (
        "d078-psych-opensesame-beginner-tutorial",
        "Build a Gaze-Cuing Experiment (OpenSesame beginner tutorial)",
        "OpenSesame / Centre for Cognitive Science, University of Groningen",
        "global",
        "tutorial",
        "beginner",
        "https://osdoc.cogsci.nl/4.1/tutorials/beginner/",
        "opensesame-beginner-gaze-cuing-experiment-tutorial",
        "official open-source experiment-builder tutorial",
        "Step-by-step beginner tutorial builds a gaze-cuing experiment with practice and experimental phases, participant instructions, response collection and data output; use only with an ethically approved, low-risk class exercise.",
        "Free official documentation; OpenSesame is open-source software. The worked task is not a validated psychological assessment or clinical instrument.",
        "official_OpenSesame_tutorial_opened_gaze_cuing_workflow_and_beginner_scope_checked",
    ),
    (
        "d078-psych-psychopy-how-to-guides",
        "PsychoPy experiment-building how-to guides and teaching resources",
        "PsychoPy project",
        "global",
        "tutorial",
        "beginner",
        "https://devdocs.psychopy.org/tutorials/index.html",
        "psychopy-official-experiment-builder-tutorial-index",
        "official open-source software documentation and teaching index",
        "Official tutorials include Stroop, lexical-decision, digit-span and n-back tasks; documentation explains Builder/Coder routes and experiment creation. These are task-building examples, not validated diagnostic tests.",
        "Free documentation and open-source software. Online hosting, participant recruitment and third-party services may have separate terms or costs.",
        "official_PsychoPy_tutorial_index_opened_experiment_examples_and_access_checked",
    ),
    (
        "d078-psych-limesurvey-manual",
        "LimeSurvey Manual: Survey Design, Question Types and Results",
        "LimeSurvey",
        "global",
        "tutorial",
        "beginner",
        "https://www.limesurvey.org/manual/",
        "limesurvey-official-manual",
        "official survey-software documentation",
        "Manual contents cover survey setup, question and group design, languages, sharing, response management, statistics, exports, backups and privacy settings; use a small fictional or consented pilot survey for practice.",
        "The manual is public. LimeSurvey Community Edition is open-source; hosted-plan features, account terms and costs vary. Never collect identifiable or sensitive data in a practice survey without approval and safeguards.",
        "official_LimeSurvey_manual_opened_topics_and_CE_vs_hosted_plan_scope_checked",
        "mixed",
        "high",
    ),
    (
        "d078-psych-psytoolkit-experiment-library",
        "PsyToolkit experiment library, questionnaires and tutorials",
        "PsyToolkit",
        "global",
        "tutorial",
        "beginner",
        "https://psytoolkit.org/",
        "psytoolkit-official-experiment-library-and-learning-guides",
        "official psychology-experiment and survey learning platform",
        "Landing page links a library of browser-run cognitive experiments, questionnaire/experiment authoring guides, R introductions and video-supported project tutorials; library examples can be run for learning without treating the results as clinical assessments.",
        "The site describes a free account for some documentation and functions; registration is required for some content. Confirm current terms before creating a study or collecting participant data.",
        "official_PsyToolkit_homepage_opened_experiment_library_tutorials_and_registration_limitations_checked",
        "mixed",
        "high",
    ),
]

NEW_RESOURCES: list[dict[str, Any]] = []
for source_row in SOURCE_ROWS:
    NEW_RESOURCES.append(_new_resource(*source_row))


TARGET_RESOURCES = {
    "area:d078-psychology-social-behaviour": [
        "d078-psych-noun-pad251-courseware", "d078-psych-noun-pad251-video-library",
        "d078-psych-openstax-social-psychology", "d078-psych-noba-introduction",
        "d078-psych-spsp-intro-video", "d078-psych-unn-psychology-course-modules",
    ],
    "area_enrichment_item:d078-a04-competency-audit-ai-qualitative-coding": [
        "d078-psych-hitl-thematic-analysis-paper", "d078-psych-llm-qualitative-coding-guide",
        "d078-b26-llm-evaluation-primer", "d078-b11-nvivo-coding-video",
        "d078-b11-nvivo-learning-hub",
        "d078-b21-qual-research-ethics-noun", "d078-psych-noun-pad251-courseware",
    ],
    "area_enrichment_item:d078-a04-competency-digital-data-provenance": [
        "d078-method4-digital-course", "d078-method4-digital-aoir-guidelines",
        "d078-method4-digital-nigeria-law", "d078-method4-data-nbs-privacy-policy",
        "d078-b26-naijasenti-paper", "d078-b26-naijasenti-data",
    ],
    "area_enrichment_item:d078-a04-competency-ethical-cultural-reflexivity": [
        "d078-b21-qual-research-ethics-noun", "d078-method4-digital-nigeria-law",
        "d078-b14-openscience-unilag-policy", "d078-b21-qual-ethics-uva",
        "d078-method5-ethics-leicester-video", "d078-psych-unn-psychology-course-modules",
    ],
    "area_enrichment_item:d078-a04-competency-measure-comparability-judgement": [
        "d078-psych-itc-test-adaptation-guidelines", "d078-method3-psychometrics-open-guidelines",
        "d078-b24-nigeria-language-validation", "d078-b15-uva-validity-reliability-video",
        "d078-b14-measurement-questionnaire-course", "d078-psych-noun-pad251-courseware",
    ],
    "area_enrichment_item:d078-a04-knowledge-behavioural-constructs": [
        "d078-psych-noun-pad251-courseware", "d078-psych-openstax-social-psychology",
        "d078-psych-noba-introduction", "d078-psych-spsp-intro-video",
        "d078-psych-unn-psychology-course-modules",
    ],
    "area_enrichment_item:d078-a04-knowledge-identity-groups-context": [
        "d078-psych-noun-pad251-courseware", "d078-psych-openstax-social-psychology",
        "d078-psych-noba-introduction", "d078-psych-unn-psychology-course-modules",
        "d078-method-ndhs-2024-summary", "d078-method-nbs-time-use-catalog",
    ],
    "area_enrichment_item:d078-a04-method-behavioural-research-design": [
        "d078-domain-noun-css331-social-research", "d078-method3-measure-openstax",
        "d078-psych-opensesame-beginner-tutorial", "d078-psych-psychopy-how-to-guides",
        "d078-method2-open-qualitative-textbook", "d078-b27-nbs-ghs-panel",
    ],
    "area_enrichment_item:d078-a04-method-comparative-mixed-analysis": [
        "d078-domain-noun-css331-social-research", "d078-b21-mixed-methods-uva-mixing",
        "d078-b21-mixed-methods-uva-design", "d078-method-ukds-survey-data",
        "d078-method-nbs-time-use-catalog", "d078-method2-nbs-ghs-panel",
    ],
    "area_enrichment_item:d078-a04-method-contextual-measure-adaptation": [
        "d078-psych-itc-test-adaptation-guidelines", "d078-b24-nigeria-language-validation",
        "d078-b14-measurement-questionnaire-course", "d078-method3-measure-fsa-cognitive-testing",
        "d078-method-nbs-time-use-household-questionnaire", "d078-b14-measurement-ncrm-video",
    ],
    "area_enrichment_item:d078-a04-method-digital-trace-inquiry": [
        "d078-method4-digital-course", "d078-method4-digital-aoir-guidelines",
        "d078-method4-digital-nigeria-law", "d078-b26-naijasenti-paper",
        "d078-b26-naijasenti-data", "d078-b9-sklearn-social-text-context",
    ],
    "area_enrichment_item:d078-a04-method-human-ai-social-interaction-study": [
        "d078-psych-openstax-social-psychology", "d078-psych-hitl-thematic-analysis-paper",
        "d078-b26-llm-evaluation-primer", "d078-psych-stanford-simulation-validation-video",
        "d078-b26-naijasenti-paper", "d078-method4-digital-aoir-guidelines",
    ],
    "area_enrichment_item:d078-a04-method-human-in-loop-llm-qualitative-analysis": [
        "d078-psych-hitl-thematic-analysis-paper", "d078-psych-llm-qualitative-coding-guide",
        "d078-b26-llm-evaluation-primer", "d078-b11-taguette-hands-on-exercise",
        "d078-b11-taguette-uvic-video", "d078-b21-qual-research-ethics-noun",
    ],
    "area_enrichment_item:d078-a04-method-llm-social-agent-simulation-experimental": [
        "d078-psych-llm-social-simulation-validation-review", "d078-psych-stanford-simulation-validation-video",
        "d078-method4-abm-social-research-course", "d078-b27-mesa-first-model",
        "d078-b27-lagos-abm-paper", "d078-psych-opensesame-beginner-tutorial",
    ],
    "area_enrichment_item:d078-a04-method-qualitative-group-inquiry": [
        "d078-domain-noun-css331-social-research", "d078-method2-open-qualitative-textbook",
        "d078-method-openlearn-interviews", "d078-method2-sage-qualitative-video",
        "d078-b25-ipa-nigeria-case", "d078-b21-qual-research-ethics-noun",
    ],
    "area_enrichment_item:d078-a04-skill-cognitive-pretesting-and-equivalence": [
        "d078-psych-itc-test-adaptation-guidelines", "d078-b24-nigeria-language-validation",
        "d078-b14-measurement-questionnaire-course", "d078-method3-measure-fsa-cognitive-testing",
        "d078-b14-measurement-ncrm-video", "d078-method-nbs-time-use-diary-questionnaire",
    ],
    "area_enrichment_item:d078-a04-skill-group-pattern-interpretation": [
        "d078-psych-noun-pad251-courseware", "d078-psych-unn-psychology-course-modules",
        "d078-psych-openstax-social-psychology", "d078-method-nbs-time-use-catalog",
        "d078-method-ndhs-2024-summary", "d078-b15-nbs-ghs-panel",
    ],
    "area_enrichment_item:d078-a04-skill-measurement-analysis": [
        "d078-method3-psychometrics-open-book", "d078-b24-psych-cran-package",
        "d078-b24-psych-scoring-vignette", "d078-b24-reliability-r-video",
        "d078-b24-nigeria-language-validation", "d078-b15-nbs-ghs-panel",
    ],
    "area_enrichment_item:d078-a04-tool-nvivo-tagging": [
        "d078-b11-nvivo-learning-hub", "d078-b11-nvivo-coding-video",
        "d078-method-taguette-guide", "d078-b11-taguette-hands-on-exercise",
        "d078-b11-taguette-uvic-video", "d078-b21-qual-research-ethics-noun",
    ],
    "area_enrichment_item:d078-a04-tools-quantitative-alternatives": [
        "d078-b9-pandas-datacarpentry-socialsci", "d078-b24-psych-cran-package",
        "d078-b12-spss-beginner-video", "d078-b15-stata-start-video",
        "d078-b15-stata-import-video", "d078-b27-nbs-ghs-panel",
    ],
    "area_enrichment_item:d078-a34-a04-competency-conflict-sensitivity": [
        "d078-psych-unsdg-conflict-sensitivity-guide", "d078-psych-perl-conflict-sensitivity-video",
        "d078-psych-nigeriawatch-database", "d078-b27-nbs-ghs-panel",
        "d078-psych-noun-pad251-courseware",
    ],
    "area_enrichment_item:d078-a34-a04-competency-contextual-intervention-evaluation": [
        "d078-psych-nigeria-health-swap-sbcc-manual", "d078-psych-pic-nigeria-behavioural-insights-video",
        "d078-psych-pmi-nigeria-campaign-video", "d078-method3-causal-worldbank-handbook",
        "d078-method3-evaluation-magenta-book", "d078-method4-appraisal-nigeria-survey",
    ],
    "area_enrichment_item:d078-a34-a04-method-behavioural-insights-cycle": [
        "d078-psych-nigeria-health-swap-sbcc-manual", "d078-psych-pic-nigeria-behavioural-insights-video",
        "d078-psych-pmi-nigeria-campaign-video", "d078-method3-causal-worldbank-handbook",
        "d078-method3-evaluation-magenta-book", "d078-b14-evaluation-unicef-case",
    ],
    "area_enrichment_item:d078-a34-a04-method-conflict-analysis": [
        "d078-psych-unsdg-conflict-sensitivity-guide", "d078-psych-perl-conflict-sensitivity-video",
        "d078-psych-nigeriawatch-database", "d078-method4-appraisal-nigeria-survey",
        "d078-method-nbs-time-use-catalog",
    ],
    "area-task:d078-psychology-social-behaviour-behavioural-insights-intervention": [
        "d078-psych-nigeria-health-swap-sbcc-manual", "d078-psych-pic-nigeria-behavioural-insights-video",
        "d078-psych-pmi-nigeria-campaign-video", "d078-method3-causal-worldbank-handbook",
        "d078-method3-evaluation-magenta-book", "d078-b14-evaluation-unicef-case",
    ],
    "area-task:d078-psychology-social-behaviour-behavioural-research-design": [
        "d078-domain-noun-css331-social-research", "d078-method3-measure-openstax",
        "d078-psych-opensesame-beginner-tutorial", "d078-psych-psychopy-how-to-guides",
        "d078-method-openlearn-interviews", "d078-b27-nbs-ghs-panel",
    ],
    "area-task:d078-psychology-social-behaviour-conflict-context-analysis": [
        "d078-psych-unsdg-conflict-sensitivity-guide", "d078-psych-perl-conflict-sensitivity-video",
        "d078-psych-nigeriawatch-database", "d078-b27-nbs-ghs-panel",
        "d078-psych-unn-psychology-course-modules",
    ],
    "area-task:d078-psychology-social-behaviour-core-task-family": [
        "d078-psych-noun-pad251-courseware", "d078-psych-openstax-social-psychology",
        "d078-psych-noba-introduction", "d078-psych-spsp-intro-video",
        "d078-psych-unn-psychology-course-modules",
    ],
    "area-task:d078-psychology-social-behaviour-group-identity-and-participation": [
        "d078-psych-noun-pad251-courseware", "d078-psych-unn-psychology-course-modules",
        "d078-psych-openstax-social-psychology", "d078-psych-noba-introduction",
        "d078-method-ndhs-2024-summary", "d078-method-nbs-time-use-catalog",
    ],
    "area-task:d078-psychology-social-behaviour-qualitative-group-inquiry": [
        "d078-domain-noun-css331-social-research", "d078-method2-open-qualitative-textbook",
        "d078-method-openlearn-interviews", "d078-method2-sage-qualitative-video",
        "d078-b25-ipa-nigeria-case", "d078-b21-qual-research-ethics-noun",
    ],
    "area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis": [
        "d078-method3-psychometrics-open-book", "d078-b24-psych-cran-package",
        "d078-b24-reliability-r-video", "d078-b15-uva-validity-reliability-video",
        "d078-b15-nbs-ghs-panel", "d078-method-nbs-time-use-methodology",
    ],
    "area-task:d078-social-behaviour-interaction-culturally-grounded-measure-adaptation": [
        "d078-psych-itc-test-adaptation-guidelines", "d078-b24-nigeria-language-validation",
        "d078-b14-measurement-questionnaire-course", "d078-method3-measure-fsa-cognitive-testing",
        "d078-method-nbs-time-use-household-questionnaire", "d078-b14-measurement-ncrm-video",
    ],
    "area-task:d078-social-behaviour-interaction-digital-trace-and-online-network-research": [
        "d078-method4-digital-course", "d078-method4-digital-aoir-guidelines",
        "d078-method4-digital-nigeria-law", "d078-b26-naijasenti-paper",
        "d078-b26-naijasenti-data", "d078-b9-sklearn-social-text-context",
    ],
    "area-task:d078-social-behaviour-interaction-human-in-the-loop-ai-qualitative-analysis": [
        "d078-psych-hitl-thematic-analysis-paper", "d078-psych-llm-qualitative-coding-guide",
        "d078-b26-llm-evaluation-primer", "d078-b11-taguette-hands-on-exercise",
        "d078-b11-taguette-uvic-video", "d078-b21-qual-research-ethics-noun",
        "d078-method4-digital-nigeria-law",
    ],
    "area-task:d078-social-behaviour-interaction-study-ai-mediated-social-behaviour-and-simulation": [
        "d078-psych-openstax-social-psychology", "d078-psych-stanford-simulation-validation-video",
        "d078-psych-llm-social-simulation-validation-review", "d078-method4-abm-social-research-course",
        "d078-b27-lagos-abm-paper", "d078-method4-digital-aoir-guidelines",
    ],
    "area_tool_option:d078-a04-tool-limesurvey": [
        "d078-psych-limesurvey-manual", "d078-b14-measurement-questionnaire-course",
        "d078-b19-qualtrics-build", "d078-method-nbs-time-use-household-questionnaire",
        "d078-method-nbs-time-use-diary-questionnaire",
    ],
    "area_tool_option:d078-a04-tool-nvivo": [
        "d078-b11-nvivo-learning-hub", "d078-b11-nvivo-coding-video",
        "d078-method-taguette-guide", "d078-b11-taguette-hands-on-exercise",
        "d078-b25-ipa-nigeria-case",
    ],
    "area_tool_option:d078-a04-tool-opensesame": [
        "d078-psych-opensesame-beginner-tutorial", "d078-psych-psychopy-how-to-guides",
        "d078-b27-ncrm-abm-video", "d078-domain-noun-css331-social-research",
        "d078-method-nbs-time-use-catalog",
    ],
    "area_tool_option:d078-a04-tool-psychopy": [
        "d078-psych-psychopy-how-to-guides", "d078-psych-opensesame-beginner-tutorial",
        "d078-psych-noun-pad251-courseware", "d078-b27-nbs-ghs-panel",
        "d078-b14-measurement-questionnaire-course",
    ],
    "area_tool_option:d078-a04-tool-psytoolkit": [
        "d078-psych-psytoolkit-experiment-library", "d078-psych-opensesame-beginner-tutorial",
        "d078-psych-psychopy-how-to-guides", "d078-b27-nbs-ghs-panel",
        "d078-psych-noun-pad251-courseware",
    ],
    "area_tool_option:d078-a04-tool-python": [
        "d078-b9-pandas-datacarpentry-socialsci", "d078-b9-sklearn-social-text-context",
        "d078-psych-llm-social-simulation-validation-review", "d078-b27-lagos-abm-paper",
        "d078-b27-nbs-ghs-panel",
    ],
    "area_tool_option:d078-a04-tool-r": [
        "d078-b24-psych-cran-package", "d078-b24-psych-scoring-vignette",
        "d078-b24-psych-reference-manual", "d078-method3-psychometrics-open-book",
        "d078-b24-reliability-r-video", "d078-b24-nigeria-language-validation",
    ],
    "area_tool_option:d078-a04-tool-spss": [
        "d078-b12-spss-beginner-video", "d078-b12-spss-gradpack",
        "d078-b15-psychometrics-series-page", "d078-b15-nbs-ghs-panel",
        "d078-method3-psychometrics-open-guidelines",
    ],
    "area_tool_option:d078-a04-tool-stata": [
        "d078-b15-stata-start-video", "d078-b15-stata-import-video",
        "d078-b22-probit-stata-webinar", "d078-b15-nbs-ghs-panel",
        "d078-method3-psychometrics-open-guidelines",
    ],
    "area_tool_option:d078-a04-tool-taguette": [
        "d078-method-taguette-guide", "d078-b11-taguette-hands-on-exercise",
        "d078-b11-taguette-uvic-video", "d078-b11-nvivo-coding-video",
        "d078-b25-ipa-nigeria-case",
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
    if len(expected_targets) != 45:
        raise ValueError(f"Psychology area denominator changed; expected 45, found {len(expected_targets)}")
    if set(TARGET_RESOURCES) != set(expected_targets):
        missing = sorted(set(expected_targets) - set(TARGET_RESOURCES))
        extra = sorted(set(TARGET_RESOURCES) - set(expected_targets))
        raise ValueError(f"Psychology target map differs from frozen inventory; missing={missing}, extra={extra}")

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
        "batch_id": "d078_psychology_social_behaviour_area_resources_2026_12_08",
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
