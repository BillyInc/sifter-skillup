"""Replace specialist-first labels on Batch 18 Sociology task cards."""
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
BATCH = ROOT / "data/career-mapping/_audit/D078_SOCIETY_TASK_COPY_REPAIR_2026_12_13_BATCH18.json"

LABELS = {
    "area-task:d078-social-anthro-computational-social-inquiry": "Study patterns in digital records using computer-based methods",
    "area-task:d078-social-anthro-fieldwork-and-community-evidence": "Gather information through interviews, group discussions, and observation",
    "area-task:d078-social-anthro-qualitative-and-mixed-analysis": "Interpret interviews, observations, and documents alongside numbers when useful",
    "area-task:d078-social-anthro-secondary-and-documentary-research": "Study existing documents and records",
    "area-task:d078-social-anthro-survey-design-and-analysis": "Ask a planned set of questions and analyze people's answers",
    "area-task:soc-05": "Explore how social interactions may create wider patterns",
}


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def protected_hash(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    for node_id in LABELS:
        nodes[node_id].pop("label", None)
    return digest(view)


def atomic_write(path: Path, data: bytes) -> None:
    fd, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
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
    report = json.loads(BATCH.read_text(encoding="utf-8"))
    rows = {row["node_id"]: row for row in report["items"]}
    if set(LABELS) - set(nodes) or set(LABELS) - set(rows):
        raise KeyError("A task node or Batch 18 report row is missing")
    before_hash = protected_hash(graph)
    revisions = []
    for node_id, new_label in LABELS.items():
        node = nodes[node_id]
        if node.get("kind") != "area_task_family" or node.get("student_visible") is not True:
            raise ValueError(f"Unexpected task node state for {node_id}")
        old_label = node.get("label")
        if not old_label:
            raise ValueError(f"Missing previous label for {node_id}")
        if old_label == new_label:
            continue
        node["label"] = new_label
        row = rows[node_id]
        row["fields_before"].setdefault("label", old_label)
        row["fields_after"]["label"] = new_label
        revisions.append({"node_id": node_id, "field": "label", "before": old_label, "after": new_label})
    after_hash = protected_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("Fields outside the six task labels changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")):
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    report["post_census_copy_refinements"] = revisions
    report["status"] = "canonical_task_copy_and_plain_labels_applied_runtime_projection_pending"
    report["label_review_note"] = "Simplified six button labels after the copy census flagged specialist-first terms; their adjacent task explanations retain the precise method and scope."
    report["counts"]["copy_fields"] = sum(len(row["fields_after"]) for row in rows.values())
    BATCH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"labels_revised": len(revisions), "copy_fields_in_batch": report["counts"]["copy_fields"], "protected_hash_match": before_hash == after_hash}, ensure_ascii=False))


if __name__ == "__main__":
    main()
