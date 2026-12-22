from __future__ import annotations

import json
from pathlib import Path
from typing import Any


AUDIT_DIR = Path(__file__).resolve().parent
METHOD_LEDGER_PATHS = (
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_20.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23_batch3.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23_batch4.json",
    AUDIT_DIR / "d078_domain_methods_resource_enrichment_2026_11_23_batch5.json",
)
ITEM_LEDGER_PATH = AUDIT_DIR / "d078_domain_item_resource_enrichment_2026_11_19.json"
INTRO_LEDGER_PATH = AUDIT_DIR / "d078_domain_introduction_resource_enrichment_2026_11_19.json"


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _item_resource_mappings(
    ledger: dict[str, Any], targets: list[dict[str, Any]], supplemental: list[dict[str, Any]] | None = None
) -> list[dict[str, Any]]:
    legacy_mappings = ledger.pop("explanation_resource_mappings", None)
    existing_mappings = ledger.pop("item_resource_mappings", None)
    source_mappings = existing_mappings if existing_mappings is not None else legacy_mappings
    if source_mappings is None:
        raise ValueError("Resource ledger has no target-specific resource-link mappings")

    mappings_by_node: dict[str, list[dict[str, str]]] = {}
    target_ids_by_node = {
        str(target.get("node_id") or ""): {str(value) for value in target.get("resource_ids") or []}
        for target in targets
    }
    for mapping in source_mappings:
        if not isinstance(mapping, dict):
            raise ValueError("Resource-link record must be an object")
        node_id = str(mapping.get("node_id") or "")
        if not node_id and len(target_ids_by_node) == 1:
            node_id = next(iter(target_ids_by_node))
        if node_id not in target_ids_by_node:
            continue
        allowed_resource_ids = target_ids_by_node[node_id]
        references = mappings_by_node.setdefault(node_id, [])
        for reference in mapping.get("resources") or []:
            if not isinstance(reference, dict):
                raise ValueError(f"Resource-link reference must be an object: {node_id}")
            resource_id = str(reference.get("resource_id") or "")
            if resource_id not in allowed_resource_ids:
                continue
            locator = str(reference.get("locator") or "").strip()
            if not locator:
                raise ValueError(f"Resource link needs an exact locator: {resource_id}")
            item_reference = {"resource_id": resource_id, "locator": locator}
            if item_reference not in references:
                references.append(item_reference)

    for mapping in supplemental or []:
        node_id = str(mapping.get("node_id") or "")
        if node_id not in mappings_by_node:
            raise ValueError(f"Supplemental resource links have an unknown target: {node_id}")
        for reference in mapping.get("resources") or []:
            if not isinstance(reference, dict) or not reference.get("resource_id") or not reference.get("locator"):
                raise ValueError(f"Supplemental resource link needs an ID and exact locator: {node_id}")
            item_reference = {"resource_id": str(reference["resource_id"]), "locator": str(reference["locator"])}
            if item_reference not in mappings_by_node[node_id]:
                mappings_by_node[node_id].append(item_reference)

    normalized = []
    for target in targets:
        node_id = str(target.get("node_id") or "")
        resource_ids = {str(value) for value in target.get("resource_ids") or []}
        references = mappings_by_node.get(node_id) or []
        referenced_ids = {reference["resource_id"] for reference in references}
        missing = sorted(resource_ids - referenced_ids)
        if missing:
            raise ValueError(f"Target {node_id} lacks a resource locator for: {missing}")
        normalized.append({"node_id": node_id, "resources": references})
    return normalized


def _normalize_method_ledger(path: Path) -> dict[str, Any]:
    ledger = _read_json(path)
    targets = ledger.get("targets")
    if not isinstance(targets, list) or len(targets) != 6:
        raise ValueError(f"Expected a fixed six-item resource batch: {path.name}")
    ledger["item_resource_mappings"] = _item_resource_mappings(ledger, targets)
    ledger["schema_version"] = "d078-domain-learning-resource-links.v2"
    ledger["scope_note"] = "Six canonical D078 domain learning items with ordered resource links and exact locators."
    ledger["batch_closure_rule"] = (
        "Review the six fixed item bundles for direct access, exact locators, ordered learning levels, "
        "useful resource-type variety, source provenance, and Nigerian context where relevant. A missing core "
        "resource remains open; optional-format no-hits are recorded after bounded search. This batch does not "
        "close the full domain or later area and role stages."
    )
    ledger.pop("protected_domain_definition_and_explanation", None)
    for target in targets:
        for field in ("closure_target_count", "limitation_count", "why_it_matters", "contextual_use", "closure_rule"):
            target.pop(field, None)
    for resource in ledger.get("resources") or []:
        if isinstance(resource, dict):
            resource.pop("description", None)
    return ledger


def _normalize_item_ledger(path: Path) -> dict[str, Any]:
    ledger = _read_json(path)
    target = ledger.get("target") or {}
    targets = [target]
    target["resource_ids"] = [str(resource.get("id") or "") for resource in ledger.get("resources") or []]
    ledger["item_resource_mappings"] = _item_resource_mappings(
        ledger,
        targets,
        supplemental=[{
            "node_id": target["node_id"],
            "resources": [
                {
                    "resource_id": "d078-spatial-geoda-clustering-video",
                    "locator": "Official demonstration of spatially constrained clustering methods (SCHC, SKATER and REDCAP).",
                },
                {
                    "resource_id": "d078-spatial-geoda-volume-2",
                    "locator": "Volume 2 preface and sections on spatial clustering and spatially constrained methods.",
                },
            ],
        }],
    )
    ledger["schema_version"] = "d078-domain-learning-resource-links.v2"
    ledger["scope_note"] = "One canonical D078 domain learning item with a source-backed resource bundle."
    ledger["batch_closure_rule"] = (
        "Review this fixed item bundle for direct access, exact locators, ordered learning levels, "
        "useful resource-type variety, source provenance, and Nigerian context."
    )
    for field in ("closure_target_count", "closure_rule", "why_it_matters", "contextual_use", "programme_learning_context"):
        target.pop(field, None)
    for resource in ledger.get("resources") or []:
        if isinstance(resource, dict):
            resource.pop("description", None)
    return ledger


def _normalize_introduction_ledger(path: Path) -> dict[str, Any]:
    ledger = _read_json(path)
    ledger["schema_version"] = "d078-domain-introduction-resource-links.v2"
    ledger["closure_target_count"] = 2
    ledger["closure_rule"] = (
        "Review exactly two fixed domain-introduction resource bundles: the domain definition and one domain overview."
    )
    for field in (
        "legacy_prose_mapping_count_excluded",
        "retired_legacy_prose_mappings",
        "legacy_prose_mappings",
        "domain_definition",
        "explanation_resource_mappings",
    ):
        ledger.pop(field, None)
    for bundle in ledger.get("target_bundles") or []:
        for reference in bundle.get("resources") or []:
            if isinstance(reference, dict):
                reference.pop("rationale", None)
    for resource in ledger.get("resources") or []:
        if isinstance(resource, dict):
            resource.pop("description", None)
    return ledger


def main() -> None:
    normalized = {
        path: _normalize_method_ledger(path)
        for path in METHOD_LEDGER_PATHS
    }
    normalized[ITEM_LEDGER_PATH] = _normalize_item_ledger(ITEM_LEDGER_PATH)
    normalized[INTRO_LEDGER_PATH] = _normalize_introduction_ledger(INTRO_LEDGER_PATH)

    for path, ledger in normalized.items():
        path.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Normalized {len(normalized)} D078 resource ledgers to target-level link scope.")


if __name__ == "__main__":
    main()
