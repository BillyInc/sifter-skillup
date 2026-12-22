"""Project D078 Batch 17 copy into the checked-in student UI data."""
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
BATCH = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH17.json"


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def protected_snapshot(payload: dict[str, Any], batch: dict[str, Any]) -> str:
    view = copy.deepcopy(payload)
    source_ids = set(batch["source_search"]["source_ids"])
    for row in batch["items"]:
        node = view["nodes_by_id"][row["node_id"]]
        for field in row["fields_after"]:
            node.pop(field, None)
        for field in ("evidence", "source_references"):
            node[field] = [r for r in node.get(field, []) or [] if not (isinstance(r, dict) and r.get("id") in source_ids)]
    for source_id in source_ids:
        view.get("external_source_registry", {}).pop(source_id, None)
    for row in batch["node_relationship_annotations"]:
        relationships = view["nodes_by_id"][row["node_id"]].get("relationships", []) or []
        note_options = {row["text_before"], row["text_after"], row.get("previous_copy_text")}
        view["nodes_by_id"][row["node_id"]]["relationships"] = [text for text in relationships if text not in note_options]
    for row in batch["edges"]:
        matches = [edge for edge in view["typed_relationship_edges"] if edge.get("id") == row["edge_id"]]
        if matches:
            edge = matches[0]
            edge.pop("explanation", None)
            edge.pop("condition", None)
            edge["source_references"] = [r for r in edge.get("source_references", []) or [] if not (isinstance(r, dict) and r.get("id") in source_ids)]
            edge["evidence_source_ids"] = [sid for sid in edge.get("evidence_source_ids", []) or [] if sid not in source_ids]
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


def add_refs(target: dict[str, Any], field: str, refs: list[dict[str, Any]]) -> None:
    rows = target.setdefault(field, [])
    for ref in refs:
        key = (ref.get("id"), ref.get("url"), ref.get("locator"))
        matches = [r for r in rows if isinstance(r, dict) and (r.get("id"), r.get("url"), r.get("locator")) == key]
        if matches:
            for row in matches:
                row.update(copy.deepcopy(ref))
        else:
            rows.append(copy.deepcopy(ref))


def main() -> None:
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    before = protected_snapshot(payload, batch)
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    runtime_nodes = payload["nodes_by_id"]
    graph_edges = {edge["id"]: edge for edge in graph["edges"]}
    runtime_edges = {edge["id"]: edge for edge in payload["typed_relationship_edges"]}
    source_ids = set(batch["source_search"]["source_ids"])
    source_registry = graph["external_source_registry"]
    if source_ids - set(source_registry):
        raise KeyError(f"Missing graph source records: {sorted(source_ids - set(source_registry))}")
    for source_id in source_ids:
        canonical = source_registry[source_id]
        current = payload.setdefault("external_source_registry", {}).get(source_id)
        if current is not None and current != canonical:
            raise ValueError(f"Runtime source conflict: {source_id}")
        payload["external_source_registry"][source_id] = copy.deepcopy(canonical)

    for row in batch["items"]:
        node_id = row["node_id"]
        if node_id not in graph_nodes or node_id not in runtime_nodes:
            raise KeyError(f"Runtime or graph item missing: {node_id}")
        canonical = graph_nodes[node_id]
        runtime = runtime_nodes[node_id]
        for field, value in row["fields_after"].items():
            if canonical.get(field) != value:
                raise AssertionError(f"Graph/report mismatch: {node_id}.{field}")
            old = row["fields_before"].get(field)
            recorded_stale = batch.get("runtime_stale_fields", {}).get(node_id, {}).get(field, {}).get("runtime_before")
            reviewed_intermediate = [revision["before"] for revision in batch.get("post_census_copy_refinements", []) if revision.get("node_id") == node_id and revision.get("field") == field]
            if runtime.get(field) not in (old, value, recorded_stale, *reviewed_intermediate):
                raise ValueError(f"Refusing to overwrite intervening runtime edit: {node_id}.{field}")
            runtime[field] = copy.deepcopy(value)
        allowed = set(row["added_source_ids"])
        for field in ("evidence", "source_references"):
            refs = [ref for ref in canonical.get(field, []) or [] if isinstance(ref, dict) and ref.get("id") in allowed]
            add_refs(runtime, field, refs)

    skipped_edges = []
    for row in batch["edges"]:
        edge_id = row["edge_id"]
        if edge_id not in graph_edges:
            raise KeyError(f"Canonical edge missing: {edge_id}")
        if edge_id not in runtime_edges:
            skipped_edges.append(edge_id)
            continue
        canonical = graph_edges[edge_id]
        runtime = runtime_edges[edge_id]
        if canonical.get("explanation") != row["explanation_after"] or canonical.get("condition") != row["condition_after"]:
            raise AssertionError(f"Graph/report task explanation mismatch: {edge_id}")
        if runtime.get("explanation") not in (row["explanation_before"], row["explanation_after"]):
            raise ValueError(f"Refusing to overwrite intervening runtime explanation: {edge_id}")
        if runtime.get("condition") not in (row["condition_before"], row["condition_after"]):
            raise ValueError(f"Refusing to overwrite intervening runtime condition: {edge_id}")
        runtime["explanation"] = row["explanation_after"]
        runtime["condition"] = row["condition_after"]
        new_refs = [ref for ref in canonical.get("source_references", []) or [] if isinstance(ref, dict) and ref.get("id") in source_ids]
        add_refs(runtime, "source_references", new_refs)
        runtime["evidence_source_ids"] = list(dict.fromkeys([*(runtime.get("evidence_source_ids") or []), *(sid for sid in canonical.get("evidence_source_ids", []) or [] if sid in source_ids)]))

    for row in batch["node_relationship_annotations"]:
        node = runtime_nodes[row["node_id"]]
        relationships = node.setdefault("relationships", [])
        note_options = {row["text_before"], row["text_after"], row.get("previous_copy_text")}
        match = next((idx for idx, text in enumerate(relationships) if text in note_options), None)
        if match is not None:
            relationships[match] = row["text_after"]
        else:
            raise AssertionError(f"Runtime relationship note missing: {row['node_id']}")

    after = protected_snapshot(payload, batch)
    if before != after:
        raise AssertionError("Runtime fields outside Batch 17 copy/source/explanation scope changed")
    for row in batch["items"]:
        for field, value in row["fields_after"].items():
            if runtime_nodes[row["node_id"]].get(field) != value:
                raise AssertionError(f"Runtime projection mismatch: {row['node_id']}.{field}")
    for row in batch["node_relationship_annotations"]:
        if row["text_after"] not in runtime_nodes[row["node_id"]].get("relationships", []):
            raise AssertionError(f"Runtime relationship copy mismatch: {row['node_id']}")

    raw = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    write_atomic(UI, raw)
    written = json.loads(UI.read_text(encoding="utf-8"))
    if protected_snapshot(written, batch) != before:
        raise AssertionError("Written runtime payload changed a protected field")
    report = {
        "as_of": batch["as_of"],
        "status": "guarded_batch17_copy_projected",
        "batch_report": str(BATCH.relative_to(ROOT)),
        "source_copy_nodes": len(batch["items"]),
        "source_copy_fields": sum(len(row["fields_after"]) for row in batch["items"]),
        "task_item_explanations_and_conditions": len(batch["edges"]),
        "item_relationship_annotations": len(batch["node_relationship_annotations"]),
        "canonical_edges_not_projected_by_current_export": skipped_edges,
        "new_source_records": sorted(source_ids),
        "runtime_stale_fields_reconciled": batch.get("runtime_stale_fields", {}),
        "runtime_stale_reconciliation_note": batch.get("runtime_stale_reconciliation"),
        "post_census_copy_refinements": batch.get("post_census_copy_refinements", []),
        "protected_runtime_hash_before": before,
        "protected_runtime_hash_after": after,
        "protected_hash_match": before == after,
        "rendered_review": "Not performed; data parity does not prove browser rendering or learner comprehension.",
    }
    out_json = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.json")
    out_md = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.md")
    out_json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    out_md.write_text(
        "# D078 Runtime Copy Projection - Batch 17\n\n"
        f"**As of:** {report['as_of']}  \n"
        "**Status:** Guarded runtime projection applied; rendered acceptance remains open.\n\n"
        f"Projected {report['source_copy_nodes']} items ({report['source_copy_fields']} copy fields), "
        f"{report['task_item_explanations_and_conditions']} task/item explanations and conditions, "
        f"{report['item_relationship_annotations']} item relationship annotations, and {len(source_ids)} source records.\n\n"
        f"- Protected runtime hash unchanged: `{report['protected_hash_match']}`.\n"
        f"- Task edges not included in runtime projection: `{', '.join(skipped_edges) or 'none'}`.\n"
        "- No browser-rendered or learner-comprehension acceptance is claimed.\n",
        encoding="utf-8",
    )
    print(json.dumps({"projected_items": report["source_copy_nodes"], "copy_fields": report["source_copy_fields"], "task_links": report["task_item_explanations_and_conditions"], "relationship_notes": report["item_relationship_annotations"], "edges_not_projected": skipped_edges, "protected_hash_match": report["protected_hash_match"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
