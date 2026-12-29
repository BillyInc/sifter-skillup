from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import AUDIT_DIR, GRAPH_PATH, ROLE_INVENTORY_PATH, _role_resource_catalog


OUTPUT_PATH = AUDIT_DIR / "d078_role_resource_enrichment_2026_12_09_batch1.json"
ACCESS_DATE = "2026-12-29"
RESOURCE = {
    "id": "d078-role-social-research-durham-intro-video",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "What are social research methods?",
    "provider": "Durham University",
    "region": "global",
    "accessType": "free",
    "mediaType": "video",
    "learningLevel": "beginner",
    "sequenceOrder": 8,
    "url": "https://www.youtube.com/watch?v=kLJ8fz8b3Rw",
    "sourceUrl": "https://dur.ac.uk/departments/academic/sociology/postgraduate-study/taught/ma-social-research-methods/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "durham-social-research-methods-introduction-video",
        "source_type": "university social-research-methods introductory video",
        "locator": "Use the embedded 'What are social research methods?' video as a short starting point. Durham describes its graduates introducing how quantitative and qualitative methods tackle complex problems; move to the Nigerian methods, ethics and social-work resources already attached to these targets for local application.",
        "access_terms": "Public Durham University YouTube video; playback, captions, duration and regional availability can vary. Watch at source; do not rehost.",
        "accessed_on": ACCESS_DATE,
        "verification_status": "Durham_University_programme_page_and_official_YouTube_channel_listing_checked_for_video_identity_and_topic;_player_playback_not_independently_tested",
    },
}

TARGET_LINKS = {
    "role:D078:8:social-work-researcher": "Begin with this short overview of what social research methods are and how quantitative and qualitative approaches help investigate complex problems. It is not social-work-specific or Nigerian; follow it with the Nigerian social-work, ethics and evaluation references already in this bundle.",
    "role-task:d078:social-work-researcher": "Start with this short overview of social-research methods, then compare the approaches with the Nigerian social-work and evaluation materials already linked here. It is an orientation, not a fieldwork or professional-practice qualification.",
}

RESOURCE_ORDER_BY_TARGET = {
    "role:D078:8:social-work-researcher": {
        "d078-role-social-research-durham-intro-video": 10,
        "d078-role-unn-social-work-modules": 20,
        "d078-b14-evaluation-ondo-manual": 30,
        "d078-b14-evaluation-naca-case": 40,
        "d078-area-sre-unicef-nigeria-gep3-final-evaluation": 50,
        "d078-method3-evaluation-magenta-book": 60,
    },
    "role-task:d078:social-work-researcher": {
        "d078-role-social-research-durham-intro-video": 10,
        "d078-b10-mixed-ncrm-slides": 20,
        "d078-role-unn-social-work-modules": 30,
        "d078-b10-case-ncrm-community-design": 40,
        "d078-b27-plos-nigeria-ml": 50,
        "d078-method3-evaluation-magenta-book": 60,
    },
}


def build_batch() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    ledger = _read_json(OUTPUT_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Social-work research batch requires the frozen role target denominator")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    for target_id, source_node_kind in {
        "role:D078:8:social-work-researcher": "role",
        "role-task:d078:social-work-researcher": "role_task_family",
    }.items():
        if target_id not in inventory_by_id or inventory_by_id[target_id].get("source_node_kind") != source_node_kind:
            raise ValueError(f"Unexpected frozen target identity or kind: {target_id}")

    catalog = _role_resource_catalog(graph)
    for ledger_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        if ledger_path.resolve() == OUTPUT_PATH.resolve():
            continue
        prior = _read_json(ledger_path)
        for resource in prior.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Prior role resource ID has conflicting URLs: {resource_id}")
            catalog.setdefault(resource_id, resource)

    if RESOURCE["id"] in catalog or RESOURCE["url"] in {str(row.get("url") or "") for row in catalog.values()}:
        raise ValueError("Social-work research video ID or URL is already in the D078 catalog")

    targets = {str(row["target_id"]): row for row in ledger.get("targets") or []}
    if not set(TARGET_LINKS).issubset(targets):
        raise ValueError("Social-work targets must remain in their original role-resource batch")
    for target_id, locator in TARGET_LINKS.items():
        target = targets[target_id]
        expected = inventory_by_id[target_id]
        if target.get("target_name") != expected.get("target_name"):
            raise ValueError(f"Social-work target name changed: {target_id}")
        links = target.get("resource_links") or []
        existing = [link for link in links if link.get("resource_id") == RESOURCE["id"]]
        if existing:
            if len(existing) != 1 or existing[0].get("locator") != locator:
                raise ValueError(f"Conflicting social-work video link: {target_id}")
        else:
            links.append({"resource_id": RESOURCE["id"], "locator": locator})
        sequence_orders = RESOURCE_ORDER_BY_TARGET[target_id]
        if {link.get("resource_id") for link in links} != set(sequence_orders):
            raise ValueError(f"Social-work research resource set changed: {target_id}")
        for link in links:
            link["sequence_order"] = sequence_orders[str(link["resource_id"])]
        target["resource_links"] = sorted(links, key=lambda link: link["sequence_order"])
        target["quality_review_status"] = "closed"
        target["quality_reviewed_on"] = ACCESS_DATE

    existing_resource = next((row for row in ledger.get("resources") or [] if row.get("id") == RESOURCE["id"]), None)
    if existing_resource:
        comparable_existing = dict(existing_resource)
        comparable_existing["sequenceOrder"] = RESOURCE["sequenceOrder"]
        if comparable_existing != RESOURCE:
            raise ValueError("Existing social-work video metadata conflicts with its reviewed source")
        ledger["resources"] = [RESOURCE if row.get("id") == RESOURCE["id"] else row for row in ledger["resources"]]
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
