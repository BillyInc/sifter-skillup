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
SUPPLEMENTAL_RESOURCE_LEDGER_PATHS = [
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch45.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch46.json",
]
AREA_ID = "D078:economics-applied-analysis"
REVIEW_DATE = "2026-12-07"
TARGET_REVIEW_DATES = {
    "area_enrichment_item:d078-econ-r-python-analysis": "2026-12-20",
    "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting": "2026-12-24",
    "area-task:d078-econ-policy-and-program-evaluation": "2026-12-29",
    "area-task:d078-economics-applied-analysis-policy-evaluation": "2026-12-29",
    "area-task:d078-econ-computational-economic-scenarios": "2026-12-29",
    "area-task:d078-econ-frame-economic-question": "2026-12-29",
    "area-task:d078-econ-official-statistics-sector-and-policy-analysis": "2026-12-29",
    "area-task:d078-economics-applied-analysis-core-task-family": "2026-12-29",
    "area-task:econ-01": "2026-12-29",
    "area-task:econ-02": "2026-12-29",
    "area_enrichment_item:d078-econ-agent-based-modeling": "2026-12-29",
    "area_enrichment_item:d078-econ-applied-econometrics": "2026-12-29",
    "area_enrichment_item:d078-econ-causal-evaluation": "2026-12-29",
    "area_enrichment_item:d078-econ-labour-statistics": "2026-12-29",
    "area_enrichment_item:d078-econ-public-finance-statistics": "2026-12-29",
    "area_enrichment_item:econ-a1": "2026-12-29",
    "area_enrichment_item:econ-c1": "2026-12-29",
}
TARGET_RESOURCE_LOCATOR_OVERRIDES = {
    "area_enrichment_item:d078-econ-r-python-analysis": {
        "d078-b36-python-official-tutorial": "Official Python Tutorial, sections 1-10, for a general programmer moving into Python. It assumes prior programming knowledge, so use after the linked Data Carpentry course; follow with a reproducible NBS GHS panel-data exercise. Target: Reproducible economic data analysis (R or Python; select a workflow).",
    },
    "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting": {
        "d078-b39-statsmodels-forecasting-notebook": "Worked AR(1)-SARIMAX example using macroeconomic inflation data; model estimation, out-of-sample forecasts, forecast intervals and forecast horizons. Pair with the existing CBN series for Nigerian application. Target: Study economic changes over time and estimate what may happen next.",
        "d078-area-econ-eviews-time-series-regression-guide": "EViews Help chapter gives background and EViews implementation for ARMA, ARIMA and ARFIMA time-series regression, including equation diagnostics. Pair with the open forecasting text and worked statsmodels notebook; EViews software access may require a licence. Target: Study economic changes over time and estimate what may happen next.",
        "d078-b46-eviews-time-series-tutorial": "Official EViews Time Series Estimation tutorial, Parts A-D: simple regressions; date dummies, trends and seasonality; serial correlation/ARMA; and heteroskedasticity/autocorrelation. Use its practice files if EViews access is available. Target: Study economic changes over time and estimate what may happen next.",
        "d078-b46-eviews-auto-arima-guide": "Advanced official EViews Help chapter on automated ARIMA model selection and forecast averaging, with an England/Wales electricity-demand example; pair the procedure with Nigerian CBN series only after checking series definitions and transformations. Target: Study economic changes over time and estimate what may happen next.",
    },
    "area-task:d078-econ-policy-and-program-evaluation": {
        "d078-area-econ-effect-causal-inference": "Use Chapter 18 as an advanced causal-design reading after the CORE sugar-tax evaluation and DIME Analytics Handbook. It covers difference-in-differences design, implementation and modern concerns, with code examples across the book. For a Nigerian programme, define a credible intervention, outcome and comparison first; the NBS labour survey alone does not create an impact-evaluation design. Target: Assess the results of an economic or public programme.",
        "d078-area-econ-dime-did-guide": "World Bank DIME Wiki guide to difference-in-differences: study the design, implementation and parallel-trends assumption, then inspect the suggested placebo and alternative-comparison checks. Apply only when programme data support suitable before/after and comparison observations; do not infer causal impact from an NBS survey change alone. Target: Assess the results of an economic or public programme.",
        "d078-area-econ-nship-impact-evaluation-report": "Nigerian applied case study. Read the abstract, executive summary and methodology sections on the three-arm trial and difference-in-differences. Distinguish the randomized PBF-versus-DFF comparison from the matched-control-state comparison, and scrutinize the assumptions and limitations for each before judging the programme's results. Target: Assess the results of an economic or public programme.",
    },
    "area-task:d078-economics-applied-analysis-policy-evaluation": {
        "d078-area-econ-effect-causal-inference": "Use Chapter 18 as an advanced causal-design reading after the CORE sugar-tax evaluation and DIME Analytics Handbook. It covers difference-in-differences design, implementation and modern concerns, with code examples across the book. For a Nigerian programme, define a credible intervention, outcome and comparison first; the NBS labour survey alone does not create an impact-evaluation design. Target: Assess an economic or public-policy intervention by defining the outcome and comparison, checking available evidence and explaining the strength and limits of any estimated effect.",
        "d078-area-econ-dime-did-guide": "World Bank DIME Wiki guide to difference-in-differences: study the design, implementation and parallel-trends assumption, then inspect the suggested placebo and alternative-comparison checks. Apply only when programme data support suitable before/after and comparison observations; do not infer causal impact from an NBS survey change alone. Target: Assess an economic or public-policy intervention by defining the outcome and comparison, checking available evidence and explaining the strength and limits of any estimated effect.",
        "d078-area-econ-nship-impact-evaluation-report": "Nigerian applied case study. Read the abstract, executive summary and methodology sections on the three-arm trial and difference-in-differences. Distinguish the randomized PBF-versus-DFF comparison from the matched-control-state comparison, and scrutinize the assumptions and limitations for each before judging the programme's results. Target: Assess an economic or public-policy intervention by defining the outcome and comparison, checking available evidence and explaining the strength and limits of any estimated effect.",
    },
    "area-task:d078-econ-computational-economic-scenarios": {
        "d078-area-econ-core-inflation-simulator": "Change the shock and central-bank policy settings, compare inflation, output and interest-rate responses, and use the built-in feedback questions to explain why different assumptions produce different paths. This is an interactive macroeconomic model, not an agent-based model. Target: Explore how economic rules shape results in a computer model.",
    },
    "area-task:d078-econ-frame-economic-question": {
        "d078-area-econ-open-econometrics-question-lab": "Start with the supplied worker-training example; specify population, outcome, observation unit and comparison, then distinguish descriptive, predictive and causal questions before estimating anything. Target: Frame an economic question and select an explanatory lens.",
        "d078-area-econ-mit-applied-econometrics": "Use the graduate lecture notes and problem sets after undergraduate econometrics foundations to compare matching, IV, heterogeneous treatment effects, difference-in-differences and high-dimensional prediction; select methods only when the question and design support them. Target: Frame an economic question and select an explanatory lens.",
    },
    "area-task:d078-econ-official-statistics-sector-and-policy-analysis": {
        "d078-area-econ-nbs-gdp-rebasing-faq": "Read the GDP and GDP-growth definitions, the three calculation approaches and the rebasing explanation before interpreting sector shares or policy claims. The rebasing examples are historical and should not be presented as current estimates. Target: Use official figures to explain production, work, and government budgets.",
    },
    "area-task:d078-economics-applied-analysis-core-task-family": {
        "d078-area-econ-openeconometrics-research-report": "Follow the complete lab from question and data workbook through model comparison, uncertainty, diagnostics and a bounded written conclusion; treat its synthetic school-tutoring data as practice, not Nigerian evidence. Target: Analyze choices, markets, production, distribution, institutions and economic outcomes using conceptual and empirical approaches.",
    },
    "area-task:econ-01": {
        "d078-area-econ-nbs-gdp-rebasing-faq": "Use the plain-language GDP, growth and national-accounts sections to learn what the indicator represents and what it omits; distinguish output growth from wider social development and check the reference period before making a current claim. Target: Describe economic conditions using appropriate indicators and data.",
    },
    "area-task:econ-02": {
        "d078-area-econ-mit-applied-econometrics": "Use the graduate lecture notes and problem sets for advanced regression, matching, instrumental variables, heterogeneous effects and large-sample methods. The course is a stretch resource after econometric foundations, not a substitute for understanding the identification assumptions. Target: Estimate and evaluate an economic relationship or intervention.",
    },
    "area_enrichment_item:d078-econ-agent-based-modeling": {
        "d078-area-econ-mesa-data-collection": "Extend Mesa’s Boltzmann wealth model by collecting model- and agent-level measures, including inequality, and exporting results for analysis; this is an intermediate coding step after the first-model tutorial. Target: Agent-based economic modelling: simulate decisions and interactions among households, firms or other actors.",
    },
    "area_enrichment_item:d078-econ-applied-econometrics": {
        "d078-area-econ-mit-applied-econometrics": "Work through the graduate notes and problem sets on matching, IV, heterogeneous causal effects, difference-in-differences and high-dimensional prediction after the intermediate regression and evaluation materials. Check design assumptions before interpreting estimates. Target: Applied econometrics: estimate economic relationships and check what the results depend on.",
    },
    "area_enrichment_item:d078-econ-causal-evaluation": {
        "d078-area-econ-mit-applied-econometrics": "Use the graduate course’s matching, IV and treatment-effects materials as an advanced extension to the existing programme-evaluation sequence. Compare estimands and assumptions; do not treat a more complex estimator as a causal design by itself. Target: Estimate whether a programme caused a change using a credible comparison.",
    },
    "area_enrichment_item:d078-econ-labour-statistics": {
        "d078-area-econ-ilo-lfs-variable-derivation": "Study the ILO’s current model-LFS variable derivations, question maps, flow charts and reference syntax; adapt concepts and age limits to Nigerian standards rather than copying the model questionnaire unchanged. Pair with the Nigeria Labour Force Survey Q2 2024 report as a local indicator and survey-design case. Target: Understand what official work statistics say about employment.",
        "d078-area-econ-nbs-nlfs-q2-2024": "Use the official Nigeria Labour Force Survey Q2 2024 report as a Nigerian worked reference: compare indicator definitions, disaggregations and the survey-design annex against the ILO derivation guide. Q2 2024 is the report’s reference period, not current data. Target: Understand what official work statistics say about employment.",
    },
    "area_enrichment_item:d078-econ-public-finance-statistics": {
        "d078-area-econ-imf-gfs-statements-video": "Follow the IMF explanation of the four integrated government-finance-statistics statements and distinguish fiscal statistics from ordinary financial accounting. Use the IMF manual and Nigerian CBN sources for definitions and local application. Target: Read government revenue, spending and debt statistics.",
    },
    "area_enrichment_item:econ-a1": {
        "d078-area-econ-text-as-data-review": "Read the advanced review for text representation, high-dimensional measurement, statistical methods and economics applications; pair it with the linked R/text-mining material and Nigerian text data, and make validation and language coverage explicit. Target: Create an economic measure from text or other records.",
    },
    "area_enrichment_item:econ-c1": {
        "d078-area-econ-mit-applied-econometrics": "Use the graduate notes and assignments on matching, IV, treatment effects and large-sample inference after core statistical inference. Focus on uncertainty and assumptions for the chosen estimand, not just model output. Target: Judge what an economic study can conclude.",
    },
}
TARGET_RESOURCE_ADDITIONS = {
    "area-task:d078-econ-frame-economic-question": [
        "d078-area-econ-open-econometrics-question-lab",
        "d078-area-econ-mit-applied-econometrics",
    ],
    "area-task:d078-econ-official-statistics-sector-and-policy-analysis": [
        "d078-area-econ-nbs-gdp-rebasing-faq",
    ],
    "area-task:d078-economics-applied-analysis-core-task-family": [
        "d078-area-econ-openeconometrics-research-report",
        "d078-area-econ-core-sugar-tax-excel",
    ],
    "area-task:econ-01": ["d078-area-econ-nbs-gdp-rebasing-faq"],
    "area-task:econ-02": ["d078-area-econ-mit-applied-econometrics"],
    "area-task:d078-econ-computational-economic-scenarios": [
        "d078-area-econ-core-inflation-simulator",
    ],
    "area_enrichment_item:d078-econ-agent-based-modeling": [
        "d078-area-econ-mesa-data-collection",
    ],
    "area_enrichment_item:d078-econ-applied-econometrics": [
        "d078-area-econ-mit-applied-econometrics",
    ],
    "area_enrichment_item:d078-econ-causal-evaluation": [
        "d078-area-econ-mit-applied-econometrics",
    ],
    "area_enrichment_item:d078-econ-labour-statistics": [
        "d078-area-econ-ilo-lfs-variable-derivation",
        "d078-area-econ-nbs-nlfs-q2-2024",
    ],
    "area_enrichment_item:d078-econ-public-finance-statistics": [
        "d078-area-econ-imf-gfs-statements-video",
    ],
    "area_enrichment_item:econ-a1": ["d078-area-econ-text-as-data-review"],
    "area_enrichment_item:econ-c1": ["d078-area-econ-mit-applied-econometrics"],
    "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting": [
        "d078-area-econ-eviews-time-series-regression-guide",
        "d078-b45-stata-arima-video",
        "d078-b45-stata-time-series-manual",
        "d078-b46-eviews-time-series-tutorial",
        "d078-b46-eviews-auto-arima-guide",
    ],
    "area-task:d078-econ-policy-and-program-evaluation": [
        "d078-area-econ-effect-causal-inference",
        "d078-area-econ-dime-did-guide",
        "d078-area-econ-nship-impact-evaluation-report",
    ],
    "area-task:d078-economics-applied-analysis-policy-evaluation": [
        "d078-area-econ-effect-causal-inference",
        "d078-area-econ-dime-did-guide",
        "d078-area-econ-nship-impact-evaluation-report",
    ],
}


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
        "d078-area-econ-nbs-gdp-rebasing-video",
        "NBS Data Dive: Understanding GDP Rebasing (Part 2)",
        "National Bureau of Statistics, Nigeria",
        "https://www.youtube.com/watch?v=_t3uK-YK4fY",
        "video",
        "intermediate",
        "nigeria",
        "free",
        "Official NBS Data Dive video on the data sources used in rebased Nigerian GDP estimates, including surveys and activity outside established sectors; use as a current Nigerian national-accounts context example, not as a substitute for a full national-accounts methods course.",
        "official Nigerian statistical-agency YouTube video",
        "Public NBS YouTube listing and description; playback and captions depend on YouTube availability.",
        "official_nbs_channel_listing_and_video_description_checked_playback_not_independently_verified",
        30,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-nbs-nlfs-data",
        "NBS Nigeria Labour Force Survey microdata and documentation",
        "National Bureau of Statistics, Nigeria",
        "https://microdata.nigerianstat.gov.ng/index.php/catalog/152",
        "dataset",
        "intermediate",
        "nigeria",
        "mixed",
        "NLFS catalog record NGA-NBS-NLFS-Q22024-v1.0; survey metadata, variables, sampling, documentation and microdata access entry point.",
        "official Nigerian microdata catalog record",
        "The official catalogue and study metadata are publicly viewable. The microdata route uses the NBS account workflow; the study record requires a confidentiality declaration and describes release of properly anonymized microdata under the Statistical Act. No fee is listed on the study page; follow the current NBS access workflow and terms.",
        "official_nbs_catalog_and_access_terms_rechecked_2026_12_26",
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
        "mixed",
        "Wave 5 catalog record; household, labour, income, expenditure, agriculture and community modules; panel/refresh design and survey documentation.",
        "official Nigerian household microdata catalog record",
        "The official catalogue and study documentation are publicly viewable. NBS identifies an edited, anonymized Wave 5 dataset for public distribution, but users must agree to confidentiality and data-use conditions before access. No fee is listed; follow the current portal workflow and cite the survey.",
        "official_nbs_catalog_and_access_terms_rechecked_2026_12_26",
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
        "d078-area-econ-eviews-time-series-regression-guide",
        "EViews Help: Time Series Regression",
        "EViews",
        "https://help.eviews.com/content/timeser-Time_Series_Regression.html",
        "document",
        "intermediate",
        "global",
        "free",
        "Official help chapter explains and implements ARMA, ARIMA and ARFIMA specifications and equation diagnostics; related sections cover univariate series, VAR and state-space models.",
        "official EViews software-help chapter",
        "Public help text is readable online; running EViews examples may require licensed software.",
        "official_eviews_help_opened_scope_and_last_updated_date_checked",
        45,
        accessed_on="2026-12-24",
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
    _resource(
        "d078-area-econ-effect-causal-inference",
        "The Effect: Chapter 18, Difference-in-Differences",
        "Nick Huntington-Klein",
        "https://www.theeffectbook.net/ch-DifferenceinDifference.html",
        "book",
        "advanced",
        "global",
        "free",
        "Direct chapter 18 page; covers difference-in-differences research design and implementation. The open textbook also has chapters on identification, event studies, instrumental variables and regression discontinuity, with R, Stata and Python examples.",
        "open causal-inference textbook chapter",
        "Free full-text online chapter; the author describes the book as suitable for undergraduate and master's-level causality, observational-methods and applied-econometrics courses. Code examples may require the listed software.",
        "official_open_textbook_chapter_and_author_level_guidance_checked",
        42,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-dime-did-guide",
        "DIME Wiki: Difference-in-Differences",
        "World Bank Development Impact Evaluation (DIME)",
        "https://dimewiki.worldbank.org/Difference-in-Differences",
        "webpage",
        "advanced",
        "global",
        "free",
        "Method guide covers difference-in-differences design, implementation, the equal-trends assumption, placebo checks and alternative comparison groups.",
        "World Bank DIME Wiki methods guide",
        "Public World Bank DIME Wiki page; linked software commands and external implementations may have separate requirements.",
        "official_dime_wiki_article_search_result_and_method_scope_checked_2026-12-29",
        44,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-nship-impact-evaluation-report",
        "Impact Evaluation of Nigeria State Health Investment Project",
        "World Bank and Government of Nigeria",
        "https://documents.worldbank.org/curated/en/589301552969360031/pdf/NSHIP-IE-Report.pdf",
        "document",
        "advanced",
        "nigeria",
        "free",
        "Read the abstract, executive summary and methodology sections: three-arm evaluation, randomized LGA assignment between performance-based and decentralized facility financing, matched control states, baseline/endline surveys and difference-in-differences. The contrasts have different assignment foundations and must not be described as equally randomized.",
        "official World Bank-hosted Nigerian impact-evaluation report PDF",
        "Publicly accessible report PDF; review the report's rights notice before reusing or redistributing its contents.",
        "official_world_bank_pdf_opened_abstract_executive_summary_and_methods_checked",
        46,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-core-inflation-simulator",
        "CORE Econ interactive inflation and monetary-policy tool",
        "CORE Econ",
        "https://coreecon.github.io/voici/render/inflation.html",
        "tutorial",
        "intermediate",
        "global",
        "free",
        "Interactive supply-shock model: vary monetary-policy settings and inspect inflation, output, real interest rates and impulse responses; built-in questions provide feedback.",
        "official interactive economics learning tool",
        "Free browser-based CORE Econ resource; requires a modern browser and internet access.",
        "official_tool_and_learning_objectives_opened_2026-12-29",
        27,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-mesa-data-collection",
        "Mesa tutorial: collecting data from an agent-based model",
        "Mesa",
        "https://mesa.readthedocs.io/stable/tutorials/5_collecting_data.html",
        "tutorial",
        "intermediate",
        "global",
        "free",
        "Extend the Boltzmann wealth model with model- and agent-level data collection, a Gini measure and pandas exports for subsequent analysis.",
        "official Mesa documentation tutorial",
        "Free open documentation; running the code requires Python and the listed Mesa, NumPy, pandas and visualization dependencies.",
        "official_stable_tutorial_opened_and_code_scope_checked_2026-12-29",
        28,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-open-econometrics-question-lab",
        "OpenEconometrics Lab 01: The Economic Question Comes First",
        "OpenEconometrics",
        "https://openeconometrics.com/courses/econometrics/01-economic-question",
        "tutorial",
        "intermediate",
        "global",
        "free",
        "Direct lab with synthetic workbook, Python analysis and lesson video; defines population, outcome, observation unit and comparison, and distinguishes descriptive, predictive and causal questions before regression.",
        "open economics/econometrics teaching lab",
        "Free under Apache 2.0; the linked lesson includes a workbook and software-specific Python lab, and playback depends on the host.",
        "official_lab_index_and_full_lesson_search_extract_checked_2026-12-29",
        38,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-mit-applied-econometrics",
        "MIT OpenCourseWare 14.387: Applied Econometrics — Mostly Harmless Big Data",
        "MIT OpenCourseWare",
        "https://ocw.mit.edu/courses/14-387-applied-econometrics-mostly-harmless-big-data-fall-2014/",
        "course",
        "expert",
        "global",
        "free",
        "Graduate course with lecture and recitation notes, readings and problem sets covering regression, matching, instrumental variables, heterogeneous effects, difference-in-differences, inference and high-dimensional prediction.",
        "open graduate econometrics course",
        "Free openly shared course materials; the page is a course index linking the notes, readings and problem sets. No MIT credit or instructor feedback is included.",
        "official_mit_course_level_and_material_types_checked_2026-12-29",
        60,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-nbs-gdp-rebasing-faq",
        "NBS: Frequently Asked Questions on Nigeria’s GDP Rebasing",
        "National Bureau of Statistics, Nigeria",
        "https://www.nigerianstat.gov.ng/pdfuploads/FAQ%20on%20Nigeria%20GDP%20Rebasing.pdf",
        "document",
        "beginner",
        "nigeria",
        "free",
        "Official plain-language definitions of GDP and GDP growth, the expenditure/income/production approaches, the difference between growth and development, and why national accounts are rebased.",
        "official Nigerian national-accounts learning document",
        "Publicly accessible NBS PDF; historical rebasing examples must not be treated as current economic estimates.",
        "official_nbs_pdf_opened_and_definitions_checked_2026-12-29",
        8,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-nbs-nlfs-q2-2024",
        "NBS Nigeria Labour Force Survey Report, 2024 Q2",
        "National Bureau of Statistics, Nigeria",
        "https://www.nigerianstat.gov.ng/pdfuploads/NLFS_Q2_2024.pdf",
        "document",
        "advanced",
        "nigeria",
        "free",
        "Official Nigerian application reference with labour-force, employment, informality, unemployment and underutilisation indicators, definitions and a survey-design annex; the report covers 2024 Q2.",
        "official Nigerian labour-force survey report PDF",
        "Publicly accessible official report; its statistics describe 2024 Q2 and are not current-period estimates.",
        "official_nbs_pdf_opened_title_reference_period_definitions_and_design_checked_2026-12-29",
        62,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-ilo-lfs-variable-derivation",
        "ILO Model Labour Force Survey: Variable Derivation Guide, 2024 Edition",
        "International Labour Organization",
        "https://www.ilo.org/sites/default/files/2026-07/LFSq_Rel1_Variable_Derivation_Guide.pdf",
        "document",
        "advanced",
        "global",
        "free",
        "Current model-LFS guide with international definitions, questionnaire mappings, flow charts and step-by-step reference syntax for employment, unemployment, underutilisation, informality and related variables.",
        "official ILO labour-statistics methods guide",
        "Free public PDF; model syntax and questionnaire modules require adaptation to national standards, selected modules and local age limits.",
        "official_ilo_pdf_opened_contents_and_derivation_scope_checked_2026-12-29",
        63,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-imf-gfs-statements-video",
        "IMF: The Main Government Finance Statistics Statements and Tables",
        "IMF Institute Learning Channel",
        "https://www.youtube.com/watch?v=KhD_Pvgj6-o",
        "video",
        "intermediate",
        "global",
        "free",
        "Explains the four core summary tables and balancing items in the integrated government-finance-statistics framework, including why statistical statements differ from ordinary financial accounting.",
        "official IMF Institute Learning Channel video",
        "Free public YouTube video; playback, captions and availability depend on YouTube.",
        "official_imf_channel_listing_and_video_description_checked_playback_not_independently_verified_2026-12-29",
        30,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-text-as-data-review",
        "Text as Data: An Introduction to Economic Research Methods",
        "Gentzkow, Kelly and Taddy; Journal of Economic Literature / Stanford-hosted PDF",
        "https://web.stanford.edu/~gentzkow/research/text-as-data.pdf",
        "document",
        "advanced",
        "global",
        "free",
        "Advanced review of text representation, high-dimensional features, statistical methods and applications in economics; use as a method map before selecting a text-measurement workflow.",
        "peer-reviewed economics methods review",
        "Free full-text PDF; methods are a review rather than a step-by-step coding course, and applications need validation and domain-specific language checks.",
        "paper_pdf_opened_and_method_scope_checked_2026-12-29",
        65,
        accessed_on="2026-12-29",
    ),
    _resource(
        "d078-area-econ-openeconometrics-research-report",
        "OpenEconometrics Lab 20: From Research Question to Finished Report",
        "OpenEconometrics",
        "https://openeconometrics.com/courses/econometrics/20-research-report",
        "tutorial",
        "intermediate",
        "global",
        "free",
        "Direct applied lab with a synthetic workbook and Python analysis: compare specifications, inspect residuals and uncertainty, and write conclusions that respect the evidence and limitations.",
        "open economics/econometrics teaching lab",
        "Free under Apache 2.0; the lab uses synthetic school-tutoring data and an included workbook/script, not Nigerian programme evidence.",
        "official_lab_index_and_full_lesson_search_extract_checked_2026-12-29",
        27,
        accessed_on="2026-12-29",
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
    "area-task:d078-econ-computational-economic-scenarios": "SIMULATION",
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
    "SIMULATION": ["d078-area-econ-core-doing-economics", "d078-area-econ-noun-principles-macro", "d078-area-econ-nbs-ghs-panel-data"],
    "ECONOMETRIC": ["d078-area-econ-dime-handbook", "d078-area-econ-core-sugar-tax-excel", "d078-area-econ-nbs-nlfs-data", "d078-b20-simple-regression-r-video", "d078-area-econ-nbs-labour-survey-video"],
    "CAUSAL": ["d078-area-econ-dime-handbook", "d078-area-econ-core-sugar-tax-excel", "d078-area-econ-nbs-nlfs-data", "d078-area-econ-core-data-video"],
    "CAUSAL_ML": ["d078-area-econ-dime-handbook", "d078-b27-sklearn-cross-validation", "d078-b27-statquest-ml-intro", "d078-area-econ-nbs-ghs-panel-data"],
    "INEQUALITY": ["d078-area-econ-core-doing-economics", "d078-area-econ-core-inequality-python", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-nbs-labour-survey-video"],
    "LABOUR": ["d078-area-econ-nbs-labour-report", "d078-area-econ-nbs-nlfs-data", "d078-area-econ-nbs-labour-survey-video", "d078-area-econ-noun-principles-macro"],
    "AI_RESEARCH": ["d078-area-econ-aea-ai-agents", "d078-b26-hf-transformer-pipelines", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-core-data-video"],
    "NATIONAL_ACCOUNTS": ["d078-area-econ-imf-gfsm-manual", "d078-area-econ-noun-principles-macro", "d078-area-econ-noun-advanced-macro", "d078-area-econ-nbs-gdp-rebasing-video", "d078-area-econ-cbn-statistics"],
    "MICRODATA": ["d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-nbs-nlfs-data", "d078-area-econ-nbs-labour-survey-video", "d078-area-econ-dime-handbook"],
    "PUBLIC_FINANCE": ["d078-area-econ-imf-gfsm-manual", "d078-area-econ-imf-fiscal-video", "d078-area-econ-cbn-statistics", "d078-area-econ-noun-principles-macro"],
    "DATA_ANALYSIS": ["d078-area-econ-core-doing-economics", "d078-b9-pandas-datacarpentry-socialsci", "d078-b20-simple-regression-r-video", "d078-area-econ-nbs-ghs-panel-data", "d078-b36-python-official-tutorial"],
    "REPRODUCIBLE": ["d078-area-econ-dime-handbook", "d078-area-econ-dime-wiki", "d078-area-econ-nbs-ghs-panel-data", "d078-area-econ-core-data-video"],
    "TIMESERIES": ["d078-area-econ-fpp3", "d078-b17-eviews-tutorials", "d078-b17-eviews-demonstrations", "d078-area-econ-cbn-statistics", "d078-b39-statsmodels-forecasting-notebook"],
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
    supplemental_resources = [
        resource
        for ledger_path in SUPPLEMENTAL_RESOURCE_LEDGER_PATHS
        for resource in (_read_json(ledger_path).get("resources") or [])
    ]
    resource_catalog.update({resource["id"]: resource for resource in supplemental_resources})
    used_resource_ids: set[str] = set()
    targets = []
    for target_id, inventory_target in sorted(expected_targets.items()):
        target_name = inventory_target["target_name"]
        links = []
        target_resource_ids = list(GROUP_RESOURCES[TARGET_GROUPS[target_id]])
        target_resource_ids.extend(TARGET_RESOURCE_ADDITIONS.get(target_id, []))
        if target_id == "area-task:d078-econ-forecast-and-scenario-analysis":
            target_resource_ids = [
                resource_id for resource_id in target_resource_ids
                if resource_id != "d078-b39-statsmodels-forecasting-notebook"
            ]
        for resource_id in target_resource_ids:
            resource = resource_catalog.get(resource_id)
            if resource is None:
                raise ValueError(f"Resource ID is missing from the closed catalog or new source list: {resource_id}")
            source_locator = (resource.get("sourceProvenance") or {}).get("locator")
            if not source_locator:
                raise ValueError(f"Resource has no inspected source locator: {resource_id}")
            links.append({
                "resource_id": resource_id,
                "locator": TARGET_RESOURCE_LOCATOR_OVERRIDES.get(target_id, {}).get(
                    resource_id, f"{source_locator} Target: {target_name}."
                ),
            })
            used_resource_ids.add(resource_id)
        targets.append({
            "target_id": target_id,
            "target_name": target_name,
            "area_id": AREA_ID,
            "quality_review_status": "closed",
            "quality_reviewed_on": TARGET_REVIEW_DATES.get(target_id, REVIEW_DATE),
            "nigeria_context_required": True,
            "resource_links": links,
        })

    unused_new = {resource["id"] for resource in NEW_RESOURCES} - used_resource_ids
    if unused_new:
        raise ValueError(f"Newly verified resource records are unused: {sorted(unused_new)}")

    supplemental_ids = {
        resource_id
        for target_id, resource_ids in TARGET_RESOURCE_ADDITIONS.items()
        for resource_id in resource_ids
        if resource_id in {resource.get("id") for resource in supplemental_resources}
    }
    supplemental_batch_resources = [
        resource for resource in supplemental_resources
        if resource.get("id") in supplemental_ids
    ]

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
        "resources": [*NEW_RESOURCES, *supplemental_batch_resources],
    }


def main() -> None:
    OUTPUT_PATH.write_text(json.dumps(build_batch(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])}")


if __name__ == "__main__":
    main()
