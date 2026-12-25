from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

LEDGER_PATH = Path(__file__).with_name("d078_domain_item_resource_enrichment_2026_11_19.json")
EXPECTED_NODE_ID = "domain-item:d078-spatial-social-analysis"


def load_domain_item_resource_ledger(ledger_path: Path = LEDGER_PATH) -> dict[str, Any]:
    return json.loads(ledger_path.read_text(encoding="utf-8"))


def _item_target_locators(ledger: dict[str, Any], resource_ids: list[str]) -> dict[str, list[str]]:
    locators_by_resource = {resource_id: [] for resource_id in resource_ids}
    target = ledger.get("target") or {}
    mappings = ledger.get("item_resource_mappings") or []
    matching_mappings = [
        mapping for mapping in mappings
        if isinstance(mapping, dict) and str(mapping.get("node_id") or "") == str(target.get("node_id") or "")
    ]
    if len(matching_mappings) != 1:
        raise ValueError("D078 item needs one target-specific resource-link mapping")
    for mapping in matching_mappings:
        if not isinstance(mapping, dict):
                raise ValueError("D078 item resource link must be an object")
        for reference in mapping.get("resources") or []:
            if not isinstance(reference, dict):
                raise ValueError("D078 item resource reference must be an object")
            resource_id = str(reference.get("resource_id") or "")
            if resource_id not in locators_by_resource:
                continue
            locator = str(reference.get("locator") or "").strip()
            if not locator:
                raise ValueError(f"D078 item resource link needs an exact locator: {resource_id}")
            if locator not in locators_by_resource[resource_id]:
                locators_by_resource[resource_id].append(locator)
    missing = [resource_id for resource_id, locators in locators_by_resource.items() if not locators]
    if missing:
        raise ValueError(f"D078 item bundle lacks target-specific locators: {missing}")
    return locators_by_resource


def apply_domain_item_resource_enrichment(
    graph: dict[str, Any], ledger_path: Path = LEDGER_PATH
) -> dict[str, Any]:
    ledger = load_domain_item_resource_ledger(ledger_path)
    target = ledger.get("target") or {}
    if ledger.get("status") != "locally_prepared_not_live":
        raise ValueError("D078 item resource ledger must remain explicitly local until deployment is verified")
    if target.get("item_key") != "d078-spatial-social-analysis":
        raise ValueError("D078 spatial-analysis item key changed")

    nodes = graph.get("nodes") or []
    matches = [node for node in nodes if isinstance(node, dict) and node.get("id") == EXPECTED_NODE_ID]
    if len(matches) != 1:
        raise ValueError(f"Expected exactly one {EXPECTED_NODE_ID} node, found {len(matches)}")
    node = matches[0]
    resources = ledger.get("resources")
    if not isinstance(resources, list) or not resources:
        raise ValueError("D078 spatial-analysis bundle needs at least one verified resource")

    resource_by_id: dict[str, dict[str, Any]] = {}
    resource_urls: set[str] = set()
    allowed_media = {"book", "document", "video", "course", "tutorial", "practice", "dataset", "software", "webpage"}
    allowed_levels = {"beginner", "intermediate", "advanced", "expert", "all_levels"}
    for resource in resources:
        if not isinstance(resource, dict):
            raise ValueError("D078 item resources must be objects")
        resource_id = str(resource.get("id") or "")
        url = str(resource.get("url") or "")
        if not resource_id or resource_id in resource_by_id:
            raise ValueError(f"Duplicate or missing D078 item resource id: {resource_id!r}")
        if not re.match(r"^https://", url) or url in resource_urls:
            raise ValueError(f"D078 item resource URL must be unique HTTPS: {url!r}")
        if resource.get("domainId") != "D078" or resource.get("ownershipScope") != "domain":
            raise ValueError(f"D078 item resource has incorrect owner: {resource_id}")
        if resource.get("reviewStatus") != "approved_guidance_v1" or resource.get("dataState") != "source_backed":
            raise ValueError(f"D078 item resource is not student-approved and source-backed: {resource_id}")
        if resource.get("mediaType") not in allowed_media or resource.get("learningLevel") not in allowed_levels:
            raise ValueError(f"D078 item resource has an invalid media or learning level: {resource_id}")
        if not resource.get("sequenceOrder"):
            raise ValueError(f"D078 item resource needs sequence order: {resource_id}")
        provenance = resource.get("sourceProvenance")
        if not isinstance(provenance, dict) or not all(provenance.get(field) for field in (
            "source_id", "locator", "access_terms", "accessed_on", "verification_status",
        )):
            raise ValueError(f"D078 item resource has incomplete provenance: {resource_id}")
        resource_by_id[resource_id] = resource
        resource_urls.add(url)

    if not any(resource.get("region") == "nigeria" for resource in resources):
        raise ValueError("D078 spatial-analysis bundle needs Nigerian-context material")

    target_locators = _item_target_locators(ledger, list(resource_by_id))
    node["resources"] = [
        {
            **resource,
            "sourceProvenance": {
                **(resource.get("sourceProvenance") or {}),
                "locator": "; ".join(target_locators[resource["id"]]),
            },
        }
        for resource in resource_by_id.values()
    ]
    node["learning_resource_ids"] = list(resource_by_id)
    return graph


def domain_item_resource_closure_summary(ledger_path: Path = LEDGER_PATH) -> dict[str, Any]:
    ledger = load_domain_item_resource_ledger(ledger_path)
    return {
        "target_id": "D078:domain-item:d078-spatial-social-analysis",
        "item_key": (ledger.get("target") or {}).get("item_key"),
        "target_count": 1,
        "closure_target_count": 1,
        "resource_count": len(ledger.get("resources") or []),
        "status": ledger.get("status"),
    }
