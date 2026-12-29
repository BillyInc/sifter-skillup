from __future__ import annotations

import json
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
LEDGER_PATH = ROOT / "data/career-mapping/_audit/sociology_theme_resource_enrichment_2026_11_16.json"
PROGRAMME_ID = "programme:social-sciences:sociology"
THEME_PREFIX = "programme-theme:sociology:"
APPROVED_STATUS = "approved_guidance_v1"


def apply_sociology_theme_resource_enrichment(
    graph: dict[str, Any],
    ledger_path: Path = LEDGER_PATH,
) -> dict[str, Any]:
    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    if ledger.get("status") != "locally_prepared_not_live":
        raise ValueError("Sociology theme resources must remain marked local-only")

    theme_keys = ledger.get("theme_keys") or []
    nodes = {
        str(node.get("id")): node
        for node in graph.get("nodes") or []
        if isinstance(node, dict) and node.get("id")
    }
    if len(theme_keys) != ledger.get("theme_closeout_target_count") or len(set(theme_keys)) != len(theme_keys):
        raise ValueError("Sociology theme resource ledger has an incomplete or duplicated target denominator")

    mappings_by_theme: dict[str, list[tuple[dict[str, Any], dict[str, Any]]]] = {
        str(theme_key): [] for theme_key in theme_keys
    }
    for candidate in ledger.get("resources") or []:
        if candidate.get("review_status") != APPROVED_STATUS:
            continue
        for mapping in candidate.get("mappings") or []:
            theme_key = str(mapping.get("theme_key") or "")
            if theme_key not in mappings_by_theme or mapping.get("fit_status") != "direct":
                continue
            mappings_by_theme[theme_key].append((candidate, mapping))

    for theme_key, attachments in mappings_by_theme.items():
        node_id = f"{THEME_PREFIX}{theme_key}"
        node = nodes.get(node_id)
        if node is None or node.get("kind") != "programme_theme":
            raise ValueError(f"Missing Sociology programme theme node: {node_id}")
        if not attachments:
            raise ValueError(f"Sociology programme theme has no approved direct resources: {theme_key}")
        projected = []
        for candidate, mapping in attachments:
            resource_id = f"sociology-theme-{theme_key}-{candidate['candidate_id']}"
            url = str(candidate.get("url") or "").strip()
            media_type = str(candidate.get("media_type") or "")
            learning_level = str(candidate.get("learning_level") or "")
            access_type = str(candidate.get("access_type") or "")
            region = str(candidate.get("region") or "")
            sequence_order = candidate.get("sequence_order")
            if not url.startswith("https://"):
                raise ValueError(f"Sociology theme resource needs a direct HTTPS URL: {resource_id}")
            if media_type not in {"book", "document", "video", "course", "tutorial", "practice", "dataset", "software", "webpage"}:
                raise ValueError(f"Sociology theme resource needs an explicit media type: {resource_id}")
            if learning_level not in {"beginner", "intermediate", "advanced", "expert", "all_levels"}:
                raise ValueError(f"Sociology theme resource needs an explicit learning level: {resource_id}")
            if access_type not in {"free", "paid", "mixed", "dynamic"}:
                raise ValueError(f"Sociology theme resource needs an explicit access state: {resource_id}")
            if region not in {"nigeria", "global", "global_proxy"}:
                raise ValueError(f"Sociology theme resource needs an explicit regional scope: {resource_id}")
            if type(sequence_order) is not int or sequence_order < 1:
                raise ValueError(f"Sociology theme resource needs a positive sequence order: {resource_id}")
            locator = str(mapping.get("locator") or "").strip()
            if not locator:
                raise ValueError(f"Sociology theme resource needs a target-specific locator: {resource_id}")
            projected.append({
                "id": resource_id,
                "programmeId": PROGRAMME_ID,
                "ownershipScope": "programme",
                "reviewStatus": APPROVED_STATUS,
                "resourceType": "programme_reading",
                "targetName": str(candidate.get("target_name") or "").strip(),
                "provider": str(candidate.get("provider") or "").strip(),
                "region": region,
                "accessType": access_type,
                "delivery": candidate.get("delivery"),
                "mediaType": media_type,
                "learningLevel": learning_level,
                "sequenceOrder": sequence_order,
                "url": url,
                "sourceUrl": str(candidate.get("source_url") or url),
                "description": str(candidate.get("description") or "").strip(),
                "sourceConfidence": candidate.get("source_confidence"),
                "dataState": candidate.get("data_state"),
                "sourceProvenance": {
                    "locator": locator,
                    "candidate_id": candidate.get("candidate_id"),
                    "theme_key": theme_key,
                    "fit_status": mapping.get("fit_status"),
                    "resource_role": mapping.get("resource_role"),
                    "learning_need": mapping.get("learning_need"),
                    "student_use": mapping.get("student_use"),
                    "limitation": mapping.get("limitation"),
                    "access_terms": candidate.get("delivery"),
                },
            })
        existing = node.get("resources") or []
        by_id = {str(resource.get("id")): resource for resource in existing if isinstance(resource, dict) and resource.get("id")}
        for resource in projected:
            current = by_id.get(resource["id"])
            if current and current.get("url") != resource["url"]:
                raise ValueError(f"Sociology theme resource ID conflicts with a different URL: {resource['id']}")
            by_id[resource["id"]] = resource
        node["resources"] = sorted(
            [*by_id.values()],
            key=lambda resource: (resource.get("sequenceOrder") or 0, resource.get("id") or ""),
        )
        node["learning_resource_ids"] = list(dict.fromkeys([
            *(node.get("learning_resource_ids") or []),
            *(resource["id"] for resource in projected),
        ]))
    return graph
