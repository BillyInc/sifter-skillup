"""Project Batch 22 role-task copy fields to the student-facing payload."""
from __future__ import annotations

import copy
import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
UI = ROOT / "src/data/d078MethodAwareUiData.json"
BATCH = ROOT / "data/career-mapping/_audit/D078_ROLE_TASK_COPY_REPAIR_2026_12_14_BATCH22.json"
SYNC_JSON = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.json")
SYNC_MD = ROOT / "docs/manual-review/D078_ROLE_TASK_COPY_REPAIR_2026_12_14_BATCH22_RUNTIME_SYNC.md"

FIELDS = ("label", "task_evidence_text", "learner_output", "task_conditions", "limitations", "source_references")


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_hash(payload: dict[str, Any], ids: list[str]) -> str:
    view = copy.deepcopy(payload)
    for node_id in ids:
        for field in FIELDS:
            view["nodes_by_id"][node_id].pop(field, None)
    return digest(view)


def atomic_write(path: Path, raw: bytes) -> None:
    fd, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temporary, path)
    except Exception:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


def main() -> None:
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    runtime_nodes = payload["nodes_by_id"]
    rows = batch["items"]
    ids = [row["node_id"] for row in rows]
    if set(ids) - set(graph_nodes) or set(ids) - set(runtime_nodes):
        raise KeyError("A Batch 22 role-task node is missing from graph or runtime")
    before_hash = protected_hash(payload, ids)
    divergences: list[dict[str, Any]] = []
    for row in rows:
        node_id = row["node_id"]
        canonical = graph_nodes[node_id]
        runtime = runtime_nodes[node_id]
        for field, expected in row["fields_after"].items():
            if canonical.get(field) != expected:
                raise AssertionError(f"Graph/report mismatch at {node_id}.{field}")
            prior = row["fields_before"].get(field)
            if runtime.get(field) != prior and runtime.get(field) != expected:
                divergences.append({"node_id": node_id, "field": field, "runtime_before_matches_canonical_before": False})
            runtime[field] = copy.deepcopy(expected)
    after_hash = protected_hash(payload, ids)
    if before_hash != after_hash:
        raise AssertionError("Runtime fields outside Batch 22 copy changed")
    for row in rows:
        for field, expected in row["fields_after"].items():
            if runtime_nodes[row["node_id"]].get(field) != expected:
                raise AssertionError(f"Runtime projection mismatch at {row['node_id']}.{field}")
    atomic_write(UI, (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))
    reread = json.loads(UI.read_text(encoding="utf-8"))
    if protected_hash(reread, ids) != before_hash:
        raise AssertionError("Written runtime payload changed a protected field")
    sync = {
        "as_of": batch["as_of"],
        "status": "guarded_batch22_role_task_copy_projected",
        "batch_report": str(BATCH.relative_to(ROOT)).replace("\\", "/"),
        "role_task_families": len(rows),
        "copy_fields": sum(len(row["fields_after"]) for row in rows),
        "protected_runtime_hash_before": before_hash,
        "protected_runtime_hash_after": after_hash,
        "protected_hash_match": before_hash == after_hash,
        "canonical_runtime_copy_match": True,
        "runtime_fields_reconciled_to_current_canonical_copy": divergences,
        "rendered_review": "Not performed; runtime field parity does not prove browser rendering or learner comprehension.",
    }
    SYNC_JSON.write_text(json.dumps(sync, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    SYNC_MD.write_text(
        "# D078 Role Task Runtime Projection — Batch 22\n\n"
        f"**As of:** {sync['as_of']}  \n**Status:** Guarded runtime projection saved; rendered acceptance remains open.\n\n"
        f"Projected {sync['role_task_families']} role task families across {sync['copy_fields']} copy fields.\n\n"
        f"- Protected runtime hash unchanged outside the listed copy fields: **{sync['protected_hash_match']}**.\n"
        "- Runtime copy now matches the canonical graph and Batch 22 report.\n"
        f"- Fields that differed from the prior canonical copy were reconciled: **{len(divergences)}**.\n"
        "- No browser-rendered or learner-comprehension acceptance is claimed.\n",
        encoding="utf-8",
    )
    batch["runtime_sync"] = {
        "report": str(SYNC_JSON.relative_to(ROOT)).replace("\\", "/"),
        "protected_hash_match": sync["protected_hash_match"],
        "canonical_runtime_copy_match": True,
        "runtime_copy_divergences_reconciled": len(divergences),
    }
    batch["status"] = "canonical_and_runtime_role_task_copy_applied_census_pending"
    BATCH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "role_task_families": sync["role_task_families"],
        "copy_fields": sync["copy_fields"],
        "protected_hash_match": sync["protected_hash_match"],
        "canonical_runtime_copy_match": True,
        "prior_copy_divergence_fields_reconciled": len(divergences),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
