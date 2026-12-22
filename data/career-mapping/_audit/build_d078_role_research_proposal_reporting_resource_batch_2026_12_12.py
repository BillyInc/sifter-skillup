from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z10_research_proposal_reporting.json"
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
        "accessType": "free",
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
        "d078-role-research-noun-des311-methodology",
        "NOUN DES 311: Research Methodology (social-science course guide)",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/RESEARCH%20METHODOLOGY%20DES%20311.pdf#page=1",
        "document", "intermediate", 30,
        "Course guide modules on research designs, quantitative/qualitative/mixed methods, fieldwork, sampling, analysis, reporting, proposal writing and ethics; use pp. 89-126 for findings, reports and proposals.",
        "official Nigerian university courseware PDF", "nigeria",
        "Public NOUN courseware is free to read; link to the institution-hosted file. The URL does not itself grant redistribution rights.",
        "Official NOUN courseware PDF opened; course code, social-science scope, course objectives, report/proposal module and research-design contents checked.",
        "https://nou.edu.ng/coursewarecontent/RESEARCH%20METHODOLOGY%20DES%20311.pdf",
    ),
    _resource(
        "d078-role-research-ubc-proposal-components",
        "Practicing and Presenting Social Research: components of a research proposal",
        "UBC Library / BCcampus Open Education; Oral Robinson and Alexander Wilson",
        "https://pressbooks.bccampus.ca/undergradresearch/chapter/components-of-a-research-proposal/",
        "book", "intermediate", 40,
        "Chapter 9 walks through research-proposal components, including title, abstract, question, rationale and the capacity to answer it; use its proposal worksheet and template in the following chapter.",
        "open-access undergraduate social-research textbook chapter", "global",
        "Free online chapter under CC BY-NC 4.0 except where otherwise noted; attribution and non-commercial conditions apply to reuse. Institutional ethics steps are illustrative and must be replaced with the student's Nigerian institution's process.",
        "Publisher-hosted chapter and book license opened; chapter title, proposal scope and license checked.",
        "https://pressbooks.bccampus.ca/undergradresearch/",
    ),
    _resource(
        "d078-role-research-ubc-methods-section",
        "Practicing and Presenting Social Research: drafting the methods section",
        "UBC Library / BCcampus Open Education; Oral Robinson and Alexander Wilson",
        "https://pressbooks.bccampus.ca/undergradresearch/chapter/drafting-the-methods-section/",
        "book", "advanced", 60,
        "Chapter 44 on explaining and drafting research methods; use its associated worksheet to align the proposed question, method and evidence plan.",
        "open-access undergraduate social-research textbook chapter", "global",
        "Free online chapter under CC BY-NC 4.0 except where otherwise noted; attribution and non-commercial conditions apply to reuse. It is a writing guide, not a discipline-specific or Nigerian ethics approval standard.",
        "Official book contents identify Chapter 44 as Drafting the Methods Section; the publisher's book page confirms license and full-text access.",
        "https://pressbooks.bccampus.ca/undergradresearch/",
    ),
    _resource(
        "d078-role-research-ncrm-methods-transcript",
        "NCRM Community Studies: methods, evidence and mixed-methods transcript",
        "National Centre for Research Methods; University of Edinburgh Sociology",
        "https://repository.ncrm.ac.uk/resources/online/community_studies/downloads/transcripts/Community_studies_methods_2.pdf#page=1",
        "document", "advanced", 56,
        "Transcript covers ethnographic observation, interviews, visual and network maps, documentary records, surveys, official statistics, comparison, mixed methods and limits of combining evidence.",
        "research-methods lecture transcript from a national methods centre", "global",
        "Public NCRM transcript PDF is free to read; link to the source document. It is a community-studies case, not a universal method recipe.",
        "Official NCRM transcript opened; the listed methods, mixed-method discussion and limitations were checked against the source text.",
        "https://repository.ncrm.ac.uk/resources/online/all/community_studies",
    ),
    _resource(
        "d078-role-research-ncrm-cumulative-knowledge-video",
        "NCRM: Building a cumulative body of knowledge through community studies",
        "National Centre for Research Methods; University of Edinburgh Sociology",
        "https://www.youtube.com/watch?v=MHloPqf-Iio",
        "video", "advanced", 70,
        "Part 3 of Graham Crow's three-part NCRM series on community-study research design; use the linked NCRM page for the wider learning resource, slides and transcripts.",
        "official national research-methods-centre video lecture", "global",
        "Public YouTube video is free to watch, subject to current player availability and platform terms; playback was not independently verified.",
        "NCRM attribution, indexed video title and part-three description checked; linked official NCRM learning-resource page reviewed; playback was not independently verified.",
        "https://repository.ncrm.ac.uk/resources/online/all/community_studies",
    ),
    _resource(
        "d078-role-research-um-proposal-video",
        "Universiti Malaya: Things to Know When Writing a Research Proposal",
        "Universiti Malaya, Department of Educational Foundation and Humanities",
        "https://www.youtube.com/watch?v=j-dKeU3RbbM",
        "video", "intermediate", 45,
        "Webinar by a senior lecturer on planning a comprehensive research proposal, with explicit social-science and religious-studies framing.",
        "university research-proposal webinar", "global",
        "Public YouTube webinar is free to watch, subject to current player availability and platform terms; playback was not independently verified.",
        "Universiti Malaya channel attribution, speaker affiliation, title and social-science proposal description checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=j-dKeU3RbbM",
    ),
    _resource(
        "d078-role-research-fccu-grant-proposal-video",
        "FCCU Center for Learning and Teaching: Research Proposal and Writing in Social Sciences Research",
        "Forman Christian College University, Center for Learning and Teaching",
        "https://www.youtube.com/watch?v=sI5bzl58ePI",
        "video", "advanced", 75,
        "Recorded session covers proposal form and headings, grant-search routes, a successful sample proposal with evaluator comments, and the transition from academic to grant writing.",
        "university social-science proposal-writing workshop", "global",
        "Public YouTube workshop is free to watch, subject to current player availability and platform terms; playback was not independently verified.",
        "FCCU Center for Learning and Teaching channel attribution, title, 2024 publication metadata and indexed session outline checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=sI5bzl58ePI",
    ),
    _resource(
        "d078-role-research-ubc-effective-academic-writing",
        "Practicing and Presenting Social Research: effective academic writing",
        "UBC Library / BCcampus Open Education; Oral Robinson and Alexander Wilson",
        "https://pressbooks.bccampus.ca/undergradresearch/chapter/effecting-effective-academic-writing/",
        "book", "advanced", 80,
        "Chapter 30 compares writing practices across social-science genres and addresses research sections such as methods, results, discussion and conclusion; it assumes familiarity with basic writing.",
        "open-access social-research textbook chapter", "global",
        "Free online chapter under CC BY-NC 4.0 except where otherwise noted; attribution and non-commercial conditions apply to reuse.",
        "Publisher-hosted chapter and license opened; chapter's intended writing scope and prerequisite familiarity with writing basics checked.",
        "https://pressbooks.bccampus.ca/undergradresearch/",
    ),
    _resource(
        "d078-role-research-ubc-drawing-conclusions",
        "Practicing and Presenting Social Research: drawing conclusions from data",
        "UBC Library / BCcampus Open Education; Oral Robinson and Alexander Wilson",
        "https://pressbooks.bccampus.ca/undergradresearch/chapter/drawing-conclusions-from-your-data/",
        "book", "advanced", 81,
        "Chapter 74 addresses moving from analyzed data to defensible conclusions; read alongside the book's data-quality, discussion and writing chapters.",
        "open-access social-research textbook chapter", "global",
        "Free online chapter under CC BY-NC 4.0 except where otherwise noted; attribution and non-commercial conditions apply to reuse.",
        "Publisher-hosted chapter opened; chapter title, book context and license checked.",
        "https://pressbooks.bccampus.ca/undergradresearch/",
    ),
    _resource(
        "d078-role-research-iitm-report-writing-video",
        "IIT Madras: Writing an Essay or a Research Report",
        "IIT Madras BS Degree Programme",
        "https://www.youtube.com/watch?v=rTdNZ0qYvwM",
        "video", "beginner", 12,
        "Lecture 69 in English 2 discusses structuring and revising an essay or research report; use as a concise entry point before the full report-writing units in NOUN DES 311.",
        "university undergraduate academic-writing lesson", "global",
        "Public YouTube lecture is free to watch, subject to current player availability and platform terms; playback was not independently verified.",
        "IIT Madras BS channel attribution, lecture title, course context and indexed description checked; playback was not independently verified.",
        "https://www.youtube.com/watch?v=rTdNZ0qYvwM",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:41:research-design-optional": [
        ("d078-method-openstax-sociology", "Section 2.2 compares surveys, field research, experiments and secondary data as design choices."),
        ("d078-b10-case-ncrm-community-design", "Part 1 introduces community-study rationale and design as a social-research example."),
        ("d078-role-research-noun-des311-methodology", "NOUN Module 1 covers social-research designs and quantitative, qualitative and mixed approaches."),
        ("d078-role-research-ubc-proposal-components", "Use the proposal chapter to align a research question with a feasible design."),
        ("d078-b10-mixed-ncrm-transcript", "Read how the example connects community-study design, evidence and ethical limits."),
        ("d078-role-research-ncrm-methods-transcript", "Compare ethnography, interviews, maps, documents, surveys and statistics; note mixed-method limits."),
        ("d078-role-research-ubc-methods-section", "Practise justifying and writing methods that fit the proposed question."),
        ("d078-role-research-ncrm-cumulative-knowledge-video", "Extend to how individual studies contribute to cumulative evidence."),
    ],
    "role-item:44:scientific-research-methodology-optional": [
        ("d078-method-openstax-sociology", "Start with method selection and trade-offs among major social-science designs."),
        ("d078-b10-case-ncrm-community-design", "See a community-study example of aligning a social question with a design."),
        ("d078-role-research-noun-des311-methodology", "Use the Nigerian guide for quantitative, qualitative and mixed social research."),
        ("d078-role-research-ubc-proposal-components", "Use proposal components to state the question, method and feasibility."),
        ("d078-b10-mixed-ncrm-transcript", "Review how method combinations and ethics shape evidence in a community study."),
        ("d078-role-research-ncrm-methods-transcript", "Compare fieldwork, interviews, documents, surveys, statistics and mixed methods."),
        ("d078-role-research-ubc-methods-section", "Advance to a developed justification of methods and evidence."),
    ],
    "role-item:52:write-research-proposals-optional": [
        ("d078-method-openstax-sociology", "Review research questions, study designs and method trade-offs before drafting a proposal."),
        ("d078-role-research-noun-des311-methodology", "NOUN Module 4 (pp. 103-126) covers reports, proposals, ethics and referencing."),
        ("d078-role-research-ubc-proposal-components", "Follow the proposal components and worksheet to structure a research plan."),
        ("d078-role-research-um-proposal-video", "Watch a university lecturer's guided webinar on social-science proposals."),
        ("d078-b10-case-ncrm-community-design", "Use the community-study example to make a proposal question and design concrete."),
        ("d078-role-research-ubc-methods-section", "Strengthen the proposal by aligning methods, evidence and feasibility."),
        ("d078-role-research-fccu-grant-proposal-video", "Advance to a grant workshop with proposal headings and evaluator-reviewed sample."),
    ],
    "role-item:8:multidisciplinary-research-optional": [
        ("d078-method-openstax-sociology", "Begin with contrasting approaches and the fit between questions and methods."),
        ("d078-b10-case-ncrm-community-design", "Observe a place-based design linking community dimensions in one study."),
        ("d078-role-research-noun-des311-methodology", "Use the Nigerian guide's coverage of quantitative, qualitative and mixed methods."),
        ("d078-b10-mixed-ncrm-transcript", "Read about mixed evidence and ethics in the community-study example."),
        ("d078-role-research-ncrm-methods-transcript", "Compare ethnography, maps, documents, surveys, statistics and mixed-method evidence."),
        ("d078-role-research-ubc-methods-section", "State how evidence from different methods fits the study question."),
        ("d078-role-research-ncrm-cumulative-knowledge-video", "Advance to how studies contribute to cumulative knowledge."),
    ],
    "role-item:107:write-work-related-reports-essential": [
        ("d078-role-research-iitm-report-writing-video", "Start with a concise lecture on planning and revising a research report."),
        ("d078-role-research-noun-des311-methodology", "NOUN Modules 3-4 (pp. 89-126) cover findings, reports, proposals and references."),
        ("d078-role-research-ubc-effective-academic-writing", "Use the social-science guide for clear research sections and writing genres."),
        ("d078-role-research-ubc-drawing-conclusions", "Advance to interpreting analysed evidence and writing defensible conclusions."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Research-skills batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Research-skills batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Research-skills batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Research-skills batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_RESEARCH_PROPOSAL_REPORTING"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Research-skills batch includes a target that is not open in current role coverage")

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
        raise ValueError("Research-skills batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Research-skills batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Research-skills batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Research-skills bundle has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Research-skills bundle has fewer than two learning levels: {target_id}")
        if not any(resource["region"] == "nigeria" for resource in linked_resources):
            raise ValueError(f"Research-skills bundle has no Nigerian source: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"Research-skills bundle has an empty or overlength locator: {target_id}")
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
        raise ValueError(f"Research-skills batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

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
            "closed D078 OpenStax sociology research-methods resource",
            "closed D078 NCRM community-study video and transcript",
            "NOUN DES 311 social-science research-methodology courseware",
            "UBC/BCcampus open social-research textbook chapters",
            "Universiti Malaya, FCCU and IIT Madras public teaching videos",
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
