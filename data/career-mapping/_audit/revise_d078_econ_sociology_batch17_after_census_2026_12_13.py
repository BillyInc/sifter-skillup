"""Apply the bounded Batch 17 wording revision flagged by the refreshed census."""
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
    node = next(n for n in graph["nodes"] if n["id"] == batch.SOC_ABM)
    row = next(r for r in report["items"] if r["node_id"] == batch.SOC_ABM)
    field = "contextual_use"
    old = row["fields_after"][field]
    new = batch.COPY[batch.SOC_ABM][field]
    if node.get(field) not in (old, new):
        raise ValueError("Refusing to overwrite an intervening edit to the ABM contextual-use field")
    node[field] = new
    row["fields_after"][field] = new
    after = batch.protected_snapshot(graph)
    if before != after:
        raise AssertionError("The census-triggered wording revision changed a protected field")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    batch.write_atomic(GRAPH, raw)
    batch.write_atomic(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Graph JSON/gzip round-trip failed after wording revision")
    refinement = {
        "status": "applied",
        "trigger": "The full census flagged the ABM contextual-use paragraph at 89 words. It was shortened while retaining conditional use, purpose fit, sensitivity checks, evidence comparison, and the no-unvalidated-forecast limit.",
        "node_id": batch.SOC_ABM,
        "field": field,
        "word_count_before": len(old.split()),
        "word_count_after": len(new.split()),
        "protected_hash_match": before == after,
    }
    refinement["trigger"] = f"The full census flagged this ABM contextual-use paragraph at {len(old.split())} words. It was shortened while retaining conditional use, purpose fit, sensitivity checks, evidence comparison, and the no-unvalidated-forecast limit."
    report.setdefault("post_census_refinement_history", []).append(refinement)
    report["post_census_refinement"] = refinement
    report["protected_graph_hash_before"] = before
    report["protected_graph_hash_after"] = after
    report["protected_hash_match"] = before == after
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    batch.write_report_md(report)
    print(json.dumps({"field": field, "words_before": len(old.split()), "words_after": len(new.split()), "protected_hash_match": before == after, "gzip_round_trip": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
