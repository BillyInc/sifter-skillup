"""Apply the bounded post-census copy tightening recorded for batch 9."""
from __future__ import annotations

import gzip
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MODULE_PATH = ROOT / "data/career-mapping/_audit/apply_d078_area_context_copy_repair_2026_12_10_batch9.py"
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH9.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH9.md"


def main() -> None:
    spec = importlib.util.spec_from_file_location("d078_batch9", MODULE_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError("Could not load batch 9 copy contract")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    graph = json.loads(module.GRAPH.read_text(encoding="utf-8"))
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    before_hash = module.protected_snapshot(graph)
    if before_hash != report["protected_graph_hash_before"]:
        raise AssertionError("Protected graph state differs from the original batch record")

    nodes = {node["id"]: node for node in graph["nodes"]}
    rows = {row["node_id"]: row for row in report["items"]}
    changed_fields = []
    for node_id, fields in module.COPY.items():
        if node_id not in rows:
            raise KeyError(f"No batch row for {node_id}")
        row = rows[node_id]
        for field, final_value in fields.items():
            current = nodes[node_id].get(field)
            recorded = row["fields_after"].get(field)
            if current != recorded:
                raise AssertionError(f"Unexpected intervening change in {node_id}.{field}")
            if current != final_value:
                row.setdefault("fields_after_before_census_tightening", copy_dict(row["fields_after"]))
                nodes[node_id][field] = final_value
                row["fields_after"][field] = final_value
                changed_fields.append(f"{node_id}.{field}")

    after_hash = module.protected_snapshot(graph)
    if after_hash != before_hash:
        raise AssertionError("The copy revision changed protected graph fields")

    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    module.write_atomic(module.GRAPH, graph_bytes)
    module.write_atomic(module.GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(module.GRAPH_GZ.read_bytes()) != module.GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from the canonical graph")

    tightened_fields = []
    for row in report["items"]:
        initial = row.get("fields_after_before_census_tightening", row["fields_after"])
        for field, final_value in row["fields_after"].items():
            if initial.get(field) != final_value:
                tightened_fields.append(f"{row['node_id']}.{field}")

    report["protected_graph_hash_after"] = after_hash
    report["post_census_copy_tightening"] = {
        "reason": "The census flagged long item definitions/context fields and specialist terms exposed in titles. These explanations were shortened and the two titles were recast in plain language while retaining first-use definitions, source limits and method distinctions.",
        "changed_fields": tightened_fields,
        "source_claims_changed": False,
        "scope_changed": False,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    md = REPORT_MD.read_text(encoding="utf-8")
    heading = "## Copy tightening after the first census"
    if heading not in md:
        with REPORT_MD.open("a", encoding="utf-8") as stream:
            stream.write("\n" + heading + "\n\n")
            stream.write("The first post-application sweep flagged long explanations in the ABM, applied-econometrics, impact-evaluation and causal-ML items, and identified specialist terms shown first in two titles. Selected meaning/context fields were tightened and those titles were recast in plain language, while retaining definitions, causal limits and route conditions. No sources, items, links, ownership or sequence changed. The batch report records both the original post-application copy and the revised final copy.\n")
    print(json.dumps({"changed_fields": len(changed_fields), "protected_hash_match": before_hash == after_hash, "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}))


def copy_dict(value: dict) -> dict:
    return json.loads(json.dumps(value, ensure_ascii=False))


if __name__ == "__main__":
    main()
