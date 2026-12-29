from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    LEDGER_PATH,
    _read_json,
    apply_area_resource_enrichment,
)
from apply_d078_resource_projection_delta import _add_missing_area_target_nodes
from export_d078_method_aware_ui_data_2026_10_19 import (
    RESOURCE_BACKLOG_OUT,
    RESOURCE_REVIEW_LEDGER,
    _is_student_learning_resource,
    _learning_resource_metadata_gate,
    _merge_resource_candidate_reviews,
)


ROOT = Path(__file__).resolve().parents[3]
UI_PROJECTION_PATH = ROOT / "src" / "data" / "d078MethodAwareUiData.json"


def project_area_resource_batch(
    ui_projection: dict[str, Any],
    ledger_path: Path = LEDGER_PATH,
) -> dict[str, Any]:
    ui_nodes = ui_projection.get("nodes_by_id")
    if not isinstance(ui_nodes, dict):
        raise ValueError("D078 UI projection is missing nodes_by_id")

    area_inventory = _read_json(AREA_INVENTORY_PATH)
    graph = {
        "schema_version": (area_inventory.get("source_graph") or {}).get("schema_version"),
        "nodes": list(ui_nodes.values()),
    }
    ledger = _read_json(ledger_path)
    visible_target_ids = {
        str(target.get("target_id") or "")
        for target in area_inventory.get("targets") or []
        if target.get("student_visible") is True
    }
    visible_targets = [
        target
        for target in ledger.get("targets") or []
        if str(target.get("target_id") or "") in visible_target_ids
    ]
    referenced_ids = {
        str(link.get("resource_id") or "")
        for target in visible_targets
        for link in target.get("resource_links") or []
    }
    projection_ledger = {
        **ledger,
        "target_count": len(visible_targets),
        "targets": visible_targets,
        "resources": [
            resource
            for resource in ledger.get("resources") or []
            if str(resource.get("id") or "") in referenced_ids
        ],
    }
    removed_count = sum(
        resource_id in {
            str(resource.get("id") or "")
            for resource in (ui_nodes.get(target_id) or {}).get("resources") or []
            if isinstance(resource, dict)
        }
        for target_id, resource_ids in (projection_ledger.get("superseded_resource_ids_by_target") or {}).items()
        if target_id in visible_target_ids
        for resource_id in resource_ids
    )
    with tempfile.TemporaryDirectory() as temp_dir:
        visible_ledger_path = Path(temp_dir) / "visible-area-resource-ledger.json"
        visible_ledger_path.write_text(
            json.dumps(projection_ledger, ensure_ascii=False),
            encoding="utf-8",
        )
        _add_missing_area_target_nodes(graph, [visible_ledger_path])
        projected_graph = apply_area_resource_enrichment(
            graph,
            visible_ledger_path,
            AREA_INVENTORY_PATH,
            DOMAIN_INVENTORY_PATH,
        )
    ui_projection["nodes_by_id"] = {
        str(node["id"]): node
        for node in projected_graph.get("nodes") or []
        if isinstance(node, dict) and node.get("id")
    }

    previous_gate = ui_projection.get("learning_resource_metadata_gate") or {}
    resource_backlog = _read_json(RESOURCE_BACKLOG_OUT)
    review_ledger = _read_json(RESOURCE_REVIEW_LEDGER)
    _, candidate_counts = _merge_resource_candidate_reviews(
        resource_backlog.get("records") or [],
        review_ledger,
    )
    typed_resource_count = sum(
        _is_student_learning_resource(resource)
        for node in ui_projection["nodes_by_id"].values()
        for resource in (node.get("resources") or [])
    )
    ui_projection["learning_resource_metadata_gate"] = _learning_resource_metadata_gate(
        typed_student_resource_records=typed_resource_count,
        withheld_untyped_reference_count=int(previous_gate.get("withheld_untyped_reference_count", 0)),
        withheld_unique_url_count=int(previous_gate.get("withheld_unique_url_count", 0)),
        candidate_counts=candidate_counts,
    )

    return {
        "batch_id": ledger.get("batch_id"),
        "target_count": len(visible_targets),
        "resource_attachment_count": sum(
            len(target.get("resource_links") or []) for target in visible_targets
        ),
        "superseded_resource_placements_removed": removed_count,
    }


def _atomic_write_json(path: Path, value: dict[str, Any]) -> None:
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as output:
            temporary_path = Path(output.name)
            json.dump(value, output, ensure_ascii=False, separators=(",", ":"))
            output.write("\n")
        os.replace(temporary_path, path)
    finally:
        if temporary_path is not None and temporary_path.exists():
            temporary_path.unlink()


def main() -> None:
    ledger_path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else LEDGER_PATH
    projection = _read_json(UI_PROJECTION_PATH)
    summary = project_area_resource_batch(projection, ledger_path)
    _atomic_write_json(UI_PROJECTION_PATH, projection)
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
