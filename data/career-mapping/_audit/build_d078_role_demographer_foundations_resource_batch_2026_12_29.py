from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_09_batch1.json"
ACCESS_DATE = "2026-12-29"
RESOURCE = {
    "id": "d078-role-demography-nptel-introduction-video",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "Introduction to Population Studies: NPTEL lecture",
    "provider": "NPTEL / Indian Institute of Technology Kanpur",
    "region": "global",
    "accessType": "free",
    "mediaType": "video",
    "learningLevel": "beginner",
    "sequenceOrder": 8,
    "url": "https://www.youtube.com/watch?v=JaTSCDxnnEY",
    "sourceUrl": "https://nptel.ac.in/courses/109104150/lesson/55284",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "nptel-population-studies-lecture-1-introduction",
        "source_type": "university population-studies lecture",
        "locator": "Week 1, Lecture 1, Introduction to Population Studies (32:14). Use this as an initial overview of population studies and its social-science framing; the course includes India-specific examples, so continue with the Nigerian NOUN and population-data sources already attached to these targets.",
        "access_terms": "NPTEL offers free audit access to the lecture; the direct YouTube player is public. Availability, playback, captions and regional access can vary; do not rehost.",
        "accessed_on": ACCESS_DATE,
        "verification_status": "NPTEL_course_page_and_official_channel_listing_confirm_title_duration_instructor_and_free_audit_access;_player_playback_not_independently_tested",
    },
}

TARGET_LINKS = {
    "role:D078:24:demographer": "Start with this 32-minute introduction to population studies and what the field examines. Its examples are not Nigerian; use the Nigerian demography courseware and population sources in this bundle for local measures and interpretation.",
    "role-task:d078:demographer": "Use as the first orientation to population size, composition and change, then compare the concepts with Nigerian courseware and data already in this bundle. Do not treat the lecture's India examples as Nigerian estimates.",
}

RESOURCE_ORDER_BY_TARGET = {
    "role:D078:24:demographer": {
        "d078-role-demography-nptel-introduction-video": 10,
        "d078-b12-secondary-ndhs-report": 20,
        "d078-b12-secondary-ndhs-data-access": 30,
        "d078-role-noun-ehs319-demography-courseware": 40,
        "d078-area-human-geography-iom-nigeria-dtm-methodology": 50,
        "d078-area-human-geography-wpp2024-methodology": 60,
    },
    "role-task:d078:demographer": {
        "d078-role-demography-nptel-introduction-video": 10,
        "d078-b27-nbs-time-use": 20,
        "d078-role-noun-ehs319-demography-courseware": 30,
        "d078-role-noun-css134-geography-courseware": 40,
        "d078-area-human-geography-iom-nigeria-dtm-methodology": 50,
        "d078-area-human-geography-wpp2024-methodology": 60,
    },
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    ledger = _read_json(OUTPUT_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Demographer batch requires the frozen role target denominator")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    missing_targets = sorted(set(TARGET_LINKS) - set(inventory_by_id))
    if missing_targets:
        raise ValueError(f"Demographer batch target is outside the frozen denominator: {missing_targets}")
    expected_kinds = {"role:D078:24:demographer": "role", "role-task:d078:demographer": "role_task_family"}
    for target_id, expected_kind in expected_kinds.items():
        if inventory_by_id[target_id].get("source_node_kind") != expected_kind:
            raise ValueError(f"Unexpected demographer target kind for {target_id}")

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

    if RESOURCE["id"] in catalog:
        raise ValueError(f"Demographer resource ID already exists: {RESOURCE['id']}")
    if RESOURCE["url"] in {str(row.get("url") or "") for row in catalog.values()}:
        raise ValueError(f"Demographer resource URL already exists: {RESOURCE['url']}")

    ledger_targets = {str(row["target_id"]): row for row in ledger.get("targets") or []}
    if not set(TARGET_LINKS).issubset(ledger_targets):
        raise ValueError("Demographer targets must remain in their original role-resource batch")

    for target_id, locator in TARGET_LINKS.items():
        expected = inventory_by_id[target_id]
        target = ledger_targets[target_id]
        if target.get("target_name") != expected.get("target_name"):
            raise ValueError(f"Demographer target name changed: {target_id}")
        links = target.get("resource_links") or []
        existing = [link for link in links if link.get("resource_id") == RESOURCE["id"]]
        if existing:
            if len(existing) != 1 or existing[0].get("locator") != locator:
                raise ValueError(f"Demographer target has a conflicting NPTEL link: {target_id}")
        else:
            links.append({"resource_id": RESOURCE["id"], "locator": locator})
        sequence_orders = RESOURCE_ORDER_BY_TARGET[target_id]
        if {link.get("resource_id") for link in links} != set(sequence_orders):
            raise ValueError(f"Demographer resource set changed: {target_id}")
        for link in links:
            link["sequence_order"] = sequence_orders[str(link["resource_id"])]
        target["resource_links"] = sorted(links, key=lambda link: link["sequence_order"])
        target["quality_review_status"] = "closed"
        target["quality_reviewed_on"] = ACCESS_DATE

    resources = {str(row.get("id") or ""): row for row in ledger.get("resources") or []}
    existing_resource = resources.get(RESOURCE["id"])
    if existing_resource:
        comparable_existing = dict(existing_resource)
        comparable_existing["sequenceOrder"] = RESOURCE["sequenceOrder"]
        if comparable_existing != RESOURCE:
            raise ValueError("The existing demographer NPTEL resource record conflicts with the reviewed source")
        resources[RESOURCE["id"]] = RESOURCE
        ledger["resources"] = list(resources.values())
    else:
        ledger.setdefault("resources", []).append(RESOURCE)
    return ledger


def main() -> None:
    ledger = build_batch()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "batch_id": ledger["batch_id"],
        "target_count": ledger["target_count"],
        "resource_count": len(ledger["resources"]),
        "updated_target_ids": sorted(TARGET_LINKS),
        "new_resource_id": RESOURCE["id"],
        "output": str(OUTPUT_PATH.relative_to(Path.cwd())).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
