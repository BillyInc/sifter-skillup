"""Reconcile Batch 17 item relationship notes as their own copy fields."""
from __future__ import annotations

import copy
import gzip
import hashlib
import importlib.util
import json
import os
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "data/career-mapping/_audit/apply_d078_econ_sociology_context_copy_batch17_2026_12_12.py"
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH17.json"

spec = importlib.util.spec_from_file_location("batch17", SCRIPT)
if spec is None or spec.loader is None:
    raise RuntimeError("Could not load Batch 17 copy specification")
batch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(batch)


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def protected_snapshot(graph: dict[str, Any], report: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    source_ids = set(report["source_search"]["source_ids"])
    for row in report["items"]:
        node = next(n for n in view["nodes"] if n["id"] == row["node_id"])
        for field in row["fields_after"]:
            node.pop(field, None)
        for field in ("evidence", "source_references"):
            node[field] = [r for r in node.get(field, []) or [] if not (isinstance(r, dict) and r.get("id") in source_ids)]
    for row in report["node_relationship_annotations"]:
        node = next(n for n in view["nodes"] if n["id"] == row["node_id"])
        note_options = {row["text_before"], row["text_after"], row.get("previous_copy_text")}
        node["relationships"] = [text for text in node.get("relationships", []) or [] if text not in note_options]
    for row in report["edges"]:
        edge = next(e for e in view["edges"] if e["id"] == row["edge_id"])
        edge.pop("explanation", None)
        edge.pop("condition", None)
        edge["source_references"] = [r for r in edge.get("source_references", []) or [] if not (isinstance(r, dict) and r.get("id") in source_ids)]
        edge["evidence_source_ids"] = [sid for sid in edge.get("evidence_source_ids", []) or [] if sid not in source_ids]
    for source_id in source_ids:
        view["external_source_registry"].pop(source_id, None)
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
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    nodes = {node["id"]: node for node in graph["nodes"]}
    for row in report["node_relationship_annotations"]:
        # Capture the initial batch's duplicated relationship copy and remove it
        # from the item-field list before hashing the independently scoped note.
        item_row = next(r for r in report["items"] if r["node_id"] == row["node_id"])
        copied_values = item_row.get("fields_after", {}).get("relationships")
        if copied_values:
            row["previous_copy_text"] = copied_values[0]
            item_row.get("fields_before", {}).pop("relationships", None)
            item_row.get("fields_after", {}).pop("relationships", None)
    before = protected_snapshot(graph, report)
    for row in report["node_relationship_annotations"]:
        node = nodes[row["node_id"]]
        relationships = node.setdefault("relationships", [])
        allowed = {row["text_before"], row["text_after"], row.get("previous_copy_text")}
        found = next((idx for idx, text in enumerate(relationships) if text in allowed), None)
        if found is None:
            raise AssertionError(f"No expected relationship note to reconcile for {row['node_id']}")
        relationships[found] = row["text_after"]
    after = protected_snapshot(graph, report)
    if before != after:
        raise AssertionError("Relationship-copy correction changed a protected graph field")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, raw)
    write_atomic(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Canonical graph JSON/gzip mismatch after relationship-copy correction")
    report["relationship_copy_reconciliation"] = {
        "status": "resolved",
        "finding": "Three relationship notes were included both as item fields and as separately scoped relationship annotations in the first apply pass. The canonical note now has one source of truth per item; the runtime sync records the superseded copied variants and replaces them with the final pair-specific notes.",
        "protected_hash_before": before,
        "protected_hash_after": after,
        "protected_hash_match": before == after,
    }
    report["protected_graph_hash_before"] = before
    report["protected_graph_hash_after"] = after
    report["protected_hash_match"] = before == after
    report["copy_field_total"] = sum(len(row["fields_after"]) for row in report["items"])
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    batch.write_report_md(report)
    print(json.dumps({"protected_hash_match": before == after, "copy_fields": report["copy_field_total"], "gzip_round_trip": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
