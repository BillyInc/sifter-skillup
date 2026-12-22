"""Shorten Batch 19 task explanations flagged by the full copy census."""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
BATCH = ROOT / "data/career-mapping/_audit/D078_ECONOMICS_TASK_COPY_REPAIR_2026_12_13_BATCH19.json"

REVISIONS = {
    "area-task:d078-econ-computational-economic-scenarios": (
        "A computer model is a simplified economic process with stated rules. Use it to explore how choices by people, businesses, or governments may interact. Run different conditions and assumptions (what the model treats as true), then compare results with theory or records. The results show what follows from the rules; they do not prove the same process happens in real life."
    ),
    "area-task:d078-econ-official-statistics-sector-and-policy-analysis": (
        "Use published economic figures to describe an economy or part of it. National accounts estimate production, income, and spending; labour statistics describe work; government-budget statistics track revenue, spending, and borrowing. Check each figure's meaning, unit, dates, area or organizations covered, category system, revisions, and limits. Figures from different sources may not be comparable just because they share a name."
    ),
    "area-task:d078-econ-policy-and-program-evaluation": (
        "Study what an economic or public programme did, who it reached, and whether results match its aims. State the expected changes and what information can show. A theory-of-change diagram maps how activities are expected to lead to results. Compare periods or groups only when the comparison fits. A change over time alone does not prove the programme caused it; state other possible explanations and limits."
    ),
    "area-task:econ-03": (
        "A nowcast estimates the current period before full official figures are available; a forecast estimates a future value. Use past and current measures, compare with a simple starting estimate, and record data sources and dates. Show a range or alternative cases. Estimates depend on information and assumptions available at the time; shocks or revisions can change them."
    ),
    "area-task:econ-04": (
        "Artificial intelligence and machine learning are computer methods that find patterns in examples. They can label text or images to create a measure. Define what it should represent; compare computer labels with human-checked examples and count missed or incorrect labels across groups, languages, or periods. Measurement error is a mismatch between the values and the idea measured. Use analysis that accounts for such errors; accurate labels alone do not guarantee a sound economic conclusion."
    ),
}


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def protected_hash(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    for node_id in REVISIONS:
        nodes[node_id].pop("task_evidence_text", None)
    return digest(view)


def atomic_write(path: Path, raw: bytes) -> None:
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
    nodes = {node["id"]: node for node in graph["nodes"]}
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    rows = {row["node_id"]: row for row in batch["items"]}
    if set(REVISIONS) - set(nodes) or set(REVISIONS) - set(rows):
        raise KeyError("A refinement node or Batch 19 report row is missing")
    before_hash = protected_hash(graph)
    entries = []
    for node_id, after in REVISIONS.items():
        node = nodes[node_id]
        before = node.get("task_evidence_text")
        if not before or before == after:
            raise ValueError(f"Unexpected source copy at {node_id}")
        node["task_evidence_text"] = after
        rows[node_id]["fields_after"]["task_evidence_text"] = after
        entries.append({
            "node_id": node_id,
            "field": "task_evidence_text",
            "before": before,
            "after": after,
            "word_count_before": len(before.split()),
            "word_count_after": len(after.split()),
            "trigger": "Full-census review flagged the previous task description for length; the revision preserves its definition, task fit, and limit.",
        })
    after_hash = protected_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("Fields outside the five copy revisions changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")):
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    batch.setdefault("post_census_copy_refinements", []).extend(entries)
    batch["status"] = "canonical_economics_copy_refined_runtime_projection_pending"
    batch["post_census_refinement_hash_match"] = before_hash == after_hash
    BATCH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"refinements": len(entries), "word_counts": {r["node_id"]: [r["word_count_before"], r["word_count_after"]] for r in entries}, "protected_hash_match": before_hash == after_hash}, ensure_ascii=False))


if __name__ == "__main__":
    main()
