"""Guarded projection of D078 Sociology Batch 16 copy into the UI payload."""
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
BATCH = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH16.json"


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
                node[field] = [ref for ref in refs if not (isinstance(ref, dict) and ref.get("id") in source_ids)]
    for source_id in batch["source_search"]["new_source_records"]:
        view.get("external_source_registry", {}).pop(source_id, None)
    for row in batch["edges"]:
        matches = [edge for edge in view["typed_relationship_edges"] if edge.get("id") == row["edge_id"]]
        if matches:
            matches[0].pop("explanation", None)
            matches[0].pop("condition", None)
    for row in batch["node_relationship_annotations"]:
        node = view["nodes_by_id"][row["node_id"]]
        if "text_before" in row:
            relationships = node.get("relationships", []) or []
            if row["text_before"] in relationships:
                relationships.remove(row["text_before"])
            elif row["text_after"] in relationships:
                relationships.remove(row["text_after"])
        else:
            for relationship in node.get("relationships", []) or []:
                if isinstance(relationship, dict) and relationship.get("type") == row["type"] and relationship.get("target") == row["target"]:
                    relationship.pop("why", None)
    return digest(view)


def write_atomic(path: Path, raw: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temporary, path)
    except Exception:
        try:
            os.unlink(temporary)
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
    source_ids = set(batch["source_search"]["source_ids"])
    source_registry = graph["external_source_registry"]
    if source_ids - set(source_registry):
        raise AssertionError(f"Missing canonical source records: {sorted(source_ids - set(source_registry))}")
    runtime_registry = payload.setdefault("external_source_registry", {})
    for source_id in source_ids:
        source = copy.deepcopy(source_registry[source_id])
        existing = runtime_registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Runtime source record differs: {source_id}")
        runtime_registry[source_id] = source

    for row in batch["items"]:
        node_id = row["node_id"]
        if node_id not in ui_nodes:
            raise KeyError(f"Runtime item node missing: {node_id}")
        canonical = graph_nodes[node_id]
        runtime = ui_nodes[node_id]
        for field, value in row["fields_after"].items():
            if canonical.get(field) != value:
                raise AssertionError(f"Canonical copy differs from batch report: {node_id}.{field}")
            runtime[field] = copy.deepcopy(value)
        allowed_ids = set(row["added_source_ids"])
        for field in ("evidence", "source_references"):
            target_refs = runtime.setdefault(field, [])
            source_refs = [ref for ref in canonical.get(field, []) or [] if isinstance(ref, dict) and ref.get("id") in allowed_ids]
            for ref in source_refs:
                key = (ref.get("id"), ref.get("url"), ref.get("locator"))
                matches = [entry for entry in target_refs if isinstance(entry, dict) and (entry.get("id"), entry.get("url"), entry.get("locator")) == key]
                if matches:
                    for entry in matches:
                        entry.update(copy.deepcopy(ref))
                else:
                    target_refs.append(copy.deepcopy(ref))

    runtime_edges = {edge["id"]: edge for edge in payload["typed_relationship_edges"]}
    graph_edges = {edge["id"]: edge for edge in graph["edges"]}
    runtime_edge_skips = []
    for row in batch["edges"]:
        edge_id = row["edge_id"]
        if edge_id not in graph_edges:
            raise KeyError(f"Canonical edge missing: {edge_id}")
        if edge_id not in runtime_edges:
            runtime_edge_skips.append(edge_id)
            continue
        canonical = graph_edges[edge_id]
        if canonical.get("relationship") != row["relationship"] or canonical.get("explanation") != row["explanation_after"]:
            raise AssertionError(f"Canonical edge differs from batch report: {edge_id}")
        runtime_edges[edge_id]["explanation"] = row["explanation_after"]
        if canonical.get("condition") != row.get("condition_after"):
            raise AssertionError(f"Canonical edge condition differs from batch report: {edge_id}")
        runtime_edges[edge_id]["condition"] = row["condition_after"]

    for row in batch["node_relationship_annotations"]:
        node = ui_nodes[row["node_id"]]
        relationships = node.setdefault("relationships", [])
        if "text_before" in row:
            old = row["text_before"]
            new = row["text_after"]
            if old in relationships:
                relationships[relationships.index(old)] = new
            elif new not in relationships:
                raise AssertionError(f"Runtime relationship text missing: {row['node_id']}")
        else:
            matches = [entry for entry in relationships if isinstance(entry, dict) and entry.get("type") == row["type"] and entry.get("target") == row["target"]]
            if len(matches) != 1:
                raise AssertionError(f"Runtime relationship target mismatch: {row['node_id']} / {row['target']}")
            matches[0]["why"] = row["why_after"]

    after = protected_snapshot(payload, batch)
    if before != after:
        raise AssertionError("Runtime fields outside Batch 16 copy/source/explanation scope changed")
    for row in batch["items"]:
        for field, value in row["fields_after"].items():
            if ui_nodes[row["node_id"]].get(field) != value:
                raise AssertionError(f"Runtime projection mismatch: {row['node_id']}.{field}")
    for row in batch["edges"]:
        if row["edge_id"] not in runtime_edges:
            continue
        if runtime_edges[row["edge_id"]].get("explanation") != row["explanation_after"]:
            raise AssertionError(f"Runtime explanation mismatch: {row['edge_id']}")

    write_atomic(UI, (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))
    written = json.loads(UI.read_text(encoding="utf-8"))
    if protected_snapshot(written, batch) != before:
        raise AssertionError("Written runtime payload changed protected fields")

    report = {
        "as_of": batch["as_of"],
        "status": "guarded_batch16_copy_projected",
        "batch_report": str(BATCH.relative_to(ROOT)),
        "source_copy_nodes": len(batch["items"]),
        "source_copy_fields": sum(len(row["fields_after"]) for row in batch["items"]),
        "task_item_explanations_and_conditions": sum(row["edge_scope"] == "task_context" for row in batch["edges"]),
        "existing_sequence_explanations": sum(row["edge_scope"] == "existing_sequence_explanation" for row in batch["edges"]),
        "item_relationship_annotations": len(batch["node_relationship_annotations"]),
        "canonical_edges_not_projected_by_current_export": runtime_edge_skips,
        "new_source_records": batch["source_search"]["new_source_records"],
        "protected_runtime_hash_before": before,
        "protected_runtime_hash_after": after,
        "protected_hash_match": before == after,
        "rendered_review": "Not performed; runtime data parity does not prove browser rendering or learner comprehension.",
    }
    out_json = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.json")
    out_md = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.md")
    out_json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    out_md.write_text(
        "# D078 Runtime Copy Projection - Batch 16\n\n"
        f"**As of:** {report['as_of']}  \n"
        "**Status:** Guarded runtime projection applied; rendered acceptance remains open.\n\n"
        f"Projected {report['source_copy_nodes']} items ({report['source_copy_fields']} copy fields), "
        f"{report['task_item_explanations_and_conditions']} task/item explanations and conditions, "
        f"{report['existing_sequence_explanations']} existing sequence explanation, and "
        f"{report['item_relationship_annotations']} item-level relationship annotations.\n\n"
        f"- Protected runtime hash unchanged: `{report['protected_hash_match']}`.\n"
        f"- One canonical task/item relationship is not present in the current runtime export: `{', '.join(runtime_edge_skips) or 'none'}`.\n"
        "- No browser-rendered or learner-comprehension acceptance is claimed.\n",
        encoding="utf-8",
    )
    print(json.dumps({
        "projected_items": report["source_copy_nodes"],
        "copy_fields": report["source_copy_fields"],
        "task_links": report["task_item_explanations_and_conditions"],
        "protected_hash_match": report["protected_hash_match"],
        "report": str(out_json.relative_to(ROOT)),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
