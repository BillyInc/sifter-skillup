from __future__ import annotations

import json
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json, _validate_resource
from d078_role_resource_enrichment import (
    AUDIT_DIR,
    GRAPH_PATH,
    ROLE_INVENTORY_PATH,
    _role_resource_catalog,
)


OUTPUT_PATH = AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json"


def build_coverage() -> dict[str, Any]:
    inventory = _read_json(ROLE_INVENTORY_PATH)
    graph = _read_json(GRAPH_PATH)
    if inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("Role coverage requires the frozen target denominator")
    if inventory.get("domain_gate", {}).get("open_targets") != 0:
        raise ValueError("Role coverage requires terminal domain closure")
    if inventory.get("area_gate", {}).get("status") != "closed_area_resource_link_inventory":
        raise ValueError("Role coverage requires terminal area closure")
    if inventory.get("area_gate", {}).get("open_targets") != 0:
        raise ValueError("Role coverage requires zero open area targets")

    targets = inventory.get("targets") or []
    targets_by_id = {str(target["target_id"]): target for target in targets}
    if len(targets_by_id) != inventory.get("target_total"):
        raise ValueError("Frozen role denominator contains duplicate or missing target IDs")
    source_catalog = _role_resource_catalog(graph)
    closed: dict[str, dict[str, Any]] = {}
    batch_summaries = []
    for ledger_path in sorted(AUDIT_DIR.glob("d078_role_resource_enrichment_*.json")):
        ledger = _read_json(ledger_path)
        if ledger.get("content_scope") != "resource_links_only" or ledger.get("status") != "locally_prepared_not_live":
            raise ValueError(f"Unsupported D078 role-resource batch status: {ledger_path.name}")
        if type(ledger.get("target_count")) is not int or ledger["target_count"] != len(ledger.get("targets") or []):
            raise ValueError(f"Role batch target count mismatch: {ledger_path.name}")
        for resource in ledger.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            _validate_resource(resource_id, resource)
            existing = source_catalog.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                raise ValueError(f"Conflicting D078 role source URL: {resource_id}")
            source_catalog[resource_id] = resource

        batch_target_ids = []
        for target in ledger.get("targets") or []:
            target_id = str(target.get("target_id") or "")
            if target_id not in targets_by_id:
                raise ValueError(f"Role batch contains a target outside the frozen inventory: {target_id}")
            if target_id in closed:
                raise ValueError(f"Role target is closed by more than one batch: {target_id}")
            expected = targets_by_id[target_id]
            if target.get("target_name") != expected.get("target_name"):
                raise ValueError(f"Role target label changed: {target_id}")
            for field in ("role_ids", "area_ids"):
                if sorted(target.get(field) or []) != sorted(expected.get(field) or []):
                    raise ValueError(f"Role target ownership changed: {target_id}/{field}")
            refs = target.get("resource_links") or []
            resource_ids = [str(ref.get("resource_id") or "") for ref in refs]
            if len(resource_ids) < 3 or len(resource_ids) != len(set(resource_ids)):
                raise ValueError(f"Role target lacks three unique resource links: {target_id}")
            resources = []
            for ref in refs:
                resource_id = str(ref.get("resource_id") or "")
                if not str(ref.get("locator") or "").strip():
                    raise ValueError(f"Role target resource is missing a locator: {target_id}/{resource_id}")
                resource = source_catalog.get(resource_id)
                if resource is None:
                    raise ValueError(f"Role target resource does not resolve: {target_id}/{resource_id}")
                resources.append(resource)
            if len({resource.get("mediaType") for resource in resources}) < 3:
                raise ValueError(f"Role target lacks three distinct media types: {target_id}")
            if len({resource.get("learningLevel") for resource in resources}) < 2:
                raise ValueError(f"Role target lacks two learning levels: {target_id}")
            if target.get("nigeria_context_required") is True and not any(
                resource.get("region") == "nigeria" for resource in resources
            ):
                raise ValueError(f"Role target lacks a Nigeria-specific link: {target_id}")
            if target.get("quality_review_status") != "closed" or not target.get("quality_reviewed_on"):
                raise ValueError(f"Role target lacks a dated closure disposition: {target_id}")
            closed[target_id] = {
                "target_id": target_id,
                "source_node_kind": expected.get("source_node_kind"),
                "resource_count": len(refs),
                "quality_review_status": "closed",
                "batch_id": ledger.get("batch_id"),
            }
            batch_target_ids.append(target_id)
        batch_summaries.append({
            "batch_id": ledger.get("batch_id"),
            "file": ledger_path.name,
            "target_count": len(batch_target_ids),
            "resource_attachment_count": sum(
                len(row.get("resource_links") or []) for row in ledger.get("targets") or []
            ),
        })

    excluded = inventory.get("excluded_candidates") or []
    excluded_ids = {str(row.get("target_id") or "") for row in excluded}
    if len(excluded_ids) != inventory.get("excluded_hidden_unexposed_candidate_total"):
        raise ValueError("Hidden role candidate exclusions no longer match the frozen census")
    if excluded_ids & set(targets_by_id):
        raise ValueError("An explicitly excluded hidden role candidate entered the student target set")

    role_item_ids = {
        target_id for target_id, target in targets_by_id.items()
        if target.get("source_node_kind") == "role_item_candidate"
    }
    route_rows = inventory.get("route_contexts") or []
    if len(route_rows) != inventory.get("route_context_total"):
        raise ValueError("Role route-context count changed from the frozen denominator")
    route_audit = []
    for route in route_rows:
        item_ids = [str(item_id) for item_id in route.get("role_item_ids") or []]
        if not set(item_ids).issubset(role_item_ids):
            raise ValueError(f"Role route exposes a hidden or non-inventory role item: {route.get('route_id')}")
        open_ids = sorted(set(item_ids) - set(closed))
        route_audit.append({
            "route_id": route.get("route_id"),
            "role_id": route.get("role_id"),
            "area_id": route.get("area_id"),
            "role_item_count": len(item_ids),
            "resource_complete": not open_ids,
            "open_role_item_ids": open_ids,
        })

    kind_counts = Counter(target.get("source_node_kind") for target in targets)
    closed_kind_counts = Counter(row.get("source_node_kind") for row in closed.values())
    open_ids = sorted(set(targets_by_id) - set(closed))
    closed_route_count = sum(row["resource_complete"] for row in route_audit)
    return {
        "schema_version": 1,
        "artifact_id": "D078_ROLE_LEARNING_RESOURCE_COVERAGE",
        "audit_date": date.today().isoformat(),
        "status": "closed_role_resource_link_inventory" if not open_ids and closed_route_count == len(route_audit) else "open_role_resource_link_inventory",
        "content_scope": "resource_links_only",
        "domain_gate": inventory.get("domain_gate"),
        "area_gate": inventory.get("area_gate"),
        "fixed_target_total": len(targets),
        "target_count_by_source_node_kind": dict(sorted(kind_counts.items())),
        "quality_closed_targets": len(closed),
        "quality_closed_count_by_source_node_kind": dict(sorted(closed_kind_counts.items())),
        "open_targets": len(open_ids),
        "open_target_ids": open_ids,
        "excluded_hidden_unexposed_candidate_total": len(excluded_ids),
        "excluded_hidden_unexposed_candidate_ids": sorted(excluded_ids),
        "route_context_total": len(route_audit),
        "resource_complete_route_contexts": closed_route_count,
        "open_route_contexts": len(route_audit) - closed_route_count,
        "route_contexts_are_duplicate_resource_targets": False,
        "batch_summaries": batch_summaries,
        "closed_target_records": sorted(closed.values(), key=lambda row: row["target_id"]),
        "route_context_audit": route_audit,
    }


def main() -> None:
    coverage = build_coverage()
    OUTPUT_PATH.write_text(json.dumps(coverage, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "status": coverage["status"],
        "closed": coverage["quality_closed_targets"],
        "open": coverage["open_targets"],
        "target_total": coverage["fixed_target_total"],
        "route_contexts_complete": coverage["resource_complete_route_contexts"],
        "route_contexts_open": coverage["open_route_contexts"],
        "excluded_hidden": coverage["excluded_hidden_unexposed_candidate_total"],
        "output": str(OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
