from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_13_z14_international_trade.json"
ACCESS_DATE = "2026-12-13"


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
    source_url: str,
    access_type: str = "free",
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
        "sourceUrl": source_url,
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
        "d078-role-trade-saylor-international-business-book",
        "International Business: Global Firms, Markets and Trade (Open Textbook)",
        "Saylor Academy",
        "https://saylordotorg.github.io/text_international-business/s05-introduction.html",
        "book", "beginner", 10,
        "Read Chapters 1-2 for international business, trade and investment; continue with regional cooperation, market entry and exporting.",
        "open textbook chapter", "global",
        "Free online text under CC BY-NC-SA 3.0. Published in 2012; use frameworks and exercises, not old statistics or current regulatory advice.",
        "Saylor license page identifies the CC BY-NC-SA 3.0 license and 2012 publication; the direct chapter page and table of contents were checked.",
        "https://saylordotorg.github.io/text_international-business/s00-license.html",
    ),
    _resource(
        "d078-role-trade-wto-introduction-course",
        "WTO e-Learning: Introduction to the WTO",
        "World Trade Organization",
        "https://www.learning.wto.org/course/info.php?id=3&lang=en",
        "course", "beginner", 20,
        "Study the multilateral trading system, core WTO principles, exceptions, agreements and legal-economic foundations.",
        "official free self-study course", "global",
        "Free self-paced course materials; public learners receive restricted access and a badge, not the officials-only final exam or certificate.",
        "WTO course page confirms basic level and modules; WTO access FAQ confirms free self-study, downloadable PDFs and public-user certificate limits.",
        "https://www.learning.wto.org/local/faqs/index.php?id=33",
        "mixed",
    ),
    _resource(
        "d078-role-trade-wto-lets-talk-tariffs-video",
        "WTO: Let’s Talk Tariffs (Video)",
        "World Trade Organization",
        "https://www.youtube.com/watch?v=HF7wbKXCyxM",
        "video", "beginner", 30,
        "Watch the WTO experts explain tariff basics and how MFN treatment applies to goods trade; use for concepts, not current rates.",
        "official WTO YouTube explainer", "global",
        "Free public YouTube video; ads, regional availability and future playback may vary. Published in 2018; not a current tariff briefing.",
        "WTO search result identifies the speakers, tariff subject and WTO audiovisual unit as producer; playback was not independently verified.",
        "https://www.wto.org/english/res_e/webcas_e/ltt_e/ltt2_e.htm",
    ),
    _resource(
        "d078-role-trade-nepc-export-plan-template",
        "NEPC Export Plan Template for Nigerian Exporters (PDF)",
        "Nigerian Export Promotion Council",
        "https://nepc.gov.ng/cms/wp-content/uploads/2018/06/Export-Plan-Template-NEPC.pdf",
        "document", "beginner", 40,
        "Complete the one-page template: target market, competitor analysis, entry strategy, logistics, actions, risks and budget.",
        "official Nigerian export-planning template PDF", "nigeria",
        "Free direct PDF, published July 2018. Treat it as a planning exercise template, not a current legal or regulatory checklist.",
        "Direct NEPC-hosted one-page PDF was opened; title, publication date and ten export-plan sections were checked.",
        "https://nepc.gov.ng/get-started/export-plan/",
    ),
    _resource(
        "d078-role-trade-nepc-export-documents-guide",
        "NEPC: Nigerian Export Documents and Procedures",
        "Nigerian Export Promotion Council",
        "https://nepc.gov.ng/get-started/export-documents-procedures/",
        "tutorial", "intermediate", 50,
        "Trace exporter registration, the sale contract, quality certificates, commercial and financial papers, origin and shipping documents.",
        "official Nigerian export-procedure guide", "nigeria",
        "Free public NEPC guidance. Requirements and responsible agencies can change; verify current steps with NEPC and the named regulator.",
        "NEPC page states formal export-document requirements and identifies exporter, contract, quality, commercial, financial and movement documents.",
        "https://nepc.gov.ng/get-started/export-documents-procedures/",
    ),
    _resource(
        "d078-role-trade-itc-export-marketing-course",
        "ITC SCM Campus: Setting up an Export Marketing Strategy",
        "International Trade Centre / Supply Chain Management Campus",
        "https://supplychain.intracen.org/course/info.php?id=906",
        "course", "intermediate", 60,
        "Work through three export-marketing lectures and two case exercises; practise structured decisions and market strategy.",
        "official ITC free online course", "global",
        "Free four-hour course and completion certificate; account sign-in is used for enrolment. The next cohort date is listed as to be announced.",
        "ITC course page lists the learning outcomes, lectures, case exercises, free fee and open-enrolment status; cohort timing may change.",
        "https://supplychain.intracen.org/course/info.php?id=906",
        "mixed",
    ),
    _resource(
        "d078-role-trade-mit-international-trade-lecture",
        "MIT OpenCourseWare: International Trade—Welfare and Policy (Video)",
        "MIT OpenCourseWare, 14.01 Principles of Microeconomics",
        "https://ocw.mit.edu/courses/14-01-principles-of-microeconomics-fall-2023/resources/lec-19-international-trade-welfare-and-policy/",
        "video", "intermediate", 70,
        "Study the lecture and transcript on trade, welfare and policy; pair US-centred examples with Nigerian and African evidence.",
        "official open university lecture video page", "global",
        "Free lecture page, video, transcript and downloadable media. The course was taught in Fall 2023 and examples are not Nigeria-specific.",
        "MIT page identifies the lecture topic, undergraduate course, instructor, transcript and downloadable video; the embedded player is YouTube.",
        "https://ocw.mit.edu/courses/14-01-principles-of-microeconomics-fall-2023/resources/lec-19-international-trade-welfare-and-policy/",
    ),
    _resource(
        "d078-role-trade-saylor-trade-policy-book",
        "International Trade: Theory and Policy (Open Textbook)",
        "Saylor Academy",
        "https://saylordotorg.github.io/text_international-trade-theory-and-policy/s04-introductory-trade-issues-hist.html",
        "book", "intermediate", 80,
        "Use Chapters 1 and 7-11 for tariff measurement, welfare, trade models, policy instruments and political-economy debates.",
        "open textbook chapter", "global",
        "Free online text under CC BY-NC-SA 3.0. Published in 2012; historical tariff values and institutional facts are dated and must not be reused.",
        "Saylor license page confirms the 2012 publication and license; the chapter covers tariffs, institutions, policy models and exercises.",
        "https://saylordotorg.github.io/text_international-trade-theory-and-policy/s00-license.html",
    ),
    _resource(
        "d078-role-trade-wto-stats-portal",
        "WTO Stats Portal: Trade, Services and Market-Access Indicators",
        "World Trade Organization",
        "https://stats.wto.org/",
        "software", "intermediate", 90,
        "Filter reporter, partner, product or service and years; compare Nigeria with selected partners and document indicator definitions.",
        "official interactive trade-statistics portal", "global",
        "Free interactive portal. Coverage and frequency vary by indicator; API access requires account registration and a subscription key.",
        "WTO dataset inventory describes 200+ economies, goods, services and market-access data; the official user guide documents filters and exports.",
        "https://data.wto.org/dataset/wto_sts",
    ),
    _resource(
        "d078-role-trade-wto-stats-user-guide",
        "WTO Stats Portal User Guide (PDF)",
        "World Trade Organization",
        "https://stats.wto.org/assets/UserGuide/UserGuide_en.pdf",
        "document", "intermediate", 100,
        "Follow the guide to select indicators, Nigeria as reporter, partner/product/year filters, metadata and CSV or Excel downloads.",
        "official WTO data-tool manual PDF", "global",
        "Free direct WTO PDF. The guide notes display/download limits and separate account-key requirements for API use.",
        "Official 20-page WTO manual was opened; selection, metadata, export and API sections were checked.",
        "https://stats.wto.org/assets/UserGuide/UserGuide_en.pdf",
    ),
    _resource(
        "d078-role-trade-fmiti-afcfta-2025-report",
        "Nigeria AfCFTA Achievements Report 2025 (PDF)",
        "Federal Ministry of Industry, Trade and Investment, Nigeria",
        "https://fmiti.gov.ng/wp-content/uploads/2026/01/Nigeria-AfCFTA-Achievements-2025.pdf",
        "document", "intermediate", 110,
        "Read Nigeria’s 2025 milestones on tariff concessions, trade in goods and services, export support and AfCFTA institutions.",
        "official Nigerian government implementation report", "nigeria",
        "Free direct 16-page government PDF. It is a 2025 implementation snapshot published in 2026, not a live tariff schedule.",
        "FMITI-hosted report was opened; its 2025 timeline, tariff-concession milestone and Nigerian AfCFTA sections were checked.",
        "https://fmiti.gov.ng/wp-content/uploads/2026/01/Nigeria-AfCFTA-Achievements-2025.pdf",
    ),
    _resource(
        "d078-role-trade-ncs-valuation-guide-2026",
        "Nigeria Customs: Customs Valuation in Nigeria—Practical Guide (2026 PDF)",
        "Nigeria Customs Service",
        "https://www.customs.gov.ng/documents/nigeria-customs-valuation-guide-2026.pdf",
        "document", "intermediate", 120,
        "Study transaction value, the ordered valuation methods, safeguards and how customs value differs from the tariff duty rate.",
        "official Nigerian customs guide PDF", "nigeria",
        "Free direct 17-page NCS PDF. It explains valuation, not a complete duty-rate schedule; check the latest CET and variation orders.",
        "Official NCS-hosted 2026 guide was opened; it cites the WTO valuation rules, ECOWAS CET, NCSA 2023 and Tariff Act separately.",
        "https://www.customs.gov.ng/documents/nigeria-customs-valuation-guide-2026.pdf",
    ),
    _resource(
        "d078-role-trade-ncs-cet-tariff-workbook-2026",
        "Nigeria Customs: CET Tariff Workbook (Excel, July 2026)",
        "Nigeria Customs Service",
        "https://cms.customs.gov.ng/wp-content/uploads/2026/07/CET_Tariff_v3-1.xlsx",
        "dataset", "intermediate", 130,
        "Practise finding a product classification and comparing tariff lines; verify the code and rate against the later 2026 amendment circular.",
        "official Nigerian customs tariff workbook", "nigeria",
        "Free direct Excel file listed in NCS’s July 2026 uploads. The workbook predates the 18 July circular; check later amendments before use.",
        "NCS July 2026 directory lists CET_Tariff_v3-1.xlsx at 357 KB, dated 2 July; the file itself was not parsed by the browser tool.",
        "https://cms.customs.gov.ng/wp-content/uploads/2026/07/",
    ),
    _resource(
        "d078-role-trade-ncs-fiscal-policy-circular-2026",
        "Nigeria Customs: 2026 Fiscal Policy Measures and Tariff Amendments (PDF)",
        "Nigeria Customs Service",
        "https://cms.customs.gov.ng/wp-content/uploads/2026/07/TT-2026-CIRCULAR-NO-10-APPROVAL-FOR-THE-IMPLEMENT-OF-THE-2026-FISCAL-POLICY-MEASURES-AND-TARIFF-AMENDMENTS_0001-3-25.pdf",
        "document", "advanced", 140,
        "Read the 18 July 2026 implementation circular alongside the CET workbook; identify amendment scope and effective-date notes.",
        "official Nigerian customs fiscal-policy circular PDF", "nigeria",
        "Free direct NCS PDF listed at 15 MB on 18 July 2026. Check for later notices and do not infer a product rate without exact classification.",
        "NCS’s July 2026 directory lists the exact circular PDF and date; the large PDF was not parsed by the browser tool.",
        "https://cms.customs.gov.ng/wp-content/uploads/2026/07/",
    ),
    _resource(
        "d078-role-trade-icc-incoterms-introduction-2020",
        "ICC Incoterms 2020: Free Official Introduction (PDF)",
        "International Chamber of Commerce; hosted by ICC Switzerland",
        "https://www.icc-switzerland.ch/images/723e_inco2020_eng_intro.pdf",
        "document", "intermediate", 150,
        "Read the introduction on buyer/seller duties, delivery, risk, costs and incorporating a named Incoterms rule into a sale contract.",
        "official ICC free introductory document PDF", "global",
        "Free 18-page introductory PDF, confirmed on ICC’s official product page. It is not a substitute for the complete paid rulebook or legal advice.",
        "Direct 18-page PDF was opened; ICC product page confirms it is a free download and distinguishes the introduction from paid full rules.",
        "https://2go.iccwbo.org/explore-our-products/books/incoterms/incoterms-rules/incoterms-2020-introduction-free-document-pdf.html",
    ),
    _resource(
        "d078-role-trade-uncitral-commercial-contracts-guide",
        "UNCITRAL/HCCH/UNIDROIT Legal Guide to International Commercial Contracts (PDF)",
        "United Nations Commission on International Trade Law, HCCH and UNIDROIT",
        "https://uncitral.un.org/sites/default/files/media-documents/uncitral/en/20-04607_guide_commercial_contr_ebook.pdf",
        "document", "advanced", 160,
        "Use the sections on choice of law, sales, CISG and UPICC to compare instruments and recurrent cross-border contract issues.",
        "joint official international legal guide PDF", "global",
        "Free direct UN PDF, published 2020. It is an explanatory comparative guide, not exhaustive or Nigeria-specific legal advice.",
        "Official UNCITRAL search entry identifies the joint guide and its cross-border contract scope; text and download are public.",
        "https://uncitral.un.org/sites/default/files/media-documents/uncitral/en/20-04607_guide_commercial_contr_ebook.pdf",
    ),
    _resource(
        "d078-role-trade-viac-cisg-overview-video",
        "Vietnam International Arbitration Centre: CISG Overview (Video)",
        "Vietnam International Arbitration Centre",
        "https://www.youtube.com/watch?v=5jIse1-Ma50",
        "video", "advanced", 170,
        "Watch the arbitration-centre training overview of the CISG; compare it with UNCITRAL’s text and verify whether it applies to a contract.",
        "direct institutional training video", "global",
        "Free public YouTube training recording; examples and legal perspectives are comparative, not Nigerian advice; playback may vary.",
        "VIAC channel listing identifies a CISG overview training with a law-faculty trainer; playback was not independently verified.",
        "https://www.youtube.com/watch?v=5jIse1-Ma50",
    ),
    _resource(
        "d078-role-trade-saylor-advanced-business-course",
        "Saylor BUS613: Advanced International Business",
        "Saylor University",
        "https://learn.saylor.org/mod/page/view.php?id=58537",
        "course", "advanced", 180,
        "Use Units 1, 3, 5 and 6 for global business, trade, institutions, emerging markets and market-entry decisions.",
        "free self-paced university course syllabus", "global",
        "Free course materials, assessments and final exam; full enrolment requires a free account. Not graduate credit or a degree by itself.",
        "Saylor syllabus identifies graduate-level scope, units, outcomes, free materials and account requirements for full course assessment.",
        "https://learn.saylor.org/mod/page/view.php?id=58537",
        "mixed",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:146:international-business-essential": [
        ("d078-role-trade-saylor-international-business-book", "Start with cross-border business concepts, markets and exporting."),
        ("d078-role-trade-wto-introduction-course", "Learn the basic trade institutions and rules that shape firm decisions."),
        ("d078-role-trade-nepc-export-plan-template", "Draft a Nigerian exporter’s market, competitor, entry and logistics plan."),
        ("d078-role-trade-itc-export-marketing-course", "Practise export marketing choices through lectures and case exercises."),
        ("d078-role-trade-mit-international-trade-lecture", "Connect trade decisions to welfare and policy analysis."),
        ("d078-role-trade-saylor-trade-policy-book", "Extend into trade theory and policy; do not reuse its historical rates."),
        ("d078-role-trade-wto-stats-portal", "Compare Nigeria’s trade and service patterns with partners and sectors."),
        ("d078-role-trade-wto-stats-user-guide", "Learn indicator, reporter, partner, product and year selection."),
        ("d078-role-trade-fmiti-afcfta-2025-report", "Ground market-entry and trade-policy questions in Nigeria’s 2025 AfCFTA record."),
        ("d078-role-trade-saylor-advanced-business-course", "Advance to international market-entry strategy and global business risk."),
    ],
    "role-item:147:international-commercial-transactions-rules-optional": [
        ("d078-role-trade-wto-introduction-course", "Begin with international trade institutions, agreements and rule principles."),
        ("d078-role-trade-nepc-export-documents-guide", "Map Nigerian sale contracts to required commercial, finance and shipping papers."),
        ("d078-role-trade-ncs-valuation-guide-2026", "Distinguish contract transaction value from customs valuation and duty."),
        ("d078-role-trade-icc-incoterms-introduction-2020", "Study how delivery, costs and risk terms fit into a sale contract."),
        ("d078-role-trade-uncitral-commercial-contracts-guide", "Compare choice-of-law and uniform sales instruments at advanced level."),
        ("d078-role-trade-viac-cisg-overview-video", "Use the CISG overview as comparative training, not Nigerian legal advice."),
    ],
    "role-item:149:international-tariffs-optional": [
        ("d078-role-trade-wto-introduction-course", "Build the basic rules and institutional context for tariff policy."),
        ("d078-role-trade-wto-lets-talk-tariffs-video", "Watch a short conceptual explanation before analysing rates."),
        ("d078-role-trade-saylor-trade-policy-book", "Study tariff models, welfare effects and policy trade-offs."),
        ("d078-role-trade-wto-stats-portal", "Explore current cross-country market-access and tariff indicators."),
        ("d078-role-trade-wto-stats-user-guide", "Filter tariff indicators and inspect their coverage and metadata."),
        ("d078-role-trade-fmiti-afcfta-2025-report", "Review Nigeria’s 2025 tariff-concession and AfCFTA policy snapshot."),
        ("d078-role-trade-ncs-valuation-guide-2026", "Separate customs value from the rate applied to a classified product."),
        ("d078-role-trade-ncs-cet-tariff-workbook-2026", "Practise locating a Nigerian CET tariff line in the official workbook."),
        ("d078-role-trade-ncs-fiscal-policy-circular-2026", "Check the later 2026 fiscal-policy amendment against the base workbook."),
    ],
    "role-item:150:international-trade-optional": [
        ("d078-role-trade-saylor-international-business-book", "Begin with cross-border business, exporting and regional cooperation."),
        ("d078-role-trade-wto-introduction-course", "Learn the basic multilateral trading system and agreements."),
        ("d078-role-trade-nepc-export-plan-template", "Apply the concepts to a Nigerian export-market plan."),
        ("d078-role-trade-nepc-export-documents-guide", "Trace the Nigerian export process and document families."),
        ("d078-role-trade-itc-export-marketing-course", "Practise choosing an export marketing strategy through cases."),
        ("d078-role-trade-mit-international-trade-lecture", "Analyse the welfare and policy effects of trade."),
        ("d078-role-trade-saylor-trade-policy-book", "Advance to trade theory, tariff tools and political economy."),
        ("d078-role-trade-wto-stats-portal", "Compare goods and service trade flows across economies and years."),
        ("d078-role-trade-wto-stats-user-guide", "Build reproducible trade-data queries and export the results."),
        ("d078-role-trade-fmiti-afcfta-2025-report", "Use the Nigerian AfCFTA implementation snapshot for a local case."),
        ("d078-role-trade-saylor-advanced-business-course", "Extend to emerging markets, institutions and entry strategy."),
    ],
    "role-item:27:international-business-optional": [
        ("d078-role-trade-saylor-international-business-book", "Start with cross-border business, institutions and market decisions."),
        ("d078-role-trade-wto-introduction-course", "Understand how international trade rules shape economic choices."),
        ("d078-role-trade-wto-lets-talk-tariffs-video", "Review tariff mechanics before examining fiscal-policy effects."),
        ("d078-role-trade-nepc-export-plan-template", "Practise linking target markets, costs, logistics and business actions."),
        ("d078-role-trade-nepc-export-documents-guide", "Connect export transactions to Nigerian operational documentation."),
        ("d078-role-trade-itc-export-marketing-course", "Build applied export-market and marketing decision skills."),
        ("d078-role-trade-mit-international-trade-lecture", "Compare welfare effects relevant to trade and economic policy."),
        ("d078-role-trade-saylor-trade-policy-book", "Study policy mechanisms; avoid relying on its historic rate examples."),
        ("d078-role-trade-wto-stats-portal", "Analyse Nigeria’s trade patterns and compare partner markets."),
        ("d078-role-trade-wto-stats-user-guide", "Document data filters and indicator limits for a reproducible analysis."),
        ("d078-role-trade-fmiti-afcfta-2025-report", "Anchor the analysis in Nigeria’s recent AfCFTA implementation record."),
        ("d078-role-trade-ncs-valuation-guide-2026", "Separate import valuation rules from tax rates and policy instruments."),
        ("d078-role-trade-ncs-cet-tariff-workbook-2026", "Practise checking the Nigerian tariff-line data behind policy questions."),
        ("d078-role-trade-ncs-fiscal-policy-circular-2026", "Review 2026 implementation measures and verify later official updates."),
        ("d078-role-trade-saylor-advanced-business-course", "Extend to global market-entry, institutions and business risk."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("International-trade resources require the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("International-trade resources require domain and area link closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("International-trade batch contains an unknown role target")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("International-trade batch can close role-item candidates only")

    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_13_INTERNATIONAL_TRADE"
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("International-trade batch contains a target not open in current role coverage")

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
        raise ValueError("International-trade batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("International-trade batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"International-trade batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"International-trade target has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"International-trade target has fewer than two learning levels: {target_id}")
        if not any(resource["region"] in {"nigeria", "africa"} for resource in linked_resources):
            raise ValueError(f"International-trade target has no Nigerian or African source: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"International-trade target has an empty or overlength locator: {target_id}")
        orders = [resource["sequenceOrder"] for resource in linked_resources]
        if orders != sorted(orders):
            raise ValueError(f"International-trade resources are not sequenced foundations to advanced study: {target_id}")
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

    used_new_ids = {
        resource_id
        for links in TARGET_LINKS.values()
        for resource_id, _ in links
        if resource_id in set(resource_ids)
    }
    if used_new_ids != set(resource_ids):
        raise ValueError(f"International-trade batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

    return {
        "schema_version": 1,
        "batch_id": batch_id,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "target_count": len(ledger_targets),
        "target_count_by_source_node_kind": {"role_item_candidate": len(ledger_targets)},
        "resource_standard": {
            "minimum_links_per_target": 5,
            "minimum_distinct_media_types": 3,
            "minimum_distinct_learning_levels": 2,
            "nigeria_context_required": True,
            "all_targets_have_source_locator": True,
            "sequence_order_checked": True,
        },
        "sources_reused_from": [
            "Saylor open business and trade-policy textbooks with 2012 age caveats",
            "Free WTO and ITC self-study courses with eligibility and enrolment conditions recorded",
            "Direct MIT OpenCourseWare and WTO YouTube lessons",
            "Nigerian NEPC export planning and documentation resources",
            "FMITI 2025 AfCFTA implementation snapshot",
            "Nigeria Customs 2026 valuation guide, CET workbook and fiscal-policy circular",
            "Free ICC Incoterms introduction and joint UNCITRAL/HCCH/UNIDROIT legal guide",
            "WTO trade-statistics portal and official user guide",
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
        "output": str(OUTPUT_PATH.relative_to(AUDIT_DIR.parent.parent.parent)),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
