"""Clarify and shorten the Batch 20 policy text-analysis task after census review."""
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
BATCH = ROOT / "data/career-mapping/_audit/D078_POLITICS_TASK_COPY_REPAIR_2026_12_13_BATCH20.json"
NODE_ID = "area-task:d078-politics-governance-public-policy-computational-policy-text-analysis"
AFTER = {
    "label": "Compare patterns in policy documents and speeches with computer tools",
    "task_evidence_text": (
        "Computer tools can count or label words in selected policy documents. Start with a policy question; decide which texts and features to include, "
        "such as topic or policy position; record how the texts were chosen; then compare a sample with careful human reading. "
        "A text-based score is useful only when it matches meaning in context; it does not directly show people's behaviour or public opinion."
    ),
}


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def protected_hash(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    node = next(n for n in view["nodes"] if n["id"] == NODE_ID)
    for field in AFTER:
        node.pop(field, None)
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
    before_hash = protected_hash(graph)
    revisions = []
    for field, after in AFTER.items():
        before = node.get(field)
        if not before or before == after:
            raise ValueError(f"Unexpected current copy at {NODE_ID}.{field}")
        node[field] = after
        row["fields_after"][field] = after
        revisions.append({
            "node_id": NODE_ID,
            "field": field,
            "before": before,
            "after": after,
            "word_count_before": len(before.split()),
            "word_count_after": len(after.split()),
            "trigger": "The full census flagged the specialist term in the label and task explanation length; the revision uses a plain label and retains selection, human checking, context and limits.",
        })
    after_hash = protected_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("Fields outside the two reviewed copy fields changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")):
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    batch.setdefault("post_census_copy_refinements", []).extend(revisions)
    batch["status"] = "canonical_politics_copy_refined_runtime_projection_pending"
    batch["post_census_refinement_hash_match"] = before_hash == after_hash
    BATCH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"label_before": revisions[0]["before"], "label_after": revisions[0]["after"], "explanation_words_before_after": [revisions[1]["word_count_before"], revisions[1]["word_count_after"]], "protected_hash_match": before_hash == after_hash}, ensure_ascii=False))


if __name__ == "__main__":
    main()
