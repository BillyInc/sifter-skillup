from __future__ import annotations

import json
import sys
import gzip
import csv
import re
import hashlib
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from backend.d078_guided_content import (
    MASTER_PATH,
    _read,
    d078_area_context_items,
    d078_domain_context_items,
    d078_role_context_items,
    d078_sociology_programme_themes,
)
from d078_domain_introduction_resource_enrichment import (
    apply_domain_introduction_resource_enrichment,
    load_latest_d078_route_graph,
)
from d078_domain_item_resource_enrichment import (
    apply_domain_item_resource_enrichment,
    domain_item_resource_closure_summary,
)
from d078_domain_methods_resource_enrichment import (
    apply_domain_methods_resource_enrichment,
    domain_methods_resource_closure_summary,
)


OUTPUT_PATH = Path(__file__).with_name("D078_RESOURCE_COVERAGE_CENSUS_2026_11_16.json")
D078_DOMAIN_METHODS_BATCH_TWO_PATH = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23.json")
D078_DOMAIN_METHODS_BATCH_THREE_PATH = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23_batch3.json")
D078_DOMAIN_METHODS_BATCH_FOUR_PATH = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23_batch4.json")
D078_DOMAIN_METHODS_BATCH_FIVE_PATH = Path(__file__).with_name("d078_domain_methods_resource_enrichment_2026_11_23_batch5.json")
SOCIOLOGY_CURRICULUM_PATH = ROOT / "data/career-mapping/_audit/sociology_curriculum_contract_2026-09-17.json.gz"
SOCIOLOGY_THEME_RESOURCE_AUDIT_PATH = ROOT / "data/career-mapping/_audit/sociology_programme_theme_resource_audit_2026_10_08.json.gz"
SOCIOLOGY_THEME_RESOURCE_SQL_PATH = ROOT / "backend/migration_sociology_theme_resource_repair_2026-10-23.sql"
SOCIOLOGY_THEME_RESOURCE_CANDIDATES_PATH = ROOT / "data/career-mapping/_audit/sociology_theme_resource_enrichment_2026_11_16.json"
ROUTE_GRAPH_PATH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
ROUTE_GRAPH_GZ_PATH = ROUTE_GRAPH_PATH.with_suffix(ROUTE_GRAPH_PATH.suffix + ".gz")
DOMAIN_ORIENTATION_MIGRATION_PATH = ROOT / "backend/migration_domain_student_orientation_2026-09-18.sql"
RESOURCE_FIELDS = (
    "media_type",
    "learning_level",
    "sequence_order",
    "locator",
    "access",
    "rationale",
)
NODE_EXPLANATION_FIELDS = (
    "meaning", "plain_language_meaning", "contextual_use", "context_explanation",
    "student_explanation", "student_facing_explanation", "learner_output", "task_output",
    "sequence_explanation", "requirement_reason", "field_context", "description",
    "why_it_matters", "resolution_rationale", "rationale", "approval_reason",
    "task_context", "meaning_in_domain", "route_context_explanation",
    "role_task_item_reconciliation_reason", "preparation_context_policy",
    "task_evidence_text", "student_display_eligibility_reason", "student_visibility_reason",
)
NODE_EXPLANATION_LIST_FIELDS = ("limitations", "evidence_limitations", "valid_alternatives")
EDGE_EXPLANATION_FIELDS = (
    "explanation", "condition", "fit_claim_limit", "rationale", "route_fit",
    "alternative_review_reason", "order_basis", "interpretation", "requirement_reason",
    "selection_means", "student_facing_explanation", "transferable_learning_summary",
    "comparison_context", "design",
)


def _resource_records(item: dict[str, Any]) -> list[dict[str, Any]]:
    source = item.get("linkSourceReference") or {}
    evidence = item.get("linkEvidence") or {}
    resources: list[dict[str, Any]] = []
    if item.get("linkUrl"):
        resources.append({
            "source_id": source.get("source_id") or source.get("id"),
            "title": item.get("linkTitle"),
            "url": item.get("linkUrl"),
            "media_type": item.get("linkMediaType"),
            "learning_level": item.get("linkLearningLevel"),
            "sequence_order": item.get("linkSequenceOrder"),
            "locator": evidence.get("locator") or source.get("locator"),
            "access": item.get("linkAccess") or evidence.get("access"),
            "rationale": evidence.get("why_this_resource"),
            "accessed_on": source.get("accessed_on") or item.get("linkAccessedAt") or item.get("verifiedAt"),
        })
    for link in item.get("additionalLearningLinks") or []:
        resources.append({
            "source_id": link.get("sourceId"),
            "title": link.get("title"),
            "url": link.get("url"),
            "media_type": link.get("mediaType"),
            "learning_level": link.get("learningLevel"),
            "sequence_order": link.get("sequenceOrder"),
            "locator": link.get("locator"),
            "access": link.get("access"),
            "rationale": link.get("rationale"),
            "accessed_on": link.get("accessedOn"),
        })
    return resources


def _item_record(
    item: dict[str, Any],
    *,
    context_level: str,
    context_key: str,
    owner: str,
) -> dict[str, Any]:
    resources = _resource_records(item)
    resource_gaps = sorted({
        field
        for resource in resources
        for field in RESOURCE_FIELDS
        if resource.get(field) in (None, "")
    })
    urls = [str(resource.get("url") or "").strip().rstrip("/").casefold() for resource in resources]
    duplicates = sorted({url for url in urls if url and urls.count(url) > 1})
    item_id = f"{context_key}:{item.get('itemType') or 'item'}:{item.get('itemKey') or item.get('name')}"
    return {
        "item_id": item_id,
        "item_key": item.get("itemKey"),
        "item_name": item.get("name"),
        "item_type": item.get("itemType"),
        "context_level": context_level,
        "context_key": context_key,
        "guidance_owner": owner,
        "claim_review_state": item.get("claimReviewState"),
        "data_state": item.get("dataState"),
        "link_state": item.get("linkState"),
        "student_resource_count": len(resources),
        "resources": resources,
        "resource_metadata_gaps": resource_gaps,
        "duplicate_resource_urls": duplicates,
        "external_review_status": "pending_item_by_item_external_verification",
        "terminal_disposition": None,
    }


def _resource_mapping_records(mapping: dict[str, Any]) -> list[dict[str, Any]]:
    resources = mapping.get("resources")
    if not isinstance(resources, list):
        resources = [mapping] if mapping.get("url") else []
    return [
        {
            "source_id": resource.get("source_id") or resource.get("sourceId"),
            "title": resource.get("title"),
            "url": resource.get("url"),
            "media_type": resource.get("media_type") or resource.get("mediaType"),
            "learning_level": resource.get("learning_level") or resource.get("learningLevel"),
            "sequence_order": resource.get("sequence_order") or resource.get("sequenceOrder"),
            "locator": resource.get("locator"),
            "access": resource.get("access"),
            "rationale": resource.get("rationale"),
            "accessed_on": resource.get("accessed_on") or resource.get("accessedOn"),
        }
        for resource in resources
        if isinstance(resource, dict) and resource.get("url")
    ]


def _legacy_diagnostic_explanation_id(item_id: str, slot: str, ordinal: int = 1) -> str:
    return f"{item_id}:explanation:{slot}:{ordinal:03d}"


def _legacy_item_copy_diagnostics_not_coverage_targets(
    item: dict[str, Any],
    item_id: str,
    item_resources: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    targets: list[dict[str, Any]] = []
    mappings = item.get("explanationResourceMappings") or item.get("explanation_resource_mappings") or []
    if not isinstance(mappings, list):
        mappings = []

    def add(
        slot: str,
        text: Any,
        *,
        rendered: bool,
        ordinal: int = 1,
        metadata: dict[str, Any] | None = None,
        mapping_source: Any = None,
    ) -> None:
        if not isinstance(text, str) or not text.strip():
            return
        target_id = _legacy_diagnostic_explanation_id(item_id, slot, ordinal)
        source_mappings = mappings if mapping_source is None else mapping_source
        if isinstance(source_mappings, dict):
            source_mappings = source_mappings.get("explanationResourceMappings") or source_mappings.get("explanation_resource_mappings") or []
        if not isinstance(source_mappings, list):
            source_mappings = []
        matched = [
            mapping for mapping in source_mappings
            if isinstance(mapping, dict)
            if str(mapping.get("explanationId") or mapping.get("explanation_id") or "") == target_id
        ]
        explicit_resources = [
            resource
            for mapping in matched
            for resource in _resource_mapping_records(mapping)
        ]
        targets.append({
            "explanation_id": target_id,
            "item_id": item_id,
            "slot": slot,
            "text": text.strip(),
            "rendered_to_student": rendered,
            "mapping_state": "legacy_mapping_present" if explicit_resources else "legacy_mapping_absent",
            "resource_count": len(explicit_resources),
            "resources": explicit_resources,
            "item_level_resource_count_not_counted": len(item_resources),
            "mapping_rule": "Retired forensic diagnostic only; prose mappings are not resource targets or closure gates.",
            **(metadata or {}),
        })

    for field, rendered in (
        ("plainMeaning", True),
        ("programmeContext", True),
        ("domainContext", True),
        ("areaContext", True),
        ("roleContext", True),
        ("displayWhyNext", True),
        ("requirementReason", False),
        ("priorityReason", False),
    ):
        add(field, item.get(field), rendered=rendered)

    contextual = item.get("contextualUse")
    if isinstance(contextual, str) and contextual.strip():
        normalized = re.sub(r"\s+", " ", contextual).strip()
        markers = list(re.finditer(r"\b(Route note|Task|Output|Guardrail)\s*:", normalized, re.I))
        meaning = normalized[:markers[0].start()].strip() if markers else normalized
        add("contextualUse.meaning", meaning, rendered=True)
        for index, marker in enumerate(markers):
            end = markers[index + 1].start() if index + 1 < len(markers) else len(normalized)
            section = marker.group(1).casefold().replace(" ", "_")
            value = normalized[marker.end():end].strip()
            add(f"contextualUse.{section}", value, rendered=section != "route_note")

    add("expectedOutput", item.get("expectedOutput"), rendered=True)

    for field in ("prerequisites", "complements", "validAlternatives"):
        values = item.get(field)
        if not isinstance(values, list):
            continue
        for index, text in enumerate(values, start=1):
            add(f"{field}[{index}]", text, rendered=True, ordinal=index)

    for index, relationship in enumerate(item.get("relationships") or [], start=1):
        if not isinstance(relationship, dict):
            continue
        edge = str(relationship.get("relationshipType") or "relationship")
        target = str(relationship.get("toItemKey") or relationship.get("toName") or "unresolved")
        target_digest = hashlib.sha256(target.casefold().encode("utf-8")).hexdigest()[:8]
        edge_slot = f"relationship.{edge}.{target_digest}"
        add(
            f"{edge_slot}.learnerExplanation",
            relationship.get("learnerExplanation"),
            rendered=True,
            ordinal=index,
            metadata={"relationship_type": edge, "relationship_target": target, "relationship_status": relationship.get("relationshipStatus")},
            mapping_source=relationship,
        )
        add(
            f"{edge_slot}.sequenceCondition",
            relationship.get("sequenceCondition"),
            rendered=True,
            ordinal=index,
            metadata={"relationship_type": edge, "relationship_target": target, "relationship_status": relationship.get("relationshipStatus")},
            mapping_source=relationship,
        )
        if relationship.get("toName") or relationship.get("toItemKey"):
            add(
                f"{edge_slot}.generatedSequenceGuidance",
                f"Generated learner guidance for {edge} connection to {target}; see ContextRelationshipSheet.sequenceGuidanceText.",
                rendered=True,
                ordinal=index,
                metadata={"relationship_type": edge, "relationship_target": target, "generated_copy_requires_resource_mapping": True},
                mapping_source=relationship,
            )

    for index, path in enumerate(item.get("pathTargets") or [], start=1):
        if not isinstance(path, dict):
            continue
        target = str(path.get("targetKey") or path.get("targetLabel") or "unresolved")
        target_digest = hashlib.sha256(target.casefold().encode("utf-8")).hexdigest()[:8]
        add(
            f"pathTarget.{path.get('targetLevel') or 'route'}.{target_digest}.pathReason",
            path.get("pathReason"),
            rendered=True,
            ordinal=index,
            metadata={"path_target": target, "relationship_status": path.get("relationshipStatus")},
            mapping_source=path,
        )

    return targets


def _legacy_route_graph_copy_diagnostics_not_coverage_targets(graph: dict[str, Any]) -> list[dict[str, Any]]:
    targets: list[dict[str, Any]] = []
    nodes = [node for node in graph.get("nodes") or [] if isinstance(node, dict) and node.get("id")]
    edges = [edge for edge in graph.get("edges") or [] if isinstance(edge, dict) and edge.get("id")]
    node_id_counts = Counter(str(node["id"]) for node in nodes)
    edge_id_counts = Counter(str(edge["id"]) for edge in edges)
    node_occurrences: Counter[str] = Counter()
    edge_occurrences: Counter[str] = Counter()

    def add_target(
        *,
        owner_kind: str,
        owner_id: str,
        source_record_id: str,
        source_occurrence: int,
        owner_type: str,
        slot: str,
        ordinal: int,
        text: Any,
        owner: dict[str, Any],
    ) -> None:
        if not isinstance(text, str) or not text.strip():
            return
        explanation_id = f"legacy-diagnostic:route-graph:{owner_kind}:{owner_id}:explanation:{slot}:{ordinal:03d}"
        mappings = owner.get("explanationResourceMappings") or owner.get("explanation_resource_mappings") or []
        if isinstance(mappings, dict):
            mappings = [mappings]
        matched = [
            mapping for mapping in mappings
            if isinstance(mapping, dict)
            and str(mapping.get("explanationId") or mapping.get("explanation_id") or "") == explanation_id
        ] if isinstance(mappings, list) else []
        explicit_resources = [
            resource
            for mapping in matched
            for resource in _resource_mapping_records(mapping)
        ]
        targets.append({
            "explanation_id": explanation_id,
            "source_kind": f"route_graph_{owner_kind}",
            "source_id": source_record_id,
            "source_occurrence": source_occurrence,
            "source_type": owner_type,
            "slot": slot,
            "ordinal": ordinal,
            "text": text.strip(),
            "rendered_to_student": owner.get("student_visible") is True,
            "approval": owner.get("approval") or owner.get("review_status") or owner.get("status"),
            "mapping_state": "legacy_mapping_present" if explicit_resources else "legacy_mapping_absent",
            "resource_count": len(explicit_resources),
            "resources": explicit_resources,
            "owner_level": owner.get("owner_layer") or owner.get("context_level"),
            "area_id": owner.get("area_id"),
            "role_id": owner.get("role_id") or owner.get("role_owner"),
            "mapping_rule": "Retired forensic diagnostic only; prose mappings are not resource targets or closure gates.",
        })

    for node in nodes:
        source_node_id = str(node["id"]).strip()
        node_occurrences[source_node_id] += 1
        occurrence = node_occurrences[source_node_id]
        node_id = source_node_id if node_id_counts[source_node_id] == 1 else f"{source_node_id}#record-{occurrence:02d}"
        node_kind = str(node.get("kind") or node.get("item_type") or "unknown")
        for field in NODE_EXPLANATION_FIELDS:
            add_target(
                owner_kind="node",
                owner_id=node_id,
                source_record_id=source_node_id,
                source_occurrence=occurrence,
                owner_type=node_kind,
                slot=field,
                ordinal=1,
                text=node.get(field),
                owner=node,
            )
        for field in NODE_EXPLANATION_LIST_FIELDS:
            values = node.get(field)
            if not isinstance(values, list):
                continue
            for index, value in enumerate(values, start=1):
                add_target(
                    owner_kind="node",
                    owner_id=node_id,
                    source_record_id=source_node_id,
                    source_occurrence=occurrence,
                    owner_type=node_kind,
                    slot=field,
                    ordinal=index,
                    text=value,
                    owner=node,
                )
        programme_context = node.get("programme_learning_context")
        if isinstance(programme_context, dict):
            add_target(
                owner_kind="node",
                owner_id=node_id,
                source_record_id=source_node_id,
                source_occurrence=occurrence,
                owner_type=node_kind,
                slot="programme_learning_context.student_note",
                ordinal=1,
                text=programme_context.get("student_note"),
                owner=node,
            )

    for edge in edges:
        source_edge_id = str(edge["id"]).strip()
        edge_occurrences[source_edge_id] += 1
        occurrence = edge_occurrences[source_edge_id]
        edge_id = source_edge_id if edge_id_counts[source_edge_id] == 1 else f"{source_edge_id}#record-{occurrence:02d}"
        edge_kind = str(edge.get("relationship") or "unknown")
        for field in EDGE_EXPLANATION_FIELDS:
            add_target(
                owner_kind="edge",
                owner_id=edge_id,
                source_record_id=source_edge_id,
                source_occurrence=occurrence,
                owner_type=edge_kind,
                slot=field,
                ordinal=1,
                text=edge.get(field),
                owner=edge,
            )
        for field in ("evidence_limitations", "limitations"):
            values = edge.get(field)
            if not isinstance(values, list):
                continue
            for index, value in enumerate(values, start=1):
                add_target(
                    owner_kind="edge",
                    owner_id=edge_id,
                    source_record_id=source_edge_id,
                    source_occurrence=occurrence,
                    owner_type=edge_kind,
                    slot=field,
                    ordinal=index,
                    text=value,
                    owner=edge,
                )
    return targets


def _domain_description_from_migration(sql_text: str) -> str:
    match = re.search(
        r"SET name\s*=\s*'Social Sciences & Behavioural Research',\s*description\s*=\s*'((?:''|[^'])*)'",
        sql_text,
        re.DOTALL,
    )
    if not match:
        raise ValueError("Could not find the reviewed D078 domain description in its migration")
    return match.group(1).replace("''", "'").strip()


def _domain_introduction_resource_target(
    graph: dict[str, Any],
    domain_description: str,
    route_graph_source_path: Path | None = None,
) -> dict[str, Any]:
    domain = next(
        (node for node in graph.get("nodes") or [] if isinstance(node, dict) and node.get("id") == "domain:D078"),
        None,
    )
    if domain is None:
        raise ValueError("D078 domain node missing from route graph")

    bundles = domain.get("learningResourceBundles") or domain.get("learning_resource_bundles") or []
    if isinstance(bundles, dict):
        bundles = [bundles]
    if not isinstance(bundles, list):
        bundles = []

    targets = []

    def add_target(target_id: str, target_type: str, value: Any) -> None:
        if not isinstance(value, str) or not value.strip():
            return
        matched = [
            bundle for bundle in bundles
            if isinstance(bundle, dict)
            and str(bundle.get("targetId") or bundle.get("target_id") or "") == target_id
        ]
        resources = [resource for bundle in matched for resource in _resource_mapping_records(bundle)]
        targets.append({
            "target_id": target_id,
            "target_type": target_type,
            "text": value.strip(),
            "mapping_state": "bundle_present" if resources else "bundle_missing",
            "resource_count": len(resources),
            "resources": resources,
        })

    add_target("D078:domain-definition:001", "domain_definition", domain_description)
    add_target("D078:domain-overview:001", "domain_overview", domain.get("overview"))

    return {
        "target_id": "D078:domain-introduction",
        "item_type": "domain_introduction",
        "context_level": "domain",
        "context_key": "D078",
        "domain_name": domain.get("label"),
        "definition_source": str(DOMAIN_ORIENTATION_MIGRATION_PATH.relative_to(ROOT)).replace("\\", "/"),
        "overview_source": str((route_graph_source_path or ROUTE_GRAPH_PATH).relative_to(ROOT)).replace("\\", "/"),
        "definition_text": domain_description,
        "overview_text": domain.get("overview"),
        "targets": targets,
        "target_count": len(targets),
        "targets_without_bundle": sum(target["resource_count"] == 0 for target in targets),
        "target_status": "open" if any(target["resource_count"] == 0 for target in targets) else "mapped",
        "resource_count": sum(target["resource_count"] for target in targets),
        "unique_resource_count": len(domain.get("resources") or []),
        "closure_target_count": len(targets),
        "resources": domain.get("resources") if isinstance(domain.get("resources"), list) else [],
        "deployment_status": "locally_prepared_not_live",
        "resource_rule": "Exactly two domain-introduction targets are counted: the definition and one overview. Other orientation prose is context, not a separate resource target.",
    }


def _programme_records() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    with gzip.open(SOCIOLOGY_THEME_RESOURCE_AUDIT_PATH, "rt", encoding="utf-8") as source:
        theme_resource_audit = json.load(source)
    sql = SOCIOLOGY_THEME_RESOURCE_SQL_PATH.read_text(encoding="utf-8")
    values_start = sql.index("CROSS JOIN (VALUES")
    values_end = sql.index(") AS rows(resource_type, target_name, provider, delivery, url, description)", values_start)
    values_sql = sql[values_start:values_end]
    reading_rows = []
    for line in values_sql.splitlines():
        row_text = line.strip()
        if not row_text.startswith("('programme_reading',"):
            continue
        fields = next(csv.reader([row_text[1:-2]], delimiter=",", quotechar="'", doublequote=True, skipinitialspace=True))
        reading_rows.append(tuple(fields[1:6]))
    if len(reading_rows) != 18:
        raise ValueError(f"Expected 18 canonical Sociology theme readings; found {len(reading_rows)}")

    theme_key_start = sql.index("'theme_keys', CASE rows.target_name")
    theme_key_end = sql.index("\n        END,\n        'theme_descriptions'", theme_key_start)
    theme_key_sql = sql[theme_key_start:theme_key_end]
    theme_pattern = re.compile(r"WHEN '((?:''|[^'])*)' THEN '(\[[^']*\])'::jsonb")
    resource_theme_keys = {
        match.group(1).replace("''", "'"): json.loads(match.group(2))
        for match in theme_pattern.finditer(theme_key_sql)
    }
    legacy_resources = []
    for title, provider, delivery, url, description in reading_rows:
        legacy_resources.append({
            "source_id": re.sub(r"[^a-z0-9]+", "_", title.casefold()).strip("_"),
            "title": title,
            "url": url,
            "provider": provider,
            "access": delivery,
            "rationale": description,
            "theme_keys": resource_theme_keys.get(title, []),
            "media_type": None,
            "learning_level": None,
            "sequence_order": None,
            "mappings": [],
            "review_status": "legacy_review_pending",
            "source_artifact": str(SOCIOLOGY_THEME_RESOURCE_SQL_PATH.relative_to(ROOT)).replace("\\", "/"),
            "database_status": "prepared_local_migration_not_live",
            "external_review_status": "pending_current_link_and_item_fit_verification",
        })

    with SOCIOLOGY_THEME_RESOURCE_CANDIDATES_PATH.open("r", encoding="utf-8") as source:
        candidate_ledger = json.load(source)
    candidate_resources = []
    for candidate in candidate_ledger.get("resources") or []:
        mappings = candidate.get("mappings") or []
        candidate_resources.append({
            "source_id": candidate["candidate_id"],
            "title": candidate["target_name"],
            "url": candidate["url"],
            "provider": candidate["provider"],
            "access": candidate["delivery"],
            "rationale": candidate["description"],
            "theme_keys": [mapping["theme_key"] for mapping in mappings],
            "media_type": candidate["media_type"],
            "learning_level": candidate["learning_level"],
            "sequence_order": candidate["sequence_order"],
            "mappings": mappings,
            "review_status": candidate["review_status"],
            "programme_overview": bool(candidate.get("programme_overview")),
            "source_artifact": str(SOCIOLOGY_THEME_RESOURCE_CANDIDATES_PATH.relative_to(ROOT)).replace("\\", "/"),
            "database_status": "prepared_local_migration_not_live",
            "external_review_status": (
                "source_and_theme_fit_reviewed_not_live"
                if candidate["review_status"] == "approved_guidance_v1"
                else "review_only_not_student_guidance"
            ),
        })

    merged_resources = {resource["title"].casefold(): resource for resource in legacy_resources}
    merged_resources.update({resource["title"].casefold(): resource for resource in candidate_resources})
    prepared_resources = list(merged_resources.values())

    def candidate_metadata_gaps(resources: list[dict[str, Any]], theme_key: str | None = None) -> list[str]:
        gaps: set[str] = set()
        if any(not resource.get("media_type") for resource in resources):
            gaps.add("media_type")
        if any(not resource.get("learning_level") for resource in resources):
            gaps.add("learning_level")
        if any(resource.get("sequence_order") is None for resource in resources):
            gaps.add("sequence_order")
        if any(resource.get("external_review_status") == "pending_current_link_and_item_fit_verification" for resource in resources):
            gaps.add("legacy_source_and_fit_review")
        if any(resource.get("review_status") in {"review_only", "unverified"} for resource in resources):
            gaps.add("candidate_not_student_approved")
        if theme_key and any(
            not any(
                mapping.get("theme_key") == theme_key and str(mapping.get("locator") or "").strip()
                for mapping in resource.get("mappings") or []
            )
            for resource in resources
            if resource.get("source_artifact") == str(SOCIOLOGY_THEME_RESOURCE_CANDIDATES_PATH.relative_to(ROOT)).replace("\\", "/")
        ):
            gaps.add("theme_fit_or_locator")
        return sorted(gaps)

    records: list[dict[str, Any]] = []
    legacy_programme_resources = [
        resource for resource in prepared_resources
        if resource["title"] in {
            "Sociology: Themes and Perspectives (8th edition)",
            "Sociology",
            "Introduction to Sociology 3e",
            "Introduction to Sociology (NOUN courseware)",
        }
    ]
    programme_resources = legacy_programme_resources + [
        resource for resource in candidate_resources if resource.get("programme_overview")
    ]
    records.append({
        "item_id": "Sociology:programme:overall",
        "item_key": "Sociology",
        "item_name": "Sociology programme and discipline",
        "item_type": "programme_discipline",
        "context_level": "programme",
        "context_key": "Sociology",
        "guidance_owner": "programme",
        "student_resource_count": 0,
        "resources": programme_resources,
        "duplicate_resource_urls": [],
        "resource_metadata_gaps": candidate_metadata_gaps(programme_resources),
        "runtime_resource_status": "not_seeded",
        "external_review_status": "pending_programme_level_external_enrichment",
        "terminal_disposition": None,
        "curriculum_boundary": "Programme-wide resources and discipline orientation only; curriculum courses and outcomes are not separate resource targets.",
    })
    themes = d078_sociology_programme_themes()
    candidate_open_gaps = candidate_ledger.get("open_gaps") or []
    candidate_gap_dispositions = candidate_ledger.get("gap_dispositions") or []
    dispositions_by_theme = {item["theme_key"]: item for item in candidate_gap_dispositions}
    overall_open_gate = next((gap for gap in candidate_open_gaps if gap["theme_key"] == "all_themes"), None)
    overall_disposition = dispositions_by_theme.get("all_themes")
    for theme in themes:
        theme_key = str(theme.get("themeKey") or "").strip()
        if not theme_key:
            continue
        theme_resources = [resource for resource in prepared_resources if theme_key in resource["theme_keys"]]
        theme_candidate_resources = [resource for resource in theme_resources if resource["source_id"] in {candidate["candidate_id"] for candidate in candidate_ledger.get("resources") or []}]
        theme_mappings = [
            mapping
            for resource in theme_candidate_resources
            for mapping in resource["mappings"]
            if mapping["theme_key"] == theme_key
        ]
        approved_direct_media_types = {
            resource["media_type"]
            for resource in theme_candidate_resources
            if resource["review_status"] == "approved_guidance_v1"
            and any(mapping["theme_key"] == theme_key and mapping["fit_status"] == "direct" for mapping in resource["mappings"])
        }
        fixed_bundle_gate_status = (
            "pass"
            if approved_direct_media_types & {"book", "document", "course"} and "video" in approved_direct_media_types
            else "open"
        )
        theme_open_gaps = [gap for gap in candidate_open_gaps if gap["theme_key"] == theme_key]
        theme_disposition = dispositions_by_theme.get(theme_key)
        records.append({
            "item_id": f"Sociology:theme:{theme_key}",
            "item_key": theme_key,
            "item_name": theme.get("title"),
            "item_type": "curriculum_theme_grouping",
            "context_level": "programme",
            "context_key": "Sociology",
            "guidance_owner": "programme",
            "theme_summary": theme.get("summary"),
            "course_codes": theme.get("courseCodes") or [],
            "course_anchors": theme.get("courseAnchors") or [],
            "resources": theme_resources,
            "student_resource_count": 0,
            "duplicate_resource_urls": [],
            "prepared_candidate_resource_count": len(theme_resources),
            "reviewed_candidate_resource_count": len(theme_candidate_resources),
            "theme_fit_status_counts": dict(sorted(Counter(mapping["fit_status"] for mapping in theme_mappings).items())),
            "candidate_media_type_counts": dict(sorted(Counter(resource["media_type"] for resource in theme_candidate_resources).items())),
            "candidate_learning_level_counts": dict(sorted(Counter(resource["learning_level"] for resource in theme_candidate_resources).items())),
            "fixed_bundle_gate_status": fixed_bundle_gate_status,
            "resource_metadata_gaps": candidate_metadata_gaps(theme_resources, theme_key),
            "runtime_resource_status": "not_seeded",
            "external_review_status": (
                "candidate_source_and_fit_reviewed_not_live; theme_gap_open"
                if theme_open_gaps else
                "candidate_bundle_passes_fixed_14_theme_gate_not_live"
                if fixed_bundle_gate_status == "pass" else
                "candidate_bundle_missing_required_direct_text_or_video"
            ),
            "terminal_disposition": theme_disposition,
            "curriculum_boundary": "Theme is the resource-enrichment target; its already-classified courses/outcomes remain supporting anchors, not separate resource rows.",
        })
    theme_candidate_coverage = {}
    for record in records[1:]:
        theme_key = record["item_key"]
        gaps = [gap for gap in candidate_open_gaps if gap["theme_key"] == theme_key]
        theme_candidate_coverage[theme_key] = {
            "prepared_resource_count": record["prepared_candidate_resource_count"],
            "reviewed_candidate_resource_count": record["reviewed_candidate_resource_count"],
            "fit_status_counts": record["theme_fit_status_counts"],
            "media_type_counts": record["candidate_media_type_counts"],
            "learning_level_counts": record["candidate_learning_level_counts"],
            "fixed_bundle_gate_status": record["fixed_bundle_gate_status"],
            "open_gaps": gaps,
            "terminal_disposition": dispositions_by_theme.get(theme_key),
            "overall_gate_open": overall_open_gate,
        }

    candidate_mappings = [mapping for resource in candidate_resources for mapping in resource["mappings"]]
    resource_layer = {
        "legacy_source_artifact": str(SOCIOLOGY_THEME_RESOURCE_AUDIT_PATH.relative_to(ROOT)).replace("\\", "/"),
        "legacy_theme_seed_artifact": str(SOCIOLOGY_THEME_RESOURCE_SQL_PATH.relative_to(ROOT)).replace("\\", "/"),
        "candidate_seed_artifact": str(SOCIOLOGY_THEME_RESOURCE_CANDIDATES_PATH.relative_to(ROOT)).replace("\\", "/"),
        "legacy_matrix_reviewed_on": theme_resource_audit.get("reviewed_on"),
        "candidate_reviewed_on": candidate_ledger.get("audit_date"),
        "legacy_matrix_status": theme_resource_audit.get("status"),
        "active_theme_count": theme_resource_audit.get("active_theme_count"),
        "legacy_matrix_theme_row_count": theme_resource_audit.get("matrix_theme_row_count"),
        "legacy_matrix_url_count": theme_resource_audit.get("matrix_url_count"),
        "legacy_matrix_urls": theme_resource_audit.get("matrix_urls") or [],
        "legacy_reading_count": len(legacy_resources),
        "reviewed_candidate_resource_count": len(candidate_resources),
        "merged_unique_prepared_resource_count": len(prepared_resources),
        "candidate_theme_mapping_count": len(candidate_mappings),
        "candidate_mapping_counts_by_media_type": dict(sorted(Counter(resource["media_type"] for resource in candidate_resources for _ in resource["mappings"]).items())),
        "candidate_mapping_counts_by_learning_level": dict(sorted(Counter(resource["learning_level"] for resource in candidate_resources for _ in resource["mappings"]).items())),
        "candidate_mapping_counts_by_fit_status": dict(sorted(Counter(mapping["fit_status"] for mapping in candidate_mappings).items())),
        "candidate_mapping_counts_by_review_status": dict(sorted(Counter(resource["review_status"] for resource in candidate_resources for _ in resource["mappings"]).items())),
        "open_gap_count": len(candidate_open_gaps),
        "open_theme_gap_count": sum(gap["theme_key"] != "all_themes" for gap in candidate_open_gaps),
        "terminal_disposition_count": len(candidate_gap_dispositions),
        "theme_closeout_target_count": candidate_ledger.get("theme_closeout_target_count"),
        "theme_bundle_closed_count": sum(record["fixed_bundle_gate_status"] == "pass" for record in records if record.get("item_type") == "curriculum_theme_grouping"),
        "theme_gap_terminal_count": sum(theme_key in dispositions_by_theme for theme_key in candidate_ledger.get("theme_keys") or []),
        "theme_gap_resolved_count": sum(dispositions_by_theme.get(theme_key, {}).get("status") == "resolved" for theme_key in candidate_ledger.get("theme_keys") or []),
        "theme_gap_dispositioned_count": sum(dispositions_by_theme.get(theme_key, {}).get("status") == "dispositioned" for theme_key in candidate_ledger.get("theme_keys") or []),
        "theme_gate_open_count": sum(record["fixed_bundle_gate_status"] != "pass" for record in records if record.get("item_type") == "curriculum_theme_grouping"),
        "deferred_enrichment_backlog_count": len(candidate_ledger.get("deferred_enrichment_backlog") or []),
        "gap_dispositions": candidate_gap_dispositions,
        "overall_gate_status": "open" if overall_open_gate else overall_disposition["status"] if overall_disposition else "missing",
        "coverage_state": candidate_ledger.get("coverage_state"),
        "theme_candidate_coverage": theme_candidate_coverage,
        "legacy_matrix_coverage_pass": theme_resource_audit.get("coverage_pass"),
        "live_runtime_resource_count": 0,
        "provenance_limit": "The local candidate ledger determines whether the finite theme audit is open or closed and records direct links, selected locators, fit status, media type, learning level and review status. This census does not independently re-fetch links or establish live database deployment; course/outcome rows are theme-fit anchors only.",
    }
    return records, resource_layer


def _course_outcome_resource_targets_legacy() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    with gzip.open(SOCIOLOGY_CURRICULUM_PATH, "rt", encoding="utf-8") as source:
        curriculum = json.load(source)
    with gzip.open(SOCIOLOGY_THEME_RESOURCE_AUDIT_PATH, "rt", encoding="utf-8") as source:
        theme_resource_audit = json.load(source)
    records: list[dict[str, Any]] = []
    courses = curriculum.get("programme", {}).get("courses", [])
    for course in courses:
        course_code = str(course.get("code") or "").strip()
        course_id = f"Sociology:course:{course_code}"
        outcomes = course.get("outcomes") or []
        records.append({
            "item_id": course_id,
            "item_key": course_code,
            "item_name": course.get("title"),
            "item_type": "course",
            "context_level": "programme",
            "context_key": "Sociology",
            "guidance_owner": "programme",
            "course_level": course.get("level"),
            "course_summary": course.get("contentSummary"),
            "course_source_locator": course.get("sourceLocator"),
            "outcome_ids": [row.get("outcomeId") for row in outcomes if row.get("outcomeId")],
            "curriculum_source_state": course.get("sourceState") or "source_backed_contract",
            "student_resource_count": 0,
            "resources": [],
            "resource_metadata_gaps": ["course_specific_resource_links_not_yet_reconciled"],
            "external_review_status": "pending_course_and_outcome_specific_resource_enrichment",
            "terminal_disposition": None,
        })
        for outcome in outcomes:
            outcome_id = str(outcome.get("outcomeId") or "").strip()
            if not outcome_id:
                continue
            records.append({
                "item_id": f"{course_id}:outcome:{outcome_id.rsplit(':', 1)[-1]}",
                "item_key": outcome_id,
                "item_name": outcome.get("studentText") or outcome.get("sourceText"),
                "item_type": "curriculum_outcome",
                "context_level": "programme",
                "context_key": "Sociology",
                "guidance_owner": "programme",
                "course_id": course_id,
                "course_code": course_code,
                "course_title": course.get("title"),
                "course_level": course.get("level"),
                "source_text": outcome.get("sourceText"),
                "student_text": outcome.get("studentText"),
                "source_locator": outcome.get("sourceLocator") or course.get("sourceLocator"),
                "curriculum_source_state": outcome.get("dataState") or "source_backed_contract",
                "student_resource_count": 0,
                "resources": [],
                "resource_metadata_gaps": ["outcome_specific_resource_links_not_yet_reconciled"],
                "external_review_status": "pending_course_and_outcome_specific_resource_enrichment",
                "terminal_disposition": None,
            })
    for ability in (curriculum.get("programmeAbilities") or {}).get("rows", []):
        ability_id = str(ability.get("abilityId") or "").strip()
        if not ability_id:
            continue
        records.append({
            "item_id": f"Sociology:programme-ability:{ability_id}",
            "item_key": ability_id,
            "item_name": ability.get("displayTitle") or ability.get("studentText"),
            "item_type": "programme_ability",
            "context_level": "programme",
            "context_key": "Sociology",
            "guidance_owner": "programme",
            "source_text": ability.get("sourceText"),
            "student_text": ability.get("studentText"),
            "source_locator": ability.get("sourceLocator"),
            "curriculum_source_state": ability.get("dataState") or "source_backed_contract",
            "student_resource_count": 0,
            "resources": [],
            "resource_metadata_gaps": ["programme_ability_resource_links_not_yet_reconciled"],
            "external_review_status": "pending_programme_ability_resource_enrichment",
            "terminal_disposition": None,
        })
    themes = d078_sociology_programme_themes()
    for theme in themes:
        theme_key = str(theme.get("themeKey") or "").strip()
        if not theme_key:
            continue
        records.append({
            "item_id": f"Sociology:theme:{theme_key}",
            "item_key": theme_key,
            "item_name": theme.get("title"),
            "item_type": "curriculum_theme_grouping",
            "context_level": "programme",
            "context_key": "Sociology",
            "guidance_owner": "programme",
            "course_codes": theme.get("courseCodes") or [],
            "course_anchors": theme.get("courseAnchors") or [],
            "student_resource_count": 0,
            "resources": [],
            "resource_metadata_gaps": ["theme_to_reading_resource_assignments_not_reconciled_in_local_runtime_projection"],
            "external_review_status": "pending_theme_resource_and_course_anchor_reconciliation",
            "terminal_disposition": None,
        })
    resource_layer = {
        "source_artifact": str(SOCIOLOGY_THEME_RESOURCE_AUDIT_PATH.relative_to(ROOT)).replace("\\", "/"),
        "reviewed_on": theme_resource_audit.get("reviewed_on"),
        "status": theme_resource_audit.get("status"),
        "active_theme_count": theme_resource_audit.get("active_theme_count"),
        "matrix_theme_row_count": theme_resource_audit.get("matrix_theme_row_count"),
        "matrix_url_count": theme_resource_audit.get("matrix_url_count"),
        "matrix_urls": theme_resource_audit.get("matrix_urls") or [],
        "coverage_pass": theme_resource_audit.get("coverage_pass"),
        "provenance_limit": "Historical local theme-resource coverage only; URL-to-course/outcome mapping, current link reachability, and live database state are not proven by this artifact.",
    }
    return records, resource_layer


def build_ledger() -> dict[str, Any]:
    master = _read(MASTER_PATH)
    records: list[dict[str, Any]] = []
    records.extend(
        _item_record(item, context_level="domain", context_key="D078", owner="domain")
        for item in d078_domain_context_items()
    )
    for area in master.get("areas", []):
        area_id = area.get("area_id")
        if not area_id:
            continue
        records.extend(
            _item_record(item, context_level="area", context_key=str(area_id), owner="area")
            for item in d078_area_context_items(str(area_id))
        )
    owner_names = sorted({
        str(owner).strip()
        for row in master.get("role_item_reconciliation", {}).get("records", [])
        if row.get("approval_status") == "approved" and row.get("student_visibility") == "approved"
        for owner in (row.get("role_snapshot_reconciliation") or {}).get("current_area_routed_role_owners") or []
        if str(owner).strip()
    })
    for owner_name in owner_names:
        context_key = f"D078|{owner_name.casefold()}"
        records.extend(
            _item_record(item, context_level="role", context_key=context_key, owner="role")
            for item in d078_role_context_items(context_key)
        )
    programme_records, programme_resource_layer = _programme_records()
    records.extend(programme_records)
    records.sort(key=lambda row: (row["context_level"], row["context_key"].casefold(), row["item_id"].casefold()))
    counts = Counter(row["context_level"] for row in records)
    route_graph, route_graph_source_path = load_latest_d078_route_graph(ROUTE_GRAPH_PATH, ROUTE_GRAPH_GZ_PATH)
    apply_domain_introduction_resource_enrichment(route_graph)
    apply_domain_item_resource_enrichment(route_graph)
    apply_domain_methods_resource_enrichment(route_graph)
    apply_domain_methods_resource_enrichment(route_graph, D078_DOMAIN_METHODS_BATCH_TWO_PATH)
    apply_domain_methods_resource_enrichment(route_graph, D078_DOMAIN_METHODS_BATCH_THREE_PATH)
    apply_domain_methods_resource_enrichment(route_graph, D078_DOMAIN_METHODS_BATCH_FOUR_PATH)
    apply_domain_methods_resource_enrichment(route_graph, D078_DOMAIN_METHODS_BATCH_FIVE_PATH)
    domain_item_target = domain_item_resource_closure_summary()
    domain_methods_target = domain_methods_resource_closure_summary()
    domain_methods_batch_two_target = domain_methods_resource_closure_summary(D078_DOMAIN_METHODS_BATCH_TWO_PATH)
    domain_methods_batch_three_target = domain_methods_resource_closure_summary(D078_DOMAIN_METHODS_BATCH_THREE_PATH)
    domain_methods_batch_four_target = domain_methods_resource_closure_summary(D078_DOMAIN_METHODS_BATCH_FOUR_PATH)
    domain_methods_batch_five_target = domain_methods_resource_closure_summary(D078_DOMAIN_METHODS_BATCH_FIVE_PATH)
    domain_description_sql = DOMAIN_ORIENTATION_MIGRATION_PATH.read_text(encoding="utf-8")
    domain_introduction_target = _domain_introduction_resource_target(
        route_graph,
        _domain_description_from_migration(domain_description_sql),
        route_graph_source_path,
    )
    duplicate_graph_node_records = sum(count - 1 for count in Counter(str(node.get("id")) for node in route_graph.get("nodes") or [] if isinstance(node, dict) and node.get("id")).values())
    duplicate_graph_edge_records = sum(count - 1 for count in Counter(str(edge.get("id")) for edge in route_graph.get("edges") or [] if isinstance(edge, dict) and edge.get("id")).values())
    return {
        "artifact_type": "d078_canonical_learning_resource_coverage_reference",
        "artifact_id": OUTPUT_PATH.stem,
        "audit_date": date.today().isoformat(),
        "source_artifact": str(MASTER_PATH.relative_to(ROOT)).replace("\\", "/"),
        "source_reviewed_on": master.get("reviewed_on"),
        "scope": "Reference census of canonical local D078 programme/domain/area/role items, Sociology overall and its 14 themes, plus the two fixed domain-introduction targets. The focused 2026-11-24 domain inventory supersedes the older domain denominator. Sociology candidate resources are reported separately from live runtime links. Prose fields are context only and are not enumerated as resource targets.",
        "method_limit": "This local reference does not verify external URL reachability, item-resource fit, current access terms, video captions, or live Supabase state. Use stable canonical learning-item IDs and the focused frozen inventory for active closure. This artifact does not enumerate explanation strings as resource gaps.",
        "counts": {
            "reference_projection_records_by_context": dict(sorted(counts.items())),
            "reference_projection_record_count": len(records),
            "sociology_programme_records": len(programme_records),
            "sociology_programme_overall_targets": sum(row["item_type"] == "programme_discipline" for row in programme_records),
            "sociology_programme_themes": sum(row["item_type"] == "curriculum_theme_grouping" for row in programme_records),
            "reference_projection_records_without_learning_link": sum(row["student_resource_count"] == 0 for row in records),
            "reference_projection_records_with_resource_metadata_gaps": sum(bool(row["resource_metadata_gaps"]) for row in records),
            "reference_projection_records_with_duplicate_resource_urls": sum(bool(row["duplicate_resource_urls"]) for row in records),
            "reference_projection_link_count": sum(row["student_resource_count"] for row in records),
            "prepared_sociology_candidate_resources": programme_resource_layer["reviewed_candidate_resource_count"],
            "prepared_sociology_theme_resource_mappings": programme_resource_layer["candidate_theme_mapping_count"],
            "prepared_sociology_open_resource_gaps": programme_resource_layer["open_gap_count"],
            "sociology_theme_closeout_target_count": programme_resource_layer["theme_closeout_target_count"],
            "sociology_theme_bundle_closed_count": programme_resource_layer["theme_bundle_closed_count"],
            "sociology_theme_gate_open_count": programme_resource_layer["theme_gate_open_count"],
            "sociology_theme_gap_terminal_count": programme_resource_layer["theme_gap_terminal_count"],
            "sociology_theme_gap_resolved_count": programme_resource_layer["theme_gap_resolved_count"],
            "sociology_theme_gap_dispositioned_count": programme_resource_layer["theme_gap_dispositioned_count"],
            "sociology_deferred_enrichment_backlog_count": programme_resource_layer["deferred_enrichment_backlog_count"],
            "d078_domain_introduction_target_count": domain_introduction_target["target_count"],
            "d078_domain_introduction_closure_target_count": domain_introduction_target["closure_target_count"],
            "d078_domain_introduction_resource_count": domain_introduction_target["unique_resource_count"],
            "d078_domain_introduction_targets_without_bundle": domain_introduction_target["targets_without_bundle"],
            "d078_domain_item_enrichment_target_count": domain_item_target["target_count"],
            "d078_domain_item_enrichment_closure_target_count": domain_item_target["closure_target_count"],
            "d078_domain_item_enrichment_resource_count": domain_item_target["resource_count"],
            "d078_domain_methods_enrichment_target_count": domain_methods_target["target_count"],
            "d078_domain_methods_enrichment_closure_target_count": domain_methods_target["closure_target_count"],
            "d078_domain_methods_enrichment_resource_count": domain_methods_target["resource_count"],
            "d078_domain_methods_enrichment_resource_attachment_count": domain_methods_target["resource_attachment_count"],
            "d078_domain_methods_batch_two_target_count": domain_methods_batch_two_target["target_count"],
            "d078_domain_methods_batch_two_closure_target_count": domain_methods_batch_two_target["closure_target_count"],
            "d078_domain_methods_batch_two_resource_count": domain_methods_batch_two_target["resource_count"],
            "d078_domain_methods_batch_two_resource_attachment_count": domain_methods_batch_two_target["resource_attachment_count"],
            "d078_domain_methods_batch_three_target_count": domain_methods_batch_three_target["target_count"],
            "d078_domain_methods_batch_three_closure_target_count": domain_methods_batch_three_target["closure_target_count"],
            "d078_domain_methods_batch_three_resource_count": domain_methods_batch_three_target["resource_count"],
            "d078_domain_methods_batch_three_resource_attachment_count": domain_methods_batch_three_target["resource_attachment_count"],
            "d078_domain_methods_batch_four_target_count": domain_methods_batch_four_target["target_count"],
            "d078_domain_methods_batch_four_closure_target_count": domain_methods_batch_four_target["closure_target_count"],
            "d078_domain_methods_batch_four_resource_count": domain_methods_batch_four_target["resource_count"],
            "d078_domain_methods_batch_four_resource_attachment_count": domain_methods_batch_four_target["resource_attachment_count"],
            "d078_domain_methods_batch_five_target_count": domain_methods_batch_five_target["target_count"],
            "d078_domain_methods_batch_five_closure_target_count": domain_methods_batch_five_target["closure_target_count"],
            "d078_domain_methods_batch_five_resource_count": domain_methods_batch_five_target["resource_count"],
            "d078_domain_methods_batch_five_resource_attachment_count": domain_methods_batch_five_target["resource_attachment_count"],
            "resources_missing_learning_level": sum(not resource.get("learning_level") for row in records for resource in row["resources"]),
            "resources_missing_locator": sum(not resource.get("locator") for row in records for resource in row["resources"]),
            "resources_missing_explicit_media_type": sum(not resource.get("media_type") for row in records for resource in row["resources"]),
            "duplicate_route_graph_node_records_with_same_id": duplicate_graph_node_records,
            "duplicate_route_graph_edge_records_with_same_id": duplicate_graph_edge_records,
        },
        "sociology_programme_theme_resource_layer": programme_resource_layer,
        "d078_domain_introduction_resource_target": domain_introduction_target,
        "d078_domain_item_resource_target": domain_item_target,
        "d078_domain_methods_resource_target": domain_methods_target,
        "d078_domain_methods_batch_two_resource_target": domain_methods_batch_two_target,
        "d078_domain_methods_batch_three_resource_target": domain_methods_batch_three_target,
        "d078_domain_methods_batch_four_resource_target": domain_methods_batch_four_target,
        "d078_domain_methods_batch_five_resource_target": domain_methods_batch_five_target,
        "route_graph_source": {
            "source_artifact": str(route_graph_source_path.relative_to(ROOT)).replace("\\", "/"),
            "schema_version": route_graph.get("schema_version"),
            "node_count": len(route_graph.get("nodes") or []),
            "edge_count": len(route_graph.get("edges") or []),
            "method_area_route_count": len(route_graph.get("method_area_routes") or []),
            "method_area_role_route_count": len(route_graph.get("method_area_role_routes") or []),
            "coverage_limit": "Node and edge structure supports item ownership and route tracing; prose fields and compound route copy are not separate resource targets.",
        },
        "records": records,
    }


if __name__ == "__main__":
    ledger = build_ledger()
    OUTPUT_PATH.write_text(json.dumps(ledger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(OUTPUT_PATH), "counts": ledger["counts"]}, indent=2))
