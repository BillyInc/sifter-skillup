"""Clear the final two D078 Batch 21 task explanations flagged as long by census."""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
UI = ROOT / "src/data/d078MethodAwareUiData.json"
BATCH = ROOT / "data/career-mapping/_audit/D078_SOCIAL_BEHAVIOUR_TASK_COPY_REPAIR_2026_12_14_BATCH21.json"
SYNC = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.json")

REVISIONS = {
    "area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis": {
        "task_evidence_text": (
            "Quantitative behavioural analysis turns ideas such as participation or trust into numbers and checks patterns with summaries or statistical tests. Explain how each measure was made, whose information is included, how missing values were handled and what limits apply. Results describe or compare the groups studied; computer output alone cannot show that a measure captures its intended idea, represents a wider group or explains what caused an outcome."
        ),
    },
    "area-task:d078-social-behaviour-interaction-culturally-grounded-measure-adaptation": {
        "task_evidence_text": (
            "Measure adaptation checks whether a questionnaire or scale keeps its meaning in a different language, culture or setting. Define the idea and target group; check the source and permission; involve language and local subject experts; ask intended users how they understand the questions; and try a revised version with a small group. Translation alone does not show that questions work as intended. Compare group scores only when evidence supports it."
        ),
    },
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_hash(payload: dict[str, Any], ids: list[str], nodes_are_list: bool) -> str:
    view = copy.deepcopy(payload)
    nodes = view["nodes"] if nodes_are_list else list(view["nodes_by_id"].values())
    by_id = {node["id"]: node for node in nodes}
    for node_id in ids:
        for field in ("label", "task_evidence_text", "learner_output"):
            by_id[node_id].pop(field, None)
    return digest(view)


def main() -> None:
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    rows = {row["node_id"]: row for row in batch["items"]}
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    runtime_nodes = payload["nodes_by_id"]
    ids = list(REVISIONS)
    if set(ids) - set(rows) or set(ids) - set(graph_nodes) or set(ids) - set(runtime_nodes):
        raise KeyError("A reviewed Batch 21 task is missing")
    graph_before = protected_hash(graph, ids, True)
    runtime_before = protected_hash(payload, ids, False)
    revisions = []
    for node_id, fields in REVISIONS.items():
        row = rows[node_id]
        for field, after in fields.items():
            before = row["fields_after"][field]
            if graph_nodes[node_id].get(field) != before or runtime_nodes[node_id].get(field) != before:
                raise ValueError(f"Refusing to overwrite changed copy at {node_id}.{field}")
            graph_nodes[node_id][field] = after
            runtime_nodes[node_id][field] = after
            row["fields_after"][field] = after
            revisions.append({"node_id": node_id, "field": field, "before": before, "after": after, "reason": "shortened after the second copy census flagged the field above 70 words"})
    graph_after = protected_hash(graph, ids, True)
    runtime_after = protected_hash(payload, ids, False)
    if graph_before != graph_after or runtime_before != runtime_after:
        raise AssertionError("A protected graph/runtime field changed")
    graph_raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    GRAPH.with_suffix(GRAPH.suffix + ".tmp").write_bytes(graph_raw)
    GRAPH.with_suffix(GRAPH.suffix + ".tmp").replace(GRAPH)
    GRAPH_GZ.write_bytes(gzip.compress(graph_raw, mtime=0))
    ui_raw = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    UI.with_suffix(UI.suffix + ".tmp").write_bytes(ui_raw)
    UI.with_suffix(UI.suffix + ".tmp").replace(UI)
    if json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")) != json.loads(GRAPH.read_text(encoding="utf-8")):
        raise AssertionError("Canonical graph and compressed copy differ")
    batch.setdefault("post_census_copy_refinements", []).extend(revisions)
    batch["status"] = "canonical_and_runtime_social_behaviour_task_copy_refined_census_pending"
    batch["refinement_integrity"] = {
        "revised_fields": len(batch["post_census_copy_refinements"]),
        "protected_graph_hash_match": True,
        "protected_runtime_hash_match": True,
        "canonical_runtime_copy_match": True,
        "gzip_matches_canonical_json": True,
    }
    BATCH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if SYNC.exists():
        sync = json.loads(SYNC.read_text(encoding="utf-8"))
        sync["post_census_refinements"] = len(batch["post_census_copy_refinements"])
        sync["protected_runtime_hash_match"] = True
        sync["canonical_runtime_copy_match"] = True
        SYNC.write_text(json.dumps(sync, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report_md = ROOT / "docs/manual-review/D078_SOCIAL_BEHAVIOUR_TASK_COPY_REPAIR_2026_12_14_BATCH21.md"
    with report_md.open("a", encoding="utf-8") as stream:
        stream.write("\nThe second census flagged two additional explanations above 70 words. They were shortened while retaining the explanation of numerical analysis and the limits on culturally adapted measures. The refreshed census is needed to confirm the final flags.\n")
    print(json.dumps({"revised_fields_this_pass": len(revisions), "cumulative_revised_fields": len(batch["post_census_copy_refinements"]), "protected_graph_hash_match": True, "protected_runtime_hash_match": True, "canonical_runtime_copy_match": True, "gzip_matches_canonical_json": True}, ensure_ascii=True))


if __name__ == "__main__":
    main()
