from __future__ import annotations

import json
import argparse
from collections import defaultdict
from datetime import date
from pathlib import Path
from typing import Any


AUDIT_DIR = Path(__file__).resolve().parent
ROOT = Path(__file__).resolve().parents[3]
THEME_PATH = AUDIT_DIR / "sociology_theme_resource_enrichment_2026_11_16.json"
PROGRAMME_PATH = AUDIT_DIR / "d078_sociology_programme_resource_enrichment_2026_12_17.json"
DOMAIN_PATH = AUDIT_DIR / "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json"
AREA_PATH = AUDIT_DIR / "D078_AREA_LEARNING_RESOURCE_INVENTORY_2026_12_07.json"
AREA_COVERAGE_PATH = AUDIT_DIR / "D078_AREA_LEARNING_RESOURCE_COVERAGE_2026_12_07.json"
ROLE_PATH = AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_INVENTORY_2026_12_09.json"
ROLE_COVERAGE_PATH = AUDIT_DIR / "D078_ROLE_LEARNING_RESOURCE_COVERAGE_2026_12_09.json"
CROSSWALK_PATH = AUDIT_DIR / "D078_THEME_DEFERRED_NOTE_CROSSWALK_2026_12_25.json"
PROGRESSION_DISPOSITIONS_PATH = AUDIT_DIR / "D078_RESOURCE_PROGRESSION_DISPOSITIONS_2026_12_26.json"
OUTPUT_PATH = AUDIT_DIR / "D078_RESOURCE_FINITE_CLOSURE_AUDIT_2026_12_25.json"

RESOURCE_UI_CHECKS = (
    "Inline course/outcome mapping and area introduction resource",
    "Selected area resources are carried into the learning tray",
    "Resource type/level labels, ordering and direct external link are correct",
    "Save, reopen and remove a learning resource in My World",
    "Mobile tray keeps learning resources visible without horizontal overflow",
)
UNIT_UI_ASSERTIONS = (
    "omits unapproved, wrong-owner, and missing-link resources without an empty Open button",
    "labels mixed access as including free and paid options",
    "moves Save below the row when narrow and keeps it inline when the column has room",
    "shows direct resource buttons without exposing internal resource-rationale copy",
    "leaves the resource area blank when every destination is unsafe for the student view",
    "maps course content and exact outcomes to area tasks and additional learning",
    "maps source-backed outcome records without assigning them to a theme",
    "does not infer links from theme membership or accept a mismatched course identity",
    "keeps population migration context distinct from demographic-analysis training",
    "does not apply Sociology course mappings to other programmes",
    "labels practice materials separately from books and documents",
    "uses the requested plural labels for common resource types",
    "labels tutorials and assigns a visible type icon",
    "orders resource bundles from beginner through expert",
)
JOURNEY_UI_ASSERTIONS = (
    "renders approved resource bundles inside the matching Sociology programme themes",
    "renders the Sociology area bundle and carries selected task links into the tray",
    "keeps course-to-area explanation inline and grounded in the exact course",
    "renders course content and its exact outcome in the Human Geography area map",
    "renders Human Geography resources with media badges and save controls",
    "carries added course-mapped learning resources into the D078 tray",
    "carries the reviewed domain resource bundle into the learning tray",
    "carries Sociology programme resources into the saveable learning tray",
    "carries selected domain-item resources into the learning tray",
    "carries explicitly selected area and role resources into the learning tray",
    "shows the spatial item's ordered resource bundle with media labels and My World save controls",
    "shows method-specific resources with type labels and carries them into the saveable plan tray",
    "renders role and role-task resources from their role-owned bundles",
    "shows typed resources and save controls on an expanded role-item card",
    "renders all political and international role-item bundles with direct links and My World saves",
)


def _display_acceptance_path(path: Path) -> str:
    resolved = path.resolve()
    try:
        return str(resolved.relative_to(ROOT)).replace("\\", "/")
    except ValueError:
        return resolved.name


def _read_acceptance_json(path: Path) -> dict[str, Any]:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Could not read D078 acceptance evidence {path}: {exc}") from exc
    if not isinstance(payload, dict):
        raise ValueError(f"D078 acceptance evidence must be a JSON object: {path}")
    return payload


def _browser_acceptance_evidence(
    path: Path,
    *,
    expected_count: int,
    expected_scope: str,
    expected_checks: tuple[str, ...] | None = None,
    role_introductions: bool = False,
) -> dict[str, Any]:
    payload = _read_acceptance_json(path)
    summary = payload.get("checklistSummary") or {}
    checklist = payload.get("checklist") or []
    names = {item.get("name") for item in checklist if isinstance(item, dict)}
    all_passed = (
        expected_scope in str(payload.get("scope", ""))
        and summary.get("status") == "passed"
        and summary.get("passed") == expected_count
        and summary.get("expected") == expected_count
        and summary.get("unmockedApiCallCount") == 0
        and not payload.get("unmockedApiCalls")
        and "isolated local browser fixture" in str(payload.get("fixtureMode", ""))
        and len(checklist) == expected_count
        and all(item.get("result") == "PASS" for item in checklist if isinstance(item, dict))
        and (expected_checks is None or set(expected_checks).issubset(names))
    )
    if role_introductions:
        roles = [item.get("evidence", {}).get("role") for item in checklist if isinstance(item, dict)]
        all_passed = all_passed and len(set(roles)) == expected_count and all(
            item.get("evidence", {}).get("mediaType") == "video"
            and item.get("evidence", {}).get("directOpenActionVisible") is True
            for item in checklist
            if isinstance(item, dict)
        )
    return {
        "status": "passed" if all_passed else "failed",
        "path": _display_acceptance_path(path),
        "scope": payload.get("scope"),
        "passed": summary.get("passed", 0),
        "expected": summary.get("expected", expected_count),
        "unmocked_api_call_count": summary.get("unmockedApiCallCount"),
        "live_api_verified": payload.get("liveApiVerified") is True,
        "fixture_mode": payload.get("fixtureMode"),
    }


def _jest_acceptance_evidence(path: Path, *, required_assertions: tuple[str, ...]) -> dict[str, Any]:
    payload = _read_acceptance_json(path)
    passed_names = {
        assertion.get("fullName", "")
        for suite in payload.get("testResults", [])
        for assertion in suite.get("assertionResults", [])
        if assertion.get("status") == "passed"
    }
    missing = [name for name in required_assertions if not any(name in actual for actual in passed_names)]
    passed = (
        payload.get("numFailedTestSuites") == 0
        and payload.get("numFailedTests") == 0
        and payload.get("numPassedTests", 0) >= len(required_assertions)
        and not missing
    )
    return {
        "status": "passed" if passed else "failed",
        "path": _display_acceptance_path(path),
        "passed_tests": payload.get("numPassedTests", 0),
        "failed_tests": payload.get("numFailedTests", 0),
        "passed_suites": payload.get("numPassedTestSuites", 0),
        "failed_suites": payload.get("numFailedTestSuites", 0),
        "required_assertions": len(required_assertions),
        "missing_required_assertions": missing,
    }


def _local_ui_acceptance(
    resource_report: Path | None,
    role_report: Path | None,
    unit_report: Path | None,
    journey_report: Path | None,
) -> dict[str, Any]:
    supplied = (resource_report, role_report, unit_report, journey_report)
    if not any(supplied):
        return {
            "status": "pending",
            "reason": "Local browser and focused unit acceptance evidence has not been supplied to this audit run.",
            "live_api_verified": False,
        }
    if not all(supplied):
        missing = [name for name, path in zip(("resource_report", "role_report", "unit_report", "journey_report"), supplied) if path is None]
        return {
            "status": "incomplete",
            "reason": "All four finite UI evidence reports are required to close local product acceptance.",
            "missing_reports": missing,
            "live_api_verified": False,
        }
    reports = {
        "resource_browser": _browser_acceptance_evidence(
            resource_report,
            expected_count=5,
            expected_scope="bounded resource-focused acceptance",
            expected_checks=RESOURCE_UI_CHECKS,
        ),  # type: ignore[arg-type]
        "role_introductions": _browser_acceptance_evidence(
            role_report,
            expected_count=19,
            expected_scope="bounded role-introduction resource acceptance",
            role_introductions=True,
        ),  # type: ignore[arg-type]
        "resource_unit": _jest_acceptance_evidence(unit_report, required_assertions=UNIT_UI_ASSERTIONS),  # type: ignore[arg-type]
        "journey_unit": _jest_acceptance_evidence(journey_report, required_assertions=JOURNEY_UI_ASSERTIONS),  # type: ignore[arg-type]
    }
    passed = all(report["status"] == "passed" for report in reports.values())
    return {
        "status": "passed" if passed else "failed",
        "scope": "local rendered UI and unit acceptance only; fixture-backed browser runs do not establish live API/database deployment or release approval",
        "live_api_verified": False,
        "reports": reports,
    }


def _depth_gate_class(target_id: str) -> str:
    if target_id.startswith(("programme:", "programme-theme:", "area:", "role:", "area-foundation:")):
        return "orientation"
    if target_id in {
        "career-context:D078:d078-society-and-social-world-knowledge",
        "route-graph:domain-item:d078-certification-boundaries",
        "D078:domain-definition:001",
        "D078:domain-overview:001",
    }:
        return "orientation"
    if target_id.startswith((
        "career-context:",
        "route-graph:",
        "area-task:",
        "area_enrichment_item:",
        "area_tool_option:",
        "role-item:",
        "role-task:",
    )):
        return "applied_skill"
    raise ValueError(f"Resource target has no finite depth-gate classification: {target_id}")


def _missing_depth_levels(target_id: str, learning_levels: list[str]) -> list[str]:
    level_set = set(learning_levels)
    if _depth_gate_class(target_id) == "orientation":
        missing = []
        if "beginner" not in level_set:
            missing.append("beginner")
        if not level_set.intersection({"intermediate", "advanced", "expert", "all_levels"}):
            missing.append("one_additional_level")
        return missing
    missing = [level for level in ("beginner", "intermediate") if level not in level_set]
    if not level_set.intersection({"advanced", "expert"}):
        missing.append("advanced_or_expert")
    return missing


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _index_targets(inventory: dict[str, Any], label: str) -> dict[str, dict[str, Any]]:
    targets = inventory.get("targets") or []
    indexed = {str(target.get("target_id") or ""): target for target in targets}
    if "" in indexed or len(indexed) != len(targets):
        raise ValueError(f"{label} inventory has missing or duplicate target IDs")
    return indexed


def _add_resource(catalog: dict[str, dict[str, Any]], resource: dict[str, Any]) -> None:
    resource_id = str(resource.get("id") or resource.get("candidate_id") or "")
    url = str(resource.get("url") or "")
    if not resource_id or not url:
        return
    normalized = resource if resource.get("id") else {**resource, "id": resource_id}
    existing = catalog.get(resource_id)
    if existing and str(existing.get("url") or "") != url:
        raise ValueError(f"Conflicting URLs for resource ID {resource_id}")
    if existing is None or len(normalized) > len(existing):
        catalog[resource_id] = normalized


def _walk_resources(value: Any, catalog: dict[str, dict[str, Any]]) -> None:
    if isinstance(value, dict):
        if (value.get("id") or value.get("candidate_id")) and value.get("url"):
            _add_resource(catalog, value)
        for child in value.values():
            _walk_resources(child, catalog)
    elif isinstance(value, list):
        for child in value:
            _walk_resources(child, catalog)


def _load_layer_ledgers(pattern: str) -> list[dict[str, Any]]:
    ledgers = []
    for path in sorted(AUDIT_DIR.glob(pattern)):
        ledger = _read_json(path)
        ledger["_audit_path"] = str(path)
        ledgers.append(ledger)
    return ledgers


def _index_bundle_links(ledgers: list[dict[str, Any]], label: str) -> dict[str, list[dict[str, str]]]:
    links_by_target: dict[str, list[dict[str, str]]] = {}
    for ledger in ledgers:
        for target in ledger.get("targets") or []:
            target_id = str(target.get("target_id") or "")
            if not target_id or target_id in links_by_target:
                raise ValueError(f"{label} bundle target is missing or duplicated: {target_id!r}")
            links_by_target[target_id] = [
                {
                    "resource_id": str(ref.get("resource_id") or ""),
                    "locator": str(ref.get("locator") or "").strip(),
                }
                for ref in target.get("resource_links") or []
            ]
    return links_by_target


def _theme_summary(theme: dict[str, Any]) -> dict[str, Any]:
    theme_keys = [str(key) for key in theme.get("theme_keys") or []]
    if theme.get("coverage_state") != "theme_resource_audit_closed":
        raise ValueError("The fixed Sociology theme resource audit is not closed")
    if theme.get("theme_closeout_target_count") != 14 or len(theme_keys) != 14 or len(set(theme_keys)) != 14:
        raise ValueError("The Sociology theme denominator is not exactly 14 unique themes")

    direct_resources: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for resource in theme.get("resources") or []:
        if not str(resource.get("url") or "").startswith("https://"):
            raise ValueError(f"Theme resource lacks a direct HTTPS URL: {resource.get('candidate_id')}")
        for mapping in resource.get("mappings") or []:
            if mapping.get("fit_status") == "direct" and mapping.get("theme_key") in theme_keys:
                direct_resources[str(mapping["theme_key"])].append(resource)

    bundles = {}
    target_rows = []
    for theme_key in theme_keys:
        resources_by_id = {
            str(resource.get("candidate_id") or ""): resource
            for resource in direct_resources.get(theme_key, [])
        }
        resources = list(resources_by_id.values())
        media_types = {str(resource.get("media_type") or "") for resource in resources}
        if not media_types.intersection({"book", "course", "document"}) or "video" not in media_types:
            raise ValueError(f"Theme {theme_key} lacks its closed direct text/course and video pair")
        bundles[theme_key] = {
            "direct_resource_count": len(resources),
            "media_types": sorted(media_types),
            "learning_levels": sorted({str(resource.get("learning_level") or "") for resource in resources}),
        }
        target_rows.append({
            "target_id": f"programme-theme:sociology:{theme_key}",
            "target_layer": "theme",
            "target_name": theme_key,
            "quality_review_status": "closed",
            "resource_count": len(resources),
            "resource_ids": sorted(resources_by_id),
            "media_types": sorted(media_types),
            "learning_levels": bundles[theme_key]["learning_levels"],
            "audit_basis": "fixed 14-theme direct instructional text/course and video gate",
        })

    deferred = theme.get("deferred_enrichment_backlog") or []
    if theme.get("deferred_enrichment_backlog_count") != 11 or len(deferred) != 11:
        raise ValueError("The deferred Sociology theme note denominator is not exactly 11")
    return {
        "theme_target_count": len(theme_keys),
        "theme_keys": theme_keys,
        "resource_record_count": len(theme.get("resources") or []),
        "theme_bundles": bundles,
        "deferred_note_count": len(deferred),
        "target_audit_rows": target_rows,
    }


def _programme_summary(programme: dict[str, Any]) -> dict[str, Any]:
    resources = programme.get("resources") or []
    if programme.get("quality_review_status") != "closed":
        raise ValueError("Sociology programme-level resource target is not closed")
    if not programme.get("programme_id") or len(resources) != programme.get("resource_count"):
        raise ValueError("Sociology programme resource count or identity is inconsistent")
    if not resources or any(not str(resource.get("url") or "").startswith("https://") for resource in resources):
        raise ValueError("Sociology programme resources need direct HTTPS URLs")
    media_types = sorted({str(resource.get("mediaType") or "") for resource in resources})
    if not {"book", "course", "document", "video"}.issubset(set(media_types)):
        raise ValueError("Sociology programme bundle does not retain its varied media types")
    return {
        "programme_target_count": 1,
        "programme_id": programme["programme_id"],
        "resource_record_count": len(resources),
        "media_types": media_types,
        "learning_levels": sorted({str(resource.get("learningLevel") or "") for resource in resources}),
        "target_audit_row": {
            "target_id": programme["programme_id"],
            "target_layer": "programme",
            "target_name": programme.get("programme_label"),
            "quality_review_status": "closed",
            "resource_count": len(resources),
            "resource_ids": sorted(str(resource["id"]) for resource in resources),
            "media_types": media_types,
            "learning_levels": sorted({str(resource.get("learningLevel") or "") for resource in resources}),
            "audit_basis": "reviewed programme-orientation resource bundle",
        },
    }


def build_report(
    *,
    resource_acceptance_path: Path | None = None,
    role_acceptance_path: Path | None = None,
    unit_acceptance_path: Path | None = None,
    journey_acceptance_path: Path | None = None,
) -> dict[str, Any]:
    theme = _read_json(THEME_PATH)
    programme = _read_json(PROGRAMME_PATH)
    domain = _read_json(DOMAIN_PATH)
    area = _read_json(AREA_PATH)
    area_coverage = _read_json(AREA_COVERAGE_PATH)
    role = _read_json(ROLE_PATH)
    role_coverage = _read_json(ROLE_COVERAGE_PATH)
    crosswalk = _read_json(CROSSWALK_PATH)

    theme_summary = _theme_summary(theme)
    programme_summary = _programme_summary(programme)
    domain_counts = domain.get("counts") or {}
    if (
        domain_counts.get("fixed_domain_target_total") != 115
        or domain_counts.get("quality_closed_targets") != 115
        or domain_counts.get("open_quality_targets") != 0
    ):
        raise ValueError("D078 domain closure is not 115/115 with zero open targets")

    area_targets = _index_targets(area, "area")
    if len(area_targets) != 201 or area_coverage.get("fixed_target_total") != 201:
        raise ValueError("D078 area denominator is not exactly 201")
    if (
        area_coverage.get("status") != "closed_area_resource_link_inventory"
        or area_coverage.get("quality_closed_targets") != 201
        or area_coverage.get("open_targets") != 0
    ):
        raise ValueError("D078 area resource coverage is not 201/201")

    role_targets = _index_targets(role, "role")
    if len(role_targets) != 202 or role_coverage.get("fixed_target_total") != 202:
        raise ValueError("D078 role denominator is not exactly 202")
    if (
        role_coverage.get("status") != "closed_role_resource_link_inventory"
        or role_coverage.get("quality_closed_targets") != 202
        or role_coverage.get("open_targets") != 0
        or role_coverage.get("route_context_total") != 423
        or role_coverage.get("open_route_contexts") != 0
    ):
        raise ValueError("D078 role target or route-context coverage is not terminal")

    if crosswalk.get("terminal_result") != "deferred_non_blocking_crosswalked":
        raise ValueError("The deferred-note crosswalk must use its truthful non-blocking terminal")
    if crosswalk.get("denominator_effect") != "none" or crosswalk.get("target_additions") != 0:
        raise ValueError("The deferred-note crosswalk must not expand the frozen target set")
    deferred_by_key = {str(note.get("theme_key")): note for note in theme.get("deferred_enrichment_backlog") or []}
    entries = crosswalk.get("entries") or []
    entry_by_key = {str(entry.get("theme_key")): entry for entry in entries}
    if len(entries) != 11 or len(entry_by_key) != 11 or set(entry_by_key) != set(deferred_by_key):
        raise ValueError("The crosswalk must contain each deferred theme note exactly once")

    area_ledgers = _load_layer_ledgers("d078_area_resource_enrichment_*.json")
    role_ledgers = _load_layer_ledgers("d078_role_resource_enrichment_*.json")
    area_links = _index_bundle_links(area_ledgers, "area")
    role_links = _index_bundle_links(role_ledgers, "role")
    area_bundle_targets = {
        str(target.get("target_id") or ""): target
        for ledger in area_ledgers
        for target in ledger.get("targets") or []
    }
    if set(area_links) != set(area_targets) or set(role_links) != set(role_targets):
        raise ValueError("A fixed area or role target is missing its unique resource bundle row")
    resource_catalog: dict[str, dict[str, Any]] = {}
    for source in (theme, programme, domain, area_ledgers, role_ledgers):
        _walk_resources(source, resource_catalog)

    domain_rows = []
    for target in [*(domain.get("domain_introduction_targets") or []), *(domain.get("domain_learning_items") or [])]:
        if target.get("target_type") == "domain_definition":
            resources = target.get("resources") or []
            resource_ids = [str(resource.get("id") or "") for resource in resources]
            resource_ids = resource_ids or [str(resource_id) for resource_id in target.get("resource_ids") or []]
            media_types = sorted({str(resource.get("mediaType") or "") for resource in resources})
            learning_levels = sorted({str(resource.get("learningLevel") or "") for resource in resources})
            resource_count = int(target.get("resource_count") or len(resource_ids))
        elif target.get("target_type") == "domain_overview":
            resources = target.get("resources") or []
            resource_ids = [str(resource.get("id") or "") for resource in resources]
            resource_ids = resource_ids or [str(resource_id) for resource_id in target.get("resource_ids") or []]
            media_types = sorted({str(resource.get("mediaType") or "") for resource in resources})
            learning_levels = sorted({str(resource.get("learningLevel") or "") for resource in resources})
            resource_count = int(target.get("resource_count") or len(resource_ids))
        else:
            bundle = target.get("existing_enrichment_ledger_bundle") or {}
            resources = bundle.get("resources") or []
            resource_ids = [str(resource_id) for resource_id in bundle.get("resource_ids") or []]
            if not resource_ids:
                links = target.get("canonical_learning_links") or []
                resource_ids = [str(link.get("source_id") or link.get("resource_id") or "") for link in links]
            media_types = sorted({str(resource.get("mediaType") or "") for resource in resources})
            learning_levels = sorted({str(resource.get("learningLevel") or "") for resource in resources})
            resource_count = len(resource_ids)
        if (
            target.get("quality_review_status") != "closed"
            or not resource_ids
            or any(not value for value in resource_ids)
            or resource_count < 1
        ):
            raise ValueError(f"D078 domain target lacks closed status or resource evidence: {target.get('target_id')}")
        domain_rows.append({
            "target_id": target["target_id"],
            "target_layer": "domain",
            "target_name": target.get("target_name"),
            "quality_review_status": "closed",
            "resource_count": resource_count,
            "resource_ids": sorted(set(resource_ids)),
            "media_types": media_types,
            "learning_levels": learning_levels,
            "audit_basis": "closed domain inventory row and canonical source-link evidence",
        })
    if len(domain_rows) != 115:
        raise ValueError("D078 domain target rows do not equal the frozen 115-target denominator")

    area_rows = []
    for target_id, links in sorted(area_links.items()):
        source_target = area_targets[target_id]
        bundle_target = area_bundle_targets[target_id]
        if bundle_target.get("quality_review_status") != "closed" or not links:
            raise ValueError(f"D078 area target lacks closed status or resources: {target_id}")
        resources = [resource_catalog[link["resource_id"]] for link in links if link["resource_id"] in resource_catalog]
        area_rows.append({
            "target_id": target_id,
            "target_layer": "area",
            "target_name": source_target.get("target_name"),
            "quality_review_status": "closed",
            "resource_count": len(links),
            "resource_ids": sorted({link["resource_id"] for link in links}),
            "media_types": sorted({str(resource.get("mediaType") or "") for resource in resources}),
            "learning_levels": sorted({str(resource.get("learningLevel") or "") for resource in resources}),
            "audit_basis": "area coverage gate: exact locators, media/level variety, context and projection",
        })

    role_rows = []
    role_closed = {str(row.get("target_id") or ""): row for row in role_coverage.get("closed_target_records") or []}
    if len(role_closed) != 202:
        raise ValueError("D078 role coverage does not provide 202 target-level closure records")
    for target_id, links in sorted(role_links.items()):
        source_target = role_targets[target_id]
        closed_record = role_closed.get(target_id)
        if (
            source_target.get("target_name") is None
            or closed_record is None
            or closed_record.get("quality_review_status") != "closed"
            or len(links) != closed_record.get("resource_count")
        ):
            raise ValueError(f"D078 role target lacks a matching terminal closure row: {target_id}")
        resources = [resource_catalog[link["resource_id"]] for link in links if link["resource_id"] in resource_catalog]
        role_rows.append({
            "target_id": target_id,
            "target_layer": "role",
            "target_name": source_target.get("target_name"),
            "quality_review_status": "closed",
            "resource_count": len(links),
            "resource_ids": sorted({link["resource_id"] for link in links}),
            "media_types": sorted({str(resource.get("mediaType") or "") for resource in resources}),
            "learning_levels": sorted({str(resource.get("learningLevel") or "") for resource in resources}),
            "audit_basis": "role coverage gate: target-specific links, locators, media/level and route contexts",
        })

    audited_crosswalk = []
    for theme_key in theme_summary["theme_keys"]:
        entry = entry_by_key.get(theme_key)
        if entry is None:
            continue
        if entry.get("note_id") != f"sociology-theme-deferred:{theme_key}":
            raise ValueError(f"Deferred theme note has an unstable ID: {theme_key}")
        refs = entry.get("target_refs") or []
        if not refs:
            raise ValueError(f"Deferred theme note has no existing target crosswalk: {theme_key}")
        evidence_by_id: dict[str, dict[str, Any]] = {}
        validated_refs = []
        for ref in refs:
            layer = str(ref.get("layer") or "")
            target_id = str(ref.get("target_id") or "")
            if layer == "area":
                if target_id not in area_targets or target_id not in area_links:
                    raise ValueError(f"Crosswalk area target is not in the closed denominator: {target_id}")
                links = area_links[target_id]
            elif layer == "role":
                if target_id not in role_targets or target_id not in role_links:
                    raise ValueError(f"Crosswalk role target is not in the closed denominator: {target_id}")
                links = role_links[target_id]
            else:
                raise ValueError(f"Unsupported crosswalk layer: {layer}")
            if not ref.get("fit"):
                raise ValueError(f"Crosswalk target lacks a fit rationale: {target_id}")
            for link in links:
                resource_id = link["resource_id"]
                resource = resource_catalog.get(resource_id)
                if not resource_id or not link["locator"] or resource is None:
                    raise ValueError(f"Crosswalk evidence does not resolve: {target_id}/{resource_id}")
                url = str(resource.get("url") or "")
                if not url.startswith("https://"):
                    raise ValueError(f"Crosswalk evidence URL is not HTTPS: {resource_id}")
                evidence_by_id[resource_id] = {
                    "resource_id": resource_id,
                    "url": url,
                    "media_type": resource.get("mediaType") or resource.get("media_type"),
                    "learning_level": resource.get("learningLevel") or resource.get("learning_level"),
                }
            validated_refs.append({
                "layer": layer,
                "target_id": target_id,
                "target_name": (area_targets if layer == "area" else role_targets)[target_id].get("target_name"),
                "fit": ref["fit"],
                "resource_link_count": len(links),
            })
        if not evidence_by_id:
            raise ValueError(f"Deferred note crosswalk has no resource evidence: {theme_key}")
        source_note = deferred_by_key[theme_key]
        audited_crosswalk.append({
            "note_id": entry["note_id"],
            "theme_key": theme_key,
            "source_note_status": source_note.get("status"),
            "terminal_result": crosswalk["terminal_result"],
            "remaining_optional_gap": source_note.get("gap"),
            "needed_evidence": source_note.get("needed_evidence") or [],
            "target_refs": validated_refs,
            "evidence_resources": sorted(evidence_by_id.values(), key=lambda row: row["resource_id"]),
            "resource_additions": 0,
            "target_additions": 0,
        })

    counts = {
        "programme_targets": programme_summary["programme_target_count"],
        "theme_targets": theme_summary["theme_target_count"],
        "programme_and_theme_targets": programme_summary["programme_target_count"] + theme_summary["theme_target_count"],
        "domain_targets": domain_counts["fixed_domain_target_total"],
        "area_targets": len(area_targets),
        "role_targets": len(role_targets),
        "resource_target_total": (
            programme_summary["programme_target_count"]
            + theme_summary["theme_target_count"]
            + domain_counts["fixed_domain_target_total"]
            + len(area_targets)
            + len(role_targets)
        ),
        "deferred_theme_notes": len(audited_crosswalk),
        "role_route_contexts": role_coverage["route_context_total"],
    }
    if counts["resource_target_total"] != 533 or counts["deferred_theme_notes"] != 11:
        raise ValueError("D078 finite closure totals do not match the frozen contract")

    target_audit_rows = [
        programme_summary.pop("target_audit_row"),
        *theme_summary.pop("target_audit_rows"),
        *domain_rows,
        *area_rows,
        *role_rows,
    ]
    target_ids = [str(row.get("target_id") or "") for row in target_audit_rows]
    if len(target_audit_rows) != 533 or len(set(target_ids)) != 533 or "" in target_ids:
        raise ValueError("Consolidated target audit does not contain exactly 533 unique rows")
    if any(row.get("quality_review_status") != "closed" or row.get("resource_count", 0) < 1 for row in target_audit_rows):
        raise ValueError("A consolidated target audit row is not resource-backed and closed")

    active_resource_ids = sorted({
        str(resource_id)
        for row in target_audit_rows
        for resource_id in row.get("resource_ids") or []
    })
    missing_resource_ids = [resource_id for resource_id in active_resource_ids if resource_id not in resource_catalog]
    if missing_resource_ids:
        raise ValueError(f"Active D078 resource IDs lack canonical records: {missing_resource_ids[:12]}")

    access_counts: dict[str, int] = defaultdict(int)
    access_review_queue = []
    for resource_id in active_resource_ids:
        resource = resource_catalog[resource_id]
        access_type = str(resource.get("accessType") or resource.get("access_type") or "unclassified")
        access_counts[access_type] += 1
        if access_type in {"dynamic", "paid", "unclassified"}:
            contexts = [
                row["target_id"]
                for row in target_audit_rows
                if resource_id in (row.get("resource_ids") or [])
            ]
            provenance = resource.get("sourceProvenance") or {}
            access_review_queue.append({
                "resource_id": resource_id,
                "title": resource.get("targetName") or resource.get("target_name") or resource_id,
                "url": resource.get("url"),
                "current_access_type": access_type,
                "access_context": provenance.get("access_terms") or resource.get("delivery") or resource.get("description") or "",
                "target_ids": contexts,
                "placement_count": len(contexts),
                "terminal_disposition": "open_access_verification",
            })

    target_rows_by_id = {str(row["target_id"]): row for row in target_audit_rows}
    progression_dispositions = _read_json(PROGRESSION_DISPOSITIONS_PATH).get("dispositions") or []
    dispositions_by_target: dict[str, dict[str, Any]] = {}
    for disposition in progression_dispositions:
        target_id = str(disposition.get("target_id") or "")
        target_row = target_rows_by_id.get(target_id)
        if not target_id or not target_row or target_id in dispositions_by_target:
            raise ValueError(f"Progression disposition has missing, unknown, or duplicate target: {target_id!r}")
        if disposition.get("terminal_disposition") != "adequate_for_target_scope":
            raise ValueError(f"Progression disposition is not terminal for {target_id}")
        if not str(disposition.get("rationale") or "").strip() or not str(disposition.get("scope_boundary") or "").strip():
            raise ValueError(f"Progression disposition lacks rationale or scope boundary: {target_id}")
        if not _missing_depth_levels(target_id, target_row.get("learning_levels") or []):
            raise ValueError(f"Progression disposition is unnecessary for a target that passes its depth gate: {target_id}")
        target_resource_ids = set(target_row.get("resource_ids") or [])
        evidence_ids = set(disposition.get("evidence_resource_ids") or [])
        if not evidence_ids or not evidence_ids.issubset(target_resource_ids):
            raise ValueError(f"Progression disposition evidence does not resolve within its target: {target_id}")
        downstream_ids = set(disposition.get("downstream_target_ids") or [])
        if not downstream_ids or not downstream_ids.issubset(target_rows_by_id):
            raise ValueError(f"Progression disposition has unresolved downstream targets: {target_id}")
        if any(
            not set(target_rows_by_id[downstream_id].get("learning_levels") or []).intersection({"intermediate", "advanced", "expert"})
            for downstream_id in downstream_ids
        ):
            raise ValueError(f"Progression disposition downstream evidence lacks non-beginner resources: {target_id}")
        dispositions_by_target[target_id] = disposition

    progression_review_queue = []
    terminal_progression_dispositions = []
    detail_status_counts: dict[str, int] = defaultdict(int)
    for row in target_audit_rows:
        resources = [resource_catalog[str(resource_id)] for resource_id in row.get("resource_ids") or []]
        media_types = sorted({
            str(resource.get("mediaType") or resource.get("media_type") or "")
            for resource in resources
            if resource.get("mediaType") or resource.get("media_type")
        })
        levels = sorted({
            str(resource.get("learningLevel") or resource.get("learning_level") or "")
            for resource in resources
            if resource.get("learningLevel") or resource.get("learning_level")
        })
        dynamic_ids = [
            str(resource.get("id"))
            for resource in resources
            if str(resource.get("accessType") or resource.get("access_type") or "") in {"dynamic", "paid", "unclassified"}
        ]
        depth_gate_class = _depth_gate_class(str(row["target_id"]))
        missing_depth_levels = _missing_depth_levels(str(row["target_id"]), levels)
        detail_status = "access_review_open" if dynamic_ids else (
            "progression_review_open" if missing_depth_levels else (
                "orientation_range_present" if depth_gate_class == "orientation" else "applied_sequence_present"
            )
        )
        if missing_depth_levels:
            disposition = dispositions_by_target.get(str(row["target_id"]))
            if disposition:
                terminal_progression_dispositions.append({
                    "target_id": row["target_id"],
                    "terminal_disposition": disposition["terminal_disposition"],
                    "rationale": disposition["rationale"],
                    "scope_boundary": disposition["scope_boundary"],
                    "evidence_resource_ids": disposition["evidence_resource_ids"],
                    "downstream_target_ids": disposition["downstream_target_ids"],
                })
                row["progression_disposition"] = "adequate_for_target_scope"
                detail_status = "access_review_open" if dynamic_ids else "progression_scope_closed"
            else:
                progression_review_queue.append({
                    "target_id": row["target_id"],
                    "target_layer": row["target_layer"],
                    "target_name": row.get("target_name"),
                    "depth_gate_class": depth_gate_class,
                    "resource_count": row.get("resource_count"),
                    "media_types": media_types,
                    "learning_levels": levels,
                    "missing_depth_levels": missing_depth_levels,
                    "terminal_disposition": "open_progression_sufficiency_review",
                })
                detail_status = "access_and_progression_review_open" if dynamic_ids else "progression_review_open"
        row["layer_gate_result"] = "passed"
        row["depth_gate_class"] = depth_gate_class
        row["missing_depth_levels"] = missing_depth_levels
        row["resource_detail_status"] = detail_status
        row["access_review_resource_ids"] = dynamic_ids
        row["resource_media_types"] = media_types
        row["resource_learning_levels"] = levels
        detail_status_counts[detail_status] += 1

    resource_detail_summary = {
        "target_link_placements": sum(int(row.get("resource_count") or 0) for row in target_audit_rows),
        "unique_linked_resource_ids": len(active_resource_ids),
        "reused_placements_beyond_first_use": sum(int(row.get("resource_count") or 0) for row in target_audit_rows) - len(active_resource_ids),
        "canonical_records_resolved": len(active_resource_ids) - len(missing_resource_ids),
        "canonical_records_missing": len(missing_resource_ids),
        "access_type_counts_by_unique_resource": dict(sorted(access_counts.items())),
        "active_paid_only_records": access_counts.get("paid", 0),
        "open_access_resource_count": len(access_review_queue),
        "progression_review_target_count": len(progression_review_queue),
        "applied_skill_target_count": sum(row["depth_gate_class"] == "applied_skill" for row in target_audit_rows),
        "orientation_target_count": sum(row["depth_gate_class"] == "orientation" for row in target_audit_rows),
        "applied_sequence_complete_count": sum(
            row["depth_gate_class"] == "applied_skill" and not row["missing_depth_levels"]
            for row in target_audit_rows
        ),
        "orientation_range_complete_count": sum(
            row["depth_gate_class"] == "orientation" and not row["missing_depth_levels"]
            for row in target_audit_rows
        ),
        "terminal_progression_disposition_count": len(terminal_progression_dispositions),
        "target_detail_status_counts": {
            status: detail_status_counts.get(status, 0)
            for status in (
                "applied_sequence_present",
                "orientation_range_present",
                "progression_scope_closed",
                "access_review_open",
                "access_and_progression_review_open",
                "progression_review_open",
            )
        },
        "access_review_queue": sorted(access_review_queue, key=lambda item: item["resource_id"]),
        "progression_review_queue": sorted(progression_review_queue, key=lambda item: item["target_id"]),
        "terminal_progression_dispositions": sorted(terminal_progression_dispositions, key=lambda item: item["target_id"]),
    }

    instructional_media_types = {"book", "document", "video", "course", "tutorial", "practice"}
    media_type_count_distribution: dict[str, int] = defaultdict(int)
    media_type_review_queue: list[dict[str, Any]] = []
    for row in target_audit_rows:
        media_types = sorted(set(row.get("media_types") or []))
        has_instructional_media = any(media_type in instructional_media_types for media_type in media_types)
        type_count = len(media_types)
        row["distinct_media_type_count"] = type_count
        row["has_instructional_media"] = has_instructional_media
        row["media_type_diversity_status"] = "closed" if type_count >= 2 and has_instructional_media else "review_open"
        media_type_count_distribution[str(type_count)] += 1
        if type_count < 2 or not has_instructional_media:
            missing = []
            if type_count < 2:
                missing.append("second_distinct_media_type")
            if not has_instructional_media:
                missing.append("instructional_media_type")
            media_type_review_queue.append({
                "target_id": row["target_id"],
                "media_types": media_types,
                "missing": missing,
            })
    resource_detail_summary["media_type_diversity"] = {
        "minimum_distinct_media_types_per_target": 2,
        "minimum_instructional_media_types_per_target": 1,
        "targets_with_two_or_more_distinct_media_types": sum(
            row["distinct_media_type_count"] >= 2 for row in target_audit_rows
        ),
        "targets_with_instructional_media_type": sum(row["has_instructional_media"] for row in target_audit_rows),
        "type_count_distribution": dict(sorted(media_type_count_distribution.items(), key=lambda item: int(item[0]))),
        "review_queue": media_type_review_queue,
    }

    for row in target_audit_rows:
        row["acceptance_result"] = (
            "pending_resource_detail_review"
            if row["resource_detail_status"] in {
                "access_review_open",
                "access_and_progression_review_open",
                "progression_review_open",
            }
            or row["media_type_diversity_status"] == "review_open"
            else "pass_resource_detail_gate"
        )

    resource_detail_closed = (
        not access_review_queue
        and not progression_review_queue
        and not media_type_review_queue
        and all(row["acceptance_result"] == "pass_resource_detail_gate" for row in target_audit_rows)
    )
    local_ui_acceptance = _local_ui_acceptance(
        resource_acceptance_path,
        role_acceptance_path,
        unit_acceptance_path,
        journey_acceptance_path,
    )
    local_product_closed = resource_detail_closed and local_ui_acceptance["status"] == "passed"
    if local_product_closed:
        remaining_gate = "No D078 learning-resource enrichment or local UI acceptance gaps remain. Live API/database deployment and the separate student-facing route release gate are not claimed by this local closure."
    elif resource_detail_closed:
        remaining_gate = "Pass the finite local UI acceptance evidence set for resource display/order/direct links, inline course/outcome-to-area context, role introductions, My World save/reopen/remove, and preserved review/ownership gates."
    else:
        remaining_gate = "Resolve the finite depth/access/type queues: each target needs at least two distinct media types including an instructional medium, in addition to its required level sequence. Then pass the finite local UI acceptance evidence set."

    return {
        "schema_version": 3,
        "audit_date": date.today().isoformat(),
        "status": (
            "resource_detail_closed_local_ui_acceptance_passed"
            if local_product_closed
            else "resource_detail_closed_product_acceptance_pending"
            if resource_detail_closed
            else "target_denominator_closed_resource_detail_review_open_product_acceptance_pending"
        ),
        "live_status": "local_audit_artifacts_only_not_database_or_release_proof",
        "counts": counts,
        "resource_detail_summary": resource_detail_summary,
        "depth_gate_policy": {
            "orientation": "beginner plus at least one of intermediate, advanced, expert or all_levels",
            "applied_skill": "beginner plus intermediate plus advanced or expert; all_levels alone does not substitute for an explicit rung",
            "expert_is_optional_after_advanced": True,
            "media_type_diversity": "at least two distinct resource media types per target, including at least one instructional type (book, document, video, course, tutorial or practice)",
            "target_classification_is_exhaustive": True,
        },
        "target_audit_rows": target_audit_rows,
        "stage_status": {
            "programme": programme_summary,
            "themes": theme_summary,
            "domain": {
                "target_total": domain_counts["fixed_domain_target_total"],
                "quality_closed": domain_counts["quality_closed_targets"],
                "open": domain_counts["open_quality_targets"],
            },
            "areas": {
                "target_total": area_coverage["fixed_target_total"],
                "quality_closed": area_coverage["quality_closed_targets"],
                "open": area_coverage["open_targets"],
            },
            "roles": {
                "target_total": role_coverage["fixed_target_total"],
                "quality_closed": role_coverage["quality_closed_targets"],
                "open": role_coverage["open_targets"],
                "route_context_total": role_coverage["route_context_total"],
                "route_contexts_complete": role_coverage["resource_complete_route_contexts"],
                "route_contexts_open": role_coverage["open_route_contexts"],
            },
        },
        "deferred_theme_crosswalk": audited_crosswalk,
        "local_ui_acceptance": local_ui_acceptance,
        "remaining_gate": remaining_gate,
        "source_artifacts": [
            str(path.relative_to(ROOT)).replace("\\", "/")
            for path in (
                THEME_PATH,
                PROGRAMME_PATH,
                DOMAIN_PATH,
                AREA_PATH,
                AREA_COVERAGE_PATH,
                ROLE_PATH,
                ROLE_COVERAGE_PATH,
                CROSSWALK_PATH,
                PROGRESSION_DISPOSITIONS_PATH,
            )
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit finite D078 learning-resource closure and optional local UI acceptance evidence.")
    parser.add_argument("--resource-acceptance-report", type=Path)
    parser.add_argument("--role-acceptance-report", type=Path)
    parser.add_argument("--unit-acceptance-report", type=Path)
    parser.add_argument("--journey-acceptance-report", type=Path)
    args = parser.parse_args()
    report = build_report(
        resource_acceptance_path=args.resource_acceptance_report,
        role_acceptance_path=args.role_acceptance_report,
        unit_acceptance_path=args.unit_acceptance_report,
        journey_acceptance_path=args.journey_acceptance_report,
    )
    OUTPUT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": report["status"], "ui_acceptance": report["local_ui_acceptance"]["status"], "remaining_gate": report["remaining_gate"], **report["counts"], "output": str(OUTPUT_PATH.relative_to(ROOT))}, ensure_ascii=False))
    if report["local_ui_acceptance"]["status"] == "failed":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
