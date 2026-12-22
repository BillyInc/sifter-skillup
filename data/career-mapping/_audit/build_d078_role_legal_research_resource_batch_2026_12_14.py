from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_14_legal_research.json"
ACCESS_DATE = "2026-12-14"
CRIMINOLOGIST_TARGET_ID = "role-item:155:legal-research-optional"
SOCIOLOGIST_TARGET_ID = "role-item:156:legal-studies-optional"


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
    access_type: str,
    access_terms: str,
    verification: str,
    source_url: str,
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
        "d078-role-sociolegal-noun-jil111-video",
        "JIL111 Legal Methods I: Introductory Lesson Videos",
        "National Open University of Nigeria",
        "https://videos.nou.edu.ng/product/27",
        "video", "beginner", 10,
        "Use the lessons on law and society, justice, freedom, the state and legal categories as introductory framing.",
        "official Nigerian university instructional-video catalogue", "nigeria", "mixed",
        "The NOUN page lists six 100-level lessons and displays Login/Register; video playback was not verified without an account. NOUN e-courseware is for educational use and should be linked out, not copied or hosted; confirm permission for commercial platform use.",
        "NOUN course page identifies JIL111 Legal Methods I, 100 Level, and six lesson titles; Login/Register controls are displayed.",
        "https://videos.nou.edu.ng/product/27",
    ),
    _resource(
        "d078-role-sociolegal-noun-law112-methods",
        "NOUN LAW 112 Legal Methods II: Courseware PDF",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/LAW%20112%20Legal%20Methods%20II.pdf",
        "document", "beginner", 20,
        "Read the units on legal sources, legal research, case citation and applying legal rules to social matters; use as methods foundations, not current-law authority.",
        "official Nigerian university courseware PDF", "nigeria", "mixed",
        "Free PDF; the courseware is dated 2006 and NOUN restricts commercial/financial use other than educational use. Link out only; check current statutes and cases against current authoritative sources.",
        "Opened official NOUN PDF (97 pages); its course guide identifies sources, research, case citation and law in social matters. Publication page states 2006.",
        "https://nou.edu.ng/ecourseware-faculty-of-law/",
    ),
    _resource(
        "d078-role-sociolegal-noun-jil447-methods",
        "JIL447 Legal Research Methodology and Project Writing I: Course Guide",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/JIL447.pdf",
        "document", "intermediate", 30,
        "Work through the course guide and units on inquiry into law, research types, research planning and research tools; adapt its legal-research framing to a sociology question.",
        "official Nigerian university course guide PDF", "nigeria", "mixed",
        "Free 2017 NOUN course guide PDF; educational-use restrictions apply. Link out only and do not treat the material as current legal advice.",
        "Opened official 67-page NOUN guide; it identifies legal research methods, sources, research design and project planning.",
        "https://nou.edu.ng/ecourseware-faculty-of-law/",
    ),
    _resource(
        "d078-role-sociolegal-noun-jil447-video",
        "JIL447 Legal Research Methodology: NOUN Instructional Videos",
        "National Open University of Nigeria",
        "https://videos.nou.edu.ng/product/450",
        "video", "intermediate", 40,
        "Follow the listed lessons on legal-research sources, methods, research types, topic choice and planning as a Nigeria-specific methods supplement.",
        "official Nigerian university instructional-video catalogue", "nigeria", "mixed",
        "The public course page lists lessons but displays Login/Register; playback was not verified without an account. NOUN e-courseware is for educational use; link out only and confirm permission for commercial platform use.",
        "NOUN course page identifies JIL447 and lists lessons with titles and durations; Login/Register controls are displayed.",
        "https://videos.nou.edu.ng/product/450",
    ),
    _resource(
        "d078-role-sociolegal-lab-workbook",
        "The Socio-Legal Lab: Experiential Workbook for Research on Law in Action",
        "Open Press Tilburg University",
        "https://assets.pubpub.org/ba2ew23b/71669367950197.pdf",
        "book", "intermediate", 50,
        "Use the research-process, interdisciplinarity, ethics, qualitative-methods and exercises sections to plan a bounded law-in-society project.",
        "peer-reviewed open-access socio-legal research workbook PDF", "global", "free",
        "Free PDF under CC BY-NC-ND 4.0; link to the source and do not redistribute or adapt the book. The workbook is introductory and method-focused, not Nigeria-specific legal authority.",
        "Tilburg University research record and Open Press page confirm the interactive 303-page workbook, research methods coverage, open-access PDF and CC BY-NC-ND 4.0 terms.",
        "https://openpress.tilburguniversity.edu/projects/the-socio-legal-lab",
    ),
    _resource(
        "d078-role-sociolegal-nigerialii-library",
        "NigeriaLII: Free Nigerian Judgments, Legislation and Legal Materials",
        "Nigeria Legal Information Institute / AfricanLII",
        "https://nigerialii.org/",
        "webpage", "intermediate", 60,
        "Search Nigerian legislation, judgments and gazettes for primary-source material; record the instrument, court, date and verification status for each source.",
        "free-access Nigerian legal information portal", "nigeria", "free",
        "NigeriaLII states that it provides free access to basic legal materials; its terms note OCR errors and that some documents may have unverified status. Check each document's provenance and currency; use official gazettes/current publishers when authoritative status matters.",
        "NigeriaLII search listing and terms identify free access to Nigerian law, case law, legislation and gazettes, with explicit OCR/verification caveats.",
        "https://nigerialii.org/terms-of-use/",
    ),
    _resource(
        "d078-role-sociolegal-nigeria-law-reporting",
        "Federal Ministry of Justice: Department of Law Reporting and Publications",
        "Federal Ministry of Justice, Nigeria",
        "https://justice.gov.ng/publications-of-the-department-of-law-reporting-and-publication/",
        "webpage", "advanced", 70,
        "Use the current department page to identify official Nigerian law-reporting publications; verify each linked report's access terms and publication date.",
        "official Nigerian justice-sector publication and law-reporting page", "nigeria", "mixed",
        "The information page is public; the Ministry states that publications are sold and some historical volumes require registration. This is a source-finding page, not a claim that all full texts are free.",
        "Federal Ministry page describes the Department of Law Reporting and Publications and All Nigeria Law Reports; the Ministry's 2026 publications page identifies current reporting material and sales/access caveats.",
        "https://justice.gov.ng/law-reporting/",
    ),
    _resource(
        "d078-role-sociolegal-legal-social-open-book",
        "Combining the Legal and the Social in Sociology of Law: Open-Access Book",
        "Oñati International Series in Law and Society / Hart Publishing",
        "https://library.oapen.org/bitstream/20.500.12657/61932/1/9781509959402.pdf",
        "book", "advanced", 80,
        "Read selected sections on socio-legal theory, methods and interdisciplinarity, legal culture, and applied sociology of law; compare examples with Nigerian institutions without importing their legal rules.",
        "open-access edited research book PDF", "global", "free",
        "Free 2023 PDF under CC BY-NC-ND 4.0; link out only and do not redistribute or adapt. The comparative cases are not Nigerian law.",
        "OAPEN/academic OER and publisher records identify the open-access 2023 book, its five subject sections and CC BY-NC-ND 4.0 terms.",
        "https://www.bloomsbury.com/us/combining-the-legal-and-the-social-in-sociology-of-law-9781509959389/",
    ),
    _resource(
        "d078-role-sociolegal-qmul-lecture",
        "Islands of Law, Seas of Humanity: Sociological Jurisprudence Lecture",
        "Queen Mary University of London / YouTube",
        "https://www.youtube.com/watch?v=B57ZKhXdTqk",
        "video", "advanced", 90,
        "Watch the lecture on global socio-legal perspectives and legal pluralism; use it for comparative theory, not Nigerian legal interpretation.",
        "university-hosted public socio-legal lecture video", "global", "free",
        "Public YouTube lecture linked from Queen Mary University of London's official event page; recorded in 2016, so treat it as theoretical framing rather than current legal guidance.",
        "Queen Mary identifies the video as its 2016 Cotterrell Lecture in Sociological Jurisprudence and describes its global socio-legal and legal-pluralism focus.",
        "https://www.qmul.ac.uk/law/events/cotterrell-lectures/2016-eve-darian-smith/index.html",
    ),
    _resource(
        "d078-role-sociolegal-oxford-lecture",
        "Racing Technology to the Bottom: Socio-Legal Research Lecture",
        "University of Oxford Centre for Socio-Legal Studies / YouTube",
        "https://www.youtube.com/watch?v=dd1w2za5yzo",
        "video", "expert", 100,
        "Study the 2026 lecture's qualitative interview-based case on technology, legal services and working conditions; use as an advanced research-design example, not Nigerian law.",
        "university-hosted public socio-legal annual lecture video", "global", "free",
        "Oxford identifies the recording as openly accessible on YouTube. The embedded player is cookie-gated on Oxford's page; direct YouTube access may still vary by ads, account prompts or region.",
        "Oxford Centre for Socio-Legal Studies confirms the 2026 public recording and its qualitative interview research on legal services in China.",
        "https://www.law.ox.ac.uk/content/news/recording-available-socio-legal-annual-lecture-2026",
    ),
]


CRIMINOLOGIST_LINKS = [
    ("d078-role-sociolegal-noun-jil111-video", "Start with basic law-and-society concepts and justice vocabulary."),
    ("d078-role-sociolegal-noun-law112-methods", "Learn foundational source-finding and case-citation methods; do not rely on its dated legal examples."),
    ("d078-role-sociolegal-noun-jil447-methods", "Plan a bounded research question and distinguish legal-source inquiry from empirical social research."),
    ("d078-role-sociolegal-noun-jil447-video", "Review the Nigerian course's short lessons on research types, sources and planning; account access may be required."),
    ("d078-role-sociolegal-lab-workbook", "Practise an interdisciplinary law-in-action research workflow and its ethics decisions."),
    ("d078-role-sociolegal-nigerialii-library", "Locate Nigerian statutes and judgments as evidence; record source dates and verification status."),
    ("d078-role-sociolegal-nigeria-law-reporting", "Identify the Nigerian official law-reporting channel and distinguish public catalog information from paid reports."),
    ("d078-role-sociolegal-legal-social-open-book", "Extend into advanced socio-legal theory, method and applied sociology of law."),
    ("d078-role-sociolegal-qmul-lecture", "Compare legal pluralism and global socio-legal framing against a Nigeria-specific research question."),
    ("d078-role-sociolegal-oxford-lecture", "Examine an advanced qualitative interview study of institutions, legal services and work."),
]

SOCIOLOGIST_LINKS = [
    ("d078-role-sociolegal-noun-jil111-video", "Build introductory concepts about law, justice, state and social order."),
    ("d078-role-sociolegal-noun-law112-methods", "Learn the structure of legal sources and case materials; verify current Nigerian law separately."),
    ("d078-role-sociolegal-noun-jil447-methods", "Use Nigerian legal-research planning to structure a sociology project on institutions or regulation."),
    ("d078-role-sociolegal-noun-jil447-video", "Review concise Nigerian lessons on research design, sources and project planning; account access may be required."),
    ("d078-role-sociolegal-lab-workbook", "Work through practical socio-legal research design, ethics, qualitative methods and communication."),
    ("d078-role-sociolegal-nigerialii-library", "Find Nigerian legal texts and decisions to pair with empirical evidence about law in society."),
    ("d078-role-sociolegal-nigeria-law-reporting", "Use the official reporting page to trace authoritative publication channels and access conditions."),
    ("d078-role-sociolegal-legal-social-open-book", "Study advanced frameworks and methods linking legal institutions to social life."),
    ("d078-role-sociolegal-qmul-lecture", "Explore expert comparative theory on legal pluralism and transnational social processes."),
    ("d078-role-sociolegal-oxford-lecture", "Analyse an advanced interview-based study of institutions, technology and legal-professional work."),
]


def _target(expected: dict[str, Any], target_id: str, links: list[tuple[str, str]]) -> dict[str, Any]:
    return {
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
    }


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Legal-study resources require the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Legal-study resources require domain and area link closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    target_ids = {CRIMINOLOGIST_TARGET_ID, SOCIOLOGIST_TARGET_ID}
    for target_id in target_ids:
        if target_id not in inventory_by_id or inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate":
            raise ValueError(f"Legal-study target is outside the frozen role-item inventory: {target_id}")

    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_14_LEGAL_RESEARCH"
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not target_ids.issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Legal-study batch targets are not open in current role coverage")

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

    resource_ids = [resource["id"] for resource in RESOURCES]
    resource_urls = [resource["url"] for resource in RESOURCES]
    existing_urls = {str(resource.get("url") or "") for resource in catalog.values()}
    if len(resource_ids) != len(set(resource_ids)) or set(resource_ids).intersection(catalog):
        raise ValueError("Legal-study batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Legal-study batch repeats an existing or duplicate source URL")

    resources_by_id = {**catalog, **{resource["id"]: resource for resource in RESOURCES}}
    targets = [
        _target(inventory_by_id[CRIMINOLOGIST_TARGET_ID], CRIMINOLOGIST_TARGET_ID, CRIMINOLOGIST_LINKS),
        _target(inventory_by_id[SOCIOLOGIST_TARGET_ID], SOCIOLOGIST_TARGET_ID, SOCIOLOGIST_LINKS),
    ]
    for target in targets:
        links = target["resource_links"]
        attached = [resources_by_id[link["resource_id"]] for link in links]
        if len(links) < 7 or len({resource["mediaType"] for resource in attached}) < 3:
            raise ValueError(f"Legal-study target lacks sufficient links or media diversity: {target['target_id']}")
        if len({resource["learningLevel"] for resource in attached}) < 3:
            raise ValueError(f"Legal-study target lacks a beginner-to-expert progression: {target['target_id']}")
        if not any(resource["region"] == "nigeria" for resource in attached):
            raise ValueError(f"Legal-study target lacks Nigerian learning resources: {target['target_id']}")
        orders = [resource["sequenceOrder"] for resource in attached]
        if orders != sorted(orders) or len(orders) != len(set(orders)):
            raise ValueError(f"Legal-study resources are not strictly sequenced: {target['target_id']}")
        if any(not link["locator"].strip() for link in links):
            raise ValueError(f"Legal-study target contains an empty source locator: {target['target_id']}")

    used_new = {
        link["resource_id"]
        for target in targets
        for link in target["resource_links"]
    }
    if not set(resource_ids).issubset(used_new):
        raise ValueError("Legal-study batch has unused or missing source records")

    return {
        "schema_version": 1,
        "batch_id": batch_id,
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "target_count": len(targets),
        "target_count_by_source_node_kind": {"role_item_candidate": len(targets)},
        "resource_standard": {
            "minimum_links_per_target": 7,
            "minimum_distinct_media_types": 3,
            "minimum_distinct_learning_levels": 3,
            "nigeria_context_required": True,
            "all_targets_have_source_locator": True,
            "sequence_order_checked": True,
        },
        "sources_reused_from": [
            "NOUN Legal Methods and Legal Research courseware and instructional videos",
            "NigeriaLII and Federal Ministry of Justice law-reporting information",
            "Open Press Tilburg socio-legal workbook and OAPEN open sociology-of-law book",
            "Oxford and Queen Mary university-hosted socio-legal lecture videos",
        ],
        "targets": targets,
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
