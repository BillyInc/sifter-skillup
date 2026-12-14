"""Guarded projection of one copy-repair report into the D078 runtime payload.

Usage: python sync_d078_area_copy_batch_runtime_guarded.py <batch-report.json>
Only item copy fields, their newly added source references, source records, and
the batch's task-edge explanations may change.
"""
from __future__ import annotations

import copy
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
UI = ROOT / "src/data/d078MethodAwareUiData.json"


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(payload: dict[str, Any], batch: dict[str, Any]) -> str:
    view = copy.deepcopy(payload)
    source_ids = set(batch["source_search"]["source_ids"])
    for row in batch["items"]:
        node = view["nodes_by_id"][row["node_id"]]
        for field in row["fields_after"]:
            node.pop(field, None)
        for field in ("evidence", "source_references"):
            refs = node.get(field)
            if isinstance(refs, list):
                node[field] = [r for r in refs if not (isinstance(r, dict) and r.get("id") in source_ids)]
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
    if len(sys.argv) != 2:
        raise SystemExit("Pass exactly one batch JSON report relative to the repository root")
    batch_path = (ROOT / sys.argv[1]).resolve()
    if ROOT not in batch_path.parents or batch_path.suffix.lower() != ".json":
        raise SystemExit("Batch report must be a JSON file within the repository")
    batch = json.loads(batch_path.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    before = protected_snapshot(payload, batch)
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    ui_nodes = payload["nodes_by_id"]
    source_ids = set(batch["source_search"]["source_ids"])
    source_registry = graph.get("external_source_registry", {})
    if source_ids - set(source_registry):
        raise AssertionError(f"Graph source records missing: {sorted(source_ids - set(source_registry))}")

    for source_id in source_ids:
        source = source_registry[source_id]
        existing = payload.setdefault("external_source_registry", {}).get(source_id)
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
        if graph_edges[edge_id].get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Batch report and graph disagree for {edge_id}")
        runtime_edges[edge_id]["explanation"] = row["new_explanation"]

    after = protected_snapshot(payload, batch)
    if before != after:
        raise AssertionError("A runtime field outside this batch's copy/source scope changed")
    for row in batch["items"]:
        for field, value in row["fields_after"].items():
            if ui_nodes[row["node_id"]].get(field) != value:
                raise AssertionError(f"Runtime projection mismatch: {row['node_id']}.{field}")
    for row in batch["task_edges"]:
        if runtime_edges[row["edge_id"]].get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Runtime edge mismatch: {row['edge_id']}")

    encoded = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    write_atomic(UI, encoded)
    check = json.loads(UI.read_text(encoding="utf-8"))
    if protected_snapshot(check, batch) != before:
        raise AssertionError("Written runtime payload changed protected fields")

    report_path = batch_path.with_name(batch_path.stem + "_RUNTIME_SYNC.json")
    report_md_path = batch_path.with_name(batch_path.stem + "_RUNTIME_SYNC.md")
    report = {
        "as_of": batch.get("as_of"),
        "status": "guarded_copy_and_sources_projected",
        "batch_report": str(batch_path.relative_to(ROOT)),
        "source_copy_nodes": len(batch["items"]),
        "source_copy_fields": sum(len(row["fields_after"]) for row in batch["items"]),
        "task_edge_explanations": len(batch["task_edges"]),
        "nested_graph_contexts": len(batch.get("embedded_task_contexts", [])),
        "runtime_context_note": "The reduced runtime item projection has no area_task_contexts property; task-specific copy is carried by typed relationship edges.",
        "new_source_records": sorted(source_ids),
        "protected_runtime_hash_before": before,
        "protected_runtime_hash_after": after,
        "protected_hash_match": before == after,
        "artifacts": [str(UI.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime data parity does not prove what a browser renders or what a learner understands.",
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report_md_path.write_text(
        f"# D078 Runtime Copy Projection — {batch_path.stem}\n\n"
        f"**As of:** {report['as_of']}  \n"
        "**Status:** Guarded runtime projection applied; rendered acceptance remains open.\n\n"
        f"Projected only the {report['source_copy_nodes']} item records, {report['source_copy_fields']} copy fields, {report['task_edge_explanations']} task-edge explanations and source records in `{batch_path.name}`. The runtime has no nested `area_task_contexts` property; task copy is in the typed relationship edges.\n\n"
        f"- Protected runtime hash unchanged: `{report['protected_hash_match']}`.\n"
        "- No rendered or learner-comprehension acceptance is claimed.\n",
        encoding="utf-8",
    )
    print(json.dumps({"nodes": report["source_copy_nodes"], "copy_fields": report["source_copy_fields"], "edges": report["task_edge_explanations"], "protected_hash_match": report["protected_hash_match"], "runtime": str(UI.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
