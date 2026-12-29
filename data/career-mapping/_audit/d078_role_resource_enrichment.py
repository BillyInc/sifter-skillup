from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import (
    ALLOWED_ACCESS,
    ALLOWED_LEVELS,
    ALLOWED_MEDIA,
    DOMAIN_INVENTORY_PATH,
    _assert_resource_links_only,
    _domain_resource_catalog,
    _merge_resource_records,
    _read_json,
    _validate_resource,
)


AUDIT_DIR = Path(__file__).resolve().parent
GRAPH_PATH = AUDIT_DIR / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
ROLE_INVENTORY_PATH = AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_INVENTORY_2026_12_09.json"
AREA_LEDGER_GLOB = "d078_area_resource_enrichment_*.json"
FORBIDDEN_FIELDS = {
    "description", "explanation", "rationale", "fitnote", "itemfitevidence",
    "whyitmatters", "contextualuse", "scopenote", "definition", "overview",
    "competency", "assessment", "curriculum", "outcome",
}


def _assert_role_resource_links_only(value: Any, path: str = "ledger") -> None:
    if isinstance(value, dict):
        for key, child in value.items():
            normalized_key = re.sub(r"[^a-z0-9]", "", str(key).casefold())
            if normalized_key in FORBIDDEN_FIELDS:
                raise ValueError(f"D078 role resource ledger contains out-of-scope field: {path}.{key}")
            _assert_role_resource_links_only(child, f"{path}.{key}")
    elif isinstance(value, list):
        for index, child in enumerate(value):
            _assert_role_resource_links_only(child, f"{path}[{index}]")


def _role_resource_catalog(
    graph: dict[str, Any],
    domain_inventory_path: Path = DOMAIN_INVENTORY_PATH,
    area_ledger_dir: Path = AUDIT_DIR,
) -> dict[str, dict[str, Any]]:
    catalog = dict(_domain_resource_catalog(_read_json(domain_inventory_path)))
    for ledger_path in sorted(area_ledger_dir.glob(AREA_LEDGER_GLOB)):
        area_ledger = _read_json(ledger_path)
        if area_ledger.get("status") != "locally_prepared_not_live":
            raise ValueError(f"D078 role resources require local closed area links: {ledger_path.name}")
        if area_ledger.get("content_scope") != "resource_links_only":
            raise ValueError(f"D078 role resources cannot reuse out-of-scope area records: {ledger_path.name}")
        for resource in area_ledger.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            if not resource_id:
                raise ValueError(f"Area resource is missing an ID: {ledger_path.name}")
            _validate_resource(resource_id, resource)
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Conflicting URLs for reused D078 resource {resource_id}")
            catalog.setdefault(resource_id, resource)
    for node in graph.get("nodes") or []:
        for resource in node.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            if (
                not resource_id
                or resource.get("domainId") != "D078"
                or resource.get("ownershipScope") != "domain"
            ):
                continue
            if resource.get("reviewStatus") != "approved_guidance_v1" or resource.get("dataState") != "source_backed":
                continue
            existing = catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Conflicting URLs for reused D078 graph resource {resource_id}")
            catalog.setdefault(resource_id, resource)
    return catalog


def apply_role_resource_enrichment(
    graph: dict[str, Any],
    ledger_path: Path,
    role_inventory_path: Path = ROLE_INVENTORY_PATH,
    domain_inventory_path: Path = DOMAIN_INVENTORY_PATH,
    area_ledger_dir: Path = AUDIT_DIR,
) -> dict[str, Any]:
    ledger = _read_json(ledger_path)
    inventory = _read_json(role_inventory_path)
    _assert_role_resource_links_only(ledger)

    if ledger.get("content_scope") != "resource_links_only":
        raise ValueError("D078 role resource ledgers must declare resource_links_only scope")
    if ledger.get("status") != "locally_prepared_not_live":
        raise ValueError("D078 role resource ledger must remain local until deployment is verified")
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("D078 role resource enrichment requires the frozen target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0:
        raise ValueError("D078 role resources cannot start before terminal domain closure")
    if inventory.get("area_gate", {}).get("status") != "closed_area_resource_link_inventory":
        raise ValueError("D078 role resources cannot start before terminal area closure")
    if inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("D078 area resource closure still has open targets")
    if inventory.get("source_graph", {}).get("schema_version") != graph.get("schema_version"):
        raise ValueError("D078 role resource inventory and route graph schema versions differ")

    inventory_by_id = {str(row["target_id"]): row for row in inventory.get("targets") or []}
    ledger_targets = ledger.get("targets")
    target_count = ledger.get("target_count")
    if type(target_count) is not int or target_count < 1 or not isinstance(ledger_targets, list):
        raise ValueError("D078 role batch needs a positive target_count and target list")
    if len(ledger_targets) != target_count:
        raise ValueError("D078 role batch target count does not match its target list")
    target_ids = [str(row.get("target_id") or "") for row in ledger_targets]
    if len(target_ids) != len(set(target_ids)):
        raise ValueError("D078 role batch repeats a target")
    if not set(target_ids).issubset(inventory_by_id):
        raise ValueError("D078 role batch contains a target outside the frozen denominator")

    catalog = _role_resource_catalog(graph, domain_inventory_path, area_ledger_dir)
    if ledger_path.resolve().parent == AUDIT_DIR.resolve():
        for prior_ledger_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
            if prior_ledger_path.resolve() == ledger_path.resolve():
                continue
            prior_ledger = _read_json(prior_ledger_path)
            if (
                prior_ledger.get("content_scope") != "resource_links_only"
                or prior_ledger.get("status") != "locally_prepared_not_live"
            ):
                raise ValueError(f"Unsupported prior D078 role-resource batch: {prior_ledger_path.name}")
            for resource in prior_ledger.get("resources") or []:
                resource_id = str(resource.get("id") or "")
                if not resource_id:
                    raise ValueError(f"Prior D078 role resource is missing an ID: {prior_ledger_path.name}")
                _validate_resource(resource_id, resource)
                existing = catalog.get(resource_id)
                if existing and existing.get("url") != resource.get("url"):
                    raise ValueError(f"Conflicting D078 role resource URL for reused ID: {resource_id}")
                catalog.setdefault(resource_id, resource)
    new_resources = ledger.get("resources")
    if not isinstance(new_resources, list):
        raise ValueError("D078 role batch needs a resource list")
    new_resource_ids: set[str] = set()
    for resource in new_resources:
        resource_id = str(resource.get("id") or "")
        if not resource_id or resource_id in new_resource_ids or resource_id in catalog:
            raise ValueError(f"Duplicate, missing, or shadowed D078 role-resource ID: {resource_id!r}")
        _validate_resource(resource_id, resource)
        new_resource_ids.add(resource_id)
        catalog[resource_id] = resource

    nodes_by_id: dict[str, dict[str, Any]] = {}
    node_counts: dict[str, int] = {}
    for node in graph.get("nodes") or []:
        if isinstance(node, dict) and node.get("id"):
            node_id = str(node["id"])
            nodes_by_id[node_id] = node
            node_counts[node_id] = node_counts.get(node_id, 0) + 1

    used_new_resource_ids: set[str] = set()
    for target in ledger_targets:
        target_id = str(target.get("target_id") or "")
        superseded_resource_ids = {
            str(resource_id)
            for resource_id in (ledger.get("superseded_resource_ids_by_target") or {}).get(target_id, [])
        }
        expected = inventory_by_id[target_id]
        node = nodes_by_id.get(target_id)
        if node is None or node_counts.get(target_id) != 1:
            raise ValueError(f"Expected exactly one D078 role route-graph node {target_id}")
        if target.get("target_name") != expected.get("target_name"):
            raise ValueError(f"D078 role target name changed for {target_id}")
        if node.get("kind") != expected.get("source_node_kind"):
            raise ValueError(f"D078 role target kind changed for {target_id}")
        for field in ("role_ids", "area_ids"):
            if sorted(target.get(field) or []) != sorted(expected.get(field) or []):
                raise ValueError(f"D078 role target ownership changed for {target_id}: {field}")
        if target.get("quality_review_status") != "closed" or not target.get("quality_reviewed_on"):
            raise ValueError(f"D078 role target lacks a dated resource disposition: {target_id}")

        refs = target.get("resource_links")
        if not isinstance(refs, list) or len(refs) < 3:
            raise ValueError(f"D078 role target needs at least three learning links: {target_id}")
        resource_ids = [str(ref.get("resource_id") or "") for ref in refs]
        if len(resource_ids) != len(set(resource_ids)):
            raise ValueError(f"D078 role target repeats a resource reference: {target_id}")
        if superseded_resource_ids & set(resource_ids):
            raise ValueError(f"D078 role target reuses a resource marked superseded: {target_id}")
        target_resources = []
        locators_by_id: dict[str, str] = {}
        sequence_orders_by_id: dict[str, int] = {}
        explicit_sequence_orders = []
        for ref in refs:
            resource_id = str(ref.get("resource_id") or "")
            locator = str(ref.get("locator") or "").strip()
            if not locator:
                raise ValueError(f"D078 role resource needs a source locator: {target_id}/{resource_id}")
            resource = catalog.get(resource_id)
            if resource is None:
                raise ValueError(f"Unknown D078 role resource {resource_id!r} for {target_id}")
            _validate_resource(resource_id, resource)
            target_resources.append(resource)
            locators_by_id[resource_id] = locator
            if "sequence_order" in ref:
                sequence_order = ref.get("sequence_order")
                if type(sequence_order) is not int or sequence_order < 1:
                    raise ValueError(f"D078 role link sequence_order must be a positive integer: {target_id}/{resource_id}")
                sequence_orders_by_id[resource_id] = sequence_order
                explicit_sequence_orders.append(sequence_order)
            else:
                sequence_orders_by_id[resource_id] = int(resource["sequenceOrder"])
            if resource_id in new_resource_ids:
                used_new_resource_ids.add(resource_id)

        if explicit_sequence_orders and len(explicit_sequence_orders) != len(refs):
            raise ValueError(f"D078 role target cannot mix explicit and fallback learning order: {target_id}")
        if explicit_sequence_orders and (
            len(explicit_sequence_orders) != len(set(explicit_sequence_orders))
            or explicit_sequence_orders != sorted(explicit_sequence_orders)
        ):
            raise ValueError(f"D078 role link sequence_order must be unique and beginner-to-expert ordered: {target_id}")

        if len({resource.get("mediaType") for resource in target_resources}) < 3:
            raise ValueError(f"D078 role target needs at least three learning-resource media types: {target_id}")
        if len({resource.get("learningLevel") for resource in target_resources}) < 2:
            raise ValueError(f"D078 role target needs at least two learning levels: {target_id}")
        if target.get("nigeria_context_required") is True and not any(
            resource.get("region") == "nigeria" for resource in target_resources
        ):
            raise ValueError(f"D078 role target needs a Nigeria-specific learning resource: {target_id}")

        role_id = expected.get("role_id")
        projected = []
        for resource in sorted(
            target_resources,
            key=lambda row: (sequence_orders_by_id[str(row["id"])], row["id"]),
        ):
            resource_id = str(resource["id"])
            source_target = str(resource.get("targetName") or resource.get("title") or resource_id)
            source_type = {
                "role": "role_reference",
                "role_task_family": "role_reference",
            }.get(expected.get("source_node_kind"), {
                "tool": "tool_learning",
                "competency": "competency_reference",
            }.get(node.get("item_type"), "skill_learning"))
            projected.append({
                **resource,
                "sequenceOrder": sequence_orders_by_id[resource_id],
                "ownershipScope": "role",
                "roleId": role_id,
                "resourceType": source_type,
                "targetName": f"{expected['target_name']}: {source_target}",
                "sourceProvenance": {
                    **resource["sourceProvenance"],
                    "locator": locators_by_id[resource_id],
                },
            })

        existing_resources = [
            row for row in node.get("resources") or []
            if not isinstance(row, dict) or not row.get("id") or str(row["id"]) not in superseded_resource_ids
        ]
        node["resources"] = _merge_resource_records(existing_resources, projected)
        node["learning_resource_ids"] = list(dict.fromkeys([
            *[
                str(resource_id)
                for resource_id in (node.get("learning_resource_ids") or [])
                if str(resource_id) not in superseded_resource_ids
            ],
            *resource_ids,
        ]))
    if used_new_resource_ids != new_resource_ids:
        unused = sorted(new_resource_ids - used_new_resource_ids)
        raise ValueError(f"D078 role batch has unused new resource records: {unused}")
    return graph


def role_resource_closure_summary(ledger_path: Path) -> dict[str, Any]:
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
