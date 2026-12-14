"""Build a repeatable local seed for the Sociology theme resource additions."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "data/career-mapping/_audit/sociology_theme_resource_enrichment_2026_11_16.json"
OUTPUT = ROOT / "backend/migration_sociology_theme_resource_enrichment_2026-11-16.sql"
VALID_MEDIA_TYPES = {"book", "document", "video", "course", "tutorial", "practice", "dataset", "software", "webpage"}
VALID_LEVELS = {"beginner", "intermediate", "advanced", "expert", "all_levels"}
VALID_REVIEW_STATUSES = {"approved_guidance_v1", "review_only", "unverified"}
VALID_FIT_STATUSES = {"direct", "partial", "adjacent", "rejected"}
VALID_RESOURCE_ROLES = {
    "orientation",
    "concept_explanation",
    "deeper_reading",
    "demonstration",
    "guided_practice",
    "local_case_or_reference",
    "data_for_practice",
}
RESOURCE_ROLE_BY_MEDIA_TYPE = {
    "book": {"orientation", "concept_explanation", "deeper_reading", "local_case_or_reference"},
    "document": {"orientation", "concept_explanation", "deeper_reading", "local_case_or_reference"},
    "video": {"orientation", "concept_explanation", "demonstration", "local_case_or_reference"},
    "course": {"orientation", "concept_explanation", "guided_practice", "deeper_reading"},
    "tutorial": {"concept_explanation", "demonstration", "guided_practice"},
    "practice": {"guided_practice"},
    "dataset": {"data_for_practice", "local_case_or_reference"},
    "software": {"demonstration", "guided_practice"},
    "webpage": {"orientation", "concept_explanation", "deeper_reading", "local_case_or_reference"},
}


def load_source(path: Path = SOURCE) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def validate_source(data: dict[str, Any]) -> None:
    themes = data.get("theme_keys")
    resources = data.get("resources")
    target_theme_count = data.get("theme_closeout_target_count")
    if target_theme_count != 14 or not isinstance(themes, list) or len(themes) != target_theme_count or len(set(themes)) != target_theme_count:
        raise ValueError("The fixed Sociology theme closeout target must remain exactly 14 canonical themes")
    if not isinstance(resources, list) or not resources:
        raise ValueError("The Sociology resource candidate list is empty")
    closure_rule = str(data.get("closure_rule") or "").casefold()
    required_closure_terms = ("fixed closeout target of exactly 14", "non-blocking deferred-enrichment backlog", "reopen a closed theme only", "not a learner competency audit")
    if any(term not in closure_rule for term in required_closure_terms):
        raise ValueError("The closure rule must fix the 14-theme exit, prevent loops, and exclude competency auditing")
    open_gaps = data.get("open_gaps")
    deferred_backlog = data.get("deferred_enrichment_backlog")
    dispositions = data.get("gap_dispositions")
    if not isinstance(open_gaps, list):
        raise ValueError("The source ledger must contain an open_gaps list")
    if not isinstance(deferred_backlog, list):
        raise ValueError("The source ledger must preserve non-blocking optional enrichment requests")
    if data.get("deferred_enrichment_backlog_count") != len(deferred_backlog):
        raise ValueError("The deferred enrichment count must match the preserved backlog")
    for backlog_item in deferred_backlog:
        if backlog_item.get("theme_key") not in themes or backlog_item.get("status") != "deferred_non_blocking":
            raise ValueError("Deferred enrichment entries must map to an existing theme and remain non-blocking")
        if not str(backlog_item.get("gap") or "").strip() or not backlog_item.get("needed_evidence"):
            raise ValueError("Deferred enrichment entries must preserve their original request and evidence needs")
    if not isinstance(dispositions, list):
        raise ValueError("The source ledger must preserve resolved and dispositioned gaps")
    open_by_theme: dict[str, dict[str, Any]] = {}
    for gap in open_gaps:
        theme_key = gap.get("theme_key")
        if theme_key not in themes and theme_key != "all_themes":
            raise ValueError(f"Unknown theme in open gap: {gap.get('theme_key')!r}")
        if gap.get("status") != "open" or not str(gap.get("gap") or "").strip():
            raise ValueError("Every open gap needs an open status and a concrete description")
        if not isinstance(gap.get("needed_evidence"), list) or not gap["needed_evidence"]:
            raise ValueError(f"Open gap lacks evidence requirements: {gap.get('theme_key')}")
        if theme_key in open_by_theme:
            raise ValueError(f"Duplicate open gap for {theme_key}")
        open_by_theme[theme_key] = gap

    disposition_by_theme: dict[str, dict[str, Any]] = {}
    for disposition in dispositions:
        theme_key = disposition.get("theme_key")
        if theme_key not in themes and theme_key != "all_themes":
            raise ValueError(f"Unknown theme in gap disposition: {theme_key!r}")
        if theme_key in disposition_by_theme or theme_key in open_by_theme:
            raise ValueError(f"Gap must have exactly one state for {theme_key}")
        if disposition.get("status") not in {"resolved", "dispositioned"}:
            raise ValueError(f"Invalid terminal status for {theme_key}")
        if not str(disposition.get("gap") or "").strip():
            raise ValueError(f"Terminal gap record lacks its original gap text: {theme_key}")
        if not isinstance(disposition.get("needed_evidence"), list) or not disposition["needed_evidence"]:
            raise ValueError(f"Terminal gap record must preserve its evidence requirements: {theme_key}")
        if not isinstance(disposition.get("evidence_resource_ids"), list) or not disposition["evidence_resource_ids"]:
            raise ValueError(f"Terminal gap record needs evidence resource IDs: {theme_key}")
        if not isinstance(disposition.get("searched_sources"), list) or not disposition["searched_sources"]:
            raise ValueError(f"Terminal gap record needs searched sources: {theme_key}")
        if not isinstance(disposition.get("search_queries"), list) or not disposition["search_queries"]:
            raise ValueError(f"Terminal gap record needs search queries or topics: {theme_key}")
        try:
            date.fromisoformat(str(disposition.get("closed_on") or ""))
        except ValueError as exc:
            raise ValueError(f"Terminal gap record needs an ISO close date: {theme_key}") from exc
        if not str(disposition.get("closed_on") or "").strip():
            raise ValueError(f"Terminal gap record needs a close date: {theme_key}")
        if disposition["status"] == "resolved" and not str(disposition.get("resolution_summary") or "").strip():
            raise ValueError(f"Resolved gap needs a resolution summary: {theme_key}")
        if disposition["status"] == "dispositioned":
            if not str(disposition.get("reason") or "").strip():
                raise ValueError(f"Dispositioned gap needs a reason: {theme_key}")
            if not str(disposition.get("best_available_alternative") or "").strip():
                raise ValueError(f"Dispositioned gap needs its best available alternative: {theme_key}")
        disposition_by_theme[theme_key] = disposition

    ids: set[str] = set()
    names: set[str] = set()
    urls: set[str] = set()
    mapped_themes: set[str] = set()
    mapping_fit_by_theme: dict[str, list[tuple[str, str]]] = {}
    for resource in resources:
        candidate_id = str(resource.get("candidate_id") or "").strip()
        target_name = str(resource.get("target_name") or "").strip()
        url = str(resource.get("url") or "").strip()
        source_url = str(resource.get("source_url") or "").strip()
        if not candidate_id or candidate_id in ids:
            raise ValueError(f"Missing or duplicate candidate_id: {candidate_id!r}")
        if not target_name or target_name.casefold() in names:
            raise ValueError(f"Missing or duplicate target_name: {target_name!r}")
        if not url.startswith("https://") or not source_url.startswith("https://"):
            raise ValueError(f"Resource must have direct HTTPS URLs: {target_name}")
        if url.casefold() in urls:
            raise ValueError(f"Duplicate first-click resource URL: {url}")
        if resource.get("media_type") not in VALID_MEDIA_TYPES:
            raise ValueError(f"Unsupported media type for {target_name}")
        if resource.get("learning_level") not in VALID_LEVELS:
            raise ValueError(f"Unsupported learning level for {target_name}")
        if resource.get("review_status") not in VALID_REVIEW_STATUSES:
            raise ValueError(f"Unsupported review status for {target_name}")
        if resource.get("region") not in {"nigeria", "global", "global_proxy"}:
            raise ValueError(f"Unsupported resource region for {target_name}")
        if resource.get("access_type") not in {"free", "paid", "mixed", "dynamic"}:
            raise ValueError(f"Unsupported access type for {target_name}")

        mappings = resource.get("mappings")
        if not isinstance(mappings, list):
            raise ValueError(f"Mappings must be a list for {target_name}")
        if not mappings and not resource.get("programme_overview"):
            raise ValueError(f"Theme resource has no explicit theme mapping: {target_name}")
        for mapping in mappings:
            theme_key = mapping.get("theme_key")
            if theme_key not in themes:
                raise ValueError(f"Unknown theme {theme_key!r} in {target_name}")
            if mapping.get("fit_status") not in VALID_FIT_STATUSES:
                raise ValueError(f"Invalid fit status for {target_name} / {theme_key}")
            resource_role = mapping.get("resource_role")
            if resource_role not in VALID_RESOURCE_ROLES:
                raise ValueError(f"Invalid resource role for {target_name} / {theme_key}")
            practice_evidence = str((resource.get("metadata") or {}).get("practice_evidence") or "").strip()
            document_practice = (
                resource["media_type"] in {"book", "document"}
                and resource_role == "guided_practice"
                and bool(practice_evidence)
            )
            if resource["media_type"] in {"book", "document"} and resource_role == "guided_practice" and not practice_evidence:
                raise ValueError(f"Document-guided practice needs explicit exercise evidence: {target_name}")
            if resource_role not in RESOURCE_ROLE_BY_MEDIA_TYPE[resource["media_type"]] and not document_practice:
                raise ValueError(
                    f"{resource['media_type']} cannot serve as {resource_role} for {target_name} / {theme_key}"
                )
            for field in ("resource_role", "learning_need", "locator", "student_use", "limitation"):
                if not str(mapping.get(field) or "").strip():
                    raise ValueError(f"Missing {field} for {target_name} / {theme_key}")
            mapped_themes.add(theme_key)
            mapping_fit_by_theme.setdefault(theme_key, []).append((resource["review_status"], mapping["fit_status"]))

        if resource.get("access_type") == "dynamic" and resource.get("review_status") != "review_only":
            raise ValueError(f"Resources with dynamic or unverified access must remain review-only: {target_name}")
        ids.add(candidate_id)
        names.add(target_name.casefold())
        urls.add(url.casefold())

    missing = sorted(set(themes) - mapped_themes)
    if missing:
        raise ValueError(f"No candidate resource is explicitly mapped to themes: {', '.join(missing)}")
    if sum(bool(resource.get("programme_overview")) for resource in resources) != 1:
        raise ValueError("Expected exactly one programme-overview resource")

    if set(open_by_theme) & set(disposition_by_theme):
        raise ValueError("A gap cannot be both open and terminally dispositioned")
    if set(open_by_theme) - set(themes) - {"all_themes"}:
        raise ValueError("Unknown open-gap key")
    if set(disposition_by_theme) - set(themes) - {"all_themes"}:
        raise ValueError("Unknown terminal-gap key")
    unresolved_themes = set(themes) & set(open_by_theme)
    if unresolved_themes:
        if "all_themes" not in open_by_theme or "all_themes" in disposition_by_theme:
            raise ValueError("Keep the overall gate open while any theme gap remains open")
        expected_coverage = "partial_theme_enrichment_not_closure"
    else:
        if "all_themes" in open_by_theme or "all_themes" not in disposition_by_theme:
            raise ValueError("Close the overall gate only after a terminal fixed-14-theme baseline review")
        expected_coverage = "theme_resource_audit_closed"

    if data.get("coverage_state") != expected_coverage:
        raise ValueError(f"coverage_state must match the reconciled gap states ({expected_coverage})")

    if expected_coverage == "theme_resource_audit_closed":
        for theme_key in themes:
            approved_direct_types = {
                resource["media_type"]
                for resource in resources
                if resource["review_status"] == "approved_guidance_v1"
                and any(mapping["theme_key"] == theme_key and mapping["fit_status"] == "direct" for mapping in resource["mappings"])
            }
            if not approved_direct_types & {"book", "document", "course"}:
                raise ValueError(f"Theme lacks an approved direct instructional text or course: {theme_key}")
            if "video" not in approved_direct_types:
                raise ValueError(f"Theme lacks an approved direct video: {theme_key}")

    resources_by_id = {resource["candidate_id"]: resource for resource in resources}
    for theme_key, disposition in disposition_by_theme.items():
        for resource_id in disposition["evidence_resource_ids"]:
            resource = resources_by_id.get(resource_id)
            if resource is None:
                raise ValueError(f"Gap disposition cites an unknown resource: {resource_id}")
            matching_mappings = [
                mapping for mapping in resource["mappings"]
                if theme_key == "all_themes" or mapping["theme_key"] == theme_key
            ]
            if not matching_mappings or not any(mapping["fit_status"] != "rejected" for mapping in matching_mappings):
                raise ValueError(f"Gap evidence is not mapped to its theme: {theme_key} / {resource_id}")
            if disposition["status"] == "resolved" and theme_key != "all_themes":
                if resource["review_status"] != "approved_guidance_v1" or not any(
                    mapping["fit_status"] == "direct" for mapping in matching_mappings
                ):
                    raise ValueError(f"Resolved gap evidence must be approved and directly mapped: {theme_key} / {resource_id}")
        if disposition["status"] == "resolved" and theme_key != "all_themes":
            if not any(status == "approved_guidance_v1" and fit == "direct" for status, fit in mapping_fit_by_theme.get(theme_key, [])):
                raise ValueError(f"Resolved theme lacks an approved direct resource: {theme_key}")

    if expected_coverage == "theme_resource_audit_closed":
        for theme_key in themes:
            fits = mapping_fit_by_theme.get(theme_key, [])
            if not any(status == "approved_guidance_v1" and fit == "direct" for status, fit in fits):
                raise ValueError(f"Closed theme lacks an approved direct resource: {theme_key}")
            theme_resources = [
                resource for resource in resources
                if resource["review_status"] == "approved_guidance_v1"
                and any(mapping["theme_key"] == theme_key and mapping["fit_status"] == "direct" for mapping in resource["mappings"])
            ]
            if not any(resource["media_type"] == "video" for resource in theme_resources):
                raise ValueError(f"Closed theme lacks a direct approved video resource: {theme_key}")
            if not any(resource["media_type"] in {"book", "document", "course", "tutorial"} for resource in theme_resources):
                raise ValueError(f"Closed theme lacks direct approved learning text/course: {theme_key}")


def sql_literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def provenance_for(resource: dict[str, Any], audit_date: str) -> dict[str, Any]:
    mappings = resource.get("mappings") or []
    return {
        "review_status": resource["review_status"],
        "ownership": "programme_owned",
        "programme": "Sociology",
        "guidance_layer": "sociology_theme_resource_enrichment_2026_11_16",
        "candidate_id": resource["candidate_id"],
        "source_checked_on": (resource.get("metadata") or {}).get("source_checked_on", audit_date),
        "programme_overview": bool(resource.get("programme_overview")),
        "media_type": resource["media_type"],
        "learning_level": resource["learning_level"],
        "sequence_order": resource["sequence_order"],
        "theme_keys": [mapping["theme_key"] for mapping in mappings],
        "theme_urls": {mapping["theme_key"]: resource["url"] for mapping in mappings},
        "theme_locators": {mapping["theme_key"]: mapping["locator"] for mapping in mappings},
        "theme_descriptions": {
            mapping["theme_key"]: f"{mapping['student_use']} Limitation: {mapping['limitation']}"
            for mapping in mappings
        },
        "theme_learning_needs": {mapping["theme_key"]: mapping["learning_need"] for mapping in mappings},
        "theme_resource_roles": {mapping["theme_key"]: mapping["resource_role"] for mapping in mappings},
        "theme_fit_status": {mapping["theme_key"]: mapping["fit_status"] for mapping in mappings},
        "resource_metadata": resource.get("metadata") or {},
        "source_reference": resource["source_url"],
    }


def build_sql(data: dict[str, Any]) -> str:
    validate_source(data)
    audit_date = data["audit_date"]
    value_rows: list[str] = []
    for resource in data["resources"]:
        provenance = json.dumps(provenance_for(resource, audit_date), ensure_ascii=False, separators=(",", ":"))
        values = [
            resource["candidate_id"],
            resource["review_status"],
            resource["target_name"],
            resource["provider"],
            resource["region"],
            resource["access_type"],
            resource["delivery"],
            resource["url"],
            resource["source_url"],
            resource["description"],
            resource["media_type"],
            resource["learning_level"],
            str(int(resource["sequence_order"])),
            "TRUE" if resource.get("programme_overview") else "FALSE",
            resource["source_confidence"],
            resource["data_state"],
            provenance,
        ]
        quoted = [sql_literal(value) if value not in {"TRUE", "FALSE"} else value for value in values]
        value_rows.append("    (" + ", ".join(quoted) + ")")

    staged_rows = len(data["resources"])
    expected_themes = len(data["theme_keys"])
    open_theme_keys = {gap["theme_key"] for gap in data["open_gaps"] if gap["theme_key"] in data["theme_keys"]}
    closed_theme_count = expected_themes - len(open_theme_keys)
    remaining_theme_count = expected_themes - closed_theme_count
    open_gap_count = len(data["open_gaps"])
    disposition_count = len(data["gap_dispositions"])
    deferred_count = len(data["deferred_enrichment_backlog"])
    if data["coverage_state"] == "theme_resource_audit_closed":
        closure_comment = (
            f"-- Sociology theme resource audit closed: {closed_theme_count}/{expected_themes} fixed theme bundles; "
            f"{deferred_count} optional extensions preserved as non-blocking; "
            "local candidate preparation only, not live deployment or domain enrichment."
        )
    else:
        closure_comment = (
            f"-- Sociology theme resource audit remains open: {closed_theme_count}/{expected_themes} themes terminal; "
            f"{remaining_theme_count} theme gaps remain; {open_gap_count} open gates, "
            f"{disposition_count} terminal dispositions recorded; local candidate preparation only."
        )
    return f"""-- Generated from data/career-mapping/_audit/sociology_theme_resource_enrichment_2026_11_16.json.
{closure_comment}
-- Local seed artifact only; no database has been changed by generation.
BEGIN;

CREATE TEMP TABLE _sociology_theme_resource_enrichment_seed
ON COMMIT DROP AS
SELECT * FROM skillup_dev.career_learning_resources WITH NO DATA;

WITH parent AS (
    SELECT id FROM skillup_dev.programmes WHERE lower(name) = 'sociology' ORDER BY id LIMIT 1
)
INSERT INTO _sociology_theme_resource_enrichment_seed
    (id, programme_id, domain_id, subgroup_id, role_id, ownership_scope, review_status,
     resource_type, target_name, provider, region, access_type, delivery, url, source_url,
     description, source_confidence, data_state, source_provenance)
SELECT gen_random_uuid(), parent.id, NULL, NULL, NULL, 'programme', rows.review_status,
       'programme_reading', rows.target_name, rows.provider, rows.region, rows.access_type,
       rows.delivery, rows.url, rows.source_url, rows.description, rows.source_confidence,
       rows.data_state, rows.source_provenance
FROM parent
CROSS JOIN (VALUES
{',\n'.join(value_rows)}
) AS rows(candidate_id, review_status, target_name, provider, region, access_type, delivery,
          url, source_url, description, media_type, learning_level, sequence_order,
          programme_overview, source_confidence, data_state, source_provenance);

DO $$
DECLARE
    staged_count integer;
    theme_count integer;
    overview_count integer;
    duplicate_count integer;
BEGIN
    SELECT count(*) INTO staged_count FROM _sociology_theme_resource_enrichment_seed;
    IF staged_count <> {staged_rows} THEN
        RAISE EXCEPTION 'Expected {staged_rows} staged Sociology resource rows; found %', staged_count;
    END IF;

    SELECT count(DISTINCT theme_key) INTO theme_count
    FROM _sociology_theme_resource_enrichment_seed AS resource
    CROSS JOIN LATERAL jsonb_array_elements_text(resource.source_provenance -> 'theme_keys') AS theme(theme_key);
    IF theme_count <> {expected_themes} THEN
        RAISE EXCEPTION 'Expected mappings for {expected_themes} active Sociology themes; found %', theme_count;
    END IF;

    SELECT count(*) INTO overview_count
    FROM _sociology_theme_resource_enrichment_seed
    WHERE source_provenance ->> 'programme_overview' = 'true';
    IF overview_count <> 1 THEN
        RAISE EXCEPTION 'Expected one Sociology programme-overview learning resource; found %', overview_count;
    END IF;

    SELECT count(*) INTO duplicate_count
    FROM (
        SELECT lower(target_name)
        FROM skillup_dev.career_learning_resources
        WHERE programme_id IN (SELECT id FROM skillup_dev.programmes WHERE lower(name) = 'sociology')
          AND domain_id IS NULL AND subgroup_id IS NULL AND role_id IS NULL
          AND resource_type = 'programme_reading'
          AND lower(target_name) IN (SELECT lower(target_name) FROM _sociology_theme_resource_enrichment_seed)
        GROUP BY lower(target_name)
        HAVING count(*) > 1
    ) AS duplicates;
    IF duplicate_count > 0 THEN
        RAISE EXCEPTION 'Sociology contains % duplicate resource identities; resolve them before applying this seed', duplicate_count;
    END IF;
END $$;

UPDATE skillup_dev.career_learning_resources AS target
SET ownership_scope = source.ownership_scope,
    review_status = source.review_status,
    provider = source.provider,
    region = source.region,
    access_type = source.access_type,
    delivery = source.delivery,
    url = source.url,
    source_url = source.source_url,
    description = source.description,
    source_confidence = source.source_confidence,
    data_state = source.data_state,
    source_provenance = source.source_provenance
FROM _sociology_theme_resource_enrichment_seed AS source
WHERE target.programme_id = source.programme_id
  AND target.domain_id IS NULL AND target.subgroup_id IS NULL AND target.role_id IS NULL
  AND target.resource_type = source.resource_type
  AND lower(target.target_name) = lower(source.target_name);

INSERT INTO skillup_dev.career_learning_resources
    (id, programme_id, domain_id, subgroup_id, role_id, ownership_scope, review_status,
     resource_type, target_name, provider, region, access_type, delivery, url, source_url,
     description, source_confidence, data_state, source_provenance)
SELECT source.id, source.programme_id, source.domain_id, source.subgroup_id, source.role_id,
       source.ownership_scope, source.review_status, source.resource_type, source.target_name,
       source.provider, source.region, source.access_type, source.delivery, source.url,
       source.source_url, source.description, source.source_confidence, source.data_state,
       source.source_provenance
FROM _sociology_theme_resource_enrichment_seed AS source
WHERE NOT EXISTS (
    SELECT 1 FROM skillup_dev.career_learning_resources AS target
    WHERE target.programme_id = source.programme_id
      AND target.domain_id IS NULL AND target.subgroup_id IS NULL AND target.role_id IS NULL
      AND target.resource_type = source.resource_type
      AND lower(target.target_name) = lower(source.target_name)
);

DO $$
DECLARE
    final_rows integer;
    final_themes integer;
BEGIN
    SELECT count(*) INTO final_rows
    FROM skillup_dev.career_learning_resources AS target
    JOIN _sociology_theme_resource_enrichment_seed AS source
      ON target.programme_id = source.programme_id
     AND target.resource_type = source.resource_type
     AND lower(target.target_name) = lower(source.target_name)
    WHERE target.source_provenance ->> 'guidance_layer' = 'sociology_theme_resource_enrichment_2026_11_16';
    IF final_rows <> {staged_rows} THEN
        RAISE EXCEPTION 'Expected {staged_rows} Sociology theme resources after seed; found %', final_rows;
    END IF;

    SELECT count(DISTINCT theme_key) INTO final_themes
    FROM skillup_dev.career_learning_resources AS target
    JOIN _sociology_theme_resource_enrichment_seed AS source
      ON target.programme_id = source.programme_id
     AND target.resource_type = source.resource_type
     AND lower(target.target_name) = lower(source.target_name)
    CROSS JOIN LATERAL jsonb_array_elements_text(target.source_provenance -> 'theme_keys') AS theme(theme_key)
    WHERE target.source_provenance ->> 'guidance_layer' = 'sociology_theme_resource_enrichment_2026_11_16';
    IF final_themes <> {expected_themes} THEN
        RAISE EXCEPTION 'Expected {expected_themes} mapped Sociology themes after seed; found %', final_themes;
    END IF;
END $$;

COMMIT;
"""


def main() -> None:
    data = load_source()
    sql = build_sql(data)
    OUTPUT.write_text(sql, encoding="utf-8", newline="\n")
    expected_themes = len(data["theme_keys"])
    open_theme_keys = {gap["theme_key"] for gap in data["open_gaps"] if gap["theme_key"] in data["theme_keys"]}
    closed_theme_count = expected_themes - len(open_theme_keys)
    remaining_theme_count = expected_themes - closed_theme_count
    print(
        f"Wrote {OUTPUT.relative_to(ROOT)} ({len(data['resources'])} resources; "
        f"theme closeout {closed_theme_count}/{expected_themes}; {remaining_theme_count} remaining; "
        f"{len(data['deferred_enrichment_backlog'])} non-blocking deferred enrichments; "
        f"{len(data['open_gaps'])} open gates; "
        f"{len(data['gap_dispositions'])} terminal disposition records; {data['coverage_state']})"
    )


if __name__ == "__main__":
    main()
