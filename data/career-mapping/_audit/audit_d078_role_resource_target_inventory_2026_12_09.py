from __future__ import annotations

import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json


AUDIT_DIR = Path(__file__).resolve().parent
GRAPH_PATH = AUDIT_DIR / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
DOMAIN_INVENTORY_PATH = AUDIT_DIR / "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json"
AREA_COVERAGE_PATH = AUDIT_DIR / "D078_AREA_LEARNING_RESOURCE_COVERAGE_2026_12_07.json"
OUTPUT_PATH = AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_INVENTORY_2026_12_09.json"


def build_inventory() -> dict[str, Any]:
    graph = _read_json(GRAPH_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    area_coverage = _read_json(AREA_COVERAGE_PATH)
    if domain_inventory.get("status") != "closed_domain_resource_link_inventory":
        raise ValueError("D078 role inventory requires terminal domain resource closure")
    if area_coverage.get("status") != "closed_area_resource_link_inventory":
        raise ValueError("D078 role inventory requires terminal area resource closure")

    nodes = graph.get("nodes") or []
    nodes_by_id = {str(node["id"]): node for node in nodes if isinstance(node, dict) and node.get("id")}
    if len(nodes_by_id) != len(nodes):
        raise ValueError("Role inventory source graph contains missing or duplicate node IDs")

    route_rows = graph.get("method_area_role_routes") or []
    route_ids = [str(route.get("route_node_id") or "") for route in route_rows]
    if not all(route_ids) or len(route_ids) != len(set(route_ids)):
        raise ValueError("Role inventory route set contains missing or duplicate stable route IDs")

    role_areas: dict[str, set[str]] = defaultdict(set)
    item_roles: dict[str, set[str]] = defaultdict(set)
    item_areas: dict[str, set[str]] = defaultdict(set)
    item_routes: dict[str, set[str]] = defaultdict(set)
    role_route_ids: dict[str, set[str]] = defaultdict(set)
    route_records = []
    for route in route_rows:
        route_id = str(route["route_node_id"])
        role_id = str(route["role_id"])
        area_id = str(route["area_id"])
        role_areas[role_id].add(area_id)
        role_route_ids[role_id].add(route_id)
        role_items = [str(item_id) for item_id in route.get("role_item_ids") or []]
        if len(role_items) != len(set(role_items)):
            raise ValueError(f"Role route repeats a role-item target: {route_id}")
        missing_items = [item_id for item_id in role_items if item_id not in nodes_by_id]
        if missing_items:
            raise ValueError(f"Role route references unknown role items: {route_id}: {missing_items}")
        for item_id in role_items:
            if nodes_by_id[item_id].get("kind") != "role_item_candidate":
                raise ValueError(f"Role route item has unexpected node kind: {route_id}/{item_id}")
            item_roles[item_id].add(role_id)
            item_areas[item_id].add(area_id)
            item_routes[item_id].add(route_id)
        route_records.append({
            "route_id": route_id,
            "method_id": str(route["method_id"]),
            "area_id": area_id,
            "role_id": role_id,
            "role_item_ids": role_items,
            "method_specific_role_item_ids": [
                str(item_id) for item_id in route.get("method_specific_role_item_ids") or []
            ],
            "role_item_exposure": (nodes_by_id.get(route_id) or {}).get("role_item_exposure"),
            "cross_area_role": False,
        })

    role_area_pairs = sorted(
        { (role_id, area_id) for role_id, area_ids in role_areas.items() for area_id in area_ids }
    )
    cross_area_roles = {role_id for role_id, area_ids in role_areas.items() if len(area_ids) > 1}
    for route in route_records:
        route["cross_area_role"] = route["role_id"] in cross_area_roles

    eligible_kinds = {"role", "role_task_family", "role_item_candidate"}
    targets = []
    excluded_candidates = []
    for node in nodes:
        kind = node.get("kind")
        if kind not in eligible_kinds:
            continue
        node_id = str(node["id"])
        role_id = node_id if kind == "role" else str(node.get("role_id") or "")
        role_ids = {role_id} if kind == "role" and role_id else set()
        if kind == "role_item_candidate":
            role_ids = item_roles.get(node_id, set())
            area_ids = item_areas.get(node_id, set())
            route_refs = item_routes.get(node_id, set())
            learning_links = node.get("learning_links") or []
            role_id = next(iter(role_ids)) if len(role_ids) == 1 else None
        elif kind == "role":
            area_ids = role_areas.get(node_id, set())
            route_refs = role_route_ids.get(node_id, set())
            learning_links = []
        else:
            role_ids = {role_id} if role_id else set()
            area_ids = role_areas.get(role_id, set())
            route_refs = {
                route["route_id"] for route in route_records
                if route["role_id"] == role_id and route["area_id"] in area_ids
            }
            learning_links = []

        review_status_counts = Counter(
            str(link.get("review_status") or "unspecified")
            for link in learning_links if isinstance(link, dict)
        )
        target_record = {
            "target_id": node_id,
            "source_node_kind": kind,
            "target_name": str(node.get("label") or node_id),
            "role_id": role_id or None,
            "role_ids": sorted(role_ids),
            "area_ids": sorted(area_ids),
            "route_context_count": len(route_refs),
            "existing_resource_count": len(node.get("resources") or []),
            "existing_learning_link_count": len(learning_links),
            "existing_learning_link_review_status_counts": dict(sorted(review_status_counts.items())),
            "target_context_status": "route_exposed",
            "inventory_disposition": "open_resource_review_required",
            "student_visible": node.get("student_visible"),
            "student_selectable": node.get("student_selectable"),
        }
        if kind == "role_item_candidate" and not route_refs:
            if node.get("student_visible") is not False or node.get("student_selectable") is not False:
                raise ValueError(f"Unexposed role item is not explicitly hidden and non-selectable: {node_id}")
            excluded_candidates.append({
                **target_record,
                "inventory_disposition": "terminal_exclusion_hidden_not_in_student_route",
                "exclusion_reason": "No method-area-role route exposes this item, and the source graph marks it hidden and non-selectable; existing candidate links are not promoted or exposed.",
            })
        else:
            if node.get("student_visible") is not True:
                raise ValueError(f"Role learning target is not student-visible: {node_id}")
            if kind == "role_item_candidate" and not node.get("student_selectable"):
                raise ValueError(f"Role-item resource target is not selectable: {node_id}")
            targets.append(target_record)

    targets.sort(key=lambda target: (target["source_node_kind"], target["target_id"]))
    kind_counts = Counter(target["source_node_kind"] for target in targets)
    if kind_counts != Counter({"role": 19, "role_task_family": 19, "role_item_candidate": 164}):
        raise ValueError(f"Role target denominator changed: {dict(kind_counts)}")
    if len(route_records) != 423:
        raise ValueError(f"Role route-context denominator changed: expected 423, found {len(route_records)}")
    if len(role_area_pairs) != 26 or len(cross_area_roles) != 7:
        raise ValueError(
            f"Role-area intersection changed: {len(role_area_pairs)} role-area pairs, "
            f"{len(cross_area_roles)} cross-area roles"
        )
    excluded_ids = sorted(target["target_id"] for target in excluded_candidates)
    if excluded_ids != [
        "role-item:103:investigation-research-methods-essential",
        "role-item:116:communication-essential",
        "role-item:127:forensic-anthropology-optional",
        "role-item:142:history-of-philosophy-essential",
        "role-item:143:human-physiology-optional",
        "role-item:153:investigation-research-methods-essential",
        "role-item:160:logic-essential",
        "role-item:55:advertising-techniques-optional",
        "role-item:81:communication-essential",
    ]:
        raise ValueError(f"Hidden unexposed role-item set changed: {excluded_ids}")

    return {
        "schema_version": 1,
        "artifact_id": "D078_ROLE_LEARNING_RESOURCE_INVENTORY_2026_12_09",
        "inventory_date": "2026-12-09",
        "inventory_status": "frozen_target_denominator",
        "content_scope": "resource_links_only",
        "status": "open_resource_enrichment_not_live",
        "scope": "D078 role, role-task and role-owned learning-resource links; route contexts are audited separately and are not duplicate resource targets.",
        "domain_gate": {
            "status": domain_inventory.get("status"),
            "target_total": (domain_inventory.get("counts") or {}).get("fixed_domain_target_total"),
            "quality_closed_targets": (domain_inventory.get("counts") or {}).get("quality_closed_targets"),
            "open_targets": (domain_inventory.get("counts") or {}).get("open_quality_targets"),
        },
        "area_gate": {
            "status": area_coverage.get("status"),
            "target_total": area_coverage.get("fixed_target_total"),
            "quality_closed_targets": area_coverage.get("quality_closed_targets"),
            "open_targets": area_coverage.get("open_targets"),
        },
        "source_graph": {
            "path": str(GRAPH_PATH.relative_to(GRAPH_PATH.parents[3])).replace("\\", "/"),
            "sha256": hashlib.sha256(GRAPH_PATH.read_bytes()).hexdigest(),
            "schema_version": graph.get("schema_version"),
        },
        "target_total": len(targets),
        "candidate_census_total": len(targets) + len(excluded_candidates),
        "target_count_by_source_node_kind": dict(sorted(kind_counts.items())),
        "role_count": len(role_areas),
        "role_area_pair_count": len(role_area_pairs),
        "cross_area_role_count": len(cross_area_roles),
        "route_context_total": len(route_records),
        "excluded_hidden_unexposed_candidate_total": len(excluded_candidates),
        "excluded_hidden_unexposed_candidate_ids": excluded_ids,
        "route_contexts_are_resource_targets": False,
        "route_context_rule": "Each method-area-role route must expose only its listed role-item targets; route coverage is checked against their reviewed resource bundles without duplicating bundle targets.",
        "role_area_pairs": [
            {"role_id": role_id, "area_id": area_id, "cross_area_role": role_id in cross_area_roles}
            for role_id, area_id in role_area_pairs
        ],
        "cross_area_role_ids": sorted(cross_area_roles),
        "targets": targets,
        "excluded_candidates": sorted(excluded_candidates, key=lambda target: target["target_id"]),
        "route_contexts": sorted(route_records, key=lambda route: route["route_id"]),
    }


def main() -> None:
    inventory = build_inventory()
    OUTPUT_PATH.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "status": inventory["inventory_status"],
        "target_total": inventory["target_total"],
        "targets_by_kind": inventory["target_count_by_source_node_kind"],
        "role_area_pairs": inventory["role_area_pair_count"],
        "cross_area_roles": inventory["cross_area_role_count"],
        "route_contexts": inventory["route_context_total"],
        "output": str(OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])).replace("\\", "/"),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
