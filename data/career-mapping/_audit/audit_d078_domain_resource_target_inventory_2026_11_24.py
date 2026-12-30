from __future__ import annotations

import hashlib
import json
import re
import sys
from datetime import date
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.d078_guided_content import d078_domain_context_items


AUDIT_DIR = Path(__file__).resolve().parent
GRAPH_PATH = AUDIT_DIR / "D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
INTRO_LEDGER_PATH = AUDIT_DIR / "d078_domain_introduction_resource_enrichment_2026_11_19.json"
ITEM_LEDGER_PATHS = (
    AUDIT_DIR / "d078_domain_item_resource_enrichment_2026_11_19.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_20.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23_batch3.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23_batch4.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23_batch5.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_25_batch6.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_25_batch7.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_26_batch8.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch9.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch10.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch11.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_01_batch12.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch13.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch14.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch15.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch16.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_02_batch17.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_03_batch18.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_03_batch19.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch20.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch21.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch22.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_04_batch23.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_05_batch24.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_05_batch25.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_05_batch26.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_06_batch27.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_17_batch28.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_17_batch29.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_17_batch30.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_17_batch31.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_18_batch32.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_19_batch33.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_19_batch34.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_19_batch35.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_20_batch36.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_22_batch37.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_23_batch38.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_23_batch39.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_23_batch40.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_23_batch41.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch42.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch43.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch44.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch45.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch46.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch47.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_24_batch48.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch49.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch50.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch51.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_25_batch52.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_12_28_batch53.json",
)
OUTPUT_PATH = AUDIT_DIR / "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json"

DOMAIN_INTRO_TARGETS = {
    "D078:domain-definition:001": {
        "target_type": "domain_definition",
        "target_name": "Social Sciences & Behavioural Research domain definition",
    },
    "D078:domain-overview:001": {
        "target_type": "domain_overview",
        "target_name": "What the domain does and how Sociology connects to it",
    },
}


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _normalise_resource_ids(values: list[Any]) -> list[str]:
    result = []
    for value in values:
        if isinstance(value, str):
            resource_id = value
        elif isinstance(value, dict):
            resource_id = value.get("id") or value.get("resource_id")
        else:
            resource_id = None
        if resource_id:
            result.append(resource_id)
    return result


def _normalise_item_key(value: Any) -> str:
    return re.sub(r"[^a-z0-9]+", "-", str(value or "").strip().lower()).strip("-")


def _context_item_links(item: dict[str, Any]) -> list[dict[str, Any]]:
    source = item.get("linkSourceReference") or {}
    evidence = item.get("linkEvidence") or {}
    links = []
    if item.get("linkUrl"):
        links.append({
            "source_id": source.get("source_id") or source.get("id"),
            "title": item.get("linkTitle"),
            "url": item.get("linkUrl"),
            "media_type": item.get("linkMediaType"),
            "learning_level": item.get("linkLearningLevel"),
            "sequence_order": item.get("linkSequenceOrder"),
            "locator": evidence.get("locator") or source.get("locator"),
            "access": item.get("linkAccess") or evidence.get("access"),
            "accessed_on": source.get("accessed_on") or item.get("linkAccessedAt") or item.get("verifiedAt"),
        })
    for link in item.get("additionalLearningLinks") or []:
        if isinstance(link, dict):
            links.append({
                "source_id": link.get("sourceId"),
                "title": link.get("title"),
                "url": link.get("url"),
                "media_type": link.get("mediaType"),
                "learning_level": link.get("learningLevel"),
                "sequence_order": link.get("sequenceOrder"),
                "locator": link.get("locator"),
                "access": link.get("access"),
                "accessed_on": link.get("accessedOn"),
            })
    return links


def _resource_identity(resource: Any) -> str:
    if not isinstance(resource, dict):
        return json.dumps(resource, ensure_ascii=True, sort_keys=True)
    return "|".join(str(resource.get(field) or "").strip().casefold() for field in (
        "url", "locator", "title", "targetName", "id",
    ))


def _unique_resources(resources: list[Any]) -> list[Any]:
    unique = {}
    for resource in resources:
        unique.setdefault(_resource_identity(resource), resource)
    return list(unique.values())


def _learning_item_bundles() -> dict[str, dict[str, Any]]:
    bundles: dict[str, dict[str, Any]] = {}
    for ledger_path in ITEM_LEDGER_PATHS:
        ledger = _read_json(ledger_path)
        resources_by_id = {resource["id"]: resource for resource in ledger.get("resources", [])}
        if ledger.get("targets"):
            targets = ledger["targets"]
        else:
            target = ledger.get("target") or {}
            targets = [target] if target else []

        for target in targets:
            target_id = target.get("node_id")
            if not target_id:
                continue
            resource_ids = _normalise_resource_ids(target.get("resource_ids") or [])
            if not resource_ids and len(targets) == 1:
                resource_ids = list(resources_by_id)
            unresolved = sorted(set(resource_ids) - set(resources_by_id))
            if unresolved:
                raise ValueError(f"{ledger_path.name}: unresolved resource IDs for {target_id}: {unresolved}")
            bundle = bundles.setdefault(target_id, {
                "bundle_sources": [],
                "quality_review_status": "not_audited",
                "quality_reviewed_on": None,
                "resource_ids": [],
                "resources_by_id": {},
            })
            bundle["bundle_sources"].append(ledger_path.name)
            review_status = target.get("quality_review_status", ledger.get("quality_review_status"))
            if review_status:
                bundle["quality_review_status"] = review_status
                bundle["quality_reviewed_on"] = target.get("quality_reviewed_on") or ledger.get("quality_reviewed_on") or bundle["quality_reviewed_on"]
            for resource_id in resource_ids:
                resource = resources_by_id[resource_id]
                existing = bundle["resources_by_id"].get(resource_id)
                if existing and existing.get("url") != resource.get("url"):
                    raise ValueError(f"Conflicting resource URLs for {target_id}: {resource_id}")
                bundle["resources_by_id"][resource_id] = resource
                if resource_id not in bundle["resource_ids"]:
                    bundle["resource_ids"].append(resource_id)
    for bundle in bundles.values():
        bundle["resource_ids"].sort(key=lambda resource_id: (
            bundle["resources_by_id"][resource_id].get("sequenceOrder", 0), resource_id
        ))
        bundle["resources"] = [bundle["resources_by_id"][resource_id] for resource_id in bundle["resource_ids"]]
        del bundle["resources_by_id"]
    return bundles


def _domain_introduction_targets() -> list[dict[str, Any]]:
    ledger = _read_json(INTRO_LEDGER_PATH)
    resources_by_id = {resource["id"]: resource for resource in ledger.get("resources", [])}
    bundles = {bundle["target_id"]: bundle for bundle in ledger.get("target_bundles", [])}
    targets = []
    for target_id, target_spec in DOMAIN_INTRO_TARGETS.items():
        bundle = bundles.get(target_id)
        resource_ids = _normalise_resource_ids((bundle or {}).get("resources") or [])
        unresolved = sorted(set(resource_ids) - set(resources_by_id))
        if unresolved:
            raise ValueError(f"{INTRO_LEDGER_PATH.name}: unresolved resource IDs for {target_id}: {unresolved}")
        targets.append({
            "target_id": target_id,
            **target_spec,
            "quality_review_status": (bundle or {}).get("quality_review_status", "not_audited"),
            "quality_reviewed_on": (bundle or {}).get("quality_reviewed_on"),
            "bundle_source": INTRO_LEDGER_PATH.name,
            "resource_ids": resource_ids,
            "resources": [resources_by_id[resource_id] for resource_id in resource_ids],
            "target_bundle_present": bundle is not None,
        })
    return targets


def _domain_learning_item_targets(graph: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    context_items = d078_domain_context_items()
    graph_items = [
        node for node in graph.get("nodes", [])
        if isinstance(node, dict) and node.get("kind") == "domain_learning_item" and node.get("id")
    ]
    context_by_key: dict[str, dict[str, Any]] = {}
    targets_by_id: dict[str, dict[str, Any]] = {}
    for item in context_items:
        item_key = str(item.get("itemKey") or "").strip()
        normalized_key = _normalise_item_key(item_key)
        if not item_key or not normalized_key or normalized_key in context_by_key:
            raise ValueError(f"D078 domain context item key is missing or duplicated: {item_key!r}")
        context_by_key[normalized_key] = item
        target_id = f"career-context:D078:{item_key}"
        targets_by_id[target_id] = {
            "target_id": target_id,
            "target_name": item.get("name") or item_key,
            "item_type": item.get("itemType"),
            "canonical_item_key": item_key,
            "context_item": item,
            "route_graph_nodes": [],
            "runtime_projection_nodes": [],
        }

    graph_node_by_id: dict[str, dict[str, Any]] = {}
    graph_key_matches: set[str] = set()
    for node in graph_items:
        node_id = str(node["id"])
        if node_id in graph_node_by_id:
            raise ValueError(f"Duplicate D078 domain learning-item node ID: {node_id}")
        graph_node_by_id[node_id] = node
        normalized_key = _normalise_item_key(node_id.split(":", 1)[-1])
        context_item = context_by_key.get(normalized_key)
        if context_item:
            if normalized_key in graph_key_matches:
                raise ValueError(f"Multiple route-graph nodes alias the same domain item key: {normalized_key}")
            graph_key_matches.add(normalized_key)
            target_id = f"career-context:D078:{context_item['itemKey']}"
            targets_by_id[target_id]["route_graph_nodes"].append(node)
        else:
            target_id = f"route-graph:{node_id}"
            targets_by_id[target_id] = {
                "target_id": target_id,
                "target_name": node.get("label") or node.get("plain_language_meaning") or node_id,
                "item_type": node.get("item_type"),
                "canonical_item_key": None,
                "context_item": None,
                "route_graph_nodes": [node],
                "runtime_projection_nodes": [],
            }

    for node in graph.get("nodes", []):
        if not isinstance(node, dict) or node.get("kind") != "runtime_learning_item":
            continue
        node_id = str(node.get("id") or "")
        if not node_id.startswith("runtime-item:domain:d078:"):
            continue
        normalized_key = _normalise_item_key(node_id.rsplit(":", 1)[-1])
        context_item = context_by_key.get(normalized_key)
        if context_item:
            target_id = f"career-context:D078:{context_item['itemKey']}"
            targets_by_id[target_id]["runtime_projection_nodes"].append(node)

    item_bundles = _learning_item_bundles()
    supported_bundle_node_ids = set(graph_node_by_id) | {
        node["id"]
        for group in targets_by_id.values()
        for node in group["runtime_projection_nodes"]
    }
    known_non_domain_bundle_node_ids = {
        str(node.get("id") or "")
        for node in graph.get("nodes", [])
        if isinstance(node, dict)
        and node.get("id")
        and (
            str(node.get("kind") or "") in {"area", "role"}
            or str(node.get("kind") or "").startswith(("area_", "role_"))
        )
    }
    non_domain_bundle_ids = sorted(set(item_bundles) & known_non_domain_bundle_node_ids)
    unknown_bundle_ids = sorted(
        set(item_bundles) - supported_bundle_node_ids - known_non_domain_bundle_node_ids
    )
    if unknown_bundle_ids:
        raise ValueError(f"Enrichment ledgers contain non-domain or stale target IDs: {unknown_bundle_ids}")

    item_targets = []
    for target_id, group in sorted(targets_by_id.items()):
        context_item = group["context_item"]
        route_nodes = group["route_graph_nodes"]
        source_nodes = route_nodes + group["runtime_projection_nodes"]
        canonical_links = _context_item_links(context_item) if context_item else []
        graph_resources = []
        for node in source_nodes:
            canonical_links.extend(node.get("learning_links") or [])
            graph_resources.extend(node.get("resources") or [])
        canonical_links = _unique_resources(canonical_links)
        graph_resources = _unique_resources(graph_resources)
        bundle_rows = [item_bundles[node["id"]] for node in source_nodes if node["id"] in item_bundles]
        bundle = None
        if bundle_rows:
            bundle = {
                "bundle_sources": list(dict.fromkeys(
                    source for row in bundle_rows for source in row["bundle_sources"]
                )),
                "quality_review_status": "closed" if all(row["quality_review_status"] == "closed" for row in bundle_rows) else "not_audited",
                "quality_reviewed_on": max(
                    (row["quality_reviewed_on"] for row in bundle_rows if row.get("quality_reviewed_on")),
                    default=None,
                ),
                "resource_ids": list(dict.fromkeys(resource_id for row in bundle_rows for resource_id in row["resource_ids"])),
                "resources": _unique_resources([resource for row in bundle_rows for resource in row["resources"]]),
            }
        item_targets.append({
            "target_id": target_id,
            "target_type": "domain_learning_item",
            "target_name": group["target_name"],
            "item_type": group["item_type"],
            "canonical_item_key": group["canonical_item_key"],
            "source_target_ids": {
                "career_context_item_key": context_item.get("itemKey") if context_item else None,
                "route_graph_node_ids": [node["id"] for node in route_nodes],
                "runtime_projection_node_ids": [node["id"] for node in group["runtime_projection_nodes"]],
            },
            "student_visible": any(node.get("student_visible") is True for node in source_nodes) if source_nodes else None,
            "approval": next((node.get("approval") for node in source_nodes if node.get("approval")), None),
            "quality_review_status": (bundle or {}).get("quality_review_status", "not_audited"),
            "quality_reviewed_on": (bundle or {}).get("quality_reviewed_on"),
            "canonical_learning_links": canonical_links,
            "existing_graph_resources": graph_resources,
            "existing_enrichment_ledger_bundle": bundle,
            "bundle_status": (
                "enrichment_ledger_bundle_quality_closed" if bundle and bundle["quality_review_status"] == "closed" else
                "enrichment_ledger_bundle_requires_quality_audit" if bundle else
                "graph_resource_bundle_requires_quality_audit" if graph_resources else
                "canonical_learning_links_need_bundle_review" if canonical_links else
                "no_current_resource_evidence"
            ),
        })

    reconciliation = {
        "domain_context_item_records": len(context_items),
        "route_graph_domain_learning_item_nodes": len(graph_items),
        "crosswalked_context_and_graph_representations": len(graph_key_matches),
        "unique_canonical_item_targets": len(item_targets),
        "context_only_item_targets": len(context_items) - len(graph_key_matches),
        "graph_only_item_targets": len(graph_items) - len(graph_key_matches),
        "non_domain_resource_bundles_in_shared_ledgers": len(non_domain_bundle_ids),
        "non_domain_resource_bundle_node_ids": non_domain_bundle_ids,
        "crosswalk_rule": "Match the exact normalized domain context itemKey to the suffix of a route-graph domain_learning_item ID; do not infer matches from prose or descriptions.",
    }
    return item_targets, reconciliation


def build_inventory() -> dict[str, Any]:
    graph_bytes = GRAPH_PATH.read_bytes()
    graph = json.loads(graph_bytes)
    item_targets, reconciliation = _domain_learning_item_targets(graph)

    intro_targets = _domain_introduction_targets()
    target_ids = [target["target_id"] for target in item_targets + intro_targets]
    if len(target_ids) != len(set(target_ids)):
        raise ValueError("Domain target IDs are not unique")
    target_fingerprint = hashlib.sha256("\n".join(sorted(target_ids)).encode("utf-8")).hexdigest()
    graph_fingerprint = hashlib.sha256(graph_bytes).hexdigest()
    context_fingerprint = hashlib.sha256("\n".join(sorted(
        str(item.get("itemKey") or "") for item in d078_domain_context_items()
    )).encode("utf-8")).hexdigest()
    ledger_bundle_count = sum(target["existing_enrichment_ledger_bundle"] is not None for target in item_targets)
    ledger_bundle_open_count = sum(
        target["existing_enrichment_ledger_bundle"] is not None
        and target["quality_review_status"] != "closed"
        for target in item_targets
    )
    graph_resource_bundle_count = sum(
        bool(target["existing_graph_resources"]) and target["existing_enrichment_ledger_bundle"] is None
        for target in item_targets
    )
    link_only_count = sum(
        bool(target["canonical_learning_links"])
        and not target["existing_graph_resources"]
        and target["existing_enrichment_ledger_bundle"] is None
        for target in item_targets
    )
    no_resource_evidence_count = sum(target["bundle_status"] == "no_current_resource_evidence" for target in item_targets)
    all_targets = item_targets + intro_targets
    quality_closed_count = sum(target["quality_review_status"] == "closed" for target in all_targets)
    domain_gate_closed = (
        quality_closed_count == len(target_ids)
        and no_resource_evidence_count == 0
        and ledger_bundle_open_count == 0
        and graph_resource_bundle_count == 0
        and link_only_count == 0
        and all(target["target_bundle_present"] for target in intro_targets)
    )
    return {
        "schema_version": 2,
        "inventory_date": date.today().isoformat(),
        "status": "closed_domain_resource_link_inventory" if domain_gate_closed else "open_domain_resource_link_inventory",
        "scope": {
            "included": [
                "The canonical D078 domain definition",
                "One existing domain-overview resource target",
                "Every canonical D078 domain context item and domain_learning_item graph node, crosswalked by stable item key to avoid counting duplicate representations twice",
            ],
            "excluded": [
                "Descriptive text fields without a canonical learning-item ID",
                "Unpromoted emerging/supplement candidates that are not canonical domain learning items",
                "Area-owned items and task families",
                "Role-owned items and work profiles",
            ],
            "canonical_graph_path": str(GRAPH_PATH.relative_to(ROOT)),
            "canonical_graph_sha256": graph_fingerprint,
            "domain_context_item_keys_sha256": context_fingerprint,
            "target_id_sha256": target_fingerprint,
            "source_reconciliation": reconciliation,
            "reopen_rule": "Re-freeze only if the canonical domain item-key set, route-graph domain_learning_item set, explicit key crosswalk, or two-target introduction contract materially changes; record the exact source diff before changing the denominator.",
        },
        "counts": {
            "domain_learning_items_and_methods": len(item_targets),
            "domain_context_item_records": reconciliation["domain_context_item_records"],
            "route_graph_domain_learning_item_nodes": reconciliation["route_graph_domain_learning_item_nodes"],
            "crosswalked_context_and_graph_representations": reconciliation["crosswalked_context_and_graph_representations"],
            "domain_introduction_targets": len(intro_targets),
            "fixed_domain_target_total": len(target_ids),
            "quality_closed_targets": quality_closed_count,
            "open_quality_targets": len(target_ids) - quality_closed_count,
            "items_with_enrichment_ledger_bundles": ledger_bundle_count,
            "items_with_enrichment_ledger_bundles_open": ledger_bundle_open_count,
            "items_with_graph_resource_bundles_without_ledger": graph_resource_bundle_count,
            "items_with_links_only_needing_bundle_review": link_only_count,
            "items_with_canonical_learning_links": sum(bool(target["canonical_learning_links"]) for target in item_targets),
            "canonical_learning_link_count": sum(len(target["canonical_learning_links"]) for target in item_targets),
            "items_with_any_existing_resource_evidence": len(item_targets) - no_resource_evidence_count,
            "items_without_any_existing_resource_evidence": no_resource_evidence_count,
            "introduction_targets_with_bundles": sum(target["target_bundle_present"] for target in intro_targets),
        },
        "domain_introduction_targets": intro_targets,
        "domain_learning_items": item_targets,
        "source_ledgers": [
            str(path.relative_to(ROOT))
            for path in (INTRO_LEDGER_PATH, *ITEM_LEDGER_PATHS)
        ],
        "quality_note": (
            "The fixed target set is closed on reviewed resource-link bundles. Reopen only for a broken or materially changed destination, changed canonical target or ownership, or material new source evidence."
            if domain_gate_closed
            else "A present bundle is not a pass. Verify each direct destination and exact locator, free/semi-free access, resource type, useful level progression and sequence, and Nigerian context where relevant before closing any target."
        ),
    }


def main() -> None:
    inventory = build_inventory()
    OUTPUT_PATH.write_text(json.dumps(inventory, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(OUTPUT_PATH.relative_to(ROOT)), **inventory["counts"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
