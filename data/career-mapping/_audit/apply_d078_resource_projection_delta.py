from __future__ import annotations

import argparse
import gzip
import json
import os
import tempfile
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    DOMAIN_INVENTORY_PATH,
    apply_area_resource_enrichment,
)
from d078_domain_methods_resource_enrichment import apply_domain_methods_resource_enrichment
from export_d078_method_aware_ui_data_2026_10_19 import (
    RESOURCE_BACKLOG_OUT,
    RESOURCE_REVIEW_LEDGER,
    GRAPH_GZ,
    _student_projection_node,
    _is_student_learning_resource,
    _learning_resource_metadata_gate,
    _merge_resource_candidate_reviews,
)


ROOT = Path(__file__).resolve().parents[3]
PROJECTION_PATH = ROOT / "src/data/d078MethodAwareUiData.json"
SOURCE_GRAPH_PATH = GRAPH_GZ


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _atomic_write_json(path: Path, value: dict[str, Any], compact: bool = False) -> None:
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
            if compact:
                json.dump(value, output, ensure_ascii=False, separators=(",", ":"))
            else:
                json.dump(value, output, ensure_ascii=False, indent=2)
            output.write("\n")
        os.replace(temporary_path, path)
    finally:
        if temporary_path is not None and temporary_path.exists():
            temporary_path.unlink()


def _iter_route_graph_nodes(path: Path):
    opener = gzip.open if path.suffix == ".gz" else open
    decoder = json.JSONDecoder()
    marker = '\n  "nodes": ['
    with opener(path, "rt", encoding="utf-8") as source:
        buffer = ""
        while marker not in buffer:
            chunk = source.read(1024 * 1024)
            if not chunk:
                raise ValueError(f"Canonical D078 route graph has no top-level nodes array: {path}")
            buffer += chunk
            if marker not in buffer and len(buffer) > len(marker):
                buffer = buffer[-(len(marker) - 1):]
        buffer = buffer[buffer.index(marker) + len(marker):]
        while True:
            buffer = buffer.lstrip()
            if not buffer:
                buffer = source.read(1024 * 1024)
                if not buffer:
                    raise ValueError(f"Canonical D078 route graph nodes array is unterminated: {path}")
                continue
            if buffer.startswith("]"):
                return
            if buffer.startswith(","):
                buffer = buffer[1:]
                continue
            try:
                node, consumed = decoder.raw_decode(buffer)
            except json.JSONDecodeError:
                chunk = source.read(1024 * 1024)
                if not chunk:
                    raise ValueError(f"Could not decode a canonical D078 route graph node: {path}")
                buffer += chunk
                continue
            if isinstance(node, dict):
                yield node
            buffer = buffer[consumed:]


def _add_missing_area_target_nodes(
    graph: dict[str, Any],
    area_ledger_paths: list[Path],
) -> int:
    visible_target_ids = _visible_area_target_ids()
    present_ids = {
        str(node.get("id") or "")
        for node in graph.get("nodes") or []
        if isinstance(node, dict)
    }
    missing_ids = {
        str(target.get("target_id") or "")
        for ledger_path in area_ledger_paths
        for target in (_read_json(ledger_path).get("targets") or [])
        if isinstance(target, dict)
        and target.get("target_id")
        and str(target["target_id"]) in visible_target_ids
        and str(target["target_id"]) not in present_ids
    }
    if not missing_ids:
        return 0

    found_ids: set[str] = set()
    for node in _iter_route_graph_nodes(SOURCE_GRAPH_PATH):
        node_id = str(node.get("id") or "")
        if node_id in missing_ids:
            graph["nodes"].append(node)
            found_ids.add(node_id)
            if found_ids == missing_ids:
                break
    unresolved_ids = sorted(missing_ids - found_ids)
    if unresolved_ids:
        raise ValueError(
            "Canonical D078 source graph is missing fixed area target nodes: "
            + ", ".join(unresolved_ids)
        )
    return len(found_ids)


def _visible_area_target_ids() -> set[str]:
    inventory = _read_json(AREA_INVENTORY_PATH)
    return {
        str(target.get("target_id") or "")
        for target in inventory.get("targets") or []
        if isinstance(target, dict)
        and target.get("target_id")
        and target.get("student_visible") is True
    }


def _area_ledger_resource_ids(ledger: dict[str, Any]) -> set[str]:
    resource_ids = {
        str(resource.get("id") or "")
        for resource in ledger.get("resources") or []
        if resource.get("id")
    }
    resource_ids.update(
        str(link.get("resource_id") or "")
        for target in ledger.get("targets") or []
        for link in target.get("resource_links") or []
        if link.get("resource_id")
    )
    return resource_ids


def _project_area_targets(
    graph: dict[str, Any],
    ledger_path: Path,
    resource_ids: set[str],
) -> int:
    ledger = _read_json(ledger_path)
    visible_target_ids = _visible_area_target_ids()
    matched_targets = [
        target
        for target in ledger.get("targets") or []
        if str(target.get("target_id") or "") in visible_target_ids
        if resource_ids.intersection(
            str(link.get("resource_id") or "")
            for link in target.get("resource_links") or []
        )
    ]
    if not matched_targets:
        return 0

    referenced_ids = {
        str(link.get("resource_id") or "")
        for target in matched_targets
        for link in target.get("resource_links") or []
    }
    subset_ledger = {
        **ledger,
        "target_count": len(matched_targets),
        "targets": matched_targets,
        "resources": [
            resource
            for resource in ledger.get("resources") or []
            if str(resource.get("id") or "") in referenced_ids
        ],
    }
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="\n",
            dir=ledger_path.parent,
            prefix=".d078-area-resource-delta.",
            suffix=".json",
            delete=False,
        ) as output:
            temporary_path = Path(output.name)
            json.dump(subset_ledger, output, ensure_ascii=False, indent=2)
            output.write("\n")
        apply_area_resource_enrichment(
            graph,
            temporary_path,
            AREA_INVENTORY_PATH,
            DOMAIN_INVENTORY_PATH,
        )
    finally:
        if temporary_path is not None and temporary_path.exists():
            temporary_path.unlink()
    return len(matched_targets)


def apply_projection_delta(
    projection: dict[str, Any],
    domain_ledger_paths: list[Path],
    area_ledger_paths: list[Path],
) -> tuple[dict[str, int], dict[str, Any]]:
    schema_version = str(projection.get("source_schema_version") or "")
    area_inventory = _read_json(AREA_INVENTORY_PATH)
    expected_version = str((area_inventory.get("source_graph") or {}).get("schema_version") or "")
    if not schema_version or schema_version != expected_version:
        raise ValueError("Incremental projection requires a matching canonical D078 graph schema version")

    nodes_by_id = projection.get("nodes_by_id")
    if not isinstance(nodes_by_id, dict) or not nodes_by_id:
        raise ValueError("Incremental projection requires nodes_by_id")
    hidden_area_task_ids = {
        str(target.get("target_id") or "")
        for target in _read_json(AREA_INVENTORY_PATH).get("targets") or []
        if isinstance(target, dict)
        and target.get("source_node_kind") == "area_task_family"
        and target.get("student_visible") is not True
    }
    for target_id in hidden_area_task_ids:
        nodes_by_id.pop(target_id, None)
    graph = {"schema_version": schema_version, "nodes": list(nodes_by_id.values())}
    existing_node_ids = set(nodes_by_id)
    added_area_source_nodes = _add_missing_area_target_nodes(graph, area_ledger_paths)

    resource_ids_to_project: set[str] = set()
    for ledger_path in domain_ledger_paths:
        ledger = _read_json(ledger_path)
        resource_ids_to_project.update(
            str(resource.get("id") or "")
            for resource in ledger.get("resources") or []
            if resource.get("id")
        )
        apply_domain_methods_resource_enrichment(graph, ledger_path)

    for ledger_path in area_ledger_paths:
        ledger = _read_json(ledger_path)
        resource_ids_to_project.update(_area_ledger_resource_ids(ledger))

    area_target_count = sum(
        _project_area_targets(graph, ledger_path, resource_ids_to_project)
        for ledger_path in area_ledger_paths
    )
    projection["nodes_by_id"] = {
        node["id"]: (
            _student_projection_node(node)
            if node["id"] not in existing_node_ids
            else node
        )
        for node in graph["nodes"]
    }

    resource_backlog = _read_json(RESOURCE_BACKLOG_OUT)
    review_ledger = _read_json(RESOURCE_REVIEW_LEDGER)
    candidate_records, candidate_counts = _merge_resource_candidate_reviews(
        resource_backlog.get("records") or [],
        review_ledger,
    )
    resource_backlog["records"] = candidate_records
    resource_backlog["status"] = (
        "open_resource_candidate_review"
        if candidate_counts["open_candidate_count"]
        else "closed_resource_candidate_review"
    )
    for count_name, count_value in candidate_counts.items():
        resource_backlog[count_name] = count_value

    typed_resource_count = sum(
        _is_student_learning_resource(resource)
        for node in projection["nodes_by_id"].values()
        for resource in (node.get("resources") or [])
    )
    previous_gate = projection.get("learning_resource_metadata_gate") or {}
    projection["learning_resource_metadata_gate"] = _learning_resource_metadata_gate(
        typed_student_resource_records=typed_resource_count,
        withheld_untyped_reference_count=int(previous_gate.get("withheld_untyped_reference_count", 0)),
        withheld_unique_url_count=int(previous_gate.get("withheld_unique_url_count", 0)),
        candidate_counts=candidate_counts,
    )
    return {
        "domain_target_count": sum(
            len((_read_json(path).get("targets") or [])) for path in domain_ledger_paths
        ),
        "area_target_count": area_target_count,
        "added_area_source_nodes": added_area_source_nodes,
        "typed_student_resource_records": typed_resource_count,
        "open_candidate_count": candidate_counts["open_candidate_count"],
        "reviewed_candidate_count": candidate_counts["reviewed_candidate_count"],
    }, resource_backlog


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Apply verified D078 resource ledgers to the compact UI projection without loading the full route graph."
    )
    parser.add_argument("--domain-ledger", action="append", type=Path, required=True)
    parser.add_argument("--area-ledger", action="append", type=Path, default=[])
    arguments = parser.parse_args()

    projection = _read_json(PROJECTION_PATH)
    summary, resource_backlog = apply_projection_delta(
        projection,
        arguments.domain_ledger,
        arguments.area_ledger,
    )
    _atomic_write_json(RESOURCE_BACKLOG_OUT, resource_backlog)
    _atomic_write_json(PROJECTION_PATH, projection, compact=True)
    print(
        "D078 resource projection delta: "
        f"{summary['domain_target_count']} domain targets, "
        f"{summary['area_target_count']} area targets, "
        f"{summary['typed_student_resource_records']} typed resource records, "
        f"{summary['reviewed_candidate_count']} reviewed / "
        f"{summary['open_candidate_count']} open raw references."
    )


if __name__ == "__main__":
    main()
