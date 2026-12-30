from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _read_json
from d078_role_resource_enrichment import GRAPH_PATH, apply_role_resource_enrichment
from export_d078_method_aware_ui_data_2026_10_19 import (
    RESOURCE_BACKLOG_OUT,
    RESOURCE_REVIEW_LEDGER,
    _is_student_learning_resource,
    _learning_resource_metadata_gate,
    _merge_resource_candidate_reviews,
)


ROOT = Path(__file__).resolve().parents[3]
UI_PROJECTION_PATH = ROOT / "src" / "data" / "d078MethodAwareUiData.json"


def project_role_resource_batch(
    ui_projection: dict[str, Any],
    graph: dict[str, Any],
    ledger_path: Path,
) -> dict[str, Any]:
    ledger = _read_json(ledger_path)
    projected_graph = apply_role_resource_enrichment(graph, ledger_path)
    graph_nodes = {
        str(node["id"]): node
        for node in projected_graph.get("nodes") or []
        if isinstance(node, dict) and node.get("id")
    }
    ui_nodes = ui_projection.get("nodes_by_id")
    if not isinstance(ui_nodes, dict):
        raise ValueError("D078 UI projection is missing nodes_by_id")

    for target in ledger.get("targets") or []:
        target_id = str(target.get("target_id") or "")
        superseded_resource_ids = {
            str(resource_id)
            for resource_id in (ledger.get("superseded_resource_ids_by_target") or {}).get(target_id, [])
        }
        graph_node = graph_nodes.get(target_id)
        ui_node = ui_nodes.get(target_id)
        if graph_node is None or ui_node is None:
            raise ValueError(f"D078 role resource target is absent from graph or UI projection: {target_id}")

        merged_resources = {
            str(resource["id"]): resource
            for resource in ui_node.get("resources") or []
            if isinstance(resource, dict)
            and resource.get("id")
            and str(resource["id"]) not in superseded_resource_ids
        }
        for resource in graph_node.get("resources") or []:
            resource_id = str(resource.get("id") or "")
            if not resource_id:
                continue
            existing = merged_resources.get(resource_id)
            if existing and existing.get("url") != resource.get("url"):
                existing_provenance = existing.get("sourceProvenance") or {}
                replacement_provenance = resource.get("sourceProvenance") or {}
                same_reviewed_source = (
                    existing.get("id") == resource_id
                    and resource.get("id") == resource_id
                    and existing_provenance.get("source_id") == resource_id
                    and replacement_provenance.get("source_id") == resource_id
                    and existing.get("provider") == resource.get("provider")
                    and existing.get("mediaType") == resource.get("mediaType")
                    and existing.get("ownershipScope") == resource.get("ownershipScope") == "role"
                )
                if not same_reviewed_source:
                    raise ValueError(f"Conflicting D078 UI resource URL: {target_id}/{resource_id}")
            merged_resources[resource_id] = resource

        ui_node["resources"] = sorted(
            merged_resources.values(),
            key=lambda resource: (resource.get("sequenceOrder", 0), resource.get("id", "")),
        )
        ui_node["learning_resource_ids"] = list(dict.fromkeys([
            *[
                str(resource_id)
                for resource_id in (ui_node.get("learning_resource_ids") or [])
                if str(resource_id) not in superseded_resource_ids
            ],
            *(graph_node.get("learning_resource_ids") or []),
        ]))

    previous_gate = ui_projection.get("learning_resource_metadata_gate") or {}
    resource_backlog = _read_json(RESOURCE_BACKLOG_OUT)
    review_ledger = _read_json(RESOURCE_REVIEW_LEDGER)
    _, candidate_counts = _merge_resource_candidate_reviews(
        resource_backlog.get("records") or [],
        review_ledger,
    )
    typed_resource_count = sum(
        _is_student_learning_resource(resource)
        for node in ui_nodes.values()
        for resource in (node.get("resources") or [])
    )
    ui_projection["learning_resource_metadata_gate"] = _learning_resource_metadata_gate(
        typed_student_resource_records=typed_resource_count,
        withheld_untyped_reference_count=int(previous_gate.get("withheld_untyped_reference_count", 0)),
        withheld_unique_url_count=int(previous_gate.get("withheld_unique_url_count", 0)),
        candidate_counts=candidate_counts,
    )

    return ui_projection


def sync_role_resource_batch(ledger_path: Path) -> dict[str, Any]:
    ui_projection = _read_json(UI_PROJECTION_PATH)
    graph = _read_json(GRAPH_PATH)
    ledger = _read_json(ledger_path)
    projected = project_role_resource_batch(ui_projection, graph, ledger_path)
    UI_PROJECTION_PATH.write_text(
        json.dumps(projected, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return {
        "batch_id": ledger.get("batch_id"),
        "target_count": len(ledger.get("targets") or []),
        "resource_attachment_count": sum(
            len(target.get("resource_links") or []) for target in ledger.get("targets") or []
        ),
        "projection": str(UI_PROJECTION_PATH),
    }


def main() -> None:
    default_ledger = Path(__file__).resolve().parent / "d078_role_resource_enrichment_2026_12_14_political_international.json"
    ledger_path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else default_ledger
    print(json.dumps(sync_role_resource_batch(ledger_path), ensure_ascii=False))


if __name__ == "__main__":
    main()
