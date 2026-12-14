from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


AUDIT_DIR = Path(__file__).resolve().parent
GRAPH_PATH = AUDIT_DIR / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
DOMAIN_INVENTORY_PATH = AUDIT_DIR / "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json"
OUTPUT_PATH = AUDIT_DIR / "D078_AREA_LEARNING_RESOURCE_INVENTORY_2026_12_07.json"

AREA_TARGET_KINDS = (
    "area_of_specialization",
    "area_enrichment_item",
    "area_task_family",
    "area_tool_option",
    "area_foundation",
)

LINK_FIELDS = (
    "learning_links",
    "resources",
    "free_learning_links",
    "video_learning_links",
    "official_reference_links",
    "paid_learning_alternatives",
)


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _stable_digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _include_target(node: dict[str, Any]) -> bool:
    kind = node.get("kind")
    if kind == "area_enrichment_item":
        disposition = node.get("student_display_disposition") or {}
        return disposition.get("decision") != "deduplicated_into_canonical_area_items"
    if kind == "area_tool_option":
        return node.get("approval") == "externally_verified_ready_for_use"
    return kind in AREA_TARGET_KINDS


def _target_kind(node_kind: str) -> str:
    return {
        "area_of_specialization": "area",
        "area_enrichment_item": "area_learning_item",
        "area_task_family": "area_task_family",
        "area_tool_option": "area_tool_option",
        "area_foundation": "area_foundation",
    }[node_kind]


def _resource_link_evidence(node: dict[str, Any]) -> list[dict[str, Any]]:
    evidence_by_key: dict[tuple[str, str, str], dict[str, Any]] = {}
    allowed_fields = {
        "id": "source_id",
        "source_id": "source_id",
        "sourceId": "source_id",
        "title": "title",
        "label": "title",
        "url": "url",
        "locator": "locator",
        "media_type": "media_type",
        "mediaType": "media_type",
        "learning_level": "learning_level",
        "learningLevel": "learning_level",
        "sequence_order": "sequence_order",
        "sequenceOrder": "sequence_order",
        "access": "access",
        "access_terms": "access",
        "provider": "provider",
        "publisher": "provider",
        "source_role": "source_role",
        "accessed_on": "accessed_on",
        "accessedOn": "accessed_on",
        "verified_on": "verified_on",
        "verifiedOn": "verified_on",
    }
    for field in LINK_FIELDS:
        for value in node.get(field) or []:
            if not isinstance(value, dict) or not value.get("url"):
                continue
            link = {"evidence_fields": [field]}
            for source_field, output_field in allowed_fields.items():
                candidate = value.get(source_field)
                if candidate is not None and candidate != "":
                    link.setdefault(output_field, candidate)
            identity = (
                str(link.get("url", "")).strip().casefold(),
                str(link.get("locator", "")).strip().casefold(),
                str(link.get("source_id", "")).strip().casefold(),
            )
            existing = evidence_by_key.get(identity)
            if existing:
                if field not in existing["evidence_fields"]:
                    existing["evidence_fields"].append(field)
                for key, candidate in link.items():
                    if key != "evidence_fields":
                        existing.setdefault(key, candidate)
            else:
                evidence_by_key[identity] = link
    return sorted(
        evidence_by_key.values(),
        key=lambda link: (
            link.get("sequence_order", 0),
            link.get("url", ""),
            link.get("locator", ""),
        ),
    )


def build_inventory(graph: dict[str, Any], graph_sha256: str, domain_inventory: dict[str, Any]) -> dict[str, Any]:
    nodes = [node for node in graph.get("nodes", []) if isinstance(node, dict) and node.get("id")]
    area_nodes = [node for node in nodes if node.get("kind") == "area_of_specialization"]
    area_by_id = {node.get("area_id"): node for node in area_nodes}
    if len(area_nodes) != len(area_by_id):
        raise ValueError("Canonical area IDs are missing or duplicated")

    domain_counts = domain_inventory.get("counts", {})
    domain_targets = domain_inventory.get("domain_learning_items", []) + domain_inventory.get("domain_introduction_targets", [])
    domain_target_ids = {target.get("target_id") for target in domain_targets if target.get("target_id")}
    domain_alias_target_ids = set(domain_target_ids)
    for target in domain_targets:
        source_target_ids = target.get("source_target_ids") or {}
        if isinstance(source_target_ids, dict):
            for source_ids in source_target_ids.values():
                if isinstance(source_ids, list):
                    domain_alias_target_ids.update(source_id for source_id in source_ids if isinstance(source_id, str))
        elif isinstance(source_target_ids, list):
            domain_alias_target_ids.update(source_id for source_id in source_target_ids if isinstance(source_id, str))
    if len(domain_target_ids) != domain_counts.get("fixed_domain_target_total"):
        raise ValueError("The fixed domain target inventory is incomplete")
    if (
        domain_inventory.get("status") != "closed_domain_resource_link_inventory"
        or domain_counts.get("quality_closed_targets") != domain_counts.get("fixed_domain_target_total")
        or domain_counts.get("open_quality_targets") != 0
    ):
        raise ValueError("The domain resource-link gate is not terminally closed")

    targets = []
    excluded = []
    for node in nodes:
        kind = node.get("kind")
        if kind == "area_enrichment_item":
            disposition = node.get("student_display_disposition") or {}
            if disposition.get("decision") == "deduplicated_into_canonical_area_items":
                canonical_ids = sorted(set(disposition.get("canonical_item_ids") or []))
                if not canonical_ids or not set(canonical_ids).issubset(domain_alias_target_ids):
                    raise ValueError(f"Unresolved area-item alias: {node['id']}")
                excluded.append({
                    "target_id": node["id"],
                    "source_kind": kind,
                    "area_id": node.get("area_id"),
                    "disposition_code": "duplicate_of_existing_domain_target",
                    "canonical_target_ids": canonical_ids,
                })
                continue
        if kind == "area_tool_application_reference":
            canonical_ids = sorted(set(node.get("canonical_linked_item_ids") or []))
            if canonical_ids and set(canonical_ids).issubset(domain_alias_target_ids):
                excluded.append({
                    "target_id": node["id"],
                    "source_kind": kind,
                    "area_id": node.get("area_id"),
                    "disposition_code": "contextual_reference_to_existing_domain_target",
                    "canonical_target_ids": canonical_ids,
                })
                continue
        if kind not in AREA_TARGET_KINDS and kind != "area_task_family":
            continue
        if not _include_target(node):
            continue
        area_id = node.get("area_id")
        area = area_by_id.get(area_id)
        if kind != "area_of_specialization" and not area:
            raise ValueError(f"Area-owned target has no canonical area: {node['id']}")
        links = _resource_link_evidence(node)
        targets.append({
            "target_id": node["id"],
            "target_kind": _target_kind(kind),
            "source_node_kind": kind,
            "area_id": area_id,
            "area_target_id": node["id"] if kind == "area_of_specialization" else area["id"],
            "area_label": node.get("label") if kind == "area_of_specialization" else area.get("label"),
            "target_name": node.get("label") or node.get("name") or node["id"],
            "item_type": node.get("item_type") or ("task_family" if kind == "area_task_family" else None),
            "student_visible": node.get("student_visible"),
            "student_selectable": node.get("student_selectable"),
            "approval_status": node.get("approval"),
            "existing_resource_link_count": len(links),
            "existing_resource_links": links,
            "resource_bundle_status": "not_audited",
        })

    targets.sort(key=lambda target: (target["area_id"] or "", target["source_node_kind"], target["target_id"]))
    target_ids = [target["target_id"] for target in targets]
    if len(target_ids) != len(set(target_ids)):
        raise ValueError("Area target IDs are duplicated")
    missing_area_ids = sorted(set(area_by_id) - {target["area_id"] for target in targets})
    if missing_area_ids:
        raise ValueError(f"Canonical areas absent from the target inventory: {missing_area_ids}")

    count_by_kind = Counter(target["source_node_kind"] for target in targets)
    target_count_by_area = Counter(target["area_id"] for target in targets)
    resource_count_by_kind = {
        kind: sum(target["existing_resource_link_count"] for target in targets if target["source_node_kind"] == kind)
        for kind in sorted(count_by_kind)
    }
    targets_without_links = [target["target_id"] for target in targets if not target["existing_resource_link_count"]]

    return {
        "schema_version": 1,
        "scope": "D078 area learning-resource links only",
        "content_scope": "resource_links_only",
        "inventory_status": "frozen_target_denominator",
        "frozen_on": date.today().isoformat(),
        "source_graph": {
            "path": str(GRAPH_PATH.relative_to(ROOT)).replace("\\", "/"),
            "sha256": graph_sha256,
            "schema_version": graph.get("schema_version"),
            "canonical_area_count": graph.get("canonical_area_count"),
        },
        "domain_gate": {
            "status": domain_inventory.get("status"),
            "target_total": domain_counts.get("fixed_domain_target_total"),
            "quality_closed_targets": domain_counts.get("quality_closed_targets"),
            "open_quality_targets": domain_counts.get("open_quality_targets"),
            "closure_evidence_path": str(DOMAIN_INVENTORY_PATH.relative_to(ROOT)).replace("\\", "/"),
        },
        "target_total": len(targets),
        "target_count_by_source_node_kind": dict(sorted(count_by_kind.items())),
        "target_count_by_area_id": dict(sorted(target_count_by_area.items())),
        "existing_resource_link_count_by_source_node_kind": resource_count_by_kind,
        "target_ids_without_existing_resource_links": targets_without_links,
        "excluded_alias_count": len(excluded),
        "excluded_aliases": sorted(excluded, key=lambda row: row["target_id"]),
        "targets": targets,
    }


def main() -> None:
    graph = _read_json(GRAPH_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    inventory = build_inventory(graph, _stable_digest(GRAPH_PATH), domain_inventory)
    OUTPUT_PATH.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "output": str(OUTPUT_PATH.relative_to(ROOT)).replace("\\", "/"),
        "target_total": inventory["target_total"],
        "target_count_by_source_node_kind": inventory["target_count_by_source_node_kind"],
        "target_count_by_area_id": inventory["target_count_by_area_id"],
        "existing_resource_link_count_by_source_node_kind": inventory["existing_resource_link_count_by_source_node_kind"],
        "targets_without_existing_resource_links": len(inventory["target_ids_without_existing_resource_links"]),
        "excluded_alias_count": inventory["excluded_alias_count"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
