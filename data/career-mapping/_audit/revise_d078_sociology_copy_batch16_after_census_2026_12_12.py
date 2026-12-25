"""Apply Batch 16 census-triggered wording refinements with prior-copy guards."""
from __future__ import annotations

import gzip
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "data/career-mapping/_audit/apply_d078_sociology_copy_repair_2026_12_12_batch16.py"
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH16.json"
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")

spec = importlib.util.spec_from_file_location("batch16", SCRIPT)
if spec is None or spec.loader is None:
    raise RuntimeError("Could not load Batch 16 copy specification")
batch16 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(batch16)


def main() -> None:
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = batch16.protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    prior_items = {row["node_id"]: row for row in report["items"]}
    for node_id, fields_after in batch16.COPY.items():
        row = prior_items[node_id]
        node = nodes[node_id]
        for field, new_value in fields_after.items():
            old_batch_value = row["fields_after"].get(field)
            if node.get(field) not in (old_batch_value, new_value):
                raise AssertionError(f"Unexpected intervening edit for {node_id}.{field}")
            node[field] = new_value
            row["fields_after"][field] = new_value
    prior_edges = {row["edge_id"]: row for row in report["edges"]}
    current_edges = {edge["id"]: edge for edge in graph["edges"]}
    for edge in graph["edges"]:
        pair = (edge.get("source"), edge.get("target"))
        if pair in batch16.TASK_EXPLANATIONS:
            explanation, condition = batch16.TASK_EXPLANATIONS[pair]
            row = prior_edges[edge["id"]]
            if edge.get("explanation") != row["explanation_after"] or edge.get("condition") != row["condition_after"]:
                raise AssertionError(f"Unexpected intervening task-link copy edit: {edge['id']}")
            edge["explanation"] = explanation
            edge["condition"] = condition
            row["explanation_after"] = explanation
            row["condition_after"] = condition
        if edge.get("id") in batch16.EDGE_EXPLANATIONS:
            explanation, condition = batch16.EDGE_EXPLANATIONS[edge["id"]]
            row = prior_edges[edge["id"]]
            if edge.get("explanation") != row["explanation_after"] or edge.get("condition") != row["condition_after"]:
                raise AssertionError(f"Unexpected intervening sequence copy edit: {edge['id']}")
            edge["explanation"] = explanation
            edge["condition"] = condition
            row["explanation_after"] = explanation
            row["condition_after"] = condition
    after = batch16.protected_snapshot(graph)
    if before != after:
        raise AssertionError("A graph field outside Batch 16 copy scope changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    batch16.write_atomic(GRAPH, raw)
    batch16.write_atomic(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Canonical graph JSON/gzip mismatch")
    report["protected_graph_hash_before"] = before
    report["protected_graph_hash_after"] = after
    report["post_census_copy_refinement"] = {
        "status": "applied",
        "reason": "The first census flagged all five repaired item definitions as longer than 70 words and two technical headings as lacking a visible definition candidate. Definitions were tightened without dropping the technical concepts; one heading was rewritten to remove an unexplained sample term, while the network-analysis heading remains paired with its immediately visible definition.",
        "fields_refined": sum(len(row["fields_after"]) for row in report["items"]),
        "route_or_lane_changes": 0,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "items_refined": len(prior_items),
        "copy_fields": sum(len(row["fields_after"]) for row in report["items"]),
        "protected_hash_match": before == after,
        "gzip_round_trip": True,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
