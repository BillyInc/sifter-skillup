from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
AUDIT_DIR = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(AUDIT_DIR) not in sys.path:
    sys.path.insert(0, str(AUDIT_DIR))

from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    _read_json,
    apply_area_resource_enrichment,
)


OUTPUT_PATH = AUDIT_DIR / "D078_AREA_LEARNING_RESOURCE_COVERAGE_2026_12_07.json"
UI_PROJECTION_PATH = ROOT / "src/data/d078MethodAwareUiData.json"
AREA_TERMINAL_STATUS = "closed_area_resource_link_inventory"
OPEN_TERMINAL_STATUS = "open_area_resource_link_inventory"


def build_coverage(
    area_inventory: dict[str, Any],
    domain_inventory: dict[str, Any],
    ledgers: list[dict[str, Any]],
    ui_projection: dict[str, Any],
) -> dict[str, Any]:
    if area_inventory.get("inventory_status") != "frozen_target_denominator":
        raise ValueError("The D078 area coverage audit needs the frozen target denominator")
    if area_inventory.get("domain_gate", {}).get("status") != "closed_domain_resource_link_inventory":
        raise ValueError("Area coverage cannot be audited before terminal domain closure")

    inventory_targets = area_inventory.get("targets") or []
    inventory_by_id = {str(target.get("target_id") or ""): target for target in inventory_targets}
    if len(inventory_by_id) != area_inventory.get("target_total"):
        raise ValueError("The frozen D078 area target denominator is incomplete or duplicated")
    nodes = []
    for target_id, target in inventory_by_id.items():
        nodes.append({
            "id": target_id,
            "kind": target.get("source_node_kind"),
            "label": target.get("target_name"),
            "area_id": target.get("area_id"),
            "student_visible": target.get("student_visible"),
            "student_selectable": target.get("student_selectable"),
            "resources": [],
            "learning_resource_ids": [],
        })
    graph = {
        "schema_version": area_inventory.get("source_graph", {}).get("schema_version"),
        "nodes": nodes,
    }

    target_to_batch: dict[str, str] = {}
    batch_summaries = []
    for ledger in ledgers:
        batch_id = str(ledger.get("batch_id") or "")
        if not batch_id:
            raise ValueError("A D078 area-resource ledger has no batch ID")
        for target in ledger.get("targets") or []:
            target_id = str(target.get("target_id") or "")
            if target_id in target_to_batch:
                raise ValueError(f"D078 area target appears in multiple resource batches: {target_id}")
            target_to_batch[target_id] = batch_id
        apply_area_resource_enrichment(graph, _ledger_path_for(ledger, ledgers))
        batch_summaries.append({
            "batch_id": batch_id,
            "target_count": ledger.get("target_count"),
            "quality_review_status": ledger.get("quality_review_status"),
            "status": ledger.get("status"),
        })

    unknown_targets = sorted(set(target_to_batch) - set(inventory_by_id))
    if unknown_targets:
        raise ValueError(f"Area-resource ledgers contain targets outside the frozen denominator: {unknown_targets}")

    projected_nodes = ui_projection.get("nodes_by_id") or {}
    projected_target_ids = []
    missing_visible_projection = []
    unsafe_hidden_projection = []
    for target_id, target in inventory_by_id.items():
        if target_id not in target_to_batch:
            continue
        if target.get("student_visible") is True:
            projected_node = projected_nodes.get(target_id)
            if not isinstance(projected_node, dict):
                missing_visible_projection.append(target_id)
                continue
            expected_resource_ids = {
                str(link.get("resource_id") or "")
                for batch in ledgers for ledger_target in batch.get("targets") or []
                if ledger_target.get("target_id") == target_id
                for link in ledger_target.get("resource_links") or []
            }
            projected_resource_ids = {
                str(resource.get("id") or "")
                for resource in projected_node.get("resources") or []
                if isinstance(resource, dict)
            }
            if not expected_resource_ids.issubset(projected_resource_ids):
                missing_visible_projection.append(target_id)
                continue
            projected_target_ids.append(target_id)
        elif target.get("source_node_kind") == "area_task_family":
            projected_node = projected_nodes.get(target_id)
            if isinstance(projected_node, dict) and projected_node.get("student_visible") is True:
                unsafe_hidden_projection.append(target_id)
            elif isinstance(projected_node, dict) and projected_node.get("resources"):
                unsafe_hidden_projection.append(target_id)
    if missing_visible_projection:
        raise ValueError(f"Visible area resource targets are not present in the exported UI projection: {sorted(missing_visible_projection)}")
    if unsafe_hidden_projection:
        raise ValueError(f"Hidden area task-family gates were opened in the exported projection: {sorted(unsafe_hidden_projection)}")

    target_counts = Counter(target.get("area_id") for target in inventory_targets)
    closed_counts = Counter(target.get("area_id") for target in inventory_targets if target.get("target_id") in target_to_batch)
    areas = []
    for area_id in sorted(target_counts):
        total = target_counts[area_id]
        closed = closed_counts[area_id]
        areas.append({
            "area_id": area_id,
            "target_total": total,
            "quality_closed_targets": closed,
            "open_targets": total - closed,
            "status": AREA_TERMINAL_STATUS if closed == total else OPEN_TERMINAL_STATUS,
        })

    target_total = len(inventory_targets)
    closed_total = len(target_to_batch)
    open_ids = sorted(set(inventory_by_id) - set(target_to_batch))
    return {
        "schema_version": 1,
        "scope": "D078 area learning-resource links only",
        "content_scope": "resource_links_only",
        "inventory_status": area_inventory.get("inventory_status"),
        "status": AREA_TERMINAL_STATUS if closed_total == target_total else OPEN_TERMINAL_STATUS,
        "live_status": "local_projection_only_not_live_or_database_persisted",
        "frozen_on": area_inventory.get("frozen_on"),
        "fixed_target_total": target_total,
        "quality_closed_targets": closed_total,
        "open_targets": target_total - closed_total,
        "targets_in_exported_projection": len(projected_target_ids),
        "quality_note": "A target closes only when a dated resource-only batch is revalidated against the closed D078 resource catalog, exact target-specific locators, three or more media types, multiple learning levels, Nigerian context for this area, and a successful projection. Hidden task families remain in the denominator and retain their original visibility gates. The entire inventory closes only when all frozen targets close.",
        "area_summaries": areas,
        "batches": batch_summaries,
        "open_target_ids": open_ids,
    }


def _ledger_path_for(ledger: dict[str, Any], ledgers: list[dict[str, Any]]) -> Path:
    path_value = ledger.get("_audit_path")
    if not path_value:
        raise ValueError("Coverage audit ledger records need their checked-in source path")
    return Path(path_value)


def load_ledgers(audit_dir: Path = AUDIT_DIR) -> list[dict[str, Any]]:
    ledgers = []
    for path in sorted(audit_dir.glob("d078_area_resource_enrichment_*.json")):
        ledger = _read_json(path)
        ledger["_audit_path"] = str(path)
        ledgers.append(ledger)
    return ledgers


def run_audit() -> dict[str, Any]:
    area_inventory = _read_json(AREA_INVENTORY_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    ui_projection = _read_json(UI_PROJECTION_PATH)
    return build_coverage(area_inventory, domain_inventory, load_ledgers(), ui_projection)


def main() -> None:
    coverage = run_audit()
    OUTPUT_PATH.write_text(json.dumps(coverage, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "status": coverage["status"],
        "closed": coverage["quality_closed_targets"],
        "open": coverage["open_targets"],
        "areas": coverage["area_summaries"],
        "output": str(OUTPUT_PATH.relative_to(ROOT)),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
