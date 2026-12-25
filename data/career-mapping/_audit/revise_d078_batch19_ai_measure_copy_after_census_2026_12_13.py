"""Trim the remaining >70-word Batch 19 AI/ML measure explanation."""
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
NODE_ID = "area-task:econ-04"
AFTER = (
    "AI and machine learning help computers find patterns in examples. They can label text or images to create a measure. "
    "Define the idea first; compare computer labels with human-checked examples and count missed or wrong labels across groups, languages, or periods. "
    "Measurement error means a value does not match the idea it should represent. Use analysis that accounts for it; accurate labels do not ensure sound conclusions."
)


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def protected_hash(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    nodes[NODE_ID].pop("task_evidence_text", None)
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
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    node = next(n for n in graph["nodes"] if n["id"] == NODE_ID)
    row = next(r for r in batch["items"] if r["node_id"] == NODE_ID)
    before = node.get("task_evidence_text")
    if not before or before == AFTER:
        raise ValueError("Unexpected current AI/ML task explanation")
    before_hash = protected_hash(graph)
    node["task_evidence_text"] = AFTER
    row["fields_after"]["task_evidence_text"] = AFTER
    after_hash = protected_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("Fields outside the AI/ML explanation changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")):
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    batch.setdefault("post_census_copy_refinements", []).append({
        "node_id": NODE_ID,
        "field": "task_evidence_text",
        "before": before,
        "after": AFTER,
        "word_count_before": len(before.split()),
        "word_count_after": len(AFTER.split()),
        "trigger": "The first census-guided shortening remained above the 70-word review threshold; this revision preserves definitions, validation steps, and the interpretation limit.",
    })
    batch["status"] = "canonical_economics_copy_refined_runtime_projection_pending"
    batch["post_census_refinement_hash_match"] = before_hash == after_hash
    BATCH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"node_id": NODE_ID, "word_count_before": len(before.split()), "word_count_after": len(AFTER.split()), "protected_hash_match": before_hash == after_hash}, ensure_ascii=False))


if __name__ == "__main__":
    main()
