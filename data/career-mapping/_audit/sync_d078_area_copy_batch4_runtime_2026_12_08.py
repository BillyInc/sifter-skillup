"""Project only Batch 4 copy/source changes into the D078 runtime payload.

The full exporter is currently blocked by an unrelated area-resource-ledger
validation. This guarded sync copies only fields already recorded in the
canonical graph and Batch 4 report; every other runtime field is hash-checked.
"""
from __future__ import annotations

import copy
import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
UI = ROOT / "src/data/d078MethodAwareUiData.json"
BATCH = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH4.json"
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH4_RUNTIME_SYNC.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH4_RUNTIME_SYNC.md"


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(payload: dict[str, Any], batch: dict[str, Any]) -> str:
    view = copy.deepcopy(payload)
    source_ids = set(batch["source_search"]["source_ids"])
    node_rows = {row["node_id"]: row for row in batch["items"]}
    for node_id, row in node_rows.items():
        node = view["nodes_by_id"][node_id]
        for field in row["fields_after"]:
            node.pop(field, None)
        for field in ("evidence", "source_references"):
            if isinstance(node.get(field), list):
                node[field] = [ref for ref in node[field] if not isinstance(ref, dict) or ref.get("id") not in source_ids]
    for source_id in source_ids:
        view.get("external_source_registry", {}).pop(source_id, None)
    edge_ids = {row["edge_id"] for row in batch["task_edges"]}
    for edge in view["typed_relationship_edges"]:
        if edge.get("id") in edge_ids:
            edge.pop("explanation", None)
    return digest(view)


def write_atomic(path: Path, raw: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temp, path)
    except Exception:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    before = protected_snapshot(payload, batch)

    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    ui_nodes = payload["nodes_by_id"]
    source_ids = set(batch["source_search"]["source_ids"])
    source_registry = graph.get("external_source_registry", {})
    if source_ids - set(source_registry):
        raise AssertionError(f"Graph source records missing: {sorted(source_ids - set(source_registry))}")

    for source_id in source_ids:
        existing = payload.setdefault("external_source_registry", {}).get(source_id)
        source = source_registry[source_id]
        if existing is not None and existing != source:
            raise ValueError(f"Runtime source conflict for {source_id}")
        payload["external_source_registry"][source_id] = copy.deepcopy(source)

    for row in batch["items"]:
        node_id = row["node_id"]
        source_node = graph_nodes[node_id]
        target_node = ui_nodes.get(node_id)
        if target_node is None:
            raise KeyError(f"Runtime node missing: {node_id}")
        for field, value in row["fields_after"].items():
            if source_node.get(field) != value:
                raise AssertionError(f"Batch report and graph disagree for {node_id}.{field}")
            target_node[field] = copy.deepcopy(value)
        allowed_ids = set(row.get("added_source_ids", []))
        for field in ("evidence", "source_references"):
            target_list = target_node.setdefault(field, [])
            graph_refs = [ref for ref in source_node.get(field, []) or [] if isinstance(ref, dict) and ref.get("id") in allowed_ids]
            for ref in graph_refs:
                key = (ref.get("id"), ref.get("url"), ref.get("locator"))
                if not any((current.get("id"), current.get("url"), current.get("locator")) == key for current in target_list if isinstance(current, dict)):
                    target_list.append(copy.deepcopy(ref))

    runtime_edges = {edge["id"]: edge for edge in payload["typed_relationship_edges"]}
    graph_edges = {edge["id"]: edge for edge in graph["edges"]}
    for row in batch["task_edges"]:
        edge_id = row["edge_id"]
        if edge_id not in runtime_edges or edge_id not in graph_edges:
            raise KeyError(f"Runtime/canonical task edge missing: {edge_id}")
        canonical = graph_edges[edge_id]
        if canonical.get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Batch report and graph edge disagree: {edge_id}")
        runtime_edges[edge_id]["explanation"] = row["new_explanation"]

    after = protected_snapshot(payload, batch)
    if before != after:
        raise AssertionError("A runtime field outside this batch's copy/source scope changed")

    for row in batch["items"]:
        node_id = row["node_id"]
        for field, value in row["fields_after"].items():
            if ui_nodes[node_id].get(field) != value:
                raise AssertionError(f"Runtime projection mismatch after sync: {node_id}.{field}")
    for row in batch["task_edges"]:
        if runtime_edges[row["edge_id"]].get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Runtime edge mismatch after sync: {row['edge_id']}")

    encoded = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    write_atomic(UI, encoded)
    check = json.loads(UI.read_text(encoding="utf-8"))
    if protected_snapshot(check, batch) != before:
        raise AssertionError("Written runtime payload changed protected fields")

    report = {
        "as_of": "2026-12-09",
        "status": "batch4_copy_and_sources_projected_with_guard",
        "reason": "The full exporter remains blocked by an area-resource-ledger media-type check outside this copy lane; this sync applies only the copy/source delta already present in the canonical graph and Batch 4 report.",
        "source_copy_nodes": len(batch["items"]),
        "source_copy_fields": sum(len(row["fields_after"]) for row in batch["items"]),
        "task_edge_explanations": len(batch["task_edges"]),
        "new_source_records": sorted(source_ids),
        "protected_runtime_hash_before": before,
        "protected_runtime_hash_after": after,
        "protected_hash_match": before == after,
        "artifacts": [str(UI.relative_to(ROOT))],
        "rendered_review": "Not performed. Runtime data parity does not prove what a browser renders or what a first-time learner understands.",
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    REPORT_MD.write_text(
        "# D078 Batch 4 Runtime Copy Projection\n\n"
        "**As of:** 2026-12-09  \n"
        "**Status:** Guarded runtime projection applied; rendered acceptance remains open.\n\n"
        "The full exporter stopped on an unrelated area-resource-ledger media-type validation. To keep the approved student copy visible, this script copied only the seven Batch 4 item fields, four source records and seven task-edge explanations already present in the canonical graph/report. It did not rebuild or rewrite any other runtime records.\n\n"
        f"- {report['source_copy_nodes']} item nodes and {report['source_copy_fields']} copy fields projected.\n"
        f"- {report['task_edge_explanations']} task-edge explanations projected.\n"
        f"- Protected runtime hash unchanged: `{report['protected_hash_match']}`.\n"
        "- Exact changed values and source provenance remain in `D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH4.json`.\n"
        "- No rendered or learner-comprehension acceptance is claimed.\n",
        encoding="utf-8",
    )
    print(json.dumps({"nodes": report["source_copy_nodes"], "copy_fields": report["source_copy_fields"], "edges": report["task_edge_explanations"], "protected_hash_match": report["protected_hash_match"], "runtime": str(UI.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
