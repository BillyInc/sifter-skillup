from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any


AUDIT_DIR = Path(__file__).resolve().parent
AREA_INVENTORY_PATH = AUDIT_DIR / "D078_AREA_LEARNING_RESOURCE_INVENTORY_2026_12_07.json"
DOMAIN_INVENTORY_PATH = AUDIT_DIR / "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json"
LEDGER_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_07_sociology.json"

ALLOWED_MEDIA = {"book", "document", "video", "course", "tutorial", "practice", "dataset", "software", "webpage"}
ALLOWED_LEVELS = {"beginner", "intermediate", "advanced", "expert", "all_levels"}
ALLOWED_ACCESS = {"free", "paid", "mixed", "dynamic"}
FORBIDDEN_FIELDS = {
    "description", "explanation", "rationale", "fitnote", "itemfitevidence",
    "whyitmatters", "contextualuse", "scopenote", "definition", "overview",
    "competency", "assessment", "curriculum", "outcome",
}


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _assert_resource_links_only(value: Any, path: str = "ledger") -> None:
    if isinstance(value, dict):
        for key, child in value.items():
            normalized_key = re.sub(r"[^a-z0-9]", "", str(key).casefold())
            if normalized_key in FORBIDDEN_FIELDS:
                raise ValueError(f"D078 area resource ledger contains out-of-scope field: {path}.{key}")
            _assert_resource_links_only(child, f"{path}.{key}")
    elif isinstance(value, list):
        for index, child in enumerate(value):
            _assert_resource_links_only(child, f"{path}[{index}]")


def _walk_dicts(value: Any):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from _walk_dicts(child)
    elif isinstance(value, list):
        for child in value:
            yield from _walk_dicts(child)


def _domain_resource_catalog(domain_inventory: dict[str, Any]) -> dict[str, dict[str, Any]]:
    if domain_inventory.get("status") != "closed_domain_resource_link_inventory":
        raise ValueError("Area resources may reuse domain links only after terminal domain closure")
    counts = domain_inventory.get("counts") or {}
    if (
        counts.get("quality_closed_targets") != counts.get("fixed_domain_target_total")
        or counts.get("open_quality_targets") != 0
    ):
        raise ValueError("The D078 domain resource inventory is not fully quality-closed")

    catalog: dict[str, dict[str, Any]] = {}
    for resource in _walk_dicts(domain_inventory):
        resource_id = str(resource.get("id") or "")
        if not resource_id or not resource.get("url"):
            continue
        if (
            resource.get("domainId") != "D078"
            or resource.get("ownershipScope") != "domain"
            or resource.get("reviewStatus") != "approved_guidance_v1"
            or resource.get("dataState") != "source_backed"
        ):
            continue
        provenance = resource.get("sourceProvenance")
        if not isinstance(provenance, dict) or not all(provenance.get(field) for field in (
            "source_id", "source_type", "locator", "access_terms", "accessed_on", "verification_status",
        )):
            continue
        existing = catalog.get(resource_id)
        if existing and existing.get("url") != resource.get("url"):
            raise ValueError(f"Conflicting URLs for closed domain resource {resource_id}")
        if not existing or len(resource) > len(existing):
            catalog[resource_id] = resource
    return catalog


def _validate_resource(resource_id: str, resource: dict[str, Any]) -> None:
    url = str(resource.get("url") or "")
    provenance = resource.get("sourceProvenance")
    if not re.match(r"^https://", url):
        raise ValueError(f"D078 area resource URL must use HTTPS: {resource_id}")
    if resource.get("domainId") != "D078" or resource.get("ownershipScope") != "domain":
        raise ValueError(f"D078 area resource has incorrect owner: {resource_id}")
    if resource.get("reviewStatus") != "approved_guidance_v1" or resource.get("dataState") != "source_backed":
        raise ValueError(f"D078 area resource is not source-backed learner guidance: {resource_id}")
    if resource.get("mediaType") not in ALLOWED_MEDIA or resource.get("learningLevel") not in ALLOWED_LEVELS:
        raise ValueError(f"D078 area resource has invalid media or learning level: {resource_id}")
    if resource.get("accessType") not in ALLOWED_ACCESS:
        raise ValueError(f"D078 area resource has invalid access state: {resource_id}")
    if type(resource.get("sequenceOrder")) is not int or resource["sequenceOrder"] < 1:
        raise ValueError(f"D078 area resource needs a positive sequence order: {resource_id}")
    if not isinstance(provenance, dict) or not all(provenance.get(field) for field in (
        "source_id", "source_type", "locator", "access_terms", "accessed_on", "verification_status",
    )):
        raise ValueError(f"D078 area resource has incomplete source provenance: {resource_id}")


def _merge_resource_records(
    existing_resources: list[Any],
    projected_resources: list[dict[str, Any]],
) -> list[Any]:
    merged = {
        str(resource["id"]): resource
        for resource in existing_resources
        if isinstance(resource, dict) and resource.get("id")
    }
    for resource in projected_resources:
        resource_id = str(resource["id"])
        existing = merged.get(resource_id)
        if existing and existing.get("url") != resource.get("url"):
            raise ValueError(f"Conflicting D078 resource URL for reused ID: {resource_id}")
        merged[resource_id] = resource
    typed_urls = {resource.get("url") for resource in merged.values() if resource.get("url")}
    unkeyed = []
    for resource in existing_resources:
        if isinstance(resource, dict) and resource.get("id"):
            continue
        if isinstance(resource, dict) and resource.get("url") in typed_urls:
            continue
        unkeyed.append(resource)
    return sorted(
        [*unkeyed, *merged.values()],
        key=lambda resource: (
            resource.get("sequenceOrder", 0) if isinstance(resource, dict) else 0,
            resource.get("id", "") if isinstance(resource, dict) else "",
        ),
    )


def apply_area_resource_enrichment(
    graph: dict[str, Any],
    ledger_path: Path = LEDGER_PATH,
    area_inventory_path: Path = AREA_INVENTORY_PATH,
    domain_inventory_path: Path = DOMAIN_INVENTORY_PATH,
) -> dict[str, Any]:
    ledger = _read_json(ledger_path)
    area_inventory = _read_json(area_inventory_path)
    domain_inventory = _read_json(domain_inventory_path)
    _assert_resource_links_only(ledger)

    if ledger.get("content_scope") != "resource_links_only":
        raise ValueError("D078 area-resource ledgers must declare resource_links_only scope")
    if ledger.get("status") != "locally_prepared_not_live":
        raise ValueError("D078 area-resource ledger must remain local until deployment is verified")
    if area_inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("D078 area-resource enrichment requires the frozen target denominator")
    if area_inventory.get("domain_gate", {}).get("status") != "closed_domain_resource_link_inventory":
        raise ValueError("D078 area-resource enrichment cannot start before terminal domain closure")
    if area_inventory.get("source_graph", {}).get("schema_version") != graph.get("schema_version"):
        raise ValueError("D078 area-resource inventory and route graph schema versions differ")

    inventory_by_id = {str(target["target_id"]): target for target in area_inventory.get("targets") or []}
    all_target_ids = set(inventory_by_id)
    ledger_targets = ledger.get("targets")
    target_count = ledger.get("target_count")
    if type(target_count) is not int or target_count < 1 or not isinstance(ledger_targets, list):
        raise ValueError("D078 area-resource batch needs a positive target_count and target list")
    if len(ledger_targets) != target_count:
        raise ValueError("D078 area-resource batch target count does not match its target list")
    ledger_target_ids = [str(target.get("target_id") or "") for target in ledger_targets]
    if len(ledger_target_ids) != len(set(ledger_target_ids)):
        raise ValueError("D078 area-resource batch repeats a target")
    if not set(ledger_target_ids).issubset(all_target_ids):
        raise ValueError("D078 area-resource batch contains a target outside the frozen denominator")

    domain_catalog = _domain_resource_catalog(domain_inventory)
    resources = ledger.get("resources")
    if not isinstance(resources, list):
        raise ValueError("D078 area-resource batch needs a resource list")
    resource_by_id = dict(domain_catalog)
    seen_resource_ids = set()
    new_resource_ids = set()
    for resource in resources:
        if not isinstance(resource, dict):
            raise ValueError("D078 area-resource records must be objects")
        resource_id = str(resource.get("id") or "")
        if not resource_id or resource_id in seen_resource_ids:
            raise ValueError(f"Duplicate or missing D078 area-resource ID: {resource_id!r}")
        seen_resource_ids.add(resource_id)
        _validate_resource(resource_id, resource)
        if resource_id in domain_catalog:
            if resource != domain_catalog[resource_id]:
                raise ValueError(f"Conflicting copy of closed D078 domain resource: {resource_id!r}")
            continue
        new_resource_ids.add(resource_id)
        resource_by_id[resource_id] = resource

    nodes_by_id: dict[str, dict[str, Any]] = {}
    node_counts: dict[str, int] = {}
    for node in graph.get("nodes") or []:
        if isinstance(node, dict) and node.get("id"):
            node_id = str(node["id"])
            nodes_by_id[node_id] = node
            node_counts[node_id] = node_counts.get(node_id, 0) + 1

    used_new_resource_ids: set[str] = set()
    summaries = []
    for target in ledger_targets:
        target_id = str(target.get("target_id") or "")
        inventory_target = inventory_by_id[target_id]
        node = nodes_by_id.get(target_id)
        if node is None or node_counts.get(target_id) != 1:
            raise ValueError(f"Expected exactly one D078 area route-graph node {target_id}")
        expected_name = inventory_target.get("target_name")
        if target.get("target_name") != expected_name:
            raise ValueError(f"D078 area resource inventory name changed for {target_id}")
        if node.get("kind") != inventory_target.get("source_node_kind"):
            raise ValueError(f"D078 area resource target kind changed for {target_id}")
        if node.get("area_id") != inventory_target.get("area_id"):
            raise ValueError(f"D078 area resource target ownership changed for {target_id}")
        if target.get("area_id") != inventory_target.get("area_id"):
            raise ValueError(f"D078 area resource target ownership changed for {target_id}")
        if target.get("quality_review_status") != "closed" or not target.get("quality_reviewed_on"):
            raise ValueError(f"D078 area target lacks a dated resource quality disposition: {target_id}")

        refs = target.get("resource_links")
        if not isinstance(refs, list):
            raise ValueError(f"D078 area target needs exact resource links: {target_id}")
        resource_ids = [str(ref.get("resource_id") or "") for ref in refs]
        mapped_ids = [str(ref.get("resource_id") or "") for ref in refs]
        if len(mapped_ids) != len(set(mapped_ids)):
            raise ValueError(f"D078 area target repeats a resource reference: {target_id}")
        if len(resource_ids) < 3:
            raise ValueError(f"D078 area target needs at least three learning links: {target_id}")
        superseded_resource_ids = {
            str(resource_id)
            for resource_id in (ledger.get("superseded_resource_ids_by_target") or {}).get(target_id, [])
        }
        if superseded_resource_ids & set(resource_ids):
            raise ValueError(f"D078 area target reuses a resource marked superseded: {target_id}")

        target_resources = []
        locators_by_id = {}
        for ref in refs:
            resource_id = str(ref.get("resource_id") or "")
            locator = str(ref.get("locator") or "").strip()
            if not locator:
                raise ValueError(f"D078 area resource needs an exact target-specific locator: {target_id}/{resource_id}")
            resource = resource_by_id.get(resource_id)
            if resource is None:
                raise ValueError(f"Unknown D078 area resource {resource_id!r} for {target_id}")
            _validate_resource(resource_id, resource)
            target_resources.append(resource)
            locators_by_id[resource_id] = locator
            if resource_id in new_resource_ids:
                used_new_resource_ids.add(resource_id)

        if len({resource.get("mediaType") for resource in target_resources}) < 3:
            raise ValueError(f"D078 area target needs at least three learning-resource media types: {target_id}")
        if len({resource.get("learningLevel") for resource in target_resources}) < 2:
            raise ValueError(f"D078 area target needs at least two learning levels: {target_id}")
        if target.get("nigeria_context_required") is True and not any(
            resource.get("region") == "nigeria" for resource in target_resources
        ):
            raise ValueError(f"D078 area target needs a relevant Nigeria-specific resource: {target_id}")

        projected = []
        for resource in sorted(target_resources, key=lambda row: (row["sequenceOrder"], row["id"])):
            resource_id = str(resource["id"])
            item_type = inventory_target.get("item_type")
            resource_type = {
                "competency": "competency_reference",
                "tool": "tool_learning",
            }.get(item_type, "skill_learning")
            projected.append({
                **resource,
                "ownershipScope": "subgroup",
                "subgroupId": inventory_target.get("area_id"),
                "resourceType": resource_type,
                "targetName": f"{expected_name}: {resource.get('targetName') or resource.get('title') or resource_id}",
                "sourceProvenance": {
                    **resource["sourceProvenance"],
                    "locator": locators_by_id[resource_id],
                },
            })

        existing_resources = node.get("resources") or []
        current_area_resource_ids = set(resource_ids)
        stale_area_resource_ids = superseded_resource_ids | {
            str(resource.get("id") or "")
            for resource in existing_resources
            if isinstance(resource, dict)
            and resource.get("ownershipScope") == "subgroup"
            and resource.get("subgroupId") == target.get("area_id")
            and str(resource.get("id") or "") not in current_area_resource_ids
        }
        reconciled_resources = [
            resource
            for resource in existing_resources
            if not (
                isinstance(resource, dict)
                and str(resource.get("id") or "") in stale_area_resource_ids
            )
        ]
        node["resources"] = _merge_resource_records(reconciled_resources, projected)
        existing_learning_resource_ids = node.get("learning_resource_ids") or []
        node["learning_resource_ids"] = list(dict.fromkeys([
            *[
                resource_id
                for resource_id in existing_learning_resource_ids
                if str(resource_id) not in stale_area_resource_ids
            ],
            *resource_ids,
        ]))
        summaries.append({
            "target_id": target_id,
            "area_id": inventory_target.get("area_id"),
            "source_node_kind": inventory_target.get("source_node_kind"),
            "student_visible": inventory_target.get("student_visible"),
            "resource_count": len(resource_ids),
            "media_types": sorted({resource.get("mediaType") for resource in target_resources}),
            "nigeria_resource_count": sum(resource.get("region") == "nigeria" for resource in target_resources),
        })

    if used_new_resource_ids != new_resource_ids:
        raise ValueError(f"D078 area ledger has unused new resource records: {sorted(new_resource_ids - used_new_resource_ids)}")
    return graph


def area_resource_closure_summary(ledger_path: Path = LEDGER_PATH) -> dict[str, Any]:
    ledger = _read_json(ledger_path)
    targets = ledger.get("targets") or []
    return {
        "batch_id": ledger.get("batch_id"),
        "target_count": len(targets),
        "quality_closed_target_count": len(targets),
        "resource_count": len(ledger.get("resources") or []),
        "resource_attachment_count": sum(len(target.get("resource_links") or []) for target in targets),
        "status": ledger.get("status"),
        "targets": [
            {"target_id": target.get("target_id"), "resource_count": len(target.get("resource_links") or [])}
            for target in targets
        ],
    }
