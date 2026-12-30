from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_12_z9_spatial_urban_planning.json"
ACCESS_DATE = "2026-12-12"
BATCH_REVIEW_DATE = "2026-12-26"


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
        "d078-role-plan-noun-tpm105-practical-geography",
        "NOUN TPM 105: Introduction to Practical Geography",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/TPM105%20Introduction%20to%20Practical%20Geography%20PROF%20DUKIYA.%20Updated%20%281%29.pdf#page=1",
        "book", "beginner", 930,
        "Course units include map scales, image interpretation, thematic and population mapping, map digitisation, field orientation and map accuracy.",
        "official Nigerian university practical-geography courseware", "nigeria",
        "Public NOUN courseware for educational use; use as foundational map skills and pair with current GIS software documentation and current local planning instruments.",
        "Official NOUN PDF opened; course code, developer affiliation, map-analysis units and practical learning objectives checked.",
        source_url="https://nou.edu.ng/ecourseware-faculty-of-management-sc/",
    ),
    _resource(
        "d078-role-plan-noun-ehs413-urban-sustainable-development",
        "NOUN EHS 413: Urban Planning and Sustainable Development",
        "National Open University of Nigeria",
        "https://nou.edu.ng/coursewarecontent/EHS413.pdf#page=16",
        "book", "intermediate", 931,
        "Course modules cover planning history and theory, urban ecology, regional analysis, urban growth, design, land-use policy and planning in an African environment.",
        "official Nigerian university urban-planning courseware", "nigeria",
        "Public NOUN courseware for educational use; course material is a learning text, not a current substitute for planning law, policy or professional registration requirements.",
        "Official NOUN courseware opened; course aim, African planning context, urban/regional analysis units and land-use-policy unit checked.",
        source_url="https://nou.edu.ng/ecourseware-faculty-of-sciences/",
    ),
    _resource(
        "d078-role-plan-nigeria-nudp-revised-2023",
        "Nigeria National Urban Development Policy (revised 2023; FEC-approved 2025)",
        "Federal Ministry of Housing and Urban Development, Federal Republic of Nigeria",
        "https://www.fmhud.gov.ng/themes/front_end_themes_01/images/download/25060893318.pdf#page=10",
        "document", "advanced", 932,
        "Policy framework for sustainable urbanisation and coordinated planning; use its urban context, planning pillars, implementation framework and land-use/transport policies.",
        "official current Nigerian national urban-development policy", "nigeria",
        "Public Federal Ministry policy PDF. The revised policy was approved by FEC in June 2025 and replaces the 2012 edition; confirm later circulars and applicable state/FCT instruments for operational decisions.",
        "Official Ministry approval announcement and direct policy PDF opened; revised-policy title, 2023 revision and June 2025 approval/replacement statement checked.",
        source_url="https://fmhud.gov.ng/read/3544",
    ),
    _resource(
        "d078-role-plan-unhabitat-city-leaders-guide",
        "UN-Habitat: Urban Planning for City Leaders",
        "United Nations Human Settlements Programme (UN-Habitat)",
        "https://unhabitat.org/sites/default/files/download-manager-files/1403615306wpdm_Urban%20Planning%20for%20City%20Leaders.pdf#page=16",
        "book", "intermediate", 933,
        "Free practical guide to urban-planning instruments, city growth, infrastructure, public space and implementation; use with the newer Nigerian NUDP for local policy.",
        "official UN-Habitat urban-planning guide", "global",
        "Free UN-Habitat PDF, second edition dated 2013; global guidance, not Nigerian law or a substitute for current national/local policy.",
        "Official UN-Habitat publication page and direct PDF opened; edition, intended audience, planning scope and publication date checked.",
        source_url="https://unhabitat.org/urban-planning-for-city-leaders-0",
    ),
    _resource(
        "d078-role-plan-unhabitat-planned-urbanization-video",
        "UN-Habitat: Principles of Planned Urbanization",
        "United Nations Human Settlements Programme (UN-Habitat)",
        "https://www.youtube.com/watch?v=MFHAGrCKAzk",
        "video", "beginner", 934,
        "Introductory lecture explains rules and regulations, urban design and financial planning as linked parts of planned urbanization.",
        "official UN-Habitat urban-planning lecture video", "global",
        "Public YouTube lecture is free to watch, subject to platform availability and standard platform terms; playback was not independently verified.",
        "UN-Habitat channel attribution, video title and indexed lecture description checked; playback was not independently verified.",
    ),
    _resource(
        "d078-role-plan-unhabitat-compact-cities-video",
        "UN-Habitat: Compact, Integrated and Connected Cities",
        "United Nations Human Settlements Programme (UN-Habitat)",
        "https://www.youtube.com/watch?v=9Y9Run_COnI",
        "video", "intermediate", 935,
        "Lecture covers city-region planning, planned extensions, density, infrastructure, urban policy and approaches to sprawl and segregation.",
        "official UN-Habitat urban and regional planning lecture video", "global",
        "Public YouTube lecture is free to watch, subject to platform availability and standard platform terms; playback was not independently verified.",
        "UN-Habitat lecture page and indexed video metadata opened; speaker, planning topics and associated guide checked; playback was not independently verified.",
        source_url="https://unhabitat.org/on-compact-integrated-connected-cities-raf-tuts-un-habitat",
    ),
    _resource(
        "d078-role-plan-plac-nigerian-urban-regional-planning-act",
        "Nigerian Urban and Regional Planning Act 1992: planning-framework text",
        "Policy and Legal Advocacy Centre (PLAC), Laws of Nigeria repository",
        "https://lawsofnigeria.placng.org/print.php?sn=394",
        "document", "advanced", 936,
        "Text identifies federal, state and local plan types and planning institutions; consult relevant state/FCT laws and verify current amendments before operational use.",
        "Nigerian statutory text in a public legal repository", "nigeria",
        "Public text hosted by PLAC, not the official gazette. The Act is dated 1992; amendment, implementation and state/FCT applicability must be independently verified. Not legal advice.",
        "PLAC Laws of Nigeria page opened; statutory title/date, plan tiers and disclaimer-worthy hosting/status limitations recorded.",
    ),
]


TARGET_LINKS: dict[str, list[tuple[str, str]]] = {
    "role-item:6:spatial-planning-optional": [
        ("d078-role-plan-noun-tpm105-practical-geography", "Start with practical map reading, thematic mapping, digitisation and spatial accuracy."),
        ("d078-role-plan-noun-ehs413-urban-sustainable-development", "Connect spatial analysis to urban growth, land use and sustainable African urban development."),
        ("d078-role-plan-nigeria-nudp-revised-2023", "Study Nigeria's current national urban policy and its coordinated spatial/land-use planning frame."),
        ("d078-spatial-ucdavis-tutorial", "Practise introductory QGIS mapping and spatial analysis with an open tutorial."),
        ("d078-spatial-qgis-training-manual", "Advance to the official QGIS training manual for reproducible spatial-analysis workflows."),
        ("d078-spatial-cessda-video", "Watch a social-science QGIS workshop that links spatial data and research questions."),
        ("d078-role-plan-unhabitat-planned-urbanization-video", "Use a short lecture to connect spatial planning with regulation, design and finance."),
        ("d078-role-plan-unhabitat-city-leaders-guide", "Extend from mapping to urban planning instruments and city-level implementation."),
    ],
    "role-item:50:urban-planning-optional": [
        ("d078-b52-human-geography-qgis-download", "Use free QGIS as a no-cost alternative for comparable spatial-analysis practice."),
        ("d078-b52-human-geography-qgis-training-manual-44", "Follow the free exercises from mapping basics through spatial analysis."),
        ("d078-b52-human-geography-qgis-user-guide-44", "Use the raster-data and processing sections for the equivalent open workflow."),
        ("d078-role-plan-noun-tpm105-practical-geography", "Build map and settlement-pattern reading skills before planning decisions."),
        ("d078-role-plan-noun-ehs413-urban-sustainable-development", "Study urban growth, regional analysis, sustainable design and land-use policy in an African context."),
        ("d078-role-plan-nigeria-nudp-revised-2023", "Use the revised Nigerian policy as the current national urban-planning framework."),
        ("d078-role-plan-unhabitat-planned-urbanization-video", "Begin with the planning principles lecture on rules, design and finance."),
        ("d078-role-plan-unhabitat-city-leaders-guide", "Use the free guide for city growth, planning instruments and implementation practice."),
        ("d078-role-plan-unhabitat-compact-cities-video", "Explore city-region planning, planned extensions and compact connected growth."),
        ("d078-role-plan-plac-nigerian-urban-regional-planning-act", "Consult the Nigerian planning-law text for plan tiers; verify current state/FCT instruments."),
    ],
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Planning batch requires the frozen role target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0 or inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Planning batch cannot precede terminal domain and area closure")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    if not set(TARGET_LINKS).issubset(inventory_by_id):
        raise ValueError("Planning batch target is outside the frozen role denominator")
    if any(inventory_by_id[target_id].get("source_node_kind") != "role_item_candidate" for target_id in TARGET_LINKS):
        raise ValueError("Planning batch can close role-item candidates only")

    batch_id = "D078_ROLE_RESOURCE_ENRICHMENT_2026_12_12_SPATIAL_URBAN_PLANNING"
    coverage = _read_json(AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json")
    open_target_ids = set(coverage.get("open_target_ids") or [])
    closed_by_this_batch = {
        str(row.get("target_id") or "")
        for row in coverage.get("closed_target_records") or []
        if row.get("batch_id") == batch_id
    }
    if not set(TARGET_LINKS).issubset(open_target_ids | closed_by_this_batch):
        raise ValueError("Planning batch includes a target that is not open in current role coverage")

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
        raise ValueError("Planning batch repeats an existing or duplicate resource ID")
    if len(resource_urls) != len(set(resource_urls)) or set(resource_urls).intersection(existing_urls):
        raise ValueError("Planning batch repeats an existing or duplicate source URL")

    available = set(catalog) | set(resource_ids)
    missing = sorted({resource_id for links in TARGET_LINKS.values() for resource_id, _ in links} - available)
    if missing:
        raise ValueError(f"Planning batch references unknown resources: {missing}")

    resources_by_id = dict(catalog)
    resources_by_id.update({resource["id"]: resource for resource in RESOURCES})
    ledger_targets = []
    for target_id, links in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        linked_resources = [resources_by_id[resource_id] for resource_id, _ in links]
        if len({resource["mediaType"] for resource in linked_resources}) < 3:
            raise ValueError(f"Planning bundle has fewer than three media types: {target_id}")
        if len({resource["learningLevel"] for resource in linked_resources}) < 2:
            raise ValueError(f"Planning bundle has fewer than two learning levels: {target_id}")
        if not any(resource["region"] == "nigeria" for resource in linked_resources):
            raise ValueError(f"Planning bundle has no Nigerian source: {target_id}")
        if any(not locator.strip() or len(locator) > 130 for _, locator in links):
            raise ValueError(f"Planning bundle has an empty or overlength locator: {target_id}")
        ledger_targets.append({
            "target_id": target_id,
            "target_name": expected["target_name"],
            "role_ids": expected["role_ids"],
            "area_ids": expected["area_ids"],
            "quality_review_status": "closed",
            "quality_reviewed_on": BATCH_REVIEW_DATE,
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
        raise ValueError(f"Planning batch contains unused sources: {sorted(set(resource_ids) - used_new_ids)}")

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
            "closed D078 human-geography area QGIS/social-data resources",
            "official Federal Ministry of Housing and Urban Development policy",
            "NOUN courseware and UN-Habitat open planning resources",
            "PLAC Laws of Nigeria repository (status caveat retained)",
        ],
        "targets": ledger_targets,
        "resources": RESOURCES,
        "superseded_resource_ids_by_target": {
            "role-item:50:urban-planning-optional": ["d078-area-human-geography-arcgis-spatial-analyst"],
        },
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
