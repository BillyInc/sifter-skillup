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


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_07_economics.json"
AREA_ID = "D078:economics-applied-analysis"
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
        "d078-area-econ-core-doing-economics",
        "CORE Doing Economics: twelve applied data projects",
        "CORE Econ",
        "https://www.core-econ.org/project/doing-economics/",
        "course",
        "beginner",
        "global",
        "free",
        "Project index and access statement; projects provide stepwise data work in Excel, Google Sheets, R and Python, including difference-in-differences and Gini/Lorenz analysis.",
        "open project-based economics learning resource",
        "Free online materials; individual project datasets and software requirements are described on the linked project pages.",
        "official_project_page_opened_and_project_scope_checked",
        20,
    ),
    _resource(
        "d078-area-econ-core-inequality-python",
        "Doing Economics Project 5: inequality in Python",
        "CORE Econ",
        "https://books.core-econ.org/doing-economics/book/text/05-06.html",
        "tutorial",
        "intermediate",
        "global",
        "free",
        "Project 5.6 Python walk-through; Gini coefficient and Lorenz-curve analysis using income-distribution data.",
        "open project walk-through",
        "Free online walk-through; Python and its listed packages are needed to run the analysis.",
        "official_project_walkthrough_opened_and_learning_objectives_checked",
        21,
    ),
    _resource(
        "d078-area-econ-core-sugar-tax-excel",
        "Doing Economics Project 3: sugar-tax impact evaluation",
        "CORE Econ",
        "https://books.core-econ.org/doing-economics/book/text/03-02.html",
        "tutorial",
        "intermediate",
        "global",
        "free",
        "Project 3.2, Working in Excel; treatment/control comparisons, summary tables and the Berkeley Store Price Survey, alongside the project’s difference-in-differences question.",
        "open project walk-through",
        "Free online walk-through and linked project data; spreadsheet software is needed for the practical steps.",
        "official_project_walkthrough_opened_and_contents_checked",
        22,
    ),
    _resource(
        "d078-area-econ-core-data-video",
        "Piketty and Heckman: why economics needs data",
        "CORE Econ",
        "https://www.youtube.com/watch?v=KMHaT_WUF54",
        "video",
        "beginner",
        "global",
        "free",
        "Official CORE Econ video discussing how tax records and other evidence inform economic analysis; use as a short orientation to empirical economics.",
        "official educational video",
        "Free public YouTube video; playback and captions depend on YouTube availability.",
        "official_channel_listing_and_video_description_checked_playback_not_independently_verified",
        23,
    ),
    _resource(
        "d078-area-econ-noun-principles-macro",
        "NOUN ECO 122: Principles of Economics II",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/ECO%20122.pdf",
        "document",
        "beginner",
        "nigeria",
        "free",
        "Course guide and Modules 1-7: macroeconomic concepts, national income accounting, money and banking, GDP components, aggregate demand/supply, government and the economy, and open-economy macroeconomics.",
        "Nigerian public-university courseware PDF",
        "Public NOUN courseware PDF; NOUN states e-courseware is for educational use and prohibits commercial or other financial use.",
        "official_noun_pdf_opened_and_course_title_contents_and_use_notice_checked",
        24,
    ),
    _resource(
        "d078-area-econ-noun-advanced-macro",
        "NOUN ECO 442: Advanced Macroeconomics",
        "National Open University of Nigeria",
        "https://www.nou.edu.ng/coursewarecontent/ECO442.pdf",
        "document",
        "advanced",
        "nigeria",
        "free",
        "Course guide and modules on national-income measurement, two-, three- and four-sector accounting, macroeconomic modelling, inflation, unemployment and growth.",
        "Nigerian undergraduate courseware PDF",
        "Public NOUN courseware PDF; intended for educational use, not commercial or other financial use.",
        "official_noun_pdf_opened_and_economics_programme_scope_and_contents_checked",
        25,
    ),
    _resource(
        "d078-area-econ-noun-national-income-video",
        "NOUN lesson video: National income accounting",
        "National Open University of Nigeria Instructional Videos Library",
        "https://videos.nou.edu.ng/node/5891",
        "video",
        "beginner",
        "nigeria",
        "dynamic",
        "Lesson listed under ECO 712 Advanced Macroeconomics: National Income Accounting, two-sector economy; listed duration 08:48.",
        "Nigerian university instructional video lesson",
        "Public lesson page is linked from the NOUN video course index; sign-in, playback and charging requirements were not independently confirmed.",
        "official_course_index_and_lesson_title_duration_checked_direct_playback_unverified",
        26,
    ),
    _resource(
        "d078-area-econ-noun-measurement-video",
        "NOUN lesson video: Methods of measuring national income",
        "National Open University of Nigeria Instructional Videos Library",
        "https://videos.nou.edu.ng/node/5893",
        "video",
        "intermediate",
        "nigeria",
        "dynamic",
        "ECO 712 lesson on methods of measuring national income; listed duration 05:37.",
        "Nigerian university instructional video lesson",
        "Public lesson page is listed in the NOUN video library; sign-in, playback and charging requirements were not independently confirmed.",
        "official_lesson_page_opened_and_title_checked_playback_unverified",
        27,
    ),
    _resource(
        "d078-area-econ-nbs-nlfs-data",
        "NBS Nigeria Labour Force Survey microdata and documentation",
        "National Bureau of Statistics, Nigeria",
        "https://microdata.nigerianstat.gov.ng/index.php/catalog/152",
        "dataset",
        "intermediate",
        "nigeria",
        "dynamic",
        "NLFS catalog record NGA-NBS-NLFS-Q22024-v1.0; survey metadata, variables, sampling, documentation and microdata access entry point.",
        "official Nigerian microdata catalog record",
        "Catalog requires user registration/login for microdata; confidentiality declaration and data-use conditions apply. The catalog page is public; data availability and conditions must be checked before analysis.",
        "official_nbs_catalog_opened_and_access_gate_confidentiality_and_scope_checked",
        28,
    ),
    _resource(
        "d078-area-econ-nbs-ghs-panel-data",
        "NBS General Household Survey Panel 2023-2024",
        "National Bureau of Statistics, Nigeria, with World Bank LSMS",
        "https://microdata.nigerianstat.gov.ng/index.php/catalog/82",
        "dataset",
        "advanced",
        "nigeria",
        "dynamic",
        "Wave 5 catalog record; household, labour, income, expenditure, agriculture and community modules; panel/refresh design and survey documentation.",
        "official Nigerian household microdata catalog record",
        "Public catalog entry; microdata access requires agreement to confidentiality and data-use conditions. Verify availability and permission before use.",
        "official_nbs_catalog_opened_and_wave_scope_sampling_and_access_conditions_checked",
        29,
    ),
    _resource(
        "d078-area-econ-nbs-labour-report",
        "NBS Annual Nigerian Labour Force Survey Report 2023",
        "National Bureau of Statistics, Nigeria",
        "https://www.nigerianstat.gov.ng/pdfuploads/Annual_Nigerian_Labour_Force_Survey_Report.pdf",
        "document",
        "intermediate",
        "nigeria",
        "free",
        "Annual national/state labour-force estimates and indicator definitions; use report tables and methodology notes rather than treating headline unemployment as a complete labour-market measure.",
        "official Nigerian statistical report PDF",
        "Public PDF from the National Bureau of Statistics; cite the report and reference period when using estimates.",
        "official_nbs_pdf_opened_and_reference_period_and_indicators_checked",
        30,
    ),
    _resource(
        "d078-area-econ-nbs-labour-survey-video",
        "NBS video: Nigeria Labour Force and Living Standards Surveys",
        "National Bureau of Statistics, Nigeria",
        "https://www.youtube.com/watch?v=ZKPoTeROQtk",
        "video",
        "beginner",
        "nigeria",
        "free",
        "NBS-produced overview of the Labour Force and Living Standards Surveys and changes in NLFS methodology; useful before interpreting survey measures.",
        "official Nigerian statistical-agency video",
        "Free public YouTube video; playback and captions depend on YouTube availability.",
        "official_nbs_channel_listing_and_video_description_checked_playback_not_independently_verified",
        31,
    ),
    _resource(
        "d078-area-econ-cbn-statistics",
        "CBN Data and Statistics: Nigerian macroeconomic indicators",
        "Central Bank of Nigeria",
        "https://www.cbn.gov.ng/rates/",
        "dataset",
        "advanced",
        "nigeria",
        "mixed",
        "Links to GDP, inflation, exchange rates, money and credit, interest rates, reserves, public finance and statistical bulletins; follow the chosen series to its source and metadata.",
        "official central-bank statistics portal",
        "Portal and listed pages are public; access, download and reuse terms may vary by series and linked Statistics Database, so verify the individual series.",
        "official_cbn_statistics_page_opened_and_linked_series_inventory_checked",
        32,
    ),
    _resource(
        "d078-area-econ-un-sna-training",
        "UN Statistics: National Accounts capacity-development resources",
        "United Nations Statistics Division",
        "https://unstats.un.org/unsd/nationalaccount/capdev/resources/?FromFlag=link&resourceType=training",
        "webpage",
        "intermediate",
        "global",
        "free",
        "Course-material and training-resource index for users and compilers of national accounts; includes concepts, GDP compilation, price/volume measures and capacity building.",
        "international official statistical-standard resource index",
        "Public UN resource index; linked manuals and courses may have distinct delivery and access conditions.",
        "official_un_statistics_resource_index_opened_and_training_scope_checked",
        33,
    ),
    _resource(
        "d078-area-econ-imf-gfsm-manual",
        "IMF Government Finance Statistics Manual 2014",
        "International Monetary Fund Statistics Department",
        "https://www.imf.org/external/pubs/ft/gfs/manual/2014/gfsfinal.pdf",
        "book",
        "advanced",
        "global",
        "free",
        "GFSM 2014 chapters on the statistical framework, revenue, expense, assets/liabilities and fiscal analysis; use as a standard reference and note that the IMF has an active manual-update programme.",
        "international official statistical manual PDF",
        "Public IMF PDF; the linked edition is GFSM 2014 and the IMF reports that its update is in progress, so do not present it as the future final edition.",
        "official_imf_manual_pdf_and_current_update_notice_checked",
        34,
    ),
    _resource(
        "d078-area-econ-imf-fiscal-video",
        "IMF video: Why Government Finance Statistics Manual?",
        "International Monetary Fund",
        "https://www.youtube.com/watch?v=4jLDhoiajSI",
        "video",
        "beginner",
        "global",
        "free",
        "Official IMF explainer introduces the GFS framework and its use in transparent, comparable fiscal statistics.",
        "official international financial institution video",
        "Free public IMF YouTube video; playback and captions depend on YouTube availability.",
        "official_imf_channel_listing_and_video_description_checked_playback_not_independently_verified",
        35,
    ),
    _resource(
        "d078-area-econ-dime-handbook",
        "Development Research in Practice: The DIME Analytics Data Handbook",
        "World Bank Development Impact Evaluation (DIME) Analytics",
        "https://documents1.worldbank.org/curated/en/176451623903242202/pdf/Development-Research-in-Practice-The-DIME-Analytics-Data-Handbook.pdf",
        "book",
        "intermediate",
        "global",
        "free",
        "Chapters on empirical research planning, data management, analysis, reproducibility and publication; Appendix B indexes DIME Analytics tools and training resources.",
        "World Bank open-access methods handbook PDF",
        "Public World Bank PDF; follow cited tools and datasets for their own access, licensing and version details.",
        "official_world_bank_pdf_opened_and_contents_and_resource_appendix_checked",
        36,
    ),
    _resource(
        "d078-area-econ-dime-wiki",
        "DIME Wiki: impact-evaluation practice and data workflows",
        "World Bank Development Impact Evaluation (DIME) Analytics",
        "https://dimewiki.worldbank.org/Reproducible_Research",
        "webpage",
        "advanced",
        "global",
        "free",
        "Public DIME Wiki pages linked from the reproducible-research guidance; topics include data organization, cleaning, analysis and reproducibility tools.",
        "World Bank open methods wiki",
        "Public web guidance; linked software packages and workflows may require installation and should be checked against current documentation.",
        "official_world_bank_search_result_and_indexed_page_scope_checked",
        37,
    ),
    _resource(
        "d078-area-econ-fpp3",
        "Forecasting: Principles and Practice, third edition",
        "Rob J Hyndman and George Athanasopoulos",
        "https://otexts.com/fpp3/",
        "book",
        "intermediate",
        "global",
        "free",
        "Open textbook contents on time-series patterns, decomposition, forecasting methods, accuracy, regression and dynamic regression; examples use R and selected Python material.",
        "open forecasting textbook",
        "Free online textbook; software examples and linked datasets have separate requirements and terms.",
        "official_open_textbook_page_and_contents_checked",
        38,
    ),
    _resource(
        "d078-area-econ-aea-ai-agents",
        "AEA: AI Agents for Economic Research (August 2025 update)",
        "American Economic Association / Anton Korinek",
        "https://www.aeaweb.org/content/file?id=23290",
        "document",
        "advanced",
        "global",
        "free",
        "Open paper and reader guidance; examples include literature review, economic-data retrieval, econometric-code assistance and agent workflows. Read the paper’s limits and human-oversight cautions; it is not an endorsement of autonomous unsupervised analysis.",
        "American Economic Association research and methods paper PDF",
        "Public AEA-hosted paper; the rapidly changing AI tooling described is a dated August 2025 update and needs current tool/version checks.",
        "aea_hosted_pdf_opened_and_scope_examples_and_human_oversight_caveats_checked",
        39,
    ),
]


TARGET_GROUPS = {
    "area:d078-economics-applied-analysis": "FOUNDATION",
    "area-foundation:d078-economics-economic-concepts-and-indicators": "FOUNDATION",
    "area_enrichment_item:d078-econ-agent-based-modeling": "ABM",
    "area_enrichment_item:d078-econ-applied-econometrics": "ECONOMETRIC",
    "area_enrichment_item:d078-econ-causal-evaluation": "CAUSAL",
    "area_enrichment_item:d078-econ-causal-ml": "CAUSAL_ML",
    "area_enrichment_item:d078-econ-distributional-analysis": "INEQUALITY",
    "area_enrichment_item:d078-econ-labour-statistics": "LABOUR",
    "area_enrichment_item:d078-econ-llm-evidence-synthesis": "AI_RESEARCH",
    "area_enrichment_item:d078-econ-national-accounts-measurement": "NATIONAL_ACCOUNTS",
    "area_enrichment_item:d078-econ-nigeria-microdata": "MICRODATA",
    "area_enrichment_item:d078-econ-public-finance-statistics": "PUBLIC_FINANCE",
    "area_enrichment_item:d078-econ-r-python-analysis": "DATA_ANALYSIS",
    "area_enrichment_item:d078-econ-reproducible-research": "REPRODUCIBLE",
    "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting": "TIMESERIES",
    "area_enrichment_item:econ-a1": "TEXT_MEASURE",
    "area_enrichment_item:econ-c1": "INFERENCE",
    "area_enrichment_item:econ-c2": "VALIDATION",
    "area-task:d078-econ-computational-economic-scenarios": "ABM",
    "area-task:d078-econ-construct-and-analyze-data": "DATA_ANALYSIS",
    "area-task:d078-econ-distribution-development-and-welfare": "INEQUALITY",
    "area-task:d078-econ-forecast-and-scenario-analysis": "TIMESERIES",
    "area-task:d078-econ-frame-economic-question": "FRAME",
    "area-task:d078-econ-official-statistics-sector-and-policy-analysis": "OFFICIAL_STATS",
    "area-task:d078-econ-policy-and-program-evaluation": "POLICY_EVAL",
    "area-task:d078-economics-applied-analysis-core-task-family": "CORE_TASK",
    "area-task:d078-economics-applied-analysis-policy-evaluation": "POLICY_EVAL",
    "area-task:d078-economics-applied-analysis-social-economic-data-analysis": "DATA_ANALYSIS",
    "area-task:econ-01": "OFFICIAL_STATS",
    "area-task:econ-02": "ECONOMETRIC",
    "area-task:econ-03": "TIMESERIES",
    "area-task:econ-04": "VALIDATION",
    "area-task:econ-05": "AI_RESEARCH",
}


GROUP_RESOURCES = {
    "FOUNDATION": ["d078-area-econ-core-doing-economics", "d078-area-econ-noun-principles-macro", "d078-area-econ-core-data-video", "d078-area-econ-nbs-labour-report", "d078-area-econ-noun-advanced-macro"],
    "ABM": ["d078-b9-mesa-first-model", "d078-b9-mesa-session1-video", "d078-area-econ-core-doing-economics", "d078-area-econ-nbs-ghs-panel-data"],
    "ECONOMETRIC": ["d078-area-econ-dime-handbook", "d078-area-econ-core-sugar-tax-excel", "d078-area-econ-nbs-nlfs-data", "d078-b20-simple-regression-r-video", "d078-area-econ-nbs-labour-survey-video"],
    "CAUSAL": ["d078-area-econ-dime-handbook", "d078-area-econ-core-sugar-tax-excel", "d078-area-econ-nbs-nlfs-data", "d078-area-econ-core-data-video"],
    "CAUSAL_ML": ["d078-area-econ-dime-handbook", "d078-b27-sklearn-cross-validation", "d078-b27-statquest-ml-intro", "d078-area-econ-nbs-ghs-panel-data"],
    "INEQUALITY": ["d078-area-econ-core-doing-economics", "d078-area-econ-core-inequality-python", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-nbs-labour-survey-video"],
    "LABOUR": ["d078-area-econ-nbs-labour-report", "d078-area-econ-nbs-nlfs-data", "d078-area-econ-nbs-labour-survey-video", "d078-area-econ-noun-principles-macro"],
    "AI_RESEARCH": ["d078-area-econ-aea-ai-agents", "d078-b26-hf-transformer-pipelines", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-core-data-video"],
    "NATIONAL_ACCOUNTS": ["d078-area-econ-imf-gfsm-manual", "d078-area-econ-noun-principles-macro", "d078-area-econ-noun-advanced-macro", "d078-area-econ-noun-national-income-video", "d078-area-econ-noun-measurement-video", "d078-area-econ-cbn-statistics"],
    "MICRODATA": ["d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-nbs-nlfs-data", "d078-area-econ-nbs-labour-survey-video", "d078-area-econ-dime-handbook"],
    "PUBLIC_FINANCE": ["d078-area-econ-imf-gfsm-manual", "d078-area-econ-imf-fiscal-video", "d078-area-econ-cbn-statistics", "d078-area-econ-noun-principles-macro"],
    "DATA_ANALYSIS": ["d078-area-econ-core-doing-economics", "d078-b9-pandas-datacarpentry-socialsci", "d078-b20-simple-regression-r-video", "d078-area-econ-nbs-ghs-panel-data"],
    "REPRODUCIBLE": ["d078-area-econ-dime-handbook", "d078-area-econ-dime-wiki", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-core-data-video"],
    "TIMESERIES": ["d078-area-econ-fpp3", "d078-b17-eviews-tutorials", "d078-b17-eviews-demonstrations", "d078-area-econ-cbn-statistics"],
    "TEXT_MEASURE": ["d078-b26-text-mining-r-book", "d078-b26-naijasenti-data", "d078-method4-css-ukds-video", "d078-area-econ-nbs-labour-report"],
    "INFERENCE": ["d078-area-econ-dime-handbook", "d078-area-econ-core-sugar-tax-excel", "d078-area-econ-nbs-labour-report", "d078-area-econ-core-data-video"],
    "VALIDATION": ["d078-b26-llm-evaluation-primer", "d078-b27-sklearn-cross-validation", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-nbs-labour-survey-video"],
    "FRAME": ["d078-area-econ-noun-principles-macro", "d078-area-econ-core-doing-economics", "d078-area-econ-core-data-video", "d078-area-econ-nbs-labour-report"],
    "OFFICIAL_STATS": ["d078-area-econ-imf-gfsm-manual", "d078-area-econ-un-sna-training", "d078-area-econ-cbn-statistics", "d078-area-econ-nbs-labour-report"],
    "POLICY_EVAL": ["d078-area-econ-dime-handbook", "d078-area-econ-core-sugar-tax-excel", "d078-area-econ-nbs-nlfs-data", "d078-area-econ-nbs-labour-survey-video"],
    "CORE_TASK": ["d078-area-econ-core-doing-economics", "d078-area-econ-noun-principles-macro", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-core-data-video"],
}


def build_batch() -> dict[str, Any]:
    area_inventory = _read_json(AREA_INVENTORY_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    expected_targets = {
        target["target_id"]: target
        for target in area_inventory.get("targets") or []
        if target.get("area_id") == AREA_ID
    }
    if len(expected_targets) != 33:
        raise ValueError(f"Economics target denominator changed; expected 33, found {len(expected_targets)}")
    if set(TARGET_GROUPS) != set(expected_targets):
        raise ValueError("Economics target map does not exactly match the frozen area inventory")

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
            links.append({
                "resource_id": resource_id,
                "locator": f"{source_locator} Target: {target_name}.",
            })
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
        "batch_id": "d078_economics_area_resources_2026_12_07",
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
