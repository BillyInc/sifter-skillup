from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z5_finance_economics.json"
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
        "accessType": "free",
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
        "d078-role-finance-openstax-ratio-analysis",
        "Principles of Finance 2e: financial-health and ratio analysis",
        "OpenStax",
        "https://openstax.org/books/principles-finance-2e/pages/6-summary",
        "book", "beginner", 870,
        "Chapter 6 Summary, Sections 6.1-6.6: efficiency, liquidity, solvency, market-value and profitability ratios.",
        "open finance textbook chapter", "global",
        "Free online textbook under CC BY-NC-SA 4.0; non-commercial sharing and adaptation require attribution and the same license.",
        "Official OpenStax chapter page opened; chapter scope and textbook license checked.",
    ),
    _resource(
        "d078-role-finance-openstax-stock-markets",
        "Principles of Finance 2e: stocks and stock valuation",
        "OpenStax",
        "https://openstax.org/books/principles-finance-2e/pages/11-summary",
        "book", "intermediate", 871,
        "Chapter 11 Summary: stock markets, valuation approaches, dividends and stock-price analysis.",
        "open finance textbook chapter", "global",
        "Free online textbook under CC BY-NC-SA 4.0; non-commercial sharing and adaptation require attribution and the same license.",
        "Official OpenStax chapter page opened; chapter scope and textbook license checked.",
    ),
    _resource(
        "d078-role-finance-openstax-statistical-analysis",
        "Principles of Finance 2e: statistical analysis in finance",
        "OpenStax",
        "https://openstax.org/books/principles-finance-2e/pages/13-summary",
        "book", "intermediate", 872,
        "Chapter 13 Summary: statistical methods and financial-data interpretation.",
        "open finance textbook chapter", "global",
        "Free online textbook under CC BY-NC-SA 4.0; non-commercial sharing and adaptation require attribution and the same license.",
        "Official OpenStax chapter page opened; chapter scope and textbook license checked.",
    ),
    _resource(
        "d078-role-finance-openstax-forecasting",
        "Principles of Finance 2e: generating financial forecasts",
        "OpenStax",
        "https://openstax.org/books/principles-finance-2e/pages/18-4-generating-the-complete-forecast",
        "book", "intermediate", 873,
        "Chapter 18.4: forecasted income statement, balance sheet and linked pro forma statements.",
        "open finance textbook chapter", "global",
        "Free online textbook under CC BY-NC-SA 4.0; non-commercial sharing and adaptation require attribution and the same license.",
        "Official OpenStax section opened; financial-statement forecasting content and textbook license checked.",
    ),
    _resource(
        "d078-role-finance-sec-investor-education",
        "SEC Nigeria Investor Education: resources and webinars",
        "Securities and Exchange Commission Nigeria",
        "https://home.sec.gov.ng/our-mandate/development/investor-education/",
        "webpage", "beginner", 874,
        "Investor Education index: investment basics, glossaries, FAQs, investor protection and webinar links.",
        "official Nigerian securities regulator education page", "nigeria",
        "Public SEC Nigeria information and education pages; linked materials may have separate terms and dates.",
        "Official SEC Nigeria page opened; investor-education sections and linked resource categories checked.",
    ),
    _resource(
        "d078-role-finance-sec-investment-basics",
        "SEC Nigeria Investment Basics: instruments, ratios and market terms",
        "Securities and Exchange Commission Nigeria",
        "https://home.sec.gov.ng/our-mandate/development/investor-education/investment-basics/",
        "webpage", "beginner", 875,
        "Investment Basics index: instruments traded, debt-equity ratio, market capitalisation, official list and capital-market terms.",
        "official Nigerian securities regulator education page", "nigeria",
        "Public SEC Nigeria page. Listed articles carry their own dates; use current regulator notices for changing requirements.",
        "Official page opened; listed topics and article dates checked. Several linked articles are dated November 2023.",
    ),
    _resource(
        "d078-role-finance-noun-financial-system",
        "NOUN ECO724: Nigerian Financial System",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/ECO724%20Nigerian%20Financial%20System.pdf#page=3",
        "document", "advanced", 876,
        "Course guide and contents: financial institutions, Nigerian financial markets, instruments and the Central Bank of Nigeria.",
        "official Nigerian postgraduate courseware PDF", "nigeria",
        "Public NOUN courseware PDF for ECO724, a 700-level PGD Economics course; NOUN courseware is for educational use, not commercial or other financial use.",
        "Official NOUN PDF and Digital Media course record opened; course title, PGD level and contents checked.",
    ),
    _resource(
        "d078-role-finance-cfi-three-statement-video",
        "Build a three-statement financial model: CFI video course",
        "Corporate Finance Institute",
        "https://www.youtube.com/watch?v=UMYDxmiVin4",
        "video", "intermediate", 877,
        "Video: linked income-statement, balance-sheet and cash-flow forecasts, supporting schedules and scenario analysis.",
        "official CFI YouTube hands-on financial-modelling video", "global",
        "Public free YouTube video; any downloadable spreadsheet or linked course may have separate terms or account requirements.",
        "Official CFI video title, description and channel attribution checked; playback not independently verified.",
    ),
    _resource(
        "d078-role-finance-fed-capital-markets-video",
        "Understanding Capital Markets: Federal Reserve Education video",
        "Federal Reserve Education and SIFMA Foundation",
        "https://www.youtube.com/watch?v=n7st0D0HUAQ",
        "video", "beginner", 878,
        "Embedded video, 0-15 min: stocks, bonds and capital-market functions.",
        "Federal Reserve Education page with embedded SIFMA capital-markets video", "global",
        "Public video; its examples and teaching materials are US-oriented, so pair with Nigerian market sources.",
        "Federal Reserve Education page opened; video title, scope and embedded YouTube player ID checked; playback not independently verified.",
        "https://www.federalreserveeducation.org/teaching-resources/personal-finance/investing/understanding-capital-markets",
    ),
    _resource(
        "d078-role-finance-ngx-investor-education-video",
        "NGX Investor Education Series: Positioning for Growth in a Bullish Market",
        "Nigerian Exchange Group",
        "https://www.youtube.com/watch?v=lulQLP9G6Qc",
        "video", "intermediate", 879,
        "Official NGX Investor Education Series session on market insights and opportunities in a bullish market; published 2026-02-19.",
        "official Nigerian Exchange Group investor-education webinar video", "nigeria",
        "Public Nigerian Exchange Group YouTube video; playback and captions depend on YouTube availability.",
        "Official NGX channel listing and session description checked; playback not independently verified.",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:120:execute-analytical-mathematical-calculations-essential": [
        ("d078-area-econ-core-doing-economics", "Doing Economics project index; applied work with economic data and Excel, Sheets, R or Python."),
        ("d078-role-finance-openstax-statistical-analysis", "Chapter 13 Summary: statistical methods and financial-data interpretation."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: GDP, inflation, exchange-rate and interest-rate series."),
        ("d078-area-econ-core-data-video", "Video: Piketty and Heckman: why economics needs data."),
    ],
    "role-item:123:financial-analysis-optional": [
        ("d078-role-finance-openstax-ratio-analysis", "Chapter 6 Summary: liquidity, solvency, efficiency and profitability ratios."),
        ("d078-role-finance-sec-investment-basics", "Investment Basics index: market capitalisation, instruments and debt-equity ratio."),
        ("d078-role-finance-cfi-three-statement-video", "Video sections on linked financial statements and scenario analysis."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian macroeconomic indicators and linked series."),
    ],
    "role-item:124:financial-forecasting-essential": [
        ("d078-role-finance-openstax-forecasting", "Chapter 18.4: complete linked income-statement and balance-sheet forecast."),
        ("d078-area-econ-fpp3", "Contents: time-series patterns, forecasting methods, forecast accuracy and regression."),
        ("d078-role-finance-cfi-three-statement-video", "Video sections on statement forecasting, supporting schedules and scenarios."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian rates and macroeconomic series for dated observations."),
        ("d078-area-econ-noun-advanced-macro", "Course guide and modules on national-income measurement and macroeconomic modelling."),
    ],
    "role-item:125:financial-markets-essential": [
        ("d078-role-finance-noun-financial-system", "ECO724 course guide and contents: Nigerian financial markets, institutions and instruments."),
        ("d078-role-finance-sec-investment-basics", "Investment Basics index: market capitalisation, traded instruments and market terms."),
        ("d078-role-finance-ngx-investor-education-video", "Official NGX session: Positioning for Growth in a Bullish Market."),
        ("d078-role-finance-openstax-stock-markets", "Chapter 11 Summary: stocks, valuation approaches, dividends and share prices."),
        ("d078-role-finance-fed-capital-markets-video", "Embedded video: stocks, bonds and capital-market functions (0-15 min)."),
    ],
    "role-item:13:analyse-market-financial-trends-essential": [
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: GDP, inflation, exchange rates, money and interest rates."),
        ("d078-role-finance-openstax-ratio-analysis", "Chapter 6 Summary: market-value ratios and analysis limitations."),
        ("d078-role-finance-sec-investment-basics", "Investment Basics index: official daily list, market capitalisation and instruments."),
        ("d078-role-finance-ngx-investor-education-video", "Official NGX session on market updates, insights and a bullish market."),
    ],
    "role-item:165:market-analysis-essential": [
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: data-led economic analysis projects."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian macroeconomic series and linked data."),
        ("d078-area-econ-nbs-gdp-rebasing-video", "NBS Data Dive: Understanding GDP Rebasing (Part 2), data sources and expanded activity coverage in Nigeria's revised GDP estimate."),
        ("d078-role-finance-openstax-ratio-analysis", "Chapter 6 Summary: market-value ratios and contextual limitations."),
    ],
    "role-item:166:market-analysis-optional": [
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: applied projects using economic datasets."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: GDP, prices, exchange rates and interest rates."),
        ("d078-area-econ-noun-principles-macro", "ECO 122 courseware modules on national income, money and open-economy macroeconomics."),
        ("d078-area-econ-core-data-video", "Video: Piketty and Heckman: why economics needs data."),
    ],
    "role-item:17:business-analysis-essential": [
        ("d078-role-finance-openstax-ratio-analysis", "Chapter 6 Summary: profitability, efficiency, liquidity and solvency measures."),
        ("d078-role-finance-cfi-three-statement-video", "Video sections on financial-statement links and scenario analysis."),
        ("d078-role-finance-sec-investor-education", "Investor Education index: investment basics, glossaries, FAQs and webinars."),
        ("d078-role-finance-noun-financial-system", "ECO724 course guide: Nigerian financial institutions, markets and instruments."),
    ],
    "role-item:2:financial-forecasting-optional": [
        ("d078-role-finance-openstax-forecasting", "Chapter 18.4: linked forecast income statement and balance sheet."),
        ("d078-area-econ-fpp3", "Contents: forecasting methods, time-series patterns, regression and accuracy."),
        ("d078-role-finance-cfi-three-statement-video", "Video sections on forecast statements, assumptions and scenario analysis."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian macroeconomic series and interest rates."),
        ("d078-area-econ-noun-advanced-macro", "Course guide and modules on macroeconomic models and national-income measures."),
    ],
    "role-item:30:mathematical-economics-essential": [
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: applied economic analysis and quantitative projects."),
        ("d078-area-econ-noun-advanced-macro", "Course guide and modules on macroeconomic modelling and national-income measurement."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian macroeconomic series for applied analysis."),
        ("d078-role-finance-openstax-statistical-analysis", "Chapter 13 Summary: statistical methods used in financial-data analysis."),
        ("d078-area-econ-core-data-video", "Video: Piketty and Heckman: why economics needs data."),
    ],
    "role-item:60:analyse-market-financial-trends-optional": [
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian GDP, inflation, exchange rates and interest rates."),
        ("d078-area-econ-noun-principles-macro", "ECO 122 courseware modules on national income, money and open-economy macroeconomics."),
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: data analysis and applied economic projects."),
        ("d078-area-econ-nbs-gdp-rebasing-video", "NBS Data Dive: Understanding GDP Rebasing (Part 2), data sources and expanded activity coverage in Nigeria's revised GDP estimate."),
        ("d078-role-finance-ngx-investor-education-video", "Official NGX session on market insights and bullish-market conditions."),
    ],
    "role-item:90:financial-forecasting-essential": [
        ("d078-role-finance-openstax-forecasting", "Chapter 18.4: linked forecast income statement and balance sheet."),
        ("d078-area-econ-fpp3", "Contents: forecasting methods, time-series patterns, regression and accuracy."),
        ("d078-role-finance-cfi-three-statement-video", "Video sections on forecasting statements and scenario analysis."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian rates and macroeconomic series."),
        ("d078-area-econ-noun-advanced-macro", "Course guide and modules on macroeconomic models and national-income measurement."),
    ],
    "role-item:91:business-analysis-essential": [
        ("d078-role-finance-openstax-ratio-analysis", "Chapter 6 Summary: profitability, efficiency, liquidity and solvency measures."),
        ("d078-role-finance-cfi-three-statement-video", "Video sections on linked financial statements and scenario analysis."),
        ("d078-role-finance-sec-investor-education", "Investor Education index: investment basics, glossaries, FAQs and webinars."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian rates and selected macroeconomic series."),
    ],
    "role-item:92:market-analysis-essential": [
        ("d078-area-econ-core-doing-economics", "Doing Economics project index: data-led applied economic analysis."),
        ("d078-area-econ-cbn-statistics", "Data and Statistics index: Nigerian GDP, inflation, exchange rates and rates."),
        ("d078-role-finance-sec-investment-basics", "Investment Basics index: daily official list, market capitalisation and instruments."),
        ("d078-role-finance-ngx-investor-education-video", "Official NGX Investor Education Series: market insights and positioning."),
        ("d078-role-finance-openstax-ratio-analysis", "Chapter 6 Summary: market-value measures and limits of financial analysis."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Finance batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Finance batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Finance batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Finance batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_FINANCE_ECONOMICS"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Finance batch includes a target that is not open in current role coverage")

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
        raise ValueError("Finance batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Finance batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Finance batch references unknown resources: {missing}")

    resources_by_id = {resource["id"]: resource for resource in [*catalog.values(), *RESOURCES]}
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Finance bundle has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Finance bundle has fewer than two learning levels: {target_id}")
        if not any(resource["region"] == "nigeria" for resource in linked_resources):
            raise ValueError(f"Finance bundle has no Nigerian source: {target_id}")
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

    used_new_ids = {resource_id for links in TARGET_LINKS.values() for resource_id, _ in links if resource_id in set(resource_ids)}
    if used_new_ids != set(resource_ids):
        raise ValueError(f"Finance batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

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
            "closed D078 economics-area resources",
            "official Nigerian SEC, NOUN and NGX resources",
            "open finance textbooks and introductory financial-modelling videos",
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
