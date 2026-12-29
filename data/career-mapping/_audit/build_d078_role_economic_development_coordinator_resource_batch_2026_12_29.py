from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import (
    AUDIT_DIR,
    GRAPH_PATH,
    ROLE_INVENTORY_PATH,
    _role_resource_catalog,
)


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_09_batch1.json"
ACCESS_DATE = "2026-12-29"
TARGET_IDS = (
    "role:D078:17:economic-development-coordinator",
    "role-task:d078:economic-development-coordinator",
)

RESOURCES = [
    {
        "id": "d078-role-economic-development-worldbank-led-primer",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Local Economic Development Primer: introductory strategy and implementation guide",
        "provider": "World Bank",
        "region": "global",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "beginner",
        "sequenceOrder": 10,
        "url": "https://documents1.worldbank.org/curated/en/763491468313739403/pdf/337690REVISED0ENGLISH0led1primer.pdf#page=9",
        "sourceUrl": "https://documents1.worldbank.org/curated/en/763491468313739403/pdf/337690REVISED0ENGLISH0led1primer.pdf#page=9",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "worldbank-local-economic-development-primer",
            "source_type": "World Bank local economic development primer",
            "locator": "Start with the introduction to local economic development, then follow the five-stage strategy process. Later sections explain project action plans, responsible parties, performance measures and annual review.",
            "access_terms": "Free public PDF. The primer uses international examples and an older publication; use its planning concepts, not its examples as current Nigerian policy or data. The source states permission is not required for use; link to the original and do not alter the source.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "official_World_Bank_PDF_opened;_introductory_audience,_five_stage_process,_action_plan_and_monitoring_sections_checked",
        },
    },
    {
        "id": "d078-role-economic-development-arc-led-course-video",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Local Economic Development Course: rural markets and value-chain examples",
        "provider": "ARC South Africa",
        "region": "global",
        "accessType": "free",
        "mediaType": "video",
        "learningLevel": "beginner",
        "sequenceOrder": 20,
        "url": "https://www.youtube.com/watch?v=Txk-77P4CPI",
        "sourceUrl": "https://www.youtube.com/watch?v=Txk-77P4CPI",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "arc-south-africa-local-economic-development-course-video",
            "source_type": "Agricultural Research Council South Africa course video",
            "locator": "Introductory course video presenting five local-economic-development interventions through rural-market and value-chain cases, including South African and Ghanaian examples.",
            "access_terms": "Public YouTube video; playback, captions, duration and regional availability can vary. Examples are not Nigerian evidence or policy. Watch at source; do not rehost.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "YouTube_listing_by_ARC_South_Africa_checked_for_title_publisher_and_course_description;_player_playback_not_independently_tested",
        },
    },
    {
        "id": "d078-role-economic-development-kano-planning-budget-guideline",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Kano State Local Government Planning and Budget Guideline",
        "provider": "Kano State Government, Nigeria",
        "region": "nigeria",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "intermediate",
        "sequenceOrder": 30,
        "url": "https://mlgca.kn.gov.ng/wp-content/uploads/2025/03/Kano-State-LG-Planning-and-Budget-Manual-and-Guideline.pdf#page=18",
        "sourceUrl": "https://mlgca.kn.gov.ng/wp-content/uploads/2025/03/Kano-State-LG-Planning-and-Budget-Manual-and-Guideline.pdf#page=18",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "kano-state-local-government-planning-budget-guideline",
            "source_type": "Kano State local-government planning and budget guideline",
            "locator": "Read sections 2.3 and 2.5 on development plans, outcomes, assigned responsibilities, performance monitoring and annual review; use section 4 for plan-preparation steps.",
            "access_terms": "Free public PDF hosted by Kano State Government. The document is Kano-specific and contains draft wording in portions; verify its current status and applicable state/LGA rules before operational use. No separate reuse licence was verified; link to the source and do not rehost.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "Kano_State_Government_PDF_opened;_local_development_planning,_M_and_E_and_annual_review_sections_checked;_draft_wording_noted",
        },
    },
    {
        "id": "d078-role-economic-development-cped-leeds-methodology",
        "domainId": "D078",
        "ownershipScope": "domain",
        "reviewStatus": "approved_guidance_v1",
        "resourceType": "skill_learning",
        "targetName": "Participatory formulation of Local Economic Empowerment and Development Strategies in Nigerian LGAs",
        "provider": "Centre for Population and Environmental Development (CPED), with UNDP-commissioned work described in the publication",
        "region": "nigeria",
        "accessType": "free",
        "mediaType": "document",
        "learningLevel": "intermediate",
        "sequenceOrder": 40,
        "url": "https://cped.org.ng/wp-content/uploads/2017/06/CPED-Monograph-Series-No.-1-Methodology-for-the-Participatory-Formulation-of-Local-Economic-Empowerment-Development-Strategy-LEEDS-in-Local-Government-Areas-in-Nigeria.pdf#page=9",
        "sourceUrl": "https://cped.org.ng/wp-content/uploads/2017/06/CPED-Monograph-Series-No.-1-Methodology-for-the-Participatory-Formulation-of-Local-Economic-Empowerment-Development-Strategy-LEEDS-in-Local-Government-Areas-in-Nigeria.pdf#page=9",
        "sourceConfidence": "high",
        "dataState": "source_backed",
        "sourceProvenance": {
            "source_id": "cped-participatory-leeds-methodology-nigeria",
            "source_type": "Nigerian local economic development methodology monograph",
            "locator": "Sections 1.4 and 2 introduce participatory LEEDS formulation and the coordinating team; later sections cover information gathering, analysis, planning and community participation.",
            "access_terms": "Free public PDF hosted by CPED. This is a historical methodology that refers to older NEEDS/SEEDS frameworks; use it for participatory planning methods, not as current national policy. Confirm present legal and planning requirements locally. No separate reuse licence was verified; link to the source and do not rehost.",
            "accessed_on": ACCESS_DATE,
            "verification_status": "CPED_PDF_opened;_Nigerian_LGA_scope,_coordinating_team_and_participatory_method_sections_checked;_historical_policy_context_noted",
        },
    },
]

NEW_RESOURCE_LINK_LOCATORS = {
    "role:D078:17:economic-development-coordinator": {
        "d078-role-economic-development-worldbank-led-primer": "Begin with the LED planning cycle, then study how a coordinator turns projects into assigned action plans and progress measures.",
        "d078-role-economic-development-arc-led-course-video": "Observe local-market and value-chain intervention cases; adapt them rather than copying the South African/Ghanaian examples.",
        "d078-role-economic-development-kano-planning-budget-guideline": "Use this Kano example for coordinating plans, responsibilities, indicators and annual reviews; verify current local rules.",
        "d078-role-economic-development-cped-leeds-methodology": "Study the Nigerian LGA participatory method and coordinating-team role; its policy references are historical.",
    },
    "role-task:d078:economic-development-coordinator": {
        "d078-role-economic-development-worldbank-led-primer": "Use the primer to connect local diagnosis, strategy, project action plans, named owners, measures and annual progress review.",
        "d078-role-economic-development-arc-led-course-video": "Identify local-market/value-chain interventions and actors; South African/Ghanaian cases are not Nigerian evidence.",
        "d078-role-economic-development-kano-planning-budget-guideline": "Follow the Nigerian example from baseline and priorities through costed plans, assigned implementers and results monitoring.",
        "d078-role-economic-development-cped-leeds-methodology": "Use LEEDS to plan information gathering, stakeholder coordination and community review; confirm current rules.",
    },
}

RESOURCE_ORDER = {
    "d078-role-economic-development-worldbank-led-primer": 10,
    "d078-role-economic-development-arc-led-course-video": 20,
    "d078-role-economic-development-kano-planning-budget-guideline": 30,
    "d078-role-economic-development-cped-leeds-methodology": 40,
    "d078-area-pol-stanford-solving-public-policy-problems-course": 50,
    "d078-area-pol-stanford-policy-evaluation-video": 60,
    "d078-b14-par-katsina-toolkit": 70,
    "d078-area-pol-oecd-citizen-participation-guidelines": 80,
    "d078-area-pol-oecd-regulatory-impact-assessment": 90,
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    ledger = _read_json(OUTPUT_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Economic-development resource batch requires the frozen role denominator")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    expected_kinds = {
        "role:D078:17:economic-development-coordinator": "role",
        "role-task:d078:economic-development-coordinator": "role_task_family",
    }
    for target_id, expected_kind in expected_kinds.items():
        expected = inventory_by_id.get(target_id)
        if expected is None or expected.get("source_node_kind") != expected_kind:
            raise ValueError(f"Economic-development target is outside the frozen denominator: {target_id}")

    catalog = _role_resource_catalog(graph)
    for prior_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        if prior_path.resolve() == OUTPUT_PATH.resolve():
            continue
        prior = _read_json(prior_path)
        for resource in prior.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Prior role resource ID has conflicting URLs: {resource_id}")
            catalog.setdefault(resource_id, resource)

    own_resources = {str(row.get("id") or ""): row for row in ledger.get("resources") or []}
    known_urls = {str(row.get("url") or "") for row in catalog.values()}
    known_urls.update(str(row.get("url") or "") for row in own_resources.values())
    for resource in RESOURCES:
        resource_id = str(resource["id"])
        existing = own_resources.get(resource_id)
        if existing:
            if existing != resource:
                raise ValueError(f"Existing economic-development source metadata changed: {resource_id}")
            continue
        if resource_id in catalog or resource["url"] in known_urls:
            raise ValueError(f"Economic-development source ID or URL is already catalogued: {resource_id}")
        own_resources[resource_id] = resource
        known_urls.add(str(resource["url"]))

    targets = {str(row["target_id"]): row for row in ledger.get("targets") or []}
    if not set(TARGET_IDS).issubset(targets):
        raise ValueError("Economic-development targets must remain in their original role-resource ledger")

    expected_resource_ids = set(RESOURCE_ORDER)
    for target_id in TARGET_IDS:
        target = targets[target_id]
        expected = inventory_by_id[target_id]
        if target.get("target_name") != expected.get("target_name"):
            raise ValueError(f"Economic-development target name changed: {target_id}")
        if target.get("nigeria_context_required") is not True:
            raise ValueError(f"Economic-development target lost its Nigeria-context requirement: {target_id}")
        links = {str(link.get("resource_id") or ""): link for link in target.get("resource_links") or []}
        if len(links) != len(target.get("resource_links") or []):
            raise ValueError(f"Economic-development target repeats a resource: {target_id}")
        for resource_id, locator in NEW_RESOURCE_LINK_LOCATORS[target_id].items():
            links[resource_id] = {"resource_id": resource_id, "locator": locator}
        if set(links) != expected_resource_ids:
            raise ValueError(f"Economic-development target resource set changed: {target_id}")
        for resource_id, link in links.items():
            link["sequence_order"] = RESOURCE_ORDER[resource_id]
        target["resource_links"] = sorted(links.values(), key=lambda link: link["sequence_order"])
        target["quality_review_status"] = "closed"
        target["quality_reviewed_on"] = ACCESS_DATE

    ledger["resources"] = [
        own_resources[resource_id]
        for resource_id in sorted(own_resources)
    ]
    return ledger


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "target_count": ledger["target_count"],
        "updated_target_ids": list(TARGET_IDS),
        "resource_ids_added": [resource["id"] for resource in RESOURCES],
        "resource_count_in_original_ledger": len(ledger["resources"]),
        "output": str(OUTPUT_PATH.relative_to(Path.cwd())).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
