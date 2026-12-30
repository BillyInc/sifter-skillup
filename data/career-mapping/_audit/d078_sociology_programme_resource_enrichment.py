from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import _merge_resource_records


ROOT = Path(__file__).resolve().parents[3]
LEDGER_PATH = ROOT / "data/career-mapping/_audit/d078_sociology_programme_resource_enrichment_2026_12_17.json"
PROGRAMME_ID = "programme:social-sciences:sociology"
ALLOWED_MEDIA = {"book", "document", "video", "course", "tutorial", "practice", "dataset", "software", "webpage"}
ALLOWED_LEVELS = {"beginner", "intermediate", "advanced", "expert", "all_levels"}


def apply_sociology_programme_resource_enrichment(
    graph: dict[str, Any], ledger_path: Path = LEDGER_PATH
) -> dict[str, Any]:
    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    if ledger.get("content_scope") != "resource_links_only":
        raise ValueError("Sociology programme resource ledgers must declare resource_links_only scope")
    if ledger.get("status") != "locally_prepared_not_live":
        raise ValueError("Sociology programme resource ledger must remain local until deployment is verified")
    if ledger.get("programme_id") != PROGRAMME_ID:
        raise ValueError("Sociology programme resource ledger has the wrong programme owner")
    if ledger.get("resource_count") != len(ledger.get("resources") or []):
        raise ValueError("Sociology programme resource count does not match its ledger rows")

    nodes = {
        str(node.get("id")): node
        for node in graph.get("nodes") or []
        if isinstance(node, dict) and node.get("id")
    }
    node = nodes.get(PROGRAMME_ID)
    if node is None or node.get("kind") != "programme_context":
        raise ValueError(f"Missing Sociology programme context node: {PROGRAMME_ID}")
    if node.get("label") != ledger.get("programme_label"):
        raise ValueError("Sociology programme resource label changed; re-review target ownership")

    resource_ids: set[str] = set()
    projected: list[dict[str, Any]] = []
    allowed_access = {"free", "paid", "mixed", "dynamic"}
    for resource in ledger.get("resources") or []:
        resource_id = str(resource.get("id") or "")
        url = str(resource.get("url") or "")
        provenance = resource.get("sourceProvenance")
        if not resource_id or resource_id in resource_ids:
            raise ValueError(f"Duplicate or missing Sociology programme resource ID: {resource_id!r}")
        resource_ids.add(resource_id)
        if not url.startswith("https://") or not str(resource.get("sourceUrl") or "").startswith("https://"):
            raise ValueError(f"Sociology programme resource needs direct HTTPS resource and source URLs: {resource_id}")
        if resource.get("programmeId") != PROGRAMME_ID or resource.get("ownershipScope") != "programme":
            raise ValueError(f"Sociology programme resource has incorrect ownership: {resource_id}")
        if resource.get("reviewStatus") != "approved_guidance_v1" or resource.get("dataState") != "source_backed":
            raise ValueError(f"Sociology programme resource is not source-backed learner guidance: {resource_id}")
        if resource.get("resourceType") != "programme_reading":
            raise ValueError(f"Sociology programme resource has unsupported resource type: {resource_id}")
        if resource.get("mediaType") not in ALLOWED_MEDIA or resource.get("learningLevel") not in ALLOWED_LEVELS:
            raise ValueError(f"Sociology programme resource needs explicit media and learning levels: {resource_id}")
        if resource.get("accessType") not in allowed_access:
            raise ValueError(f"Sociology programme resource has invalid access type: {resource_id}")
        if resource.get("region") not in {"nigeria", "global", "global_proxy"}:
            raise ValueError(f"Sociology programme resource needs an explicit regional scope: {resource_id}")
        if type(resource.get("sequenceOrder")) is not int or resource["sequenceOrder"] < 1:
            raise ValueError(f"Sociology programme resource needs a positive sequence order: {resource_id}")
        if not resource.get("targetName") or not resource.get("provider"):
            raise ValueError(f"Sociology programme resource needs a display title and provider: {resource_id}")
        if not isinstance(provenance, dict) or not all(provenance.get(field) for field in (
            "source_id", "source_type", "locator", "access_terms", "accessed_on", "verification_status",
        )):
            raise ValueError(f"Sociology programme resource has incomplete provenance: {resource_id}")
        projected.append(resource)

    node["resources"] = _merge_resource_records(node.get("resources") or [], projected)
    node["learning_resource_ids"] = list(dict.fromkeys([
        *(node.get("learning_resource_ids") or []),
        *sorted(resource_ids),
    ]))
    return graph
