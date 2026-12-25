from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

LEDGER_PATH = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_20.json")
ALLOWED_MEDIA = {"book", "document", "video", "course", "tutorial", "practice", "dataset", "software", "webpage"}
ALLOWED_LEVELS = {"beginner", "intermediate", "advanced", "expert", "all_levels"}
LINK_ONLY_FORBIDDEN_FIELDS = {
    "description", "explanation", "rationale", "fitnote", "itemfitevidence",
    "whyitmatters", "contextualuse", "scopenote",
}
LINK_ONLY_SCHEMAS = {
    "ledger": {
        "schema_version", "batch_id", "content_scope", "target_count", "status",
        "quality_review_status", "merge_existing_resources", "targets", "resources", "item_resource_mappings",
    },
    "target": {
        "item_key", "node_id", "item_name", "quality_review_status",
        "quality_reviewed_on", "nigeria_context_required", "resource_ids",
    },
    "resource": {
        "id", "domainId", "ownershipScope", "reviewStatus", "resourceType",
        "targetName", "provider", "region", "accessType", "mediaType",
        "learningLevel", "sequenceOrder", "url", "sourceUrl", "sourceConfidence",
        "dataState", "sourceProvenance",
    },
    "provenance": {
        "source_id", "source_type", "locator", "access_terms", "accessed_on",
        "verification_status",
    },
    "mapping": {"node_id", "resources"},
    "resource_reference": {"resource_id", "locator"},
}
LINK_ONLY_LIST_ITEMS = {
    ("ledger", "targets"): "target",
    ("ledger", "resources"): "resource",
    ("ledger", "item_resource_mappings"): "mapping",
    ("mapping", "resources"): "resource_reference",
}
LEGACY_LEDGER_FILENAMES = {
    "d078_domain_methods_resource_enrichment_2026_11_20.json",
    "d078_domain_methods_resource_enrichment_2026_11_23.json",
    "d078_domain_methods_resource_enrichment_2026_11_23_batch3.json",
    "d078_domain_methods_resource_enrichment_2026_11_23_batch4.json",
    "d078_domain_methods_resource_enrichment_2026_11_23_batch5.json",
    "d078_domain_methods_resource_enrichment_2026_11_25_batch6.json",
    "d078_domain_methods_resource_enrichment_2026_11_25_batch7.json",
    "d078_domain_methods_resource_enrichment_2026_11_26_batch8.json",
    "d078_domain_methods_resource_enrichment_2026_12_01_batch9.json",
    "d078_domain_methods_resource_enrichment_2026_12_01_batch10.json",
    "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
    "d078_domain_methods_resource_enrichment_2026_12_01_batch12.json",
    "d078_domain_methods_resource_enrichment_2026_12_02_batch13.json",
    "d078_domain_methods_resource_enrichment_2026_12_02_batch14.json",
    "d078_domain_methods_resource_enrichment_2026_12_02_batch15.json",
    "d078_domain_methods_resource_enrichment_2026_12_02_batch16.json",
    "d078_domain_methods_resource_enrichment_2026_12_02_batch17.json",
    "d078_domain_methods_resource_enrichment_2026_12_03_batch18.json",
    "d078_domain_methods_resource_enrichment_2026_12_03_batch19.json",
    "d078_domain_methods_resource_enrichment_2026_12_04_batch20.json",
    "d078_domain_methods_resource_enrichment_2026_12_04_batch21.json",
}


def load_domain_methods_resource_ledger(ledger_path: Path = LEDGER_PATH) -> dict[str, Any]:
    return json.loads(ledger_path.read_text(encoding="utf-8"))


def _assert_link_only_scope(value: Any, path: str = "ledger") -> None:
    if isinstance(value, dict):
        for key, child in value.items():
            normalized_key = re.sub(r"[^a-z0-9]", "", str(key).casefold())
            if normalized_key in LINK_ONLY_FORBIDDEN_FIELDS:
                raise ValueError(f"D078 resource-link ledger contains out-of-scope prose field: {path}.{key}")
            _assert_link_only_scope(child, f"{path}.{key}")
    elif isinstance(value, list):
        for index, child in enumerate(value):
            _assert_link_only_scope(child, f"{path}[{index}]")


def _assert_new_link_only_schema(value: Any, schema: str = "ledger", path: str = "ledger") -> None:
    if isinstance(value, dict):
        allowed_fields = LINK_ONLY_SCHEMAS[schema]
        unexpected = set(value) - allowed_fields
        if unexpected:
            field = sorted(unexpected)[0]
            raise ValueError(f"D078 resource-link ledger has unsupported link-only field: {path}.{field}")
        for key, child in value.items():
            child_schema = "provenance" if schema == "resource" and key == "sourceProvenance" else None
            if child_schema:
                _assert_new_link_only_schema(child, child_schema, f"{path}.{key}")
            elif isinstance(child, list):
                item_schema = LINK_ONLY_LIST_ITEMS.get((schema, key))
                if item_schema:
                    for index, item in enumerate(child):
                        _assert_new_link_only_schema(item, item_schema, f"{path}.{key}[{index}]")


def _item_target_locators(ledger: dict[str, Any], node_id: str, resource_ids: list[str]) -> dict[str, list[str]]:
    locators_by_resource = {resource_id: [] for resource_id in resource_ids}
    mappings = ledger.get("item_resource_mappings") or []
    matching_mappings = [mapping for mapping in mappings if isinstance(mapping, dict) and str(mapping.get("node_id") or "") == node_id]
    if len(matching_mappings) != 1:
        raise ValueError(f"D078 method item needs one resource-link mapping: {node_id}")
    for mapping in matching_mappings:
        if not isinstance(mapping, dict) or str(mapping.get("node_id") or "") != node_id:
            continue
        for reference in mapping.get("resources") or []:
            if not isinstance(reference, dict):
                raise ValueError(f"D078 method resource link must be an object: {node_id}")
            resource_id = str(reference.get("resource_id") or "")
            if resource_id not in locators_by_resource:
                continue
            locator = str(reference.get("locator") or "").strip()
            if not locator:
                raise ValueError(f"D078 method resource link needs an exact locator: {resource_id}")
            if locator not in locators_by_resource[resource_id]:
                locators_by_resource[resource_id].append(locator)
    missing = [resource_id for resource_id, locators in locators_by_resource.items() if not locators]
    if missing:
        raise ValueError(f"D078 method resource bundle lacks item-specific locators: {missing}")
    return locators_by_resource


def apply_domain_methods_resource_enrichment(
    graph: dict[str, Any], ledger_path: Path = LEDGER_PATH
) -> dict[str, Any]:
    ledger = load_domain_methods_resource_ledger(ledger_path)
    content_scope = ledger.get("content_scope")
    if content_scope is None:
        if ledger_path.name not in LEGACY_LEDGER_FILENAMES:
            raise ValueError("New D078 method-resource ledgers must declare resource_links_only scope")
    elif content_scope != "resource_links_only":
        raise ValueError("D078 method-resource ledger has an unsupported content scope")
    elif ledger_path.name not in LEGACY_LEDGER_FILENAMES:
        _assert_new_link_only_schema(ledger)
        if "merge_existing_resources" in ledger and type(ledger["merge_existing_resources"]) is not bool:
            raise ValueError("D078 merge_existing_resources must be a boolean")
    else:
        _assert_link_only_scope(ledger)
    if ledger.get("status") != "locally_prepared_not_live":
        raise ValueError("D078 method-resource ledger must remain explicitly local until deployment is verified")
    targets = ledger.get("targets")
    resources = ledger.get("resources")
    target_count = ledger.get("target_count")
    if content_scope is None:
        target_count = 6
    elif type(target_count) is not int or target_count < 1:
        raise ValueError("New D078 method-resource ledgers need a positive target_count")
    if not isinstance(targets, list) or len(targets) != target_count:
        raise ValueError(f"D078 method-resource batch target count must equal {target_count}")
    if not isinstance(resources, list) or not resources:
        raise ValueError("D078 method-resource batch needs at least one verified resource")

    resource_by_id: dict[str, dict[str, Any]] = {}
    allowed_access = {"free", "paid", "mixed", "dynamic"}
    for resource in resources:
        if not isinstance(resource, dict):
            raise ValueError("D078 method resources must be objects")
        resource_id = str(resource.get("id") or "")
        url = str(resource.get("url") or "")
        provenance = resource.get("sourceProvenance")
        if not resource_id or resource_id in resource_by_id:
            raise ValueError(f"Duplicate or missing D078 method resource id: {resource_id!r}")
        # One resource may serve multiple items; each target keeps its own locator.
        if not re.match(r"^https://", url):
            raise ValueError(f"D078 method resource URL must use HTTPS: {url!r}")
        if resource.get("domainId") != "D078" or resource.get("ownershipScope") != "domain":
            raise ValueError(f"D078 method resource has incorrect owner: {resource_id}")
        if resource.get("reviewStatus") != "approved_guidance_v1" or resource.get("dataState") != "source_backed":
            raise ValueError(f"D078 method resource is not source-backed learner guidance: {resource_id}")
        if resource.get("mediaType") not in ALLOWED_MEDIA or resource.get("learningLevel") not in ALLOWED_LEVELS:
            raise ValueError(f"D078 method resource has invalid media or learning level: {resource_id}")
        if resource.get("accessType") not in allowed_access:
            raise ValueError(f"D078 method resource has invalid access state: {resource_id}")
        if not resource.get("sequenceOrder"):
            raise ValueError(f"D078 method resource needs sequence order: {resource_id}")
        if not isinstance(provenance, dict) or not all(provenance.get(field) for field in (
            "source_id", "source_type", "locator", "access_terms", "accessed_on", "verification_status",
        )):
            raise ValueError(f"D078 method resource has incomplete source provenance: {resource_id}")
        resource_by_id[resource_id] = resource

    nodes = graph.get("nodes") or []
    nodes_by_id: dict[str, dict[str, Any]] = {}
    node_id_counts: dict[str, int] = {}
    for node in nodes:
        if isinstance(node, dict) and node.get("id"):
            node_id = str(node["id"])
            nodes_by_id[node_id] = node
            node_id_counts[node_id] = node_id_counts.get(node_id, 0) + 1
    summaries = []
    for target in targets:
        node_id = str(target.get("node_id") or "")
        item_key = str(target.get("item_key") or "")
        node = nodes_by_id.get(node_id)
        if node is None or node_id_counts.get(node_id) != 1:
            raise ValueError(f"Expected exactly one route-graph node {node_id}")
        if target.get("item_name") != node.get("label"):
            raise ValueError(f"D078 method display label changed for {node_id}; re-review resource target names")
        if node.get("item_key") and node.get("item_key") != item_key:
            raise ValueError(f"D078 method target key changed for {node_id}")
        item_resource_ids = target.get("resource_ids")
        if not isinstance(item_resource_ids, list) or not item_resource_ids:
            raise ValueError(f"D078 method item needs at least one resource link: {node_id}")
        if len(item_resource_ids) != len(set(item_resource_ids)):
            raise ValueError(f"D078 method item repeats a resource ID: {node_id}")
        item_resources = []
        for resource_id in item_resource_ids:
            resource = resource_by_id.get(str(resource_id))
            if resource is None:
                raise ValueError(f"Unknown D078 method resource {resource_id!r} for {node_id}")
            item_resources.append(resource)
        item_resources.sort(key=lambda resource: (resource["sequenceOrder"], resource["id"]))
        existing_resources = node.get("resources") or []
        context_resources = item_resources
        if ledger.get("merge_existing_resources") is True:
            context_resources = [*context_resources, *existing_resources]
        if target.get("nigeria_context_required") and not any(
            isinstance(resource, dict) and resource.get("region") == "nigeria"
            for resource in context_resources
        ):
            raise ValueError(f"D078 method item needs a Nigeria-specific resource: {node_id}")

        item_name = str(target.get("item_name") or item_key)
        target_locators = _item_target_locators(ledger, node_id, [resource["id"] for resource in item_resources])
        item_resource_type = "competency_reference" if node.get("item_type") == "competency" else "skill_learning"
        projected_resources = [
            {
                **resource,
                "resourceType": item_resource_type,
                "targetName": f"{item_name}: {resource['targetName']}",
                "sourceProvenance": {
                    **(resource.get("sourceProvenance") or {}),
                    "locator": "; ".join(target_locators[resource["id"]]),
                },
            }
            for resource in item_resources
        ]
        unkeyed_existing_resources = [
            resource for resource in existing_resources
            if not isinstance(resource, dict) or not resource.get("id")
        ] if ledger.get("merge_existing_resources") is True else []
        merged_resources = {
            str(resource["id"]): resource
            for resource in existing_resources if ledger.get("merge_existing_resources") is True
            if isinstance(resource, dict) and resource.get("id")
        }
        for resource in projected_resources:
            resource_id = str(resource["id"])
            existing = merged_resources.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Conflicting D078 resource URL for reused ID: {resource_id}")
            merged_resources[resource_id] = resource
        node["resources"] = sorted(
            [*unkeyed_existing_resources, *merged_resources.values()],
            key=lambda resource: (resource.get("sequenceOrder", 0), resource.get("id", "")),
        )
        node["learning_resource_ids"] = list(dict.fromkeys([
            *(node.get("learning_resource_ids") or []),
            *item_resource_ids,
        ]))
        summaries.append({
            "item_key": item_key,
            "node_id": node_id,
            "closure_target_count": 1,
            "resource_count": len(item_resources),
        })

    return graph


def domain_methods_resource_closure_summary(ledger_path: Path = LEDGER_PATH) -> dict[str, Any]:
    ledger = load_domain_methods_resource_ledger(ledger_path)
    targets = []
    for target in ledger.get("targets") or []:
        node_id = str(target.get("node_id") or "")
        targets.append({
            "item_key": target.get("item_key"),
            "node_id": node_id,
            "closure_target_count": 1,
            "resource_count": len(target.get("resource_ids") or []),
        })
    return {
        "target_count": len(targets),
        "closure_target_count": len(targets),
        "resource_count": len(ledger.get("resources") or []),
        "resource_attachment_count": sum(target["resource_count"] for target in targets),
        "targets": targets,
        "status": ledger.get("status"),
    }
