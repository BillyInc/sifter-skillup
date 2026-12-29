from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

from export_d078_method_aware_ui_data_2026_10_19 import TERMINAL_RESOURCE_DISPOSITIONS


AUDIT_DIR = Path(__file__).resolve().parent
BACKLOG_PATH = AUDIT_DIR / "D078_UNTYPED_RESOURCE_METADATA_BACKLOG_2026_12_17.json"
PROJECTION_PATH = AUDIT_DIR.parents[2] / "src/data/d078MethodAwareUiData.json"
OUT_PATH = AUDIT_DIR / "D078_RESOURCE_REFERENCE_DISPOSITIONS_2026_12_18.json"


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def build_review_ledger(
    backlog: dict[str, Any],
    projection: dict[str, Any],
    existing: dict[str, Any] | None = None,
) -> dict[str, Any]:
    existing_rows = {
        str(row.get("candidate_id")): row
        for row in (existing or {}).get("records", [])
        if isinstance(row, dict) and row.get("candidate_id")
    }
    nodes = projection.get("nodes_by_id") or {}
    records = []
    for candidate in backlog.get("records") or []:
        candidate_id = str(candidate.get("candidate_id") or "")
        if not candidate_id:
            raise ValueError("Every D078 raw resource candidate must have a stable candidate_id")
        node = nodes.get(candidate.get("node_id"), {})
        pointer = next((
            row for row in node.get("learning_links") or []
            if isinstance(row, dict) and row.get("url") == candidate.get("url")
        ), None)
        previous = existing_rows.get(candidate_id, {})
        row = {
            **candidate,
            "reference_evidence": "same_node_learning_link" if pointer else "raw_graph_url_only",
            "source_pointer_title": (pointer or {}).get("label") or (pointer or {}).get("title"),
            "source_pointer_verified_on": (pointer or {}).get("verified_on"),
            "disposition": previous.get("disposition") or "unreviewed",
            "disposition_reason": previous.get("disposition_reason") or "",
            "replacement_resource_ids": previous.get("replacement_resource_ids") or [],
            "reviewed_on": previous.get("reviewed_on"),
        }
        records.append(row)

    current_ids = {row["candidate_id"] for row in records}
    for candidate_id, previous in existing_rows.items():
        if candidate_id not in current_ids:
            records.append(previous)
    records.sort(key=lambda row: row["candidate_id"])
    open_records = [
        row for row in records
        if row.get("disposition") not in TERMINAL_RESOURCE_DISPOSITIONS
    ]
    return {
        "schema_version": 1,
        "artifact_id": "D078_RESOURCE_REFERENCE_DISPOSITIONS",
        "snapshot_date": date.today().isoformat(),
        "source_backlog": BACKLOG_PATH.name,
        "source_schema_version": backlog.get("source_schema_version"),
        "status": "open_reference_review" if open_records else "closed_reference_review",
        "candidate_count": len(records),
        "open_candidate_count": len(open_records),
        "reviewed_candidate_count": len(records) - len(open_records),
        "unique_url_count": len({row.get("url") for row in records if row.get("url")}),
        "open_unique_url_count": len({row.get("url") for row in open_records if row.get("url")}),
        "records": records,
    }


def main() -> None:
    backlog = _read_json(BACKLOG_PATH)
    projection = _read_json(PROJECTION_PATH)
    existing = _read_json(OUT_PATH) if OUT_PATH.exists() else None
    ledger = build_review_ledger(backlog, projection, existing)
    OUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"D078 resource-reference review ledger: {ledger['candidate_count']} attachments, "
        f"{ledger['unique_url_count']} URLs, {ledger['open_candidate_count']} unresolved"
    )


if __name__ == "__main__":
    main()
