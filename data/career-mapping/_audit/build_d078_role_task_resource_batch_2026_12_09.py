from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _domain_resource_catalog, _read_json
from d078_role_resource_enrichment import AUDIT_DIR, ROLE_INVENTORY_PATH


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_09_batch1.json"
AREA_IDS = {
    "sociology": "D078:sociology-social-anthropology",
    "psychology": "D078:psychology-social-behaviour",
    "human_geography": "D078:human-geography-population",
    "economics": "D078:economics-applied-analysis",
    "politics": "D078:politics-governance-public-policy",
    "social_research": "D078:social-research-evaluation",
    "computational": "D078:computational-digital-social-science",
}
ROLE_HINTS = {
    "criminologist": {"crime", "criminology", "justice", "delinquency", "penology", "criminal", "violence"},
    "genealogist": {"genealogy", "family", "records", "archives", "lineage", "history"},
    "thanatology-researcher": {"death", "dying", "grief", "loss", "bereavement", "thanatology"},
    "political-scientist": {"political", "politics", "government", "policy", "election", "institutions"},
    "economic-adviser": {"economic", "economics", "market", "forecast", "policy", "data"},
    "economist": {"economist", "economics", "economic", "econometrics", "forecast", "data"},
    "economic-development-coordinator": {"development", "economic", "economics", "policy", "evaluation", "programme"},
    "economic-policy-officer": {"economic", "economics", "policy", "government", "public", "finance"},
    "tax-policy-analyst": {"tax", "taxation", "fiscal", "revenue", "public", "finance", "policy"},
    "statistician": {"statistics", "statistical", "data", "quantitative", "survey", "model", "analysis"},
    "anthropologist": {"anthropology", "anthropological", "ethnography", "culture", "ethnic", "fieldwork"},
    "geographer": {"geography", "geographic", "spatial", "gis", "mapping", "place", "population"},
    "demographer": {"demography", "demographic", "population", "census", "migration", "births", "deaths"},
    "sociologist": {"sociology", "sociological", "society", "social", "research", "ethnography"},
    "business-economics-researcher": {"business", "economics", "market", "financial", "research", "analysis"},
    "media-scientist": {"media", "communication", "journalism", "audience", "content", "research"},
    "archaeologist": {"archaeology", "archaeological", "heritage", "excavation", "material", "archives"},
    "social-work-researcher": {"social", "work", "services", "intervention", "evaluation", "community"},
    "behavioural-scientist": {"behaviour", "behavior", "psychology", "behavioural", "experiment", "intervention"},
}
STOPWORDS = {
    "a", "about", "and", "an", "are", "as", "at", "by", "for", "from", "how", "in", "into", "is", "it",
    "of", "on", "or", "the", "this", "to", "using", "with", "work", "role", "task", "their", "appropriate",
    "evidence", "related", "social", "selected", "suitable", "analyse", "analyze", "explain", "communicate",
}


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
    access_type: str,
    access_terms: str,
    verification: str,
    confidence: str = "high",
    region: str = "nigeria",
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
        "sourceConfidence": confidence,
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": resource_id,
            "source_type": source_type,
            "locator": locator,
            "access_terms": access_terms,
            "accessed_on": "2026-12-09",
            "verification_status": verification,
        },
    }


NEW_RESOURCES = [
    _resource(
        "d078-role-noun-css211-crime-courseware",
        "CSS 211: The Sociology of Crime and Delinquency (NOUN courseware)",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/CSS%20211.pdf",
        "document", "intermediate", 600,
        "PDF course guide and modules on delinquency, crime measurement, community reactions, criminological theories and criminal justice administration in Nigeria; use the contents and relevant units.",
        "official Nigerian university courseware PDF", "free",
        "Publicly served by NOUN. Publisher copyright applies; link to the PDF rather than rehosting it. The courseware is a Nigerian learning reference, not a universal curriculum prescription.",
        "official_NOUN_CSS211_PDF_opened_contents_and_crime_units_checked",
    ),
    _resource(
        "d078-role-noun-css211-crime-video",
        "CSS 211: The Sociology of Crime and Delinquency (NOUN instructional-video listing)",
        "National Open University of Nigeria",
        "https://videos.nou.edu.ng/product/108",
        "video", "beginner", 601,
        "Course listing and lesson titles cover delinquency, crime measurement, theoretical perspectives, Nigerian criminal/penal code, juvenile justice and community reaction. Listing confirmed; full playback, sign-in and fees were not checked.",
        "official Nigerian university instructional-video listing", "mixed",
        "The course page is public. Video playback, enrollment requirements and price were not independently verified; no free full-video claim is made.",
        "official_NOUN_CSS211_video_listing_and_lesson_titles_checked_playback_not_verified",
        "medium",
    ),
    _resource(
        "d078-role-unn-social-work-modules",
        "Social Work course modules and field-practice curriculum (UNN)",
        "University of Nigeria, Nsukka",
        "https://socialscs.unn.edu.ng/social-works-course-modules/",
        "webpage", "intermediate", 602,
        "Departmental programme page lists social-work courses including field practice, casework, services, social policy, evaluation and SWK 214 Death, Loss and Grief.",
        "official Nigerian university departmental course-module page", "free",
        "Public UNN departmental webpage. It lists the department's own course modules and is not a claim about all Nigerian programmes or a substitute for professional practice standards.",
        "official_UNN_social_work_modules_opened_and_field_practice_grief_courses_checked",
    ),
    _resource(
        "d078-role-noun-ehs319-demography-courseware",
        "EHS 319: Introduction to Demography (NOUN courseware)",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/EHS%20319%20INTRODUCTION%20TO%20DEMOGRAPHY.pdf#page=2",
        "document", "intermediate", 603,
        "Course guide and main-course contents for NOUN EHS 319 Introduction to Demography; use relevant units on population measures and demographic analysis.",
        "official Nigerian university courseware PDF", "free",
        "Publicly served by NOUN. Publisher copyright applies; link to the source rather than rehosting it. Courseware edition and date should be checked before relying on specific figures.",
        "official_NOUN_EHS319_PDF_opened_title_and_course_contents_checked",
    ),
    _resource(
        "d078-role-noun-css134-geography-courseware",
        "CSS 134: Geography of Nigeria (NOUN population and settlement unit)",
        "National Open University of Nigeria",
        "https://www.nou.edu.ng/coursewarecontent/CSS%20134%20GEOGRAPHY%20OF%20NIGERIA.pdf#page=66",
        "document", "intermediate", 604,
        "Unit 6, Population: Size, Growth and Distribution; pages discuss Nigerian population size, growth, distribution and migration questions.",
        "official Nigerian university courseware PDF", "free",
        "Publicly served by NOUN. Publisher copyright applies; link to the source rather than rehosting it. Population figures and policy references in older courseware require current-source cross-checking.",
        "official_NOUN_CSS134_PDF_opened_population_unit_and_Nigeria_context_checked",
    ),
    _resource(
        "d078-role-noun-pad810-policy-courseware",
        "PAD 810: Public Policy Analysis (NOUN advanced courseware)",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/PAD%20810%20PUBLIC%20POLICY%20ANALYSIS.pdf#page=2",
        "document", "advanced", 605,
        "Course guide and modules on policy characteristics, methods and approaches, theories of policy-making, tools and the Nigeria-specific policy-implementation gap case. The source identifies this as postgraduate courseware.",
        "official Nigerian university postgraduate courseware PDF", "free",
        "Publicly served by NOUN. Publisher copyright applies; link to the source rather than rehosting it. This is an advanced reference, not an undergraduate course prescription.",
        "official_NOUN_PAD810_PDF_opened_course_level_scope_and_policy_modules_checked",
    ),
    _resource(
        "d078-role-unn-sociology-anthropology-modules",
        "Sociology and Anthropology course modules (UNN)",
        "University of Nigeria, Nsukka",
        "https://socialscs.unn.edu.ng/sociology-anthropology-course-modules/",
        "webpage", "intermediate", 606,
        "Departmental modules include criminology and penology, social psychology, ethnography and other Nigerian sociology/anthropology course descriptions.",
        "official Nigerian university departmental course-module page", "free",
        "Public UNN departmental webpage. It documents UNN's own modules and is not a claim about all Nigerian programmes or a substitute for course enrolment.",
        "official_UNN_sociology_anthropology_modules_opened_criminology_and_social_psychology_sections_checked",
    ),
    _resource(
        "d078-role-national-archives-research-portal",
        "National Archives of Nigeria: digitised records and research portal",
        "National Archives of Nigeria",
        "https://nationalarchives.gov.ng/",
        "webpage", "intermediate", 607,
        "Portal overview identifies holdings in Nigerian political, economic, social and cultural history and routes users to digitised records, publications and research topics; access to specific records may require a visit or further permissions.",
        "official Nigerian government archive portal", "mixed",
        "Portal is public; record-level access, reproduction rights and research-room requirements vary and were not independently verified. Historical colonial records require critical contextualisation.",
        "official_National_Archives_of_Nigeria_portal_opened_holdings_and_research_sections_checked_access_conditions_vary",
        "medium",
    ),
    _resource(
        "d078-role-bcg-genealogical-proof-standard",
        "Genealogical Proof Standard and professional research standards",
        "Board for Certification of Genealogists",
        "https://bcgcertification.org/ethics-and-standards",
        "webpage", "advanced", 610,
        "Apply the five-part proof standard: exhaustive research, citations, analysis/correlation, conflict resolution and a written conclusion.",
        "professional genealogical research standards and evidence-analysis guide", "free",
        "Free public standards page; apply the evidence framework, not US-specific legal rules, to Nigerian records and contexts.",
        "Official BCG standards page opened; research, evidence-reasoning, proof and ethics sections checked.",
        region="global",
    ),
    _resource(
        "d078-role-archives-primary-sources-handbook",
        "Archives & Primary Sources Handbook (open textbook)",
        "New Prairie Press, Kansas State University Libraries; editors V. L. Denison, S. K. Kearns, R. Leimkuehler and I. Rogova",
        "https://www.fulcrum.org/downloads/6w924g26x",
        "book", "advanced", 611,
        "Use the finding-aids, personal-records and primary-source analysis chapters; adapt archival workflows to Nigerian repositories and holdings.",
        "peer-reviewed open-access archival research handbook", "free",
        "Free direct PDF under CC BY-NC-SA 4.0; preserve attribution and ShareAlike terms for any permitted noncommercial adaptation.",
        "Publisher PDF opened; contents, open-access description and CC BY-NC-SA 4.0 license checked.",
        region="global",
        source_url="https://newprairiepress.org/ebooks/55/",
    ),
]


NEW_RESOURCE_AREAS = {
    "d078-role-noun-css211-crime-courseware": {AREA_IDS["sociology"], AREA_IDS["psychology"]},
    "d078-role-noun-css211-crime-video": {AREA_IDS["sociology"], AREA_IDS["psychology"]},
    "d078-role-unn-social-work-modules": {AREA_IDS["social_research"]},
    "d078-role-noun-ehs319-demography-courseware": {AREA_IDS["human_geography"]},
    "d078-role-noun-css134-geography-courseware": {AREA_IDS["human_geography"]},
    "d078-role-noun-pad810-policy-courseware": {AREA_IDS["politics"], AREA_IDS["economics"]},
    "d078-role-unn-sociology-anthropology-modules": {AREA_IDS["sociology"], AREA_IDS["psychology"]},
    "d078-role-national-archives-research-portal": {AREA_IDS["human_geography"], AREA_IDS["sociology"]},
    "d078-role-bcg-genealogical-proof-standard": {AREA_IDS["human_geography"], AREA_IDS["sociology"]},
    "d078-role-archives-primary-sources-handbook": {AREA_IDS["human_geography"], AREA_IDS["sociology"]},
}

EXCLUDED_RESOURCE_IDS_BY_TARGET = {
    "role:D078:19:anthropologist": {"d078-area-noun-css132-ethnography-video"},
    "role-task:d078:anthropologist": {"d078-area-noun-css132-ethnography-video"},
}
REQUIRED_RESOURCE_IDS_BY_TARGET = {
    "role:D078:19:anthropologist": {"d078-b21-observation-ethnography-uva-intro"},
    "role-task:d078:anthropologist": {"d078-b21-observation-ethnography-uva-intro"},
    "role-task:d078:genealogist": {
        "d078-b10-archive-udc-primary-source-video",
        "d078-b10-archive-noun-ethics-policy",
        "d078-role-national-archives-research-portal",
        "d078-role-bcg-genealogical-proof-standard",
        "d078-role-archives-primary-sources-handbook",
    },
}


def _tokens(value: str) -> set[str]:
    return {word for word in re.findall(r"[a-z0-9]+", value.casefold()) if len(word) > 2 and word not in STOPWORDS}


def _area_resource_catalog() -> dict[str, list[dict[str, Any]]]:
    by_area: dict[str, dict[str, dict[str, Any]]] = {}
    for ledger_path in AUDIT_DIR.glob("d078_area_resource_enrichment_*.json"):
        ledger = _read_json(ledger_path)
        area_id = str(ledger.get("area_id") or "")
        if not area_id or ledger.get("status") != "locally_prepared_not_live":
            continue
        area_resources = by_area.setdefault(area_id, {})
        for resource in ledger.get("resources") or []:
            area_resources.setdefault(str(resource["id"]), resource)
    return {area_id: list(resources.values()) for area_id, resources in by_area.items()}


def _score(resource: dict[str, Any], target: dict[str, Any], role_slug: str) -> int:
    provenance = resource.get("sourceProvenance") or {}
    material = " ".join(str(resource.get(key) or "") for key in ("targetName", "provider", "mediaType"))
    material += " " + str(provenance.get("locator") or "")
    overlap = len(_tokens(target["target_name"]) & _tokens(material))
    role_overlap = len(ROLE_HINTS.get(role_slug, set()) & _tokens(material))
    return overlap + 2 * role_overlap


def _pick_resources(target: dict[str, Any], area_pool: dict[str, list[dict[str, Any]]], domain_pool: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    area_ids = set(target["area_ids"])
    role_id = str(target.get("role_id") or (target.get("role_ids") or [""])[0])
    role_slug = role_id.rsplit(":", 1)[-1]
    candidates: dict[str, dict[str, Any]] = dict(domain_pool)
    for area_id in area_ids:
        for resource in area_pool.get(area_id, []):
            candidates.setdefault(str(resource["id"]), resource)
    for resource in NEW_RESOURCES:
        if NEW_RESOURCE_AREAS[resource["id"]] & area_ids:
            candidates.setdefault(str(resource["id"]), resource)

    excluded_ids = EXCLUDED_RESOURCE_IDS_BY_TARGET.get(str(target["target_id"]), set())
    candidates = {resource_id: resource for resource_id, resource in candidates.items() if resource_id not in excluded_ids}

    ranked = sorted(
        candidates.values(),
        key=lambda resource: (
            -_score(resource, target, role_slug),
            0 if resource.get("region") == "nigeria" else 1,
            str(resource.get("id") or ""),
        ),
    )
    selected_ids = REQUIRED_RESOURCE_IDS_BY_TARGET.get(str(target["target_id"]), set())
    if not selected_ids.issubset(candidates):
        raise ValueError(f"Required role resources are missing for {target['target_id']}: {sorted(selected_ids - set(candidates))}")
    selected: list[dict[str, Any]] = [candidates[resource_id] for resource_id in sorted(selected_ids)]

    def add_best(predicate) -> None:
        for resource in ranked:
            resource_id = str(resource["id"])
            if resource_id not in selected_ids and predicate(resource):
                selected.append(resource)
                selected_ids.add(resource_id)
                return

    if len(selected) < 5:
        add_best(lambda resource: resource.get("region") == "nigeria")
    for _ in range(3):
        if len(selected) >= 5:
            break
        existing_media = {resource.get("mediaType") for resource in selected}
        if len(existing_media) >= 3:
            break
        add_best(lambda resource: resource.get("mediaType") not in existing_media)
    if len(selected) < 5 and len({resource.get("learningLevel") for resource in selected}) < 2:
        existing_levels = {resource.get("learningLevel") for resource in selected}
        add_best(lambda resource: resource.get("learningLevel") not in existing_levels)
    for resource in ranked:
        if len(selected) >= 5:
            break
        resource_id = str(resource["id"])
        if resource_id not in selected_ids:
            selected.append(resource)
            selected_ids.add(resource_id)
    return selected


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    domain_inventory = _read_json(AUDIT_DIR / "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json")
    graph = _read_json(AUDIT_DIR / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json")
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Role/task batch requires a frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0:
        raise ValueError("Role/task batch requires terminal domain closure")
    if inventory.get("area_gate", {}).get("status") != "closed_area_resource_link_inventory" or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Role/task batch requires terminal area closure")

    domain_pool = _domain_resource_catalog(domain_inventory)
    area_pool = _area_resource_catalog()
    wanted_kinds = {"role", "role_task_family"}
    targets = [row for row in inventory["targets"] if row["source_node_kind"] in wanted_kinds]
    if len(targets) != 38:
        raise ValueError(f"Role/task batch denominator changed: expected 38, found {len(targets)}")
    selected_new_ids: set[str] = set()
    ledger_targets = []
    counts_by_kind = Counter()
    for target in targets:
        selected = _pick_resources(target, area_pool, domain_pool)
        media_types = {resource.get("mediaType") for resource in selected}
        levels = {resource.get("learningLevel") for resource in selected}
        if len(selected) < 3 or len(media_types) < 3 or len(levels) < 2:
            raise ValueError(f"Unable to build a diverse bundle for {target['target_id']}: {media_types}, {levels}")
        if not any(resource.get("region") == "nigeria" for resource in selected):
            raise ValueError(f"No Nigeria-specific source selected for {target['target_id']}")
        for resource in selected:
            if resource["id"] in {row["id"] for row in NEW_RESOURCES}:
                selected_new_ids.add(resource["id"])
        ledger_targets.append({
            "target_id": target["target_id"],
            "target_name": target["target_name"],
            "role_ids": target["role_ids"],
            "area_ids": target["area_ids"],
            "quality_review_status": "closed",
            "quality_reviewed_on": (
                "2026-12-29"
                if target["target_id"] in EXCLUDED_RESOURCE_IDS_BY_TARGET
                else "2026-12-09"
            ),
            "nigeria_context_required": True,
            "resource_links": [
                {
                    "resource_id": resource["id"],
                    "locator": str((resource.get("sourceProvenance") or {}).get("locator") or "").strip(),
                }
                for resource in selected
            ],
        })
        counts_by_kind[target["source_node_kind"]] += 1

    if selected_new_ids != {resource["id"] for resource in NEW_RESOURCES}:
        missing = sorted({resource["id"] for resource in NEW_RESOURCES} - selected_new_ids)
        raise ValueError(f"Directly verified role materials were not assigned to a matching target: {missing}")

    ledger = {
        "schema_version": 1,
        "batch_id": "D078_ROLE_AND_TASK_RESOURCE_ENRICHMENT_2026_12_09_BATCH1",
        "content_scope": "resource_links_only",
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed",
        "superseded_resource_ids_by_target": {
            target_id: sorted(resource_ids)
            for target_id, resource_ids in EXCLUDED_RESOURCE_IDS_BY_TARGET.items()
        },
        "target_count": len(ledger_targets),
        "target_count_by_source_node_kind": dict(sorted(counts_by_kind.items())),
        "resource_standard": {
            "minimum_links_per_target": 3,
            "minimum_distinct_media_types": 3,
            "minimum_distinct_learning_levels": 2,
            "nigeria_specific_source_required": True,
            "all_targets_have_source_locator": True,
        },
        "sources_reused_from": [
            "terminal D078 domain resource catalog, 115/115 targets closed",
            "terminal D078 area resource ledgers, 201/201 targets closed",
            "official NOUN and UNN courseware/course-module/video/archives pages opened on 2026-12-09",
        ],
        "targets": ledger_targets,
        "resources": NEW_RESOURCES,
    }
    return ledger


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "batch_id": ledger["batch_id"],
        "target_count": ledger["target_count"],
        "target_count_by_source_node_kind": ledger["target_count_by_source_node_kind"],
        "resource_count": len(ledger["resources"]),
        "attachment_count": sum(len(target["resource_links"]) for target in ledger["targets"]),
        "output": str(OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
