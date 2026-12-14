from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z7_public_finance_accounting.json"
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
    access_type: str = "free",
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
        "accessType": access_type,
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
        "d078-role-pf-noun-pad407-public-finance",
        "NOUN PAD 407: Public Financial Management courseware",
        "National Open University of Nigeria",
        "https://fms.nou.edu.ng/coursewarecontent/PAD%20407.pdf?_t=1732864587#page=7",
        "document", "beginner", 890,
        "Course modules on public finance, fiscal policy, public revenue, taxation, Nigerian fiscal federalism, resource allocation and budgets.",
        "official Nigerian university public-finance courseware", "nigeria",
        "Public PDF for educational use; NOUN e-courseware prohibits commercial or other financial use. Use as course material, not legal advice.",
        "Official NOUN-hosted PDF opened; course title, modules and learning outline checked.",
    ),
    _resource(
        "d078-role-pf-noun-eco440-tax-fiscal-policy",
        "NOUN ECO 440: Taxation and Fiscal Policy courseware",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/ECO%20440%20Taxation%20and%20Fiscal%20Policy-CORRECTED.pdf#page=3",
        "document", "intermediate", 891,
        "Course guide and contents on taxation, public expenditure, fiscal policy and Nigerian fiscal institutions.",
        "official Nigerian university taxation and fiscal-policy courseware", "nigeria",
        "Public NOUN PDF for educational use; older courseware is conceptual support only, not current tax-law guidance or tax advice.",
        "Official NOUN courseware opened; course title and tax/fiscal-policy scope checked; publication vintage is older.",
    ),
    _resource(
        "d078-role-pf-noun-bfn411-video-course",
        "NOUN BFN 411: Public Financial Management lesson videos",
        "National Open University of Nigeria",
        "https://videos.nou.edu.ng/product/3",
        "video", "intermediate", 892,
        "Lessons include public financial management, fiscal policy, taxation, government accounting and revenue, budgeting and budgetary control.",
        "official Nigerian university video-course page", "nigeria",
        "Course and lesson list are public; NOUN lesson pages require login to view, so actual video access may require an account.",
        "Official NOUN video-course page opened; lesson titles and durations checked; an individual lesson page showed a login gate.",
        access_type="mixed",
    ),
    _resource(
        "d078-role-pf-noun-acc101-bookkeeping-courseware",
        "NOUN ACC 101: Book-keeping I courseware",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/ACC101%20.pdf#page=6",
        "document", "beginner", 893,
        "Modules cover source documents, books of prime entry, cash books, double entry, trial balance and bank reconciliation.",
        "official Nigerian university bookkeeping courseware", "nigeria",
        "Public NOUN PDF for educational use; use its foundational bookkeeping concepts alongside current Nigerian accounting and tax requirements.",
        "Official NOUN PDF opened; course title, module list and applied bookkeeping topics checked.",
    ),
    _resource(
        "d078-role-pf-noun-acc101-video-course",
        "NOUN ACC 101: Elements of Book-keeping I lesson videos",
        "National Open University of Nigeria",
        "https://videos.nou.edu.ng/product/43",
        "video", "beginner", 894,
        "Lessons cover bookkeeping, accounting equation, source documents, books of prime entry, cash and petty-cash books, trial balance and reconciliation.",
        "official Nigerian university video-course page", "nigeria",
        "Course and lesson list are public; individual lesson pages may require NOUN login to view.",
        "Official NOUN video-course page opened; lesson titles and durations checked; individual lesson playback was not independently verified.",
        access_type="mixed",
    ),
    _resource(
        "d078-role-pf-noun-acc210-auditing-video-course",
        "NOUN ACC 210: Auditing I lesson videos",
        "National Open University of Nigeria",
        "https://videos.nou.edu.ng/product/374",
        "video", "intermediate", 895,
        "Lessons include audit planning and strategy, professional ethics, corporate governance, reporting and audit programmes.",
        "official Nigerian university audit video-course page", "nigeria",
        "Course and lesson list are public; individual lesson pages may require NOUN login to view.",
        "Official NOUN video-course page opened; audit lesson titles and durations checked; individual lesson playback was not independently verified.",
        access_type="mixed",
    ),
    _resource(
        "d078-role-pf-nrs-tax-administration-act-2025",
        "Nigeria Tax Administration Act, 2025: official NRS text",
        "Nigeria Revenue Service",
        "https://www.nrs.gov.ng/uploads/NIGERIA_TAX_ADMINISTRATION_ACT_2025_8c945071a7.pdf#page=7",
        "document", "advanced", 896,
        "Official Act covering tax-authority jurisdiction, taxpayer registration, returns, books of account, assessment, compliance and enforcement; commenced 1 January 2026.",
        "official Nigerian tax-administration statute", "nigeria",
        "Public official NRS-hosted Act. Tax statutes and subsidiary regulations can change; verify current text and seek qualified advice for decisions.",
        "Official NRS PDF opened; title, commencement date and relevant provisions checked.",
        source_url="https://www.nrs.gov.ng/tax-laws/page",
    ),
    _resource(
        "d078-role-pf-nigeria-tax-act-2025-gazette",
        "Nigeria Tax Act, 2025: Federal Republic of Nigeria Official Gazette",
        "Taraba State Internal Revenue Service, hosting the Federal Republic of Nigeria Official Gazette",
        "https://irs.tr.gov.ng/wp-content/uploads/2026/09/Gazette-NIGERIA-TAX-ACT-2025_compressed.pdf",
        "document", "advanced", 897,
        "Official Gazette No. 117, 26 June 2025, Act No. 7, Nigeria Tax Act, 2025; inspect the relevant chapter and section for the tax topic being studied.",
        "official Federal Republic of Nigeria Gazette mirrored by a state revenue service", "nigeria",
        "Public Gazette PDF hosted by Taraba State IRS. Verify later amendments, regulations and commencement guidance before applying a provision.",
        "Gazette PDF opened; official-gazette cover, Act number, publication date and contents checked.",
    ),
    _resource(
        "d078-role-pf-nrs-tax-laws-index",
        "Nigeria Revenue Service tax laws and compliance resource index",
        "Nigeria Revenue Service",
        "https://www.nrs.gov.ng/tax-laws/page",
        "webpage", "beginner", 898,
        "NRS index links the Nigeria Tax Act, 2025, Nigeria Tax Administration Act, 2025, and related tax statutes and compliance resources.",
        "official Nigerian tax authority resource index", "nigeria",
        "Public official webpage; use the linked primary law and current NRS notices rather than relying on summaries alone.",
        "Official NRS tax-law index opened; listed 2025 tax statutes and compliance links checked.",
    ),
    _resource(
        "d078-role-pf-achievers-tax-reform-lecture-2026",
        "Nigerian Tax Acts and Fiscal Reform: Achievers University public lecture",
        "Achievers University, Owo",
        "https://www.youtube.com/watch?v=t0Dd_9Qeamc",
        "video", "intermediate", 899,
        "Public lecture dated 1 June 2026 on the 2025 Nigerian Tax Acts, fiscal reform, governance, public trust and sustainable development.",
        "Nigerian university public-lecture video", "nigeria",
        "Public YouTube link. Use as an academic discussion alongside the gazetted Acts; it is not legal advice and playback was not independently verified.",
        "University-channel listing and lecture metadata checked; playback was not independently verified.",
    ),
    _resource(
        "d078-role-pf-frc-audit-regulations-2020",
        "Nigeria Financial Reporting Council Audit Regulations, 2020",
        "Financial Reporting Council of Nigeria",
        "https://frcnigeria.gov.ng/wp-content/uploads/2024/12/FIN.-REPORTING-COUNCIL-OF-NIG-3.pdf#page=5",
        "document", "advanced", 900,
        "Official Gazette: regulations on audit execution, standards, auditor responsibilities, planning, reporting, document retention and quality assurance.",
        "official Nigerian audit regulations in the Federal Republic of Nigeria Gazette", "nigeria",
        "Public official Gazette. Verify current amendments, FRC notices and applicable professional standards before relying on a regulatory provision.",
        "FRC-hosted Gazette PDF opened; regulation contents and audit-execution provisions checked.",
        source_url="https://frcnigeria.gov.ng/publications/",
    ),
    _resource(
        "d078-role-pf-frc-publications-audit-guidance",
        "Financial Reporting Council of Nigeria publications and audit guidance",
        "Financial Reporting Council of Nigeria",
        "https://frcnigeria.gov.ng/publications/",
        "webpage", "intermediate", 901,
        "Publication index includes Audit Regulations, internal-control assurance guidance, registration guidance and current reporting notices.",
        "official Nigerian financial-reporting and audit-regulator publication index", "nigeria",
        "Public official index; linked instruments have their own dates, scope and status, which should be checked individually.",
        "Official FRC publications page opened; Audit Regulations and internal-control assurance guidance links checked.",
    ),
    _resource(
        "d078-role-pf-frc-internal-control-assurance-guidance",
        "FRC Nigeria guidance on assurance engagements over internal financial controls",
        "Financial Reporting Council of Nigeria",
        "https://frcnigeria.gov.ng/wp-content/uploads/2025/05/FRC-GUIDANCE-ASSURANCE-ENGAGEMENT-ON-ICFR.pdf",
        "document", "advanced", 902,
        "FRC guidance PDF on assurance engagements reporting on internal control over financial reporting; use with current Nigerian regulations and standards.",
        "official Nigerian audit and assurance guidance", "nigeria",
        "Public FRC-hosted guidance PDF. It supplements rather than replaces statutory requirements, current standards or engagement-specific professional judgment.",
        "Official FRC guidance PDF opened; title, publication source and internal-control assurance scope checked.",
    ),
    _resource(
        "d078-role-pf-iaasb-current-standards-index",
        "IAASB current auditing, assurance and quality-management standards index",
        "International Auditing and Assurance Standards Board",
        "https://www.iaasb.org/standards-pronouncements",
        "webpage", "advanced", 903,
        "Official index lists the current 2026 Handbook and current final standards; follow the edition and effective date relevant to an audit engagement.",
        "official international audit-standard publisher index", "global",
        "Index is public; access and reuse terms for individual handbook publications may differ. Nigerian applicability is determined by local adoption and regulation.",
        "Official IAASB standards page opened; 2026 Handbook and current-standard status checked.",
        access_type="mixed",
    ),
    _resource(
        "d078-role-pf-openstax-financial-accounting",
        "OpenStax Principles of Accounting: financial-accounting chapters and exercises",
        "OpenStax, Rice University",
        "https://openstax.org/books/principles-financial-accounting/pages/3-6-prepare-a-trial-balance",
        "book", "beginner", 904,
        "Free text and worked examples on transaction recording, journals, ledgers, the accounting cycle and trial balance; see the chapter index for related exercises.",
        "open financial-accounting textbook", "global",
        "Free online text under CC BY-NC-SA 4.0; non-commercial sharing requires attribution and the same license. US-specific standards examples are not Nigerian accounting requirements.",
        "Official OpenStax page and chapter index opened; trial-balance content and book license checked.",
    ),
    _resource(
        "d078-role-pf-budget-office-expenditure-economics",
        "Budget Office of the Federation: expenditure economics and budget-cycle functions",
        "Budget Office of the Federation, Federal Republic of Nigeria",
        "https://budgetoffice.gov.ng/index.php/about/departments/expenditure-economics",
        "webpage", "intermediate", 905,
        "Official department description covers call circulars, recurrent and capital budget preparation, expenditure requests, fund releases, progress reports and annual expenditure reporting.",
        "official Nigerian budget-institution functions page", "nigeria",
        "Public official webpage. It describes the department's functions; check the current budget-year circulars and laws for operational rules.",
        "Budget Office page opened; listed budget-preparation, release, monitoring and reporting functions checked.",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:39:public-finance-essential": [
        ("d078-role-pf-noun-pad407-public-finance", "PAD 407 modules on public finance, public revenue, taxation and Nigerian budgeting."),
        ("d078-role-pf-noun-bfn411-video-course", "Video lessons: fiscal policy, taxation, government revenue and public-sector budgeting; login may be required."),
        ("d078-area-econ-imf-gfsm-manual", "Government Finance Statistics Manual chapters on public revenue, expense and fiscal analysis."),
        ("d078-area-econ-imf-fiscal-video", "IMF introductory video on the purpose and use of Government Finance Statistics."),
        ("d078-area-econ-cbn-statistics", "CBN indicator portal, including Nigerian public-finance and macroeconomic series."),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "Budget FAQ on revenue, spending, preparation and citizen monitoring; verify current legal details."),
        ("d078-role-pf-budget-office-expenditure-economics", "Budget Office functions: prepare, release, monitor and report Federal expenditure."),
    ],
    "role-item:48:tax-legislation-essential": [
        ("d078-role-pf-nigeria-tax-act-2025-gazette", "Official Gazette, Act No. 7: locate the specific tax chapter and section."),
        ("d078-role-pf-nrs-tax-administration-act-2025", "Official NRS text: jurisdiction, returns, books of account and enforcement provisions."),
        ("d078-role-pf-nrs-tax-laws-index", "NRS primary-law index for the 2025 tax Acts and compliance references."),
        ("d078-role-pf-achievers-tax-reform-lecture-2026", "University public lecture on the 2025 Nigerian Tax Acts and fiscal reform."),
        ("d078-role-pf-noun-bfn411-video-course", "NOUN lesson on taxation and Nigerian fiscal policy; login may be required."),
        ("d078-role-pf-noun-eco440-tax-fiscal-policy", "NOUN courseware for taxation and fiscal-policy concepts; not current-law guidance."),
    ],
    "role-item:53:accounting-techniques-optional": [
        ("d078-role-pf-noun-acc101-bookkeeping-courseware", "NOUN study units on source documents, journal entries, ledgers and trial balances."),
        ("d078-role-pf-openstax-financial-accounting", "OpenStax worked examples on transaction recording and trial-balance preparation."),
        ("d078-role-pf-noun-acc101-video-course", "NOUN videos on bookkeeping, source records, double entry and reconciliation; login may be required."),
        ("d078-role-pf-nrs-tax-administration-act-2025", "Act provisions on books of account and tax records; check current NRS regulations."),
        ("d078-role-pf-frc-publications-audit-guidance", "FRC publication index for Nigerian reporting and assurance requirements."),
    ],
    "role-item:69:audit-techniques-optional": [
        ("d078-role-pf-noun-acc210-auditing-video-course", "NOUN lessons on audit planning, ethics, reporting and audit programmes; login may be required."),
        ("d078-role-pf-frc-audit-regulations-2020", "Official Gazette regulations on audit execution, responsibilities, planning, reporting and quality assurance."),
        ("d078-role-pf-frc-internal-control-assurance-guidance", "FRC guidance on assurance engagements over internal controls in financial reporting."),
        ("d078-role-pf-frc-publications-audit-guidance", "FRC index of Nigerian audit regulations, assurance guidance and registration material."),
        ("d078-role-pf-iaasb-current-standards-index", "IAASB index of current international audit and quality-management standards; confirm Nigerian adoption."),
    ],
    "role-item:73:bookkeeping-regulations-optional": [
        ("d078-role-pf-noun-acc101-bookkeeping-courseware", "NOUN foundational treatment of source records, accounting books and transaction entries."),
        ("d078-role-pf-openstax-financial-accounting", "OpenStax accounting-cycle text and worked trial-balance example; standards are US-oriented."),
        ("d078-role-pf-noun-acc101-video-course", "NOUN video lessons on source documents, books of entry and bank reconciliation; login may be required."),
        ("d078-role-pf-nrs-tax-administration-act-2025", "Act sections on books of account, records and tax-administration obligations."),
        ("d078-role-pf-nrs-tax-laws-index", "Current NRS index for primary tax laws and compliance resources."),
        ("d078-role-pf-frc-publications-audit-guidance", "FRC publication index for financial-reporting and assurance instruments."),
    ],
    "role-item:74:budgetary-principles-optional": [
        ("d078-role-pf-noun-pad407-public-finance", "PAD 407 units on budget meaning, public revenue and public financial management."),
        ("d078-role-pf-noun-bfn411-video-course", "Video lessons on public-sector budgeting and budgetary control; login may be required."),
        ("d078-area-pol-budget-office-faq-budget-monitoring", "Budget FAQ on preparation, revenues, spending and monitoring; verify current legal thresholds."),
        ("d078-role-pf-budget-office-expenditure-economics", "Budget Office explanation of call circulars, allocations, releases and expenditure reports."),
        ("d078-area-econ-cbn-statistics", "CBN data portal for Nigerian economic and public-finance series used in fiscal analysis."),
        ("d078-area-econ-imf-gfsm-manual", "GFSM chapters on fiscal statistics, expenditure classification and fiscal analysis."),
        ("d078-area-econ-imf-fiscal-video", "IMF video introducing government-finance statistics and fiscal data."),
    ],
    "role-item:97:public-finance-optional": [
        ("d078-role-pf-noun-eco440-tax-fiscal-policy", "NOUN courseware on taxation and fiscal policy; use as an older conceptual foundation."),
        ("d078-role-pf-noun-pad407-public-finance", "PAD 407 on public finance, public revenue, fiscal federalism and budgets."),
        ("d078-role-pf-noun-bfn411-video-course", "Video lessons on fiscal policy, taxation, revenue and public financial management; login may be required."),
        ("d078-area-econ-cbn-statistics", "CBN indicator portal for Nigerian macroeconomic and public-finance series."),
        ("d078-area-econ-imf-gfsm-manual", "GFSM manual for government-finance concepts, classification and analysis."),
        ("d078-area-econ-imf-fiscal-video", "IMF introductory video on government-finance statistics."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Public-finance batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Public-finance batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Public-finance batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Public-finance batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_PUBLIC_FINANCE_ACCOUNTING"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Public-finance batch includes a target that is not open in current role coverage")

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
        raise ValueError("Public-finance batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Public-finance batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Public-finance batch references unknown resources: {missing}")

    resources_by_id = {resource_id: resource for resource_id, resource in catalog.items()}
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Public-finance bundle has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Public-finance bundle has fewer than two learning levels: {target_id}")
        if not any(resource["region"] == "nigeria" for resource in linked_resources):
            raise ValueError(f"Public-finance bundle has no Nigerian source: {target_id}")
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
        raise ValueError(f"Public-finance batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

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
            "closed D078 economics and politics/governance area resource inventories",
            "official Nigerian revenue, university, budget and financial-reporting sources",
            "OpenStax and IAASB learning and standards references",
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
