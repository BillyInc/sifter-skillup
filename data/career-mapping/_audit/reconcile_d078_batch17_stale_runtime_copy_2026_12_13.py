"""Record the one pre-existing runtime-only Batch 17 copy value before sync."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BATCH = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH17.json"
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
UI = ROOT / "src/data/d078MethodAwareUiData.json"

EXPECTED_STALE = {
    "area_enrichment_item:soc-m3": {
        "contextual_use": "Choose this conditional item when the task asks whether a stated interaction process could produce a social pattern. Describe what each simulated person or group can do, the setting and the rules, and why those rules are plausible. Change assumptions to see whether the result changes; this is a sensitivity check. For claims about real behaviour, compare the model with relevant evidence. Skip simulation when the question needs direct accounts, a count of how common something is, or a forecast that the model has not been tested to make."
    }
}


def main() -> None:
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    ui = json.loads(UI.read_text(encoding="utf-8"))
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    runtime_nodes = ui["nodes_by_id"]
    differences = {}
    for row in batch["items"]:
        node_id = row["node_id"]
        for field, desired in row["fields_after"].items():
            current = runtime_nodes[node_id].get(field)
            before = row["fields_before"].get(field)
            if current in (before, desired):
                continue
            if EXPECTED_STALE.get(node_id, {}).get(field) != current or before is not None:
                raise AssertionError(f"Unexplained runtime mismatch; stop before overwrite: {node_id}.{field}")
            differences.setdefault(node_id, {})[field] = {
                "canonical_before": before,
                "runtime_before": current,
                "canonical_after": graph_nodes[node_id].get(field),
                "resolution": "Replace runtime-only stale text with the reviewed canonical graph copy; the canonical field was empty before Batch 17.",
            }
    if differences != {
        "area_enrichment_item:soc-m3": {
            "contextual_use": {
                "canonical_before": None,
                "runtime_before": EXPECTED_STALE["area_enrichment_item:soc-m3"]["contextual_use"],
                "canonical_after": graph_nodes["area_enrichment_item:soc-m3"]["contextual_use"],
                "resolution": "Replace runtime-only stale text with the reviewed canonical graph copy; the canonical field was empty before Batch 17.",
            }
        }
    }:
        raise AssertionError(f"Expected exactly one known stale runtime field, found {list(differences)}")
    batch["runtime_stale_fields"] = differences
    batch["runtime_stale_reconciliation"] = "One exact runtime-only ABM contextual-use value was preserved in the audit and is allowed for replacement. All other runtime copy must match the canonical pre-edit value or the reviewed after value."
    BATCH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"stale_runtime_fields": sum(len(fields) for fields in differences.values()), "canonical_was_empty": True, "unknown_mismatches": 0}, ensure_ascii=False))


if __name__ == "__main__":
    main()
