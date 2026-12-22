"""Project Batch 14 copy and relationship text into the reduced D078 payload."""
from __future__ import annotations

import copy
import hashlib
import json
import os
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
UI = ROOT / "src/data/d078MethodAwareUiData.json"
BATCH = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH14.json"


def digest(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(payload, batch):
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
    changed_edges = {row["edge_id"] for row in batch["edges"]}
    for edge in view["typed_relationship_edges"]:
        if edge.get("id") in changed_edges:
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
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    before = protected_snapshot(payload, batch)
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    ui_nodes = payload["nodes_by_id"]
    source_registry = graph.get("external_source_registry", {})
    source_ids = set(batch["source_search"]["source_ids"])
    if source_ids - set(source_registry):
        raise AssertionError(f"Graph source records missing: {sorted(source_ids - set(source_registry))}")
    runtime_registry = payload.setdefault("external_source_registry", {})
    for source_id in source_ids:
        source = source_registry[source_id]
        existing = runtime_registry.get(source_id)
        if existing is not None and existing != source:
            old_without_title = {k: v for k, v in existing.items() if k not in {"title", "accessed"}}
            new_without_title = {k: v for k, v in source.items() if k not in {"title", "accessed"}}
            if source_id != "src:d078-usgs-geographic-information-system" or old_without_title != new_without_title:
                raise ValueError(f"Runtime source conflict: {source_id}")
        runtime_registry[source_id] = copy.deepcopy(source)

    for row in batch["items"]:
        node_id = row["node_id"]
        source_node = graph_nodes[node_id]
        target_node = ui_nodes.get(node_id)
        if target_node is None:
            raise KeyError(f"Runtime node missing: {node_id}")
        for field, value in row["fields_after"].items():
            if source_node.get(field) != value:
                raise AssertionError(f"Batch and graph disagree for {node_id}.{field}")
            target_node[field] = copy.deepcopy(value)
        allowed_ids = set(row["added_source_ids"])
        for field in ("evidence", "source_references"):
            target_list = target_node.setdefault(field, [])
            graph_refs = [ref for ref in source_node.get(field, []) or [] if isinstance(ref, dict) and ref.get("id") in allowed_ids]
            for ref in graph_refs:
                key = (ref.get("id"), ref.get("url"), ref.get("locator"))
                matches = [cur for cur in target_list if isinstance(cur, dict) and (cur.get("id"), cur.get("url"), cur.get("locator")) == key]
                if matches:
                    for current in matches:
                        current["title"] = ref["title"]
                        current["source_role"] = ref["source_role"]
                else:
                    target_list.append(copy.deepcopy(ref))

    runtime_edges = {edge["id"]: edge for edge in payload["typed_relationship_edges"]}
    graph_edges = {edge["id"]: edge for edge in graph["edges"]}
    for row in batch["edges"]:
        edge_id = row["edge_id"]
        if edge_id not in runtime_edges or edge_id not in graph_edges:
            raise KeyError(f"Runtime/canonical edge missing: {edge_id}")
        if graph_edges[edge_id].get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Batch and graph edge disagree for {edge_id}")
        if graph_edges[edge_id].get("relationship") != row["relationship"]:
            raise AssertionError(f"Relationship type changed: {edge_id}")
        runtime_edges[edge_id]["explanation"] = row["new_explanation"]

    after = protected_snapshot(payload, batch)
    if before != after:
        raise AssertionError("A runtime field outside this batch's copy/source/explanation scope changed")
    for row in batch["items"]:
        for field, value in row["fields_after"].items():
            if ui_nodes[row["node_id"]].get(field) != value:
                raise AssertionError(f"Runtime projection mismatch: {row['node_id']}.{field}")
    for row in batch["edges"]:
        if runtime_edges[row["edge_id"]].get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Runtime edge mismatch: {row['edge_id']}")

    write_atomic(UI, (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))
    check = json.loads(UI.read_text(encoding="utf-8"))
    if protected_snapshot(check, batch) != before:
        raise AssertionError("Written runtime payload changed protected fields")
    report = {
        "as_of": batch["as_of"],
        "status": "guarded_copy_and_relationship_text_projected",
        "batch_report": str(BATCH.relative_to(ROOT)),
        "source_copy_nodes": len(batch["items"]),
        "source_copy_fields": sum(len(row["fields_after"]) for row in batch["items"]),
        "task_link_explanations": sum(row["edge_scope"] == "task_context" for row in batch["edges"]),
        "workflow_and_tool_comparison_explanations": sum(row["edge_scope"] != "task_context" for row in batch["edges"]),
        "relationship_explanations": len(batch["edges"]),
        "nested_graph_contexts": len(batch.get("embedded_task_contexts", [])),
        "new_source_records": sorted(source_ids),
        "protected_runtime_hash_before": before,
        "protected_runtime_hash_after": after,
        "protected_hash_match": before == after,
        "artifacts": [str(UI.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime data parity does not prove browser rendering or learner understanding.",
    }
    out_json = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.json")
    out_md = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.md")
    out_json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    out_md.write_text(
        f"# D078 Runtime Copy Projection - Batch 14\n\n"
        f"**As of:** {report['as_of']}  \n"
        "**Status:** Guarded runtime projection applied; rendered acceptance remains open.\n\n"
        f"Projected {report['source_copy_nodes']} item/tool records ({report['source_copy_fields']} copy fields), "
        f"{report['task_link_explanations']} task links, and {report['workflow_and_tool_comparison_explanations']} workflow/comparison relationships. "
        f"The runtime has no nested `area_task_contexts`; task copy is carried by typed relationship edges.\n\n"
        f"- Protected runtime hash unchanged: `{report['protected_hash_match']}`.\n"
        "- No rendered or learner-comprehension acceptance is claimed.\n",
        encoding="utf-8",
    )
    print(json.dumps({"nodes": report["source_copy_nodes"], "copy_fields": report["source_copy_fields"], "task_edges": report["task_link_explanations"], "other_edges": report["workflow_and_tool_comparison_explanations"], "protected_hash_match": report["protected_hash_match"], "runtime": str(UI.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
