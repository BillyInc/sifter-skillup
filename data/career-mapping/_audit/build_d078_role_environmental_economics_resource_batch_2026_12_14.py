from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_14_environmental_economics.json"
ACCESS_DATE = "2026-12-14"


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
        "d078-role-env-econ-openstax-pollution-chapter",
        "OpenStax Principles of Microeconomics 3e: The Economics of Pollution",
        "OpenStax",
        "https://openstax.org/books/principles-microeconomics-3e/pages/12-1-the-economics-of-pollution",
        "book", "beginner", 10,
        "Read Section 12.1 and complete its worked externality exercise; translate the framework using Nigerian evidence rather than its U.S. statistics.",
        "open textbook chapter", "global",
        "Free web chapter and textbook PDF under CC BY-NC-SA. Published 2022; U.S. policy and emissions examples are not Nigerian estimates.",
        "OpenStax page confirms section learning objectives, worked exercises, publication date and reuse license.",
        "https://openstax.org/books/principles-microeconomics-3e/pages/12-1-the-economics-of-pollution",
    ),
    _resource(
        "d078-role-env-econ-alison-introduction-course",
        "Alison: Introduction to Environmental Economics and Policy",
        "Alison",
        "https://alison.com/course/introduction-to-environmental-economics-and-policy",
        "course", "beginner", 20,
        "Complete the 1.5–3-hour video course and review externalities, discounting, cost-benefit analysis and policy instruments.",
        "free online course with video", "global",
        "Course study is free and includes video; Alison lists an optional paid certificate. Account or enrolment requirements may change.",
        "Alison course page identifies beginner level, free access, 1.5–3-hour duration, video content and listed learning outcomes.",
        "https://alison.com/course/introduction-to-environmental-economics-and-policy",
        "mixed",
    ),
    _resource(
        "d078-role-env-econ-csf-cost-benefit-video",
        "Conservation Strategy Fund: Introduction to Cost-Benefit Analysis (Video)",
        "Conservation Strategy Fund",
        "https://www.youtube.com/watch?v=7tdKkeNClPE",
        "video", "beginner", 30,
        "Watch the conservation-policy example distinguishing private and social costs and benefits before attempting a local appraisal.",
        "direct educational YouTube video", "global",
        "Free public YouTube video. Published 2014; use for core reasoning, not current environmental rules, prices or Nigerian data.",
        "The official CSF video listing describes its introductory cost-benefit lesson and conservation-economics learning series.",
        "https://www.youtube.com/watch?v=7tdKkeNClPE",
    ),
    _resource(
        "d078-role-env-econ-mit-externalities-video",
        "MIT OpenCourseWare: Externalities (Video Lecture)",
        "MIT OpenCourseWare, 14.01 Principles of Microeconomics",
        "https://www.youtube.com/watch?v=EDGRxqnILUM",
        "video", "intermediate", 40,
        "Work through the MIT lecture on spillovers and policy responses; compare the example with a Nigerian environmental case.",
        "official MIT OpenCourseWare YouTube lecture", "global",
        "Free public YouTube lecture under CC BY-NC-SA. The Fall 2023 course example teaches theory and is not Nigeria-specific advice.",
        "MIT OpenCourseWare channel listing identifies the lecture, Fall 2023 course, instructor and Creative Commons license.",
        "https://www.youtube.com/watch?v=EDGRxqnILUM",
    ),
    _resource(
        "d078-role-env-econ-mit-policy-course",
        "MIT OpenCourseWare 14.42: Environmental Policy and Economics",
        "Massachusetts Institute of Technology OpenCourseWare",
        "https://ocw.mit.edu/courses/14-42-environmental-policy-and-economics-spring-2011/",
        "course", "advanced", 50,
        "Use the lecture notes and problem sets on externalities, benefit-cost analysis, valuation and regulation; select free materials and exercises.",
        "open university course materials", "global",
        "Course page, lecture notes and problem sets are free. As taught in 2011; some assigned readings are copyrighted or may require payment.",
        "MIT course page confirms undergraduate level, Spring 2011 date, cost-benefit learning objectives, notes and problem sets.",
        "https://ocw.mit.edu/courses/14-42-environmental-policy-and-economics-spring-2011/",
        "mixed",
    ),
    _resource(
        "d078-role-env-econ-nigeria-environment-policy-2016",
        "Nigeria National Policy on the Environment (Revised 2016 PDF)",
        "National Environmental Standards and Regulations Enforcement Agency, Nigeria",
        "https://nesrea.gov.ng/wp-content/uploads/2025/05/nig176320.pdf",
        "document", "intermediate", 60,
        "Read the economic principles and policy sections on polluter-pays, user-pays, environmental valuation and integrating costs into decisions.",
        "official Nigerian environmental policy PDF", "nigeria",
        "Free direct 58-page NESREA-hosted PDF, revised 2016. Treat as a policy framework, not a current substitute for laws or later regulations.",
        "Direct NESREA PDF was opened; title, revision date, economic instruments and polluter/user-pays sections were checked.",
        "https://nesrea.gov.ng/policies-guidelines/",
    ),
    _resource(
        "d078-role-env-econ-world-bank-nigeria-climate-portal",
        "World Bank Climate Change Knowledge Portal: Nigeria",
        "World Bank Group",
        "https://climateknowledgeportal.worldbank.org/country/nigeria",
        "software", "advanced", 70,
        "Inspect Nigeria climate history, projections and exposure layers; record dataset, period, scenario and limits before economic valuation.",
        "interactive country climate-data tool", "nigeria",
        "Free interactive portal. Climate observations and model projections are not monetary damages or causal economic estimates; cite each dataset and scenario.",
        "World Bank portal description identifies Nigeria-specific historical climate data, CMIP6 projections and exposure/vulnerability layers.",
        "https://climateknowledgeportal.worldbank.org/country/nigeria",
    ),
    _resource(
        "d078-role-env-econ-nigeria-ccdr-2026",
        "World Bank Nigeria Country Climate and Development Report (2026 PDF)",
        "World Bank Group",
        "https://openknowledge.worldbank.org/server/api/core/bitstreams/0a281033-2819-43ff-9444-7e07b8a42594/content",
        "document", "advanced", 80,
        "Study Chapters 3–5 for sector policy and investment, long-run economic and poverty effects, and financing options; distinguish scenarios from observed outcomes.",
        "Nigeria country climate-development report PDF", "nigeria",
        "Free direct 3.2 MB World Bank PDF, published 2026, CC BY-NC-ND 3.0 IGO. Modeled scenarios are not deterministic forecasts or causal estimates.",
        "Official World Bank record confirms the 2026 report and scope; its ORIGINAL PDF bitstream metadata and direct endpoint were verified, including HTTP 200.",
        "https://documents.worldbank.org/en/publication/documents-reports/documentdetail/099060526102562549",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:24:environmental-economics-optional": [
        ("d078-role-env-econ-openstax-pollution-chapter", "Build externality and social-cost foundations with worked problems."),
        ("d078-role-env-econ-alison-introduction-course", "Study the short course on valuation, discounting and policy instruments."),
        ("d078-role-env-econ-csf-cost-benefit-video", "Watch an introductory conservation cost-benefit example."),
        ("d078-role-env-econ-mit-externalities-video", "Deepen externality analysis with a university lecture."),
        ("d078-role-env-econ-mit-policy-course", "Practise environmental-policy analysis with notes and problem sets."),
        ("d078-role-env-econ-nigeria-environment-policy-2016", "Apply the principles to Nigeria’s environmental policy framework."),
        ("d078-role-env-econ-world-bank-nigeria-climate-portal", "Inspect Nigeria-specific climate evidence and model scenarios."),
        ("d078-role-env-econ-nigeria-ccdr-2026", "Analyse current Nigeria climate-development trade-offs and financing."),
    ],
    "role-item:95:environmental-economics-optional": [
        ("d078-role-env-econ-openstax-pollution-chapter", "Start with private versus social costs and pollution externalities."),
        ("d078-role-env-econ-alison-introduction-course", "Practise cost-benefit analysis, discounting and market-failure concepts."),
        ("d078-role-env-econ-csf-cost-benefit-video", "Use the short video to see a conservation appraisal example."),
        ("d078-role-env-econ-mit-externalities-video", "Review university-level externality analysis and response options."),
        ("d078-role-env-econ-mit-policy-course", "Extend to environmental valuation, regulation and policy problem sets."),
        ("d078-role-env-econ-nigeria-environment-policy-2016", "Ground instruments and valuation in Nigeria’s published policy framework."),
        ("d078-role-env-econ-world-bank-nigeria-climate-portal", "Explore Nigeria climate data while documenting scenarios and limits."),
        ("d078-role-env-econ-nigeria-ccdr-2026", "Study Nigeria’s 2026 sector pathways, economic effects and financing analysis."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Environmental-economics resources require the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Environmental-economics resources require domain and area link closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Environmental-economics batch contains an unknown role target")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Environmental-economics batch can close role-item candidates only")

    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_14_ENVIRONMENTAL_ECONOMICS"
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Environmental-economics batch contains a target not open in current role coverage")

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
        raise ValueError("Environmental-economics batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Environmental-economics batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Environmental-economics batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len(links) < 5:
            raise ValueError(f"Environmental-economics target has fewer than five resources: {target_id}")
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Environmental-economics target has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Environmental-economics target has fewer than two learning levels: {target_id}")
        if not any(resource["region"] == "nigeria" for resource in linked_resources):
            raise ValueError(f"Environmental-economics target has no Nigeria-specific resource: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"Environmental-economics target has an empty or overlength locator: {target_id}")
        orders = [resource["sequenceOrder"] for resource in linked_resources]
        if orders != sorted(orders):
            raise ValueError(f"Environmental-economics resources are not sequenced foundations to advanced study: {target_id}")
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
        raise ValueError(f"Environmental-economics batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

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
            "OpenStax open microeconomics textbook chapter with its U.S.-example scope recorded",
            "Free introductory Alison course and public CSF/MIT teaching videos with access and age caveats",
            "MIT OpenCourseWare environmental economics notes and problem sets with external-reading limits recorded",
            "NESREA direct Nigerian environment-policy PDF, World Bank Nigeria climate portal and 2026 country report",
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
