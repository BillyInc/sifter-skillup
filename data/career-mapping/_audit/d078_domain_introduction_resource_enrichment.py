from __future__ import annotations

import json
import gzip
import re
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
LEDGER_PATH = Path(__file__).with_name("d078_domain_introduction_resource_enrichment_2026_11_19.json")
GRAPH_JSON_PATH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZIP_PATH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json.gz"
DOMAIN_INTRO_TARGET_IDS = {"D078:domain-definition:001", "D078:domain-overview:001"}


def _schema_version_key(graph: dict[str, Any]) -> tuple[int, int, int, int] | None:
    version = str(graph.get("schema_version") or "")
    match = re.search(r"(\d{4})-(\d{2})-(\d{2}).*?\.v(\d+)$", version)
    if not match:
        return None
    return tuple(int(part) for part in match.groups())


def load_latest_d078_route_graph(
    json_path: Path = GRAPH_JSON_PATH,
    gzip_path: Path = GRAPH_GZIP_PATH,
) -> tuple[dict[str, Any], Path]:
    candidates: list[tuple[tuple[int, int, int, int], dict[str, Any], Path]] = []
    for path in (json_path, gzip_path):
        if not path.exists():
            continue
        if path.suffix == ".gz":
            with gzip.open(path, "rt", encoding="utf-8") as source:
                graph = json.load(source)
        else:
            graph = json.loads(path.read_text(encoding="utf-8"))
        version_key = _schema_version_key(graph)
        if version_key is None:
            raise ValueError(f"D078 route graph has an unrecognized schema version: {path}")
        candidates.append((version_key, graph, path))

    if not candidates:
        raise FileNotFoundError("No D078 route graph source is available")
    candidates.sort(key=lambda candidate: candidate[0])
    if len(candidates) > 1 and candidates[-1][0] == candidates[-2][0]:
        latest_graph = candidates[-1][1]
        previous_graph = candidates[-2][1]
        if any(latest_graph.get(key) != previous_graph.get(key) for key in (
            "nodes", "edges", "method_area_routes", "method_area_role_routes", "combination_designs", "programme_transition",
        )):
            raise ValueError("D078 route graph sources share a schema version but contain different route data")
    _, graph, source_path = candidates[-1]
    return graph, source_path


def apply_domain_introduction_resource_enrichment(
    graph: dict[str, Any],
    ledger_path: Path = LEDGER_PATH,
) -> dict[str, Any]:
    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    domain = next(
        (node for node in graph.get("nodes", []) if isinstance(node, dict) and node.get("id") == "domain:D078"),
        None,
    )
    if domain is None:
        raise ValueError("D078 domain node missing from route graph")

    resources = ledger.get("resources")
    bundles = ledger.get("target_bundles")
    if not isinstance(resources, list) or not isinstance(bundles, list):
        raise ValueError("D078 domain-introduction resource ledger is incomplete")

    scoped_bundles = [
        row for row in bundles
        if isinstance(row, dict) and str(row.get("target_id") or "") in DOMAIN_INTRO_TARGET_IDS
    ]
    actual_ids = [str(row.get("target_id") or "") for row in scoped_bundles]
    if len(actual_ids) != len(set(actual_ids)):
        raise ValueError("D078 domain-introduction ledger has duplicate fixed target bundles")
    if set(actual_ids) != DOMAIN_INTRO_TARGET_IDS:
        missing = sorted(DOMAIN_INTRO_TARGET_IDS - set(actual_ids))
        raise ValueError(f"D078 domain-introduction bundle mapping is incomplete; missing={missing}")
    for bundle in scoped_bundles:
        if not bundle.get("target_type") or not bundle.get("target_name"):
            raise ValueError(f"D078 domain bundle is missing its target label: {bundle.get('target_id')}")
        if not isinstance(bundle.get("resources"), list) or not bundle["resources"]:
            raise ValueError(f"D078 domain target has no learning-resource bundle: {bundle.get('target_id')}")

    resources_by_id: dict[str, list[dict[str, Any]]] = {}
    for resource in resources:
        if isinstance(resource, dict) and str(resource.get("id") or "").strip():
            resources_by_id.setdefault(str(resource["id"]).strip(), []).append(resource)

    active_resource_ids = list(dict.fromkeys(
        str(reference.get("resource_id") or "")
        for bundle in scoped_bundles
        for reference in bundle.get("resources", [])
        if isinstance(reference, dict)
    ))
    resource_by_id: dict[str, dict[str, Any]] = {}
    for resource_id in active_resource_ids:
        matches = resources_by_id.get(resource_id, [])
        if len(matches) != 1:
            raise ValueError(f"D078 active domain resource id is missing or duplicated: {resource_id!r}")
        resource = matches[0]
        if resource.get("domainId") != "D078" or resource.get("ownershipScope") != "domain":
            raise ValueError(f"D078 active domain resource has incorrect ownership: {resource_id}")
        if resource.get("reviewStatus") != "approved_guidance_v1" or resource.get("dataState") != "source_backed":
            raise ValueError(f"D078 active domain resource is not source-reviewed: {resource_id}")
        if not str(resource.get("url") or "").startswith("https://"):
            raise ValueError(f"D078 active domain resource does not have an HTTPS URL: {resource_id}")
        provenance = resource.get("sourceProvenance")
        if not isinstance(provenance, dict) or not provenance.get("locator") or not provenance.get("access_terms"):
            raise ValueError(f"D078 active domain resource is missing locator/access terms: {resource_id}")
        resource_by_id[resource_id] = resource

    expanded_bundles = []
    for row in scoped_bundles:
        target_id = str(row["target_id"])
        mapping_resources = row.get("resources")
        if not isinstance(mapping_resources, list) or not mapping_resources:
            raise ValueError(f"D078 domain target has no learning-resource bundle: {target_id}")
        expanded_resources = []
        for reference in mapping_resources:
            if not isinstance(reference, dict):
                raise ValueError(f"Invalid resource reference for {target_id}")
            resource_id = str(reference.get("resource_id") or "")
            resource = resource_by_id.get(resource_id)
            if resource is None:
                raise ValueError(f"Unknown resource {resource_id!r} mapped to {target_id}")
            if not reference.get("locator"):
                raise ValueError(f"Resource bundle needs an exact locator: {target_id}")
            expanded_resource = dict(resource)
            provenance = dict(resource["sourceProvenance"])
            provenance["locator"] = reference["locator"]
            expanded_resource["sourceProvenance"] = provenance
            expanded_resources.append(expanded_resource)
        expanded_bundles.append({
            "targetId": target_id,
            "targetType": row.get("target_type"),
            "targetName": row.get("target_name"),
            "resources": expanded_resources,
        })

    domain["learningResourceBundles"] = expanded_bundles
    domain.pop("explanationResourceMappings", None)
    domain.pop("explanation_resource_mappings", None)
    return graph


def load_domain_introduction_resource_ledger(ledger_path: Path = LEDGER_PATH) -> dict[str, Any]:
    return json.loads(ledger_path.read_text(encoding="utf-8"))
