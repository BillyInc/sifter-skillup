"""Temporary read-only diagnostic for the D078 ECON-03 route."""
from __future__ import annotations

import gzip
import json
from pathlib import Path

root = Path("data/career-mapping/_audit")
graph = json.loads((root / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json").read_text(encoding="utf-8"))
target = "area-task:econ-03"
for node in graph.get("nodes", []):
    identity = f"{node.get('id', '')} {node.get('label', '')}".casefold()
    if any(term in identity for term in ("forecast", "time-series", "time series", "nowcast")):
        print("RELATED GRAPH NODE", json.dumps({key: node.get(key) for key in ("id", "kind", "label", "area_id", "approval", "student_visible", "student_selectable", "requirement_lane")}, ensure_ascii=False))
for node_id in ("area_enrichment_item:d078-econ-r-python-analysis", "area_enrichment_item:d078-econ-applied-econometrics"):
    node = next((row for row in graph.get("nodes", []) if row.get("id") == node_id), None)
    if node:
        print("ITEM TEMPLATE", json.dumps(node, ensure_ascii=False))
for node in graph.get("nodes", []):
    if node.get("kind") in {"tool_option", "area_tool_option", "domain_tool_option"} and any(word in str(node.get("label", "")).casefold() for word in ("python", " r ", "stata", "spss")):
        print("TOOL NODE", json.dumps({key: node.get(key) for key in ("id", "kind", "label", "area_id", "display_stage", "student_visible", "student_selectable")}, ensure_ascii=False))
for route in graph.get("method_area_routes", []):
    family_ids = list(route.get("task_family_ids", []))
    family_ids.extend(
        family_id
        for contribution in route.get("method_contributions", [])
        for family_id in contribution.get("task_family_ids", [])
    )
    if target in family_ids:
        print("GRAPH ROUTE", route.get("id"), route.get("route_node_id"), route.get("method_id"), route.get("area_id"))

def visit(value, pointer="$", area_id=None):
    if isinstance(value, dict):
        current_area = value.get("area_id") or area_id
        record_id = value.get("task_id") or value.get("task_family_id") or value.get("item_id") or value.get("id")
        if str(record_id) in {
            "ECON-03", "area-task:econ-03", "ECON-M2", "ECON-T1",
            "D078-ECON-FORECASTING-UNCERTAINTY",
        }:
            print("SOURCE RECORD", pointer, json.dumps(value, ensure_ascii=False)[:8000])
        for key, child in value.items():
            escaped = str(key).replace("~", "~0").replace("/", "~1")
            yield from visit(child, f"{pointer}/{escaped}", current_area)
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from visit(child, f"{pointer}/{index}", area_id)

for path in sorted((root / "d078_area_enrichment_lanes_2026_10_10").glob("*.json.gz")):
    document = json.load(gzip.open(path, "rt", encoding="utf-8-sig"))
    print("ARTIFACT", path.name)
    list(visit(document))

overlay_path = root / "D078_AREA_ITEM_CONTEXT_RECONCILIATION_2026_10_10.json.gz"
overlay = json.load(gzip.open(overlay_path, "rt", encoding="utf-8-sig"))
print("OVERLAY", overlay_path.name)
print("OVERLAY TOP", json.dumps(overlay, ensure_ascii=False)[:2500])
list(visit(overlay))

enrichment_path = root / "d078_area_enrichment_lanes_2026_10_10" / "D078_AREAS_01_02_DEEP_ENRICHMENT_2026_10_10.json.gz"
enrichment = json.load(gzip.open(enrichment_path, "rt", encoding="utf-8-sig"))
registry = enrichment.get("source_registry", {})
for source_id in ("FPP3", "CORE_DOING_ECON", "IMF_NOWCASTING_NIGERIA", "IMF_WP_21_124", "NISER_EIR_2026", "AEA_GENAI_ECON"):
    if source_id in registry:
        print("SOURCE", source_id, json.dumps(registry[source_id], ensure_ascii=False))

task_sets = json.load(gzip.open(root / "d078_area_role_task_sets_2026_10_09.json.gz", "rt", encoding="utf-8-sig"))
for area in task_sets.get("area_task_sets", []):
    for bucket in ("task_families", "additional_task_families"):
        for record in area.get(bucket, []):
            if str(record.get("task_id") or record.get("task_family_id")) in {"ECON-03", "area-task:econ-03"}:
                print("TASK SET", area.get("area_id"), bucket, json.dumps(record, ensure_ascii=False)[:8000])
