"""Record the owning area on the 14 `area_item_has_contextual_tool_option` edges.

These edges link a reviewed area learning item to an area-owned optional tool
(for example Psychology -> NVivo / Taguette). They were built without an
`area_id`, so the UI projection (`areaToolEdgesForTaskFamilies`), which scopes
every area tool edge to the area being viewed, never projected those tools.

The owning area is not guessed. For every such edge with a missing `area_id`
this script requires that the source item and the target tool are both
`area_enrichment_item` / `area_tool_option` nodes that already name the same,
non-empty `area_id`, and copies that value onto the edge. Any edge whose
endpoints disagree or lack an area stops the run. Nothing else in the graph is
changed: no node, edge, status, evidence, explanation, requirement lane,
sequence policy or route is added, removed or edited, and no SQL is involved.

Run, then re-export the UI bundle deterministically:

    python data/career-mapping/_audit/apply_d078_area_tool_option_edge_area_id_2026_12_21.py
    python data/career-mapping/_audit/export_d078_method_aware_ui_data_2026_10_19.py
"""
from __future__ import annotations

import gzip
import json
import os
import tempfile
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
AUDIT = ROOT / "data/career-mapping/_audit"
GRAPH_GZ = AUDIT / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json.gz"
LEDGER = AUDIT / "D078_AREA_TOOL_OPTION_EDGE_AREA_ID_2026_12_21.json"
RELATIONSHIP = "area_item_has_contextual_tool_option"
SOURCE_KINDS = {"area_enrichment_item", "area_learning_item"}
TARGET_KIND = "area_tool_option"


def write_bytes_atomic(path: Path, data: bytes) -> None:
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def repair(graph: dict[str, Any]) -> list[dict[str, Any]]:
    nodes = {node["id"]: node for node in graph["nodes"]}
    changes: list[dict[str, Any]] = []
    for edge in graph["edges"]:
        if edge.get("relationship") != RELATIONSHIP:
            continue
        source, target = nodes.get(edge["source"]), nodes.get(edge["target"])
        if (not source or not target or source.get("kind") not in SOURCE_KINDS
                or target.get("kind") != TARGET_KIND):
            raise ValueError(f"Unexpected endpoints for {edge['id']}")
        source_area, target_area = source.get("area_id"), target.get("area_id")
        if not source_area or source_area != target_area:
            raise ValueError(f"Ambiguous owning area for {edge['id']}: {source_area!r} vs {target_area!r}")
        existing = edge.get("area_id")
        if existing:
            if existing != source_area:
                raise ValueError(f"Edge area_id contradicts its endpoints: {edge['id']}")
            continue
        edge["area_id"] = source_area
        changes.append({
            "edge_id": edge["id"],
            "area_id": source_area,
            "item_id": source["id"],
            "item_label": source.get("label"),
            "tool_id": target["id"],
            "tool_label": target.get("label"),
            "tool_approval": target.get("approval"),
            "tool_student_visible": target.get("student_visible"),
            "tool_student_selectable": target.get("student_selectable"),
            "edge_status": edge.get("status"),
            "edge_blocking_policy": edge.get("blocking_policy"),
            "edge_sequence_policy": edge.get("sequence_policy"),
            "edge_recommendation_only": edge.get("recommendation_only"),
        })
    return changes


def main() -> None:
    with gzip.open(GRAPH_GZ, "rt", encoding="utf-8") as source:
        graph = json.load(source)
    changes = repair(graph)
    if changes:
        raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        write_bytes_atomic(GRAPH_GZ, gzip.compress(raw, compresslevel=9, mtime=0))
    if not changes:
        print(json.dumps({"edges_updated": 0, "note": "graph already carries the area ids; ledger left as recorded"}))
        return
    ledger = {
        "schema_version": "d078-area-tool-option-edge-area-id-2026-12-21",
        "as_of": "2026-12-21",
        "relationship": RELATIONSHIP,
        "rule": "edge.area_id is copied only from endpoints that already name the same area_id",
        "edges_updated": len(changes),
        "areas": sorted({row["area_id"] for row in changes}),
        "edges": changes,
        "unchanged": "No node, edge, status, evidence, explanation, requirement lane, sequence policy, route, seed, migration or SQL was added, removed or edited.",
    }
    LEDGER.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({"edges_updated": len(changes), "areas": ledger["areas"]}, indent=2))


if __name__ == "__main__":
    main()
