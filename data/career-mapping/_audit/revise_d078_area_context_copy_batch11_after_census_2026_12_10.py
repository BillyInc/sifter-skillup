"""Apply bounded first-census terminology/length tightening for batch 11."""
from __future__ import annotations

import copy
import gzip
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MODULE_PATH = ROOT / "data/career-mapping/_audit/apply_d078_area_context_copy_repair_2026_12_10_batch11.py"
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH11.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH11.md"


def main() -> None:
    spec = importlib.util.spec_from_file_location("d078_batch11", MODULE_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError("Could not load batch 11 copy contract")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    graph = json.loads(module.GRAPH.read_text(encoding="utf-8"))
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    before_hash = module.protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    rows = {row["node_id"]: row for row in report["items"]}
    changed_fields: list[str] = []

    for node_id, fields in module.COPY.items():
        row = rows[node_id]
        for field, final_value in fields.items():
            current = nodes[node_id].get(field)
            if current != row["fields_after"].get(field):
                raise AssertionError(f"Unexpected intervening change in {node_id}.{field}")
            if current != final_value:
                row.setdefault("fields_after_before_census_tightening", copy.deepcopy(row["fields_after"]))
                nodes[node_id][field] = copy.deepcopy(final_value)
                row["fields_after"][field] = copy.deepcopy(final_value)
                changed_fields.append(f"{node_id}.{field}")

    edges = {f"{edge.get('source')}|{edge.get('target')}": edge for edge in graph["edges"]}
    changed_edges: list[str] = []
    for pair, fields in module.EDGE_EXPLANATIONS.items():
        row = next(row for row in report["task_edges"] if row["pair"] == pair)
        current = edges[pair].get("explanation")
        if current != row["new_explanation"]:
            raise AssertionError(f"Unexpected intervening edge change for {pair}")
        if current != fields["text"]:
            row.setdefault("new_explanation_before_census_tightening", row["new_explanation"])
            edges[pair]["explanation"] = fields["text"]
            row["new_explanation"] = fields["text"]
            changed_edges.append(pair)
    for row in report["embedded_task_contexts"]:
        node = nodes[row["node_id"]]
        context = next(ctx for ctx in node.get("area_task_contexts", []) if ctx.get("task_family_id") == row["task_family_id"])
        pair = f"{row['task_family_id']}|{row['node_id']}"
        final_text = module.EDGE_EXPLANATIONS[pair]["text"]
        if context.get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Unexpected intervening embedded context change for {pair}")
        context["explanation"] = final_text
        row["new_explanation"] = final_text

    after_hash = module.protected_snapshot(graph)
    if before_hash != after_hash:
        raise AssertionError("Copy tightening changed protected graph fields")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    module.write_atomic(module.GRAPH, graph_bytes)
    module.write_atomic(module.GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(module.GRAPH_GZ.read_bytes()) != module.GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from canonical JSON")

    report["protected_graph_hash_after"] = after_hash
    report["post_census_copy_tightening"] = {
        "reason": "The first census flagged the technical ARIMA expansion as unexplained, the word forecast in the item heading, and a long task-context field. The heading and ARIMA description were rewritten in plain language, and the context was shortened while preserving what a forecast and nowcast do.",
        "changed_fields": changed_fields,
        "changed_relationships": changed_edges,
        "source_claims_changed": False,
        "scope_changed": False,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with REPORT_MD.open("a", encoding="utf-8") as stream:
        stream.write("\n## Copy tightening after the first census\n\n")
        stream.write("The first copy census flagged the technical expansion of ARIMA, the word forecast in the item heading and an overlong task-context field. The heading and method description were made plainer, and the task context was shortened while retaining the estimate/check workflow. No source claims, routes or sequencing changed; before/after values are in the batch report.\n")
    print(json.dumps({"changed_fields": len(changed_fields), "changed_relationships": len(changed_edges), "protected_hash_match": before_hash == after_hash, "gzip_round_trip": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
