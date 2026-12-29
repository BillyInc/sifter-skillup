from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_10_z3_applied_research_gis_data.json"
ACCESS_DATE = "2026-12-10"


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
        "sequenceOrder": order,
        "url": url,
        "sourceUrl": url,
        "sourceConfidence": confidence,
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
        "d078-role-applied-cambridge-qgis-archaeology-guide",
        "Introduction to QGIS and map-making for archaeological data",
        "McDonald Institute for Archaeological Research, University of Cambridge",
        "https://www.mahsa.arch.cam.ac.uk/sites/default/files/2026-03/Tutorial%201%20-%20Introduction%20to%20QGIS%20and%20map%20making.pdf#page=4",
        "document", "beginner", 840,
        "Tutorial demonstrates QGIS project setup, coordinate reference systems, importing and styling vector/GeoJSON layers, attribute inspection and map export. Its sample data are not Nigerian archaeological records; use only with provenance-cleared site data.",
        "university archaeology GIS tutorial PDF", "global", "free",
        "Public PDF. Rights for figures, datasets and reuse were not independently confirmed; link to the source and do not redistribute.",
        "Cambridge-hosted PDF opened; tutorial purpose, QGIS version context and workflows checked.",
    ),
    _resource(
        "d078-role-applied-noun-esm421-surveying-courseware",
        "ESM421 Elements of Surveying: Nigerian university courseware",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/ESM%20421%20ELEMENTS%20OF%20SURVEYING.pdf#page=13",
        "document", "intermediate", 841,
        "Course units cover survey principles, reconnaissance, field measurement and recording, chain/compass/level/theodolite methods, calculations and error sources. This is educational material; field practice requires appropriate equipment, supervision and permissions.",
        "official Nigerian university surveying courseware", "nigeria", "free",
        "Public NOUN courseware PDF; NOUN prohibits commercial/financial use of e-courseware. Link to the source and do not rehost.",
        "NOUN-hosted PDF opened; course identity, survey workflow and field-measurement content checked.",
    ),
    _resource(
        "d078-role-applied-surcon-registration-guidance",
        "Surveyors Council of Nigeria: registration and scope FAQ",
        "Surveyors Council of Nigeria (SURCON)",
        "https://surcon.gov.ng/f-a-q/",
        "webpage", "advanced", 842,
        "Official FAQ defines a registered surveyor and outlines regulated professional cadres. This is a boundary/registration reference, not a shortcut to licensure; consult current SURCON requirements and a registered supervisor before professional work.",
        "official Nigerian survey-regulator FAQ", "nigeria", "free",
        "Public regulator information page. Requirements can change; verify current law and Council guidance before acting.",
        "SURCON official page checked for registration criteria and regulated-scope statements.",
    ),
    _resource(
        "d078-role-applied-total-station-coordinate-video",
        "Total-station coordinate measurement: field demonstration",
        "Surveying tutorial video publisher",
        "https://www.youtube.com/watch?v=x9qtMWS2JFY",
        "video", "intermediate", 843,
        "Demonstration measures an unknown point from known control points. Use to observe an instrument workflow only; the publisher's professional credentials and the video's accuracy/field conditions were not independently established.",
        "open video demonstration of total-station surveying", "global", "free",
        "Public YouTube video; playback, captions and geographic availability were not independently verified. Do not rehost.",
        "Direct video title and described coordinate-measurement topic checked; technical accuracy, credentials and playback remain unverified.",
        "medium",
    ),
    _resource(
        "d078-role-applied-noun-fss211-statistics",
        "FSS211 Social Science Statistics: Nigerian courseware",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/FSS%20211%20SOCIAL%20SCIENCE%20STATISTICS.pdf#page=21",
        "document", "intermediate", 844,
        "Social-science statistics courseware explains data, variables and the use of statistics to study relationships in social data. Use it as an introductory Nigerian teaching resource, not a substitute for a current statistical methods text or analysis practice.",
        "official Nigerian university social-science statistics courseware", "nigeria", "free",
        "Public NOUN PDF; NOUN prohibits commercial/financial use of e-courseware. Link to the original and do not rehost.",
        "NOUN PDF opened; course title, Nigerian source and social-science statistics coverage checked.",
    ),
    _resource(
        "d078-role-applied-openintro-statistics-book",
        "OpenIntro Statistics: introductory text and exercises",
        "OpenIntro",
        "https://www.openintro.org/book/os/",
        "book", "beginner", 845,
        "Free introductory statistics textbook with exercises, data and software companion material. Examples are international; pair it with Nigerian survey documentation to interpret local definitions and sampling designs.",
        "open introductory statistics textbook", "global", "free",
        "Open textbook access is free; check the linked edition's license and terms before copying or adapting content.",
        "OpenIntro book page checked for free online text, exercises and companion data resources.",
    ),
    _resource(
        "d078-role-applied-statquest-histogram-video",
        "StatQuest: Histograms, clearly explained",
        "StatQuest with Josh Starmer",
        "https://www.youtube.com/watch?v=qBigTkBLU6g",
        "video", "beginner", 846,
        "Short visual introduction to histograms and distribution shape. Use as a first explanation, then practice with a documented social-science dataset and report bin choices and limitations.",
        "statistics instructional video", "global", "free",
        "Public YouTube video; playback, captions and regional availability were not independently verified. Do not rehost.",
        "Direct video title and topic metadata checked; playback and captions not independently verified.",
        "medium",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:106:conduct-research-interview-essential": [
        ("d078-method-openlearn-interviews", "Follow the beginner interview-planning sequence, then prepare an informed-consent and recording plan for the local oral-history setting."),
        ("d078-b10-interviews-yale-basics-video", "Use the video for basic interview preparation and question practice; follow the Nigerian research-ethics policy for consent and safeguarding."),
        ("d078-b10-interviews-noun-ethics", "Check the NOUN ethics policy for consent, confidentiality and participant protection before collecting testimony."),
        ("d078-role-family-customary-court-records-ifla", "Use the Nigerian customary-court archive case to understand how interview evidence can be compared with dated documentary records."),
    ],
    "role-item:108:inspect-data-essential": [
        ("d078-role-history-nln-family-history-collection", "Treat National Library family-history entries as leads; inspect provenance and corroborate before inferring a relationship."),
        ("d078-role-history-noun-edu760-history-methods", "Use the Nigerian historiography units to appraise source context and avoid treating a record as self-explanatory."),
        ("d078-role-family-history-nla-oral-history-video", "Review the transcript-checking and metadata steps; adapt its Australian examples to Nigerian names and languages."),
        ("d078-role-national-archives-research-portal", "Use the National Archives portal to identify Nigerian records and note access or description gaps."),
    ],
    "role-item:110:conduct-qualitative-research-essential": [
        ("d078-method2-open-qualitative-textbook", "Use the open text to plan a bounded qualitative question, collect non-numeric evidence and document interpretation."),
        ("d078-method2-sage-qualitative-video", "Watch the method-focused video as an intermediate guide to qualitative analysis; check the linked chapter for context."),
        ("d078-b21-qual-research-ethics-noun", "Apply the Nigerian university policy's consent and data-protection requirements to interview or record-based work."),
        ("d078-area-noun-css132-ethnography-pdf", "Use the Nigerian ethnography courseware as a local example, while distinguishing oral testimony from documentary evidence."),
        ("d078-psych-nvivo-advanced-open-access-book", "For advanced genealogical oral-history and documentary analysis, use the chapters on thematic coding, classifications, querying and reporting to maintain an auditable evidence trail. NVivo is separate software; do not treat this book as proof of a family relationship."),
    ],
    "role-item:12:statistics-optional": [
        ("d078-role-applied-openintro-statistics-book", "Study introductory concepts and exercises, then work through Nigerian social-science examples."),
        ("d078-role-applied-statquest-histogram-video", "Use this short visual lesson to understand distributions before summarising a dataset."),
        ("d078-role-applied-noun-fss211-statistics", "Compare the introductory concepts with NOUN's Nigerian social-science statistics courseware."),
        ("d078-area-econ-nbs-ghs-panel-data", "Inspect the 2023–2024 Nigerian General Household Survey panel documentation and available data; respect access terms and survey design."),
    ],
    "role-item:133:geographic-information-systems-essential": [
        ("d078-spatial-qgis-training-manual", "Work through the current QGIS manual for layer management, coordinate systems and spatial processing."),
        ("d078-spatial-ucdavis-tutorial", "Start with this beginner desktop-GIS tutorial before building a small reproducible map."),
        ("d078-spatial-cessda-video", "Watch a social-science QGIS workshop on importing, processing and mapping spatial data."),
        ("d078-b27-nigeria-boundaries", "Practice with Nigeria administrative boundaries; check the dataset's version, source and geographic-unit limitations."),
        ("d078-spatial-worldpop-nigeria-v3", "Use the Nigeria population grid as a separate population surface, not a substitute for official enumeration totals."),
    ],
    "role-item:134:geographic-information-systems-optional": [
        ("d078-role-applied-cambridge-qgis-archaeology-guide", "Follow the archaeology-focused QGIS tutorial for project setup, coordinate systems and map outputs."),
        ("d078-spatial-qgis-training-manual", "Use the official manual for current software operations and reproducible layer processing."),
        ("d078-spatial-ucdavis-tutorial", "Work through this beginner GIS tutorial to practise importing and managing spatial layers."),
        ("d078-spatial-cessda-video", "Watch the social-science workshop for a second format and compare it with archaeological mapping needs."),
        ("d078-role-archaeology-unn-edem-ani-fieldwork-report", "Read the Nigerian field-school report for how site survey and excavation evidence are recorded; it is not a GIS manual."),
        ("d078-role-archaeology-ife-sungbo-project-video", "Use the Nigerian project video as a bounded site example; do not infer access to sensitive archaeological coordinates."),
    ],
    "role-item:144:inspect-data-essential": [
        ("d078-role-history-nln-family-history-collection", "Inspect repository descriptions and provenance, treating family-history narratives as leads rather than verified relations."),
        ("d078-role-history-noun-edu760-history-methods", "Compare primary and oral sources using the Nigerian history-methods units."),
        ("d078-role-family-history-nla-oral-history-video", "Use the transcript and documentation checklist as an adapted interview-record inspection workflow."),
        ("d078-role-national-archives-research-portal", "Check source descriptions and archival context in the official Nigerian archive portal."),
    ],
    "role-item:151:interpret-current-data-essential": [
        ("d078-area-econ-nbs-labour-report", "Study the NBS labour-force report as a dated Nigerian statistical release; use its definitions and reference period rather than treating it as live data."),
        ("d078-area-econ-nbs-labour-survey-video", "Watch the NBS-linked lesson for a beginner overview; verify current measures in the latest report before making claims."),
        ("d078-area-econ-nbs-ghs-panel-data", "Use the Nigerian household panel as a documented example and preserve its sample, wave and variable definitions."),
        ("d078-method-nbs-time-use-methodology", "Review Nigerian survey design and field documentation before interpreting estimates or comparing periods."),
    ],
    "role-item:26:gather-data-essential": [
        ("d078-b12-kobo-quickstart", "Build a small practice form and test its skip logic before any field collection."),
        ("d078-method-kobo-xlsform-guide", "Use the intermediate XLSForm guide to document question definitions, validation and repeatable form changes."),
        ("d078-b12-kobo-video", "Watch the beginner field-data collection walkthrough; confirm current interface steps in Kobo's documentation."),
        ("d078-method-nbs-time-use-methodology", "Study Nigerian survey design, enumerator roles and field procedures as a local collection example."),
        ("d078-method-nbs-time-use-catalog", "Inspect the National Bureau of Statistics time-use study documentation and instruments; data access and reuse terms apply."),
    ],
    "role-item:3:interview-techniques-optional": [
        ("d078-method-openlearn-interviews", "Learn interview preparation and question sequencing in a self-paced introductory course."),
        ("d078-b10-interviews-yale-basics-video", "Use the video to practise open questions and follow-up prompts."),
        ("d078-b10-interviews-noun-ethics", "Check NOUN's Nigeria-based consent, confidentiality and participant-protection guidance."),
        ("d078-role-family-history-nla-oral-history-video", "Compare oral-history interviewing guidance, adapting language, consent and community protocols to the Nigerian setting."),
        ("d078-role-family-customary-court-records-ifla", "Use this Nigerian archival example to plan triangulation rather than treating interview testimony as the sole record."),
    ],
    "role-item:40:quantitative-analysis-optional": [
        ("d078-role-applied-openintro-statistics-book", "Work through introductory analysis concepts and exercises before applying methods to a defined question."),
        ("d078-role-applied-statquest-histogram-video", "Use visual explanation as a first step, then document assumptions and uncertainty in the analysis."),
        ("d078-role-applied-noun-fss211-statistics", "Review a Nigerian social-science courseware sequence for variables and statistical reasoning."),
        ("d078-area-econ-nbs-ghs-panel-data", "Practise with a Nigerian household panel only after reviewing its sample design, wave and access conditions."),
    ],
    "role-item:47:surveying-optional": [
        ("d078-role-applied-noun-esm421-surveying-courseware", "Study the Nigerian courseware sections on reconnaissance, measurement, field books and error; practice requires supervised equipment use."),
        ("d078-role-applied-total-station-coordinate-video", "Observe a coordinate-measurement demonstration, but do not treat an unverified video as calibration or safety training."),
        ("d078-role-applied-surcon-registration-guidance", "Check Nigeria's professional registration boundary; this resource does not authorize cadastral or legal survey practice."),
        ("d078-role-archaeology-unn-edem-ani-fieldwork-report", "Compare the Nigerian archaeological field school's survey and excavation context; its methods are site-specific."),
    ],
    "role-item:51:use-data-processing-techniques-essential": [
        ("d078-b9-pandas-intro-tutorials", "Use the official Pandas tutorials to inspect, transform and validate tabular data reproducibly."),
        ("d078-b9-pandas-datacarpentry-socialsci", "Follow the social-science Python lesson for a beginner data-cleaning workflow."),
        ("d078-b9-pandas-sicss-video", "Watch a computational social-science lesson and record transformations in a reproducible script."),
        ("d078-b27-nbs-ghs-panel", "Use Nigeria's documented household panel as a practice source; preserve the original and follow microdata access terms."),
    ],
    "role-item:84:conduct-qualitative-research-essential": [
        ("d078-method2-open-qualitative-textbook", "Use the open textbook to plan a bounded qualitative question and systematic evidence trail."),
        ("d078-method2-sage-qualitative-video", "Watch the intermediate video on qualitative analysis, then document the coding and interpretation steps."),
        ("d078-b21-qual-research-ethics-noun", "Apply the Nigerian ethics policy before collecting or storing oral-history materials."),
        ("d078-area-noun-css132-ethnography-pdf", "Use Nigerian ethnography courseware as a regional example, not a universal description of Nigerian communities."),
        ("d078-psych-nvivo-advanced-open-access-book", "For advanced qualitative analysis, work from thematic coding through case classification, querying and reporting, documenting how each interpretation is supported. NVivo is separate software; the free book does not include a licence."),
    ],
    "role-item:85:conduct-research-interview-essential": [
        ("d078-method-openlearn-interviews", "Plan an interview and practise a question route with the introductory course."),
        ("d078-b10-interviews-yale-basics-video", "Use the video for interview preparation and question practice; adapt its examples to the interviewee and setting."),
        ("d078-b10-interviews-noun-ethics", "Check Nigerian consent and confidentiality requirements before recording or retaining testimony."),
        ("d078-role-family-customary-court-records-ifla", "Use the Nigerian archive case to plan source triangulation and distinguish testimony from dated court records."),
    ],
}

TARGET_REVIEWED_ON = {
    "role-item:110:conduct-qualitative-research-essential": "2026-12-29",
    "role-item:84:conduct-qualitative-research-essential": "2026-12-29",
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Applied-skills batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Applied-skills batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Applied-skills target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Applied-skills batch can close role-item candidates only")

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
    catalog_urls = {str(row.get("url") or "") for row in catalog.values()}
    new_ids = {str(row["id"]) for row in RESOURCES}
    if len(new_ids) != len(RESOURCES) or new_ids.intersection(catalog):
        raise ValueError("Applied-skills batch has duplicate or previously used resource IDs")
    for resource in RESOURCES:
        if resource["url"] in catalog_urls:
            raise ValueError(f"Applied-skills batch duplicates an existing source URL: {resource['url']}")
    available = set(catalog) | new_ids
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Applied-skills batch references unknown resource IDs: {missing}")

    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        resources = [catalog.get(resource_id) or next(row for row in RESOURCES if row["id"] == resource_id) for resource_id, _ in links]
        if len({resource.get("mediaType") for resource in resources}) < 3:
            raise ValueError(f"Applied-skills bundle lacks three media types: {target_id}")
        if len({resource.get("learningLevel") for resource in resources}) < 2:
            raise ValueError(f"Applied-skills bundle lacks two learning levels: {target_id}")
        if not any(resource.get("region") == "nigeria" for resource in resources):
            raise ValueError(f"Applied-skills bundle lacks Nigerian-context evidence: {target_id}")
        ledger_targets.append({
            "target_id": target_id,
            "target_name": expected["target_name"],
            "role_ids": expected["role_ids"],
            "area_ids": expected["area_ids"],
            "quality_review_status": "closed",
            "quality_reviewed_on": TARGET_REVIEWED_ON.get(target_id, ACCESS_DATE),
            "nigeria_context_required": True,
            "resource_links": [
                {"resource_id": resource_id, "locator": locator}
                for resource_id, locator in links
            ],
        })

    used_new = {resource_id for links in TARGET_LINKS.values() for resource_id, _ in links if resource_id in new_ids}
    if used_new != new_ids:
        raise ValueError(f"Applied-skills batch has unused new resources: {sorted(new_ids - used_new)}")

    return {
        "schema_version": 1,
        "batch_id": "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_10_APPLIED_RESEARCH_GIS_DATA",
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
            "closed D078 domain and area method, statistics, GIS and fieldwork resources",
            "closed role resources for Nigerian archives, oral history and archaeology",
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
