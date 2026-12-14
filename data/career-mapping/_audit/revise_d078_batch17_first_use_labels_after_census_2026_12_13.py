"""Remove two census-flagged technical terms from item headings."""
from __future__ import annotations

import gzip
import importlib.util
import json
from pathlib import Path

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


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    report = json.loads(REPORT.read_text(encoding="utf-8"))
    before = batch.protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    targets = [batch.ECON_CLAIM, batch.SOC_ABM]
    revisions = []
    for node_id in targets:
        node = nodes[node_id]
        item = next(row for row in report["items"] if row["node_id"] == node_id)
        prior = item["fields_after"]["label"]
        desired = batch.COPY[node_id]["label"]
        if node.get("label") not in (prior, desired):
            raise ValueError(f"Refusing to overwrite an intervening heading edit: {node_id}")
        node["label"] = desired
        item["fields_after"]["label"] = desired
        revisions.append({"node_id": node_id, "field": "label", "before": prior, "after": desired, "reason": "The refreshed census flagged a specialist term in the standalone heading; the professional term remains defined in the adjacent meaning text."})
    after = batch.protected_snapshot(graph)
    if before != after:
        raise AssertionError("Heading refinement changed a protected graph field")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    batch.write_atomic(GRAPH, raw)
    batch.write_atomic(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Graph JSON/gzip round-trip failed after heading refinement")
    report["post_census_copy_refinements"] = revisions
    report["first_use_heading_refinement"] = {
        "status": "applied",
        "trigger": "The full census found 'Agent-based modelling' and 'evidence' in standalone headings without a visible in-heading explanation. The headings now use direct language; the professional concepts remain defined immediately in the meaning text.",
        "protected_hash_match": before == after,
    }
    report["protected_graph_hash_before"] = before
    report["protected_graph_hash_after"] = after
    report["protected_hash_match"] = before == after
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    batch.write_report_md(report)
    print(json.dumps({"headings_refined": len(revisions), "protected_hash_match": before == after, "gzip_round_trip": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
