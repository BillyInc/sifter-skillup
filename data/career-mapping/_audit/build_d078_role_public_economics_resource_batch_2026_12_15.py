from __future__ import annotations

import json
from typing import Any

from d078_area_resource_enrichment import _read_json, _validate_resource
from d078_role_resource_enrichment import (
    AUDIT_DIR,
    GRAPH_PATH,
    ROLE_INVENTORY_PATH,
    _role_resource_catalog,
)


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_15_public_economics.json"
ACCESS_DATE = "2026-12-15"
BATCH_ID = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_15_PUBLIC_ECONOMICS"

TARGET_IDS = (
    "role-item:129:fraud-detection-optional",
    "role-item:130:fundamental-analysis-optional",
    "role-item:75:business-analytics-optional",
    "role-item:76:cadastral-taxation-essential",
    "role-item:99:inspect-government-expenditures-optional",
)


def _resource(
    resource_id: str,
    title: str,
    provider: str,
    url: str,
    media_type: str,
    level: str,
    order: int,
    region: str,
    access_type: str,
    access_terms: str,
    source_type: str,
    verification: str,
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
        "sourceUrl": url,
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": resource_id,
            "source_type": source_type,
            "locator": title,
            "access_terms": access_terms,
            "accessed_on": ACCESS_DATE,
            "verification_status": verification,
        },
    }


RESOURCES = [
    _resource(
        "d078-public-econ-worldbank-finding-fraud-video",
        "Finding Fraud: technology for public-administration fraud prevention and detection",
        "World Bank",
        "https://www.worldbank.org/en/news/video/2021/04/14/finding-fraud",
        "video", "beginner", 10, "global", "free",
        "Free public video. Comparative examples do not establish Nigerian investigative powers or law.",
        "World Bank public video", "Official video page and description checked; recorded 2021-02-04.",
    ),
    _resource(
        "d078-public-econ-nptel-business-analytics-course",
        "Business Analytics for Management Decision: NPTEL course",
        "NPTEL / IIT Roorkee",
        "https://nptel.ac.in/courses/110105089",
        "course", "intermediate", 20, "global", "mixed",
        "Course learning materials are free; an optional proctored examination and certificate may be paid. Platform access may require an account.",
        "NPTEL course page", "Official NPTEL course page opened; course scope and free-learning versus paid-certificate distinction checked.",
    ),
    _resource(
        "d078-public-econ-microsoft-fraud-r-tutorial",
        "Tutorial: use R to create, evaluate and score a fraud-detection model",
        "Microsoft Learn / Microsoft Fabric",
        "https://learn.microsoft.com/en-us/fabric/data-science/r-fraud-detection",
        "practice", "intermediate", 30, "global", "mixed",
        "Tutorial is publicly readable, but hands-on execution requires a Fabric workspace and sign-in; a free trial may be available. Its example data and model are instructional, not Nigerian fraud evidence.",
        "Microsoft Learn applied tutorial", "Official tutorial page and prerequisites checked; execution requires a Fabric subscription or trial.",
    ),
    _resource(
        "d078-public-econ-nptel-data-mining-video",
        "Business Analytics: Data Mining lecture",
        "NPTEL / IIT Roorkee",
        "https://nptel.ac.in/courses/110105089/lesson/66180",
        "video", "advanced", 40, "global", "free",
        "Free NPTEL lesson page; platform account prompts may vary. Methods must be validated against the actual data and decision context.",
        "NPTEL lecture page", "Official lesson locator and course association checked.",
    ),
    _resource(
        "d078-public-econ-gao-fraud-framework",
        "A Framework for Managing Fraud Risks in Federal Programs",
        "U.S. Government Accountability Office",
        "https://www.gao.gov/assets/gao-15-593sp.pdf#page=27",
        "document", "advanced", 50, "global", "free",
        "Free public U.S. government framework; use comparatively, not as Nigerian law or an authorization to investigate.",
        "GAO framework PDF", "Official 61-page GAO PDF opened; fraud-risk assessment, prevention, detection and response material checked.",
    ),
    _resource(
        "d078-public-econ-oecd-analytics-integrity",
        "Analytics for Integrity: data-driven fraud and corruption risk assessment",
        "Organisation for Economic Co-operation and Development",
        "https://www.oecd.org/content/dam/oecd/en/publications/reports/2019/03/analytics-for-integrity_5c60482e/b354a27e-en.pdf#page=33",
        "document", "expert", 60, "global", "free",
        "Free report; attribution is required for reuse. Comparative methods do not prove a flagged transaction is fraudulent.",
        "OECD report PDF", "Official PDF opened; title, analytics-for-integrity scope and reuse attribution terms checked.",
    ),
    _resource(
        "d078-public-econ-oaugf-2024-vol1",
        "Auditor-General for the Federation Annual Report 2024: non-compliance and internal-control weaknesses, Volume I",
        "Office of the Auditor-General for the Federation, Nigeria",
        "https://www.oaugf.ng/images/downloads/AuGF_Annual_Report_2024_Vol_1.pdf#page=1",
        "document", "expert", 70, "nigeria", "free",
        "Free official Nigerian federal audit report. Audit observations and control weaknesses are not automatically findings of fraud; use the report's stated period, evidence and recommendations.",
        "official Auditor-General report PDF", "Official OAuGF report title, year ended 2024 and report contents checked against the official PDF.",
    ),
    _resource(
        "d078-public-econ-openstax-financial-statement-analysis",
        "Introduction to Business 2e: analyzing financial statements",
        "OpenStax / Rice University",
        "https://openstax.org/books/introduction-business-2e/pages/14-7-analyzing-financial-statements",
        "book", "intermediate", 80, "global", "free",
        "Free open textbook section; examples are introductory and do not replace issuer-specific research or professional investment advice.",
        "OpenStax textbook section", "Official OpenStax section opened; financial-statement analysis content and open-access format checked.",
    ),
    _resource(
        "d078-public-econ-cfa-financial-analysis-2026",
        "Financial Analysis Techniques: 2026 refresher reading",
        "CFA Institute",
        "https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/financial-analysis-techniques",
        "webpage", "expert", 90, "global", "mixed",
        "Public page and introductory content are free; the full reading is in the CFA Learning Ecosystem and may require sign-in or enrollment.",
        "CFA Institute professional learning page", "Official CFA Institute page checked; public introduction and sign-in boundary for full reading recorded.",
    ),
    _resource(
        "d078-public-econ-ngx-x-compliance",
        "NGX X-Compliance: listed-company disclosure and compliance reports",
        "Nigerian Exchange Limited",
        "https://www.ngxgroup.com/exchange/trade/investor-protection-education/x-compliance-report/",
        "webpage", "advanced", 100, "nigeria", "free",
        "Free public NGX disclosure resource. Reports change over time; record the issuer, reporting period and retrieval date, and do not treat a disclosure flag as an investment recommendation.",
        "official Nigerian Exchange disclosure page", "Official NGX page checked; it describes disclosure filings, compliance information and current report downloads.",
    ),
    _resource(
        "d078-public-econ-ngx-x-factbook",
        "NGX X-Factbook: Nigerian listed-company and market data",
        "Nigerian Exchange Group",
        "https://ngxgroup.com/exchange/data/x-factbook/",
        "dataset", "expert", 110, "nigeria", "free",
        "Public market data and company profiles; check each series' period, units, revisions and permitted reuse before analysis.",
        "official Nigerian Exchange data portal", "Official NGX X-Factbook page checked; market-data and listed-company profile scope recorded.",
    ),
    _resource(
        "d078-public-econ-openlearn-excel-analysis",
        "Data analysis and visualisations in Excel: free OpenLearn course",
        "The Open University OpenLearn",
        "https://www.open.edu/openlearn/science-maths-technology/data-analysis-visualisations-excel/content-section-0",
        "course", "beginner", 120, "global", "free",
        "Free OpenLearn course; spreadsheet examples teach descriptive analysis and visualisation, not causal inference.",
        "Open University OpenLearn course", "Official OpenLearn course page checked; free access and Excel data-analysis scope recorded.",
    ),
    _resource(
        "d078-public-econ-nptel-data-visualization-video",
        "Business Analytics: data visualisation lecture",
        "NPTEL / IIT Roorkee",
        "https://nptel.ac.in/courses/110105089/lesson/66150",
        "video", "intermediate", 130, "global", "free",
        "Free NPTEL lesson page; interpret charts with the source, units, population and period visible.",
        "NPTEL lecture page", "Official lesson locator and course association checked.",
    ),
    _resource(
        "d078-public-econ-r4ds",
        "R for Data Science 2e: import, transform, visualize and model data",
        "Hadley Wickham, Mine Çetinkaya-Rundel and Garrett Grolemund",
        "https://r4ds.hadley.nz/",
        "book", "advanced", 140, "global", "free",
        "Free online book under CC BY-NC-ND 3.0; code and examples are for learning and require adaptation to the dataset and research question.",
        "open data-science textbook", "Official book site opened; second-edition coverage and stated reuse license checked.",
    ),
    _resource(
        "d078-public-econ-nptel-regression-video",
        "Business Analytics: simple regression lecture",
        "NPTEL / IIT Roorkee",
        "https://nptel.ac.in/courses/110105089/lesson/66167",
        "video", "advanced", 150, "global", "free",
        "Free NPTEL lesson page; regression association is not causal evidence without a suitable identification design.",
        "NPTEL lecture page", "Official lesson locator and course association checked.",
    ),
    _resource(
        "d078-public-econ-ictd-property-tax-learning",
        "Property taxation: ICTD learning materials",
        "International Centre for Tax and Development",
        "https://ictd.ac/learn-with-us/property-taxation/",
        "tutorial", "beginner", 160, "global", "free",
        "Free learning page with property-tax concepts and activities; examples are comparative and not Nigerian legal advice.",
        "ICTD property-tax learning page", "Official ICTD learning page opened; property-tax education scope recorded.",
    ),
    _resource(
        "d078-public-econ-worldbank-municipal-finances",
        "Municipal Finances: A Handbook for Local Governments",
        "World Bank",
        "https://documents1.worldbank.org/curated/en/403951468180872451/pdf/Municipal-finances-a-handbook-for-local-governments.pdf#page=194",
        "book", "intermediate", 170, "global", "free",
        "Free public handbook; the cited fiscal-cadastre material is comparative and does not establish Nigerian state tax rates or parcel rights.",
        "World Bank handbook PDF", "Official handbook PDF and fiscal-cadastre locator checked.",
    ),
    _resource(
        "d078-public-econ-ictd-valuation-webinar",
        "Property valuation and taxation: ICTD practitioner webinar",
        "International Centre for Tax and Development",
        "https://www.youtube.com/watch?v=FM8A618Nz_c",
        "video", "intermediate", 180, "africa", "free",
        "Free public webinar; cases from African cities illustrate administrative trade-offs and are not a substitute for local valuation law or professional surveying training.",
        "ICTD public webinar video", "ICTD webinar page and video locator checked; African property-tax valuation examples recorded.",
    ),
    _resource(
        "d078-public-econ-lagos-egis",
        "Lagos State eGIS land and property information portal",
        "Lagos State Government",
        "https://landonline.lagosstate.gov.ng/",
        "software", "intermediate", 190, "nigeria", "mixed",
        "Public property-search and GIS information is available; initiating transactions and some property functions require a registered or authenticated account. Applies only to Lagos State.",
        "official Lagos State eGIS portal", "Official portal checked; property search, GIS information, assessments and account requirements recorded.",
    ),
    _resource(
        "d078-public-econ-osgof-cadastral-surveys",
        "Cadastral and legal surveys: federal survey mandate and services",
        "Office of the Surveyor-General of the Federation, Nigeria",
        "https://osgof.gov.ng/cadastral-legal-surveys/",
        "webpage", "advanced", 200, "nigeria", "free",
        "Free official description of federal cadastral and legal-survey functions; it is not a property-tax rule, survey licence or authority to certify a parcel.",
        "official Nigerian survey-office page", "Official OSGOF page opened; cadastral and legal-survey scope checked.",
    ),
    _resource(
        "d078-public-econ-ictd-kaduna-property-tax-diagnostic",
        "Diagnostic Assessment of Property Tax in Nigeria: Kaduna State",
        "International Centre for Tax and Development",
        "https://ictd.ac/publication/diagnostic-assessment-of-property-tax-in-nigeria-the-case-of-kaduna-state/",
        "document", "advanced", 210, "nigeria", "free",
        "Free research publication about Kaduna State; state-specific findings must not be generalized to all Nigerian jurisdictions.",
        "ICTD Nigerian property-tax diagnostic", "Official ICTD publication page checked; Kaduna-specific scope and download locator recorded.",
    ),
    _resource(
        "d078-public-econ-ictd-ekiti-property-tax-diagnostic",
        "Diagnostic Assessment of Property Tax in Nigeria: Ekiti State",
        "International Centre for Tax and Development",
        "https://ictd.ac/publication/diagnostic-assessment-of-property-tax-in-nigeria-the-case-of-ekiti-state/",
        "document", "advanced", 220, "nigeria", "free",
        "Free research publication about Ekiti State; its findings are time- and state-specific, not a national tax rule.",
        "ICTD Nigerian property-tax diagnostic", "Official ICTD publication page checked; Ekiti-specific scope and download locator recorded.",
    ),
    _resource(
        "d078-public-econ-worldbank-property-tax-diagnostic",
        "Property Tax Diagnostic Manual",
        "World Bank",
        "https://ppp.worldbank.org/sites/default/files/2022-03/150373.pdf#page=77",
        "document", "expert", 230, "global", "free",
        "Free public diagnostic manual; comparative system-design material, not Nigerian legislation or a professional property valuation credential.",
        "World Bank diagnostic manual PDF", "Official manual PDF and property-tax diagnostic locator checked.",
    ),
    _resource(
        "d078-public-econ-ictd-cadaster-first-paper",
        "Building Comprehensive Property Tax Systems: Cadaster-First or Property-Tax-First?",
        "International Centre for Tax and Development",
        "https://ictd.ac/publication/building-comprehensive-property-tax-systems-in-lower-income-countries-cadaster-first-vs-property-tax-first-approaches/",
        "document", "expert", 240, "global", "free",
        "Free working-paper page; the comparative lower-income-country analysis informs options but does not determine the law or implementation in any Nigerian state.",
        "ICTD property-tax working paper", "Official ICTD publication page checked; 2025 comparative study scope and download locator recorded.",
    ),
    _resource(
        "d078-public-econ-lagos-land-use-charge-law-index",
        "Lagos State Law Reform Commission: Land Use Charge Law 2020 index entry",
        "Lagos State Law Reform Commission",
        "https://www.lawrecom.lg.gov.ng/laws.php?page=19",
        "webpage", "expert", 250, "nigeria", "free",
        "Free official law-index page; applies to Lagos State only. Follow the current primary text and amendments before relying on any provision; this index entry is not a nationwide rule.",
        "official Lagos State law index", "Official LRC index checked; Land Use Charge Law 2020 listing located, with primary-text link requiring page navigation.",
    ),
    _resource(
        "d078-public-econ-nbs-public-finance-statistics",
        "Public Finance Statistics: Nigerian government revenue and expenditure concepts",
        "National Bureau of Statistics, Nigeria",
        "https://nigerianstat.gov.ng/pdfuploads/PUBLIC%20FINANCE.pdf#page=1",
        "document", "advanced", 260, "nigeria", "free",
        "Free Nigerian public-finance statistical reference; check publication date, definitions and current series before comparing figures.",
        "official Nigerian public-finance statistics PDF", "Official NBS PDF opened; Nigerian revenue, expenditure and government-tier definitions checked.",
    ),
    _resource(
        "d078-public-econ-oaugf-2024-vol2",
        "Auditor-General for the Federation Annual Report 2024: non-compliance and internal-control weaknesses, Volume II",
        "Office of the Auditor-General for the Federation, Nigeria",
        "https://www.oaugf.ng/images/downloads/AuGF_Annual_Report_2024_Vol_2.pdf#page=1",
        "document", "expert", 270, "nigeria", "free",
        "Free official Nigerian federal audit report. Audit observations are not automatically findings of fraud; interpret each issue using the report's period, evidence, management response and recommendations.",
        "official Auditor-General report PDF", "Official OAuGF report title and 2024 reporting period checked against the official PDF.",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, int, str]]] = {
    "role-item:129:fraud-detection-optional": [
        ("d078-public-econ-worldbank-finding-fraud-video", 10, "World Bank introductory video on technology used to prevent and detect public-administration fraud."),
        ("d078-role-pf-noun-pad407-public-finance", 20, "NOUN PAD407: public-finance foundations and Nigerian public-resource management."),
        ("d078-role-pf-openstax-financial-accounting", 30, "OpenStax: introductory financial-accounting concepts and transaction records."),
        ("d078-public-econ-nptel-business-analytics-course", 40, "NPTEL course: structured business-analytics foundations and management applications."),
        ("d078-public-econ-microsoft-fraud-r-tutorial", 50, "Microsoft tutorial: reproduce a fraud-model workflow; account and Fabric workspace may be required."),
        ("d078-role-pf-frc-internal-control-assurance-guidance", 60, "FRC Nigeria guidance: internal-control assurance context; not an investigative mandate."),
        ("d078-public-econ-nptel-data-mining-video", 70, "NPTEL lesson: data-mining techniques used in applied analytics."),
        ("d078-public-econ-gao-fraud-framework", 80, "GAO framework: fraud-risk assessment, prevention, detection and response; comparative U.S. source."),
        ("d078-public-econ-oecd-analytics-integrity", 90, "OECD report: data analytics for integrity and fraud-risk assessment; findings require validation."),
        ("d078-public-econ-oaugf-2024-vol1", 100, "OAuGF 2024 Volume I: Nigerian audit and internal-control findings; not every observation is fraud."),
    ],
    "role-item:130:fundamental-analysis-optional": [
        ("d078-role-finance-sec-investor-education", 10, "SEC Nigeria investor-education materials and market terminology."),
        ("d078-role-finance-sec-investment-basics", 20, "SEC Nigeria investment-basics index; use current regulator notices for changing matters."),
        ("d078-role-finance-openstax-ratio-analysis", 30, "OpenStax: introductory financial-health and ratio analysis."),
        ("d078-public-econ-openstax-financial-statement-analysis", 40, "OpenStax: compare financial statements and understand common analysis limits."),
        ("d078-role-finance-openstax-stock-markets", 50, "OpenStax: stock markets, valuation approaches and stock-price analysis."),
        ("d078-role-finance-cfi-three-statement-video", 60, "CFI video: link income statements, balance sheets and cash-flow forecasts."),
        ("d078-role-finance-ngx-investor-education-video", 70, "NGX investor-education webinar: Nigerian market context; not a buy/sell recommendation."),
        ("d078-role-finance-noun-financial-system", 80, "NOUN ECO724: advanced Nigerian financial-system and market structure context."),
        ("d078-public-econ-ngx-x-compliance", 90, "NGX X-Compliance: issuer filings and compliance disclosures; record report date and issuer."),
        ("d078-public-econ-cfa-financial-analysis-2026", 100, "CFA Institute expert reading; full content may require sign-in or enrollment."),
        ("d078-public-econ-ngx-x-factbook", 110, "NGX X-Factbook: Nigerian listed-company profiles and market data for source-based analysis."),
    ],
    "role-item:75:business-analytics-optional": [
        ("d078-public-econ-openlearn-excel-analysis", 10, "OpenLearn free course: introductory data analysis and visualisation in Excel."),
        ("d078-public-econ-nptel-business-analytics-course", 20, "NPTEL course: management analytics concepts, tools and applications."),
        ("d078-public-econ-nptel-data-visualization-video", 30, "NPTEL lesson: visualise data and communicate patterns clearly."),
        ("d078-role-finance-openstax-statistical-analysis", 40, "OpenStax: statistical analysis foundations with financial-data examples."),
        ("d078-excel-microsoft-pivottables-reference", 50, "Microsoft reference: PivotTables and business-intelligence tools for summarising data."),
        ("d078-public-econ-r4ds", 60, "Open book: reproducible data import, transformation, visualisation and modelling in R."),
        ("d078-public-econ-nptel-regression-video", 70, "NPTEL lesson: simple regression; association alone does not establish causation."),
        ("d078-public-econ-nptel-data-mining-video", 80, "NPTEL lesson: data-mining approaches and modelling considerations."),
        ("d078-area-econ-cbn-statistics", 90, "CBN statistical series: Nigerian macroeconomic data; check series definitions and revisions."),
        ("d078-public-econ-ngx-x-factbook", 100, "NGX X-Factbook: Nigerian company and market data for applied analysis."),
        ("d078-method5-nigeria-dpa", 110, "Nigeria Data Protection Act: expert context when work uses personal data."),
    ],
    "role-item:76:cadastral-taxation-essential": [
        ("d078-public-econ-ictd-property-tax-learning", 10, "ICTD introductory learning materials on property-tax systems."),
        ("d078-role-pf-noun-eco440-tax-fiscal-policy", 20, "NOUN ECO440: Nigerian taxation and fiscal-policy foundations."),
        ("d078-public-econ-worldbank-municipal-finances", 30, "World Bank handbook: local-government finance and fiscal-cadastre concepts."),
        ("d078-public-econ-ictd-valuation-webinar", 40, "ICTD video: African property-valuation and tax-administration examples."),
        ("d078-public-econ-lagos-egis", 50, "Lagos eGIS: explore local property-search and assessment information; account may be needed."),
        ("d078-public-econ-osgof-cadastral-surveys", 60, "OSGOF: Nigerian federal cadastral and legal-survey functions; not a survey licence."),
        ("d078-public-econ-ictd-kaduna-property-tax-diagnostic", 70, "ICTD diagnostic: Kaduna State property-tax context; not a national rule."),
        ("d078-public-econ-ictd-ekiti-property-tax-diagnostic", 80, "ICTD diagnostic: Ekiti State property-tax context; not a national rule."),
        ("d078-public-econ-worldbank-property-tax-diagnostic", 90, "World Bank expert manual: diagnose property-tax system design and administration."),
        ("d078-public-econ-ictd-cadaster-first-paper", 100, "ICTD comparative paper: cadaster-first and property-tax-first system choices."),
        ("d078-public-econ-lagos-land-use-charge-law-index", 110, "Lagos law index: Land Use Charge Law 2020 listing; Lagos only, verify current primary text."),
    ],
    "role-item:99:inspect-government-expenditures-optional": [
        ("d078-role-pf-noun-pad407-public-finance", 10, "NOUN PAD407: introductory public-financial-management courseware."),
        ("d078-area-pol-budget-office-faq-budget-monitoring", 20, "Nigeria Budget Info: budget process and monitoring FAQs."),
        ("d078-area-econ-imf-fiscal-video", 30, "IMF introductory video: government-finance statistics concepts."),
        ("d078-role-pf-budget-office-expenditure-economics", 40, "Budget Office: Nigerian expenditure-economics and budget-cycle functions."),
        ("d078-area-pol-plac-nigeria-appropriation-process-video", 50, "PLAC video: Nigeria's appropriation process and legislative budget context."),
        ("d078-public-econ-nbs-public-finance-statistics", 60, "NBS public-finance reference: Nigerian revenue and expenditure definitions."),
        ("d078-area-econ-imf-gfsm-manual", 70, "IMF Government Finance Statistics Manual: advanced classification reference."),
        ("d078-area-pol-nilds-legislative-oversight-manual", 80, "NILDS legislative-oversight manual: public-service and budget scrutiny."),
        ("d078-public-econ-oaugf-2024-vol1", 90, "OAuGF 2024 Volume I: Nigerian audit observations and internal-control findings."),
        ("d078-public-econ-oaugf-2024-vol2", 100, "OAuGF 2024 Volume II: detailed Nigerian federal audit observations."),
    ],
}


def resource_catalog(graph: dict[str, Any], include_new: bool = False) -> dict[str, dict[str, Any]]:
    catalog = _role_resource_catalog(graph)
    for ledger_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        if ledger_path.resolve() == OUTPUT_PATH.resolve():
            continue
        ledger = _read_json(ledger_path)
        for resource in ledger.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            if not resource_id:
                raise ValueError(f"Prior D078 role resource has no ID: {ledger_path.name}")
            _validate_resource(resource_id, resource)
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Conflicting D078 role resource ID: {resource_id}")
            catalog.setdefault(resource_id, resource)
    if include_new:
        for resource in RESOURCES:
            resource_id = str(resource.get("id") or "")
            if not resource_id or resource_id in catalog:
                raise ValueError(f"Duplicate, missing or shadowed public-economics resource ID: {resource_id!r}")
            _validate_resource(resource_id, resource)
            catalog[resource_id] = resource
    return catalog


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    open_ids = set(coverage.get("open_target_ids") or [])
    closed_by_batch = {
        str(row.get("target_id") or ""): str(row.get("batch_id") or "")
        for row in coverage.get("closed_target_records") or []
    }
    graph = _read_json(GRAPH_PATH)
    catalog = resource_catalog(graph, include_new=True)
    if len({resource["id"] for resource in RESOURCES}) != len(RESOURCES):
        raise ValueError("Public-economics batch contains duplicate resource IDs")
    if set(TARGET_LINKS) != set(TARGET_IDS):
        raise ValueError("Public-economics target inventory and resource bundles differ")

    targets = []
    for target_id in TARGET_IDS:
        if target_id not in inventory_by_id:
            raise ValueError(f"Public-economics target is outside the frozen inventory: {target_id}")
        if target_id not in open_ids and closed_by_batch.get(target_id) != BATCH_ID:
            raise ValueError(f"Public-economics target is not open or already closed by this batch: {target_id}")
        expected = inventory_by_id[target_id]
        if expected.get("source_node_kind") != "role_item_candidate":
            raise ValueError(f"Public-economics batch contains a non-item target: {target_id}")
        refs = TARGET_LINKS[target_id]
        if len(refs) < 10 or len({ref[0] for ref in refs}) != len(refs):
            raise ValueError(f"Each public-economics target needs ten unique links: {target_id}")
        if any(resource_id not in catalog for resource_id, _, _ in refs):
            missing = [resource_id for resource_id, _, _ in refs if resource_id not in catalog]
            raise ValueError(f"Public-economics resource links do not resolve: {target_id}/{missing}")
        sequence_orders = [sequence_order for _, sequence_order, _ in refs]
        if sequence_orders != sorted(set(sequence_orders)):
            raise ValueError(f"Public-economics links must have unique beginner-to-expert order: {target_id}")
        attached = [catalog[resource_id] for resource_id, _, _ in refs]
        if len({resource.get("mediaType") for resource in attached}) < 4:
            raise ValueError(f"Public-economics bundle needs four resource types: {target_id}")
        if not {"beginner", "intermediate", "advanced", "expert"}.issubset(
            {resource.get("learningLevel") for resource in attached}
        ):
            raise ValueError(f"Public-economics bundle must span beginner through expert: {target_id}")
        if not any(resource.get("region") == "nigeria" for resource in attached):
            raise ValueError(f"Public-economics bundle needs Nigerian context: {target_id}")
        targets.append({
            "target_id": target_id,
            "target_name": expected["target_name"],
            "role_ids": expected.get("role_ids") or [],
            "area_ids": expected.get("area_ids") or [],
            "quality_review_status": "closed",
            "quality_reviewed_on": ACCESS_DATE,
            "nigeria_context_required": True,
            "resource_links": [
                {
                    "resource_id": resource_id,
                    "sequence_order": sequence_order,
                    "locator": locator,
                }
                for resource_id, sequence_order, locator in refs
            ],
        })

    for target in targets:
        for link in target["resource_links"]:
            if not link["locator"].strip() or len(link["locator"]) > 130:
                raise ValueError(f"Public-economics locator must be 1-130 characters: {target['target_id']}")

    return {
        "schema_version": 1,
        "batch_id": BATCH_ID,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "target_count": len(targets),
        "target_count_by_source_node_kind": {"role_item_candidate": len(targets)},
        "resource_standard": {
            "minimum_links_per_target": 10,
            "minimum_distinct_media_types": 4,
            "minimum_distinct_learning_levels": 4,
            "required_learning_levels": ["beginner", "intermediate", "advanced", "expert"],
            "sequence_order": "explicit per target, beginner to expert; shared resources receive target-specific order",
            "nigeria_context_required": True,
        },
        "resources": RESOURCES,
        "targets": targets,
    }


def main() -> None:
    batch = build_batch()
    OUTPUT_PATH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "batch_id": batch["batch_id"],
        "target_count": batch["target_count"],
        "resource_count": len(batch["resources"]),
        "attachment_count": sum(len(target["resource_links"]) for target in batch["targets"]),
        "status": batch["status"],
        "output": str(OUTPUT_PATH),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
