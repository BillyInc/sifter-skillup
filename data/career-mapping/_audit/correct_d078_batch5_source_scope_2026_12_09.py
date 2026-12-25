"""Narrow one Batch 5 source record to the claims verified on its page."""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
UI = ROOT / "src/data/d078MethodAwareUiData.json"
BATCH_REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH5.json"
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH5_SOURCE_SCOPE_CORRECTION.json"
SOURCE_ID = "src:d078-undp-conflict-sensitivity-monitoring-toolbox-2024"
ITEM_ID = "area_enrichment_item:d078-a34-a04-competency-conflict-sensitivity"
NEW_SOURCE = {
    "title": "Conflict Sensitivity and Monitoring & Evaluation Toolbox",
    "publisher": "United Nations Development Programme",
    "url": "https://www.undp.org/media/document/1196401",
    "locator": "Official publication page lists the title and links the PDF. It confirms that an official resource on conflict sensitivity and monitoring/evaluation exists; the PDF contents were not extracted.",
    "supports": "A pointer to an official resource covering conflict sensitivity and monitoring/evaluation; no detailed procedure or substantive claim in the student copy depends on this source.",
    "limits": "Only the title and official publication record were verified. The full PDF text was not extracted; do not attribute a specific checklist, practice or finding without consulting it.",
    "accessed": "2026-12-09",
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def graph_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    view.get("external_source_registry", {}).pop(SOURCE_ID, None)
    node = next(n for n in view["nodes"] if n.get("id") == ITEM_ID)
    for field in ("evidence", "source_references"):
        if isinstance(node.get(field), list):
            node[field] = [r for r in node[field] if not (isinstance(r, dict) and r.get("id") == SOURCE_ID)]
    return digest(view)


def runtime_snapshot(payload: dict[str, Any]) -> str:
    view = copy.deepcopy(payload)
    view.get("external_source_registry", {}).pop(SOURCE_ID, None)
    node = view["nodes_by_id"][ITEM_ID]
    for field in ("evidence", "source_references"):
        if isinstance(node.get(field), list):
            node[field] = [r for r in node[field] if not (isinstance(r, dict) and r.get("id") == SOURCE_ID)]
    return digest(view)


def write_atomic(path: Path, raw: bytes) -> None:
    fd, temp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temp, path)
    except Exception:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


def update_references(node: dict[str, Any]) -> int:
    count = 0
    for field in ("evidence", "source_references"):
        for ref in node.get(field, []) or []:
            if isinstance(ref, dict) and ref.get("id") == SOURCE_ID:
                ref["title"] = NEW_SOURCE["title"]
                ref["url"] = NEW_SOURCE["url"]
                ref["locator"] = NEW_SOURCE["locator"]
                count += 1
    return count


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    graph_before = graph_snapshot(graph)
    runtime_before = runtime_snapshot(payload)
    graph_source = graph["external_source_registry"][SOURCE_ID]
    runtime_source = payload["external_source_registry"][SOURCE_ID]
    if graph_source.get("title") != NEW_SOURCE["title"] or runtime_source.get("title") != NEW_SOURCE["title"]:
        raise AssertionError("Unexpected source identity; refusing to overwrite it")

    graph["external_source_registry"][SOURCE_ID] = copy.deepcopy(NEW_SOURCE)
    payload["external_source_registry"][SOURCE_ID] = copy.deepcopy(NEW_SOURCE)
    graph_ref_count = update_references(next(n for n in graph["nodes"] if n.get("id") == ITEM_ID))
    runtime_ref_count = update_references(payload["nodes_by_id"][ITEM_ID])
    if graph_ref_count != runtime_ref_count or graph_ref_count == 0:
        raise AssertionError(f"Source-reference parity mismatch: graph={graph_ref_count}, runtime={runtime_ref_count}")
    if graph_snapshot(graph) != graph_before or runtime_snapshot(payload) != runtime_before:
        raise AssertionError("Fields outside this one source record and its references changed")

    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph mismatch")
    runtime_bytes = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    write_atomic(UI, runtime_bytes)

    batch = json.loads(BATCH_REPORT.read_text(encoding="utf-8"))
    batch["source_search"]["limits"] = "The WHO evaluation guide is health-focused and published by the WHO Regional Office for Europe. The 2002 Nigerian assessment is a historical method example, not a current conflict profile. UNDP's conflict-sensitivity/M&E toolbox page confirms the official resource exists, but its PDF text was not extracted and no detailed claim relies on it."
    BATCH_REPORT.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    report = {
        "as_of": "2026-12-09",
        "status": "source_scope_narrowed_and_runtime_synced",
        "source_id": SOURCE_ID,
        "change": "Restricted the record to what the official UNDP page itself establishes: the toolbox exists and concerns conflict sensitivity and monitoring/evaluation. No unverified procedure or checklist is attributed to the inaccessible PDF.",
        "graph_reference_records_updated": graph_ref_count,
        "runtime_reference_records_updated": runtime_ref_count,
        "graph_protected_hash_match": graph_snapshot(graph) == graph_before,
        "runtime_protected_hash_match": runtime_snapshot(payload) == runtime_before,
        "graph_gzip_round_trip": True,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False))


if __name__ == "__main__":
    main()
