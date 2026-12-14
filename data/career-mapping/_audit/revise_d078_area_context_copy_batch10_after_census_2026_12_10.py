"""Apply the bounded first-census tightening for Economics batch 10."""
from __future__ import annotations

import copy
import gzip
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MODULE_PATH = ROOT / "data/career-mapping/_audit/apply_d078_area_context_copy_repair_2026_12_10_batch10.py"
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH10.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH10.md"


def main() -> None:
    spec = importlib.util.spec_from_file_location("d078_batch10", MODULE_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError("Could not load batch 10 copy contract")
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
    for pair, final_text in module.TASK_EXPLANATIONS.items():
        row = next(row for row in report["task_edges"] if row["pair"] == pair)
        current = edges[pair].get("explanation")
        if current != row["new_explanation"]:
            raise AssertionError(f"Unexpected intervening edge change for {pair}")
        if current != final_text:
            row.setdefault("new_explanation_before_census_tightening", row["new_explanation"])
            edges[pair]["explanation"] = final_text
            row["new_explanation"] = final_text
            changed_edges.append(pair)
    for row in report["embedded_task_contexts"]:
        node = nodes[row["node_id"]]
        context = next(ctx for ctx in node.get("area_task_contexts", []) if ctx.get("task_family_id") == row["task_family_id"])
        if context.get("explanation") != row["new_explanation"]:
            raise AssertionError(f"Unexpected intervening embedded context change for {row['node_id']}")
        pair = f"{row['task_family_id']}|{row['node_id']}"
        context["explanation"] = module.TASK_EXPLANATIONS[pair]
        row["new_explanation"] = module.TASK_EXPLANATIONS[pair]

    after_hash = module.protected_snapshot(graph)
    if after_hash != before_hash:
        raise AssertionError("The copy revision changed protected graph fields")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    module.write_atomic(module.GRAPH, graph_bytes)
    module.write_atomic(module.GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(module.GRAPH_GZ.read_bytes()) != module.GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from canonical JSON")

    report["protected_graph_hash_after"] = after_hash
    report["post_census_copy_tightening"] = {
        "reason": "The census flagged GDP in the national-accounts item title as unexplained on the heading route. The title was made plain-language, and the task explanation now expands GDP and spells out the 2025 international framework on first use.",
        "changed_fields": changed_fields,
        "changed_task_edges": changed_edges,
        "source_claims_changed": False,
        "scope_changed": False,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    with REPORT_MD.open("a", encoding="utf-8") as stream:
        stream.write("\n## Copy tightening after the first census\n\n")
        stream.write("The first copy census flagged GDP in the national-accounts title when that heading is entered without the body definition. The title was changed to plain-language wording, and the task explanation now expands gross domestic product and names the 2025 international framework in full. No source claim, route, relationship membership or sequence changed. The batch report records the prior and final copy.\n")
    print(json.dumps({"changed_fields": len(changed_fields), "changed_task_edges": len(changed_edges), "protected_hash_match": before_hash == after_hash, "gzip_round_trip": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
