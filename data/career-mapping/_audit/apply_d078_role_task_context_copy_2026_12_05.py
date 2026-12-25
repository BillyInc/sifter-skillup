"""Give shared D078 role-learning items task-specific student copy.

The graph stores one canonical item node that may appear in several role/task
contexts. This pass adds copy keyed by the already reviewed role-task edge so
the journey can explain the same item differently for the selected work.
It changes prose only: IDs, evidence, ownership, item lanes, selection,
requirements, role fit and routes are asserted unchanged.
"""
from __future__ import annotations

import collections
import gzip
import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
UI = ROOT / "src/data/d078MethodAwareUiData.json"
REPORT_JSON = ROOT / "data/career-mapping/_audit/D078_ROLE_TASK_CONTEXT_COPY_REPAIR_2026_12_05.json"
REPORT_MD = ROOT / "docs/manual-review/D078_ROLE_TASK_CONTEXT_COPY_REPAIR_2026_12_05.md"
AS_OF = "2026-12-06"

ROLE_TASK_FOCUS = {
    "anthropologist": "interpreting human cultures and social organisation in context",
    "archaeologist": "recording and interpreting material evidence of past human activity",
    "behavioural scientist": "studying behaviour in social settings",
    "business economics researcher": "researching markets, firms and economic strategy",
    "criminologist": "investigating social conditions related to crime and justice",
    "demographer": "analysing population composition and change",
    "economic adviser": "interpreting economic evidence for decisions",
    "economic development coordinator": "coordinating evidence-informed local development",
    "economic policy officer": "analysing economic conditions and policy options",
    "economist": "analysing economic data, patterns and forecasts",
    "genealogist": "tracing family relationships and life events through records",
    "geographer": "interpreting places and spatial patterns",
    "media scientist": "studying media use, institutions and audience responses",
    "political scientist": "studying political systems, institutions and behaviour",
    "social work researcher": "researching social issues and service practice",
    "sociologist": "studying social interaction, groups and institutions",
    "statistician": "applying statistical methods and explaining uncertainty",
    "tax policy analyst": "analysing tax rules and revenue effects",
    "thanatology researcher": "studying death, bereavement and related practices",
}

# These concise actions replace a blanket provenance sentence in shared role
# records. They summarize each item's existing reviewed student definition;
# they do not add skills, change fit or elevate an existing learning lane.
ITEM_ACTIONS = {
    "role-item:1:history-optional": "placing an event or record in its dated social context",
    "role-item:2:financial-forecasting-optional": "estimating a defined future quantity from stated data and assumptions",
    "role-item:3:interview-techniques-optional": "planning and documenting an ethical, question-led conversation",
    "role-item:4:social-network-analysis-optional": "defining social units and ties, then interpreting network patterns",
    "role-item:5:sociology-optional": "using social concepts to examine relations, institutions or change",
    "role-item:6:spatial-planning-optional": "comparing how activities and infrastructure are distributed across places",
    "role-item:7:journalism-optional": "gathering, checking and communicating attributed information",
    "role-item:8:multidisciplinary-research-optional": "integrating more than one discipline's methods or concepts",
    "role-item:9:politics-essential": "identifying the political actors, rules and institutions relevant to a question",
    "role-item:10:project-management-optional": "scoping a bounded project, planning responsibilities and tracking deliverables",
    "role-item:11:religious-studies-optional": "comparing religious traditions, institutions, texts or lived practices",
    "role-item:12:statistics-optional": "describing data and stating uncertainty around estimates",
    "role-item:13:analyse-market-financial-trends-essential": "comparing specified market or financial indicators over a defined period",
    "role-item:14:anthropology-optional": "interpreting human social life and cultural meaning in context",
    "role-item:15:apply-statistical-analysis-techniques-essential": "choosing an analysis procedure justified by the design, data and assumptions",
    "role-item:16:archaeology-optional": "interpreting material remains alongside their location and provenance",
    "role-item:17:business-analysis-essential": "clarifying a decision problem, stakeholder needs and possible options",
    "role-item:18:business-management-principles-essential": "examining how organisations coordinate people, resources and operations",
    "role-item:19:communication-studies-essential": "examining messages, channels, audiences and effects in context",
    "role-item:20:company-policies-essential": "checking the current named policy that governs a bounded work decision",
    "role-item:21:consider-economic-criteria-in-decision-making-essential": "comparing feasible choices by costs, benefits and distributional effects",
    "role-item:22:develop-economic-policies-essential": "forming policy options from a defined problem, evidence and public objective",
    "role-item:23:develop-organisational-policies-essential": "translating an organisational objective and legal duties into an accountable rule",
    "role-item:24:environmental-economics-optional": "comparing incentives, costs and benefits while stating valuation limits",
    "role-item:25:european-integration-optional": "examining European institutions and integration processes for a defined period",
    "role-item:26:gather-data-essential": "collecting evidence with a suitable method and documenting source and quality",
    "role-item:27:international-business-optional": "comparing cross-border markets, operations and institutional conditions",
    "role-item:28:maintain-relations-with-local-representatives-essential": "recording consultation, perspectives and agreed follow-up transparently",
    "role-item:29:maintain-relationships-with-government-agencies-essential": "coordinating with named agencies and tracking requests and responsibilities",
    "role-item:30:mathematical-economics-essential": "representing economic choices mathematically and deriving results under stated assumptions",
    "role-item:31:media-law-optional": "identifying legal constraints for a defined media activity and jurisdiction",
    "role-item:32:media-studies-essential": "analysing media institutions, forms, content or audiences with a stated sample",
    "role-item:33:organisational-policies-essential": "identifying a policy's owner, scope and current version before applying it",
    "role-item:34:osteology-optional": "describing skeletal material only within qualified, permitted research",
    "role-item:35:paleography-optional": "transcribing historical handwriting and marking uncertain readings",
    "role-item:36:policy-analysis-optional": "assessing a policy problem, options, evidence, implementation and likely effects",
    "role-item:37:political-science-optional": "applying political concepts to a defined institution, behaviour or process",
    "role-item:38:politics-optional": "contextualising authority and collective decisions in a bounded inquiry",
    "role-item:39:public-finance-essential": "analysing how public revenue, spending, debt or budgets affect objectives",
    "role-item:40:quantitative-analysis-optional": "using numerical data and suitable procedures to answer a bounded question",
    "role-item:41:research-design-optional": "linking a question to its population, evidence, design, collection and analysis",
    "role-item:42:sanskrit-optional": "reading a Sanskrit source only when the defined task requires it and a competent reader can check it",
    "role-item:43:scientific-modelling-essential": "representing a process with explicit variables and checking the model's behaviour",
    "role-item:44:scientific-research-methodology-optional": "explaining how a question, assumptions, evidence and methods fit together",
    "role-item:45:social-sciences-optional": "using concepts from a relevant social-science discipline to frame a bounded question",
    "role-item:46:strategic-planning-essential": "turning longer-term goals into priorities, measures and review points",
    "role-item:47:surveying-optional": "measuring spatial positions or features with documented accuracy and datum",
    "role-item:48:tax-legislation-essential": "locating the applicable tax provision for a specified issue, date and jurisdiction",
    "role-item:49:types-of-media-essential": "classifying media forms and comparing their audiences, ownership and evidence",
    "role-item:50:urban-planning-optional": "comparing plans for land use, services or infrastructure with observed access or outcomes",
    "role-item:51:use-data-processing-techniques-essential": "cleaning and transforming a dataset while preserving the original and logging changes",
    "role-item:52:write-research-proposals-optional": "setting out the research problem, questions, methods, ethics, resources and risks",
    "role-item:53:accounting-techniques-optional": "reading specified accounts for a bounded policy question and stating their period and scope",
    "role-item:54:action-research-essential": "planning and revising an inquiry with affected participants or practitioners",
    "role-item:56:advise-legislators-essential": "preparing a balanced brief on evidence, options, effects and uncertainty",
    "role-item:57:advise-on-legislative-acts-essential": "summarising an enacted provision relevant to a development task without giving legal advice",
    "role-item:58:algorithms-optional": "specifying and testing a computational procedure for a bounded statistical task",
}

INTERNAL_COPY_MARKERS = (
    "the role occurrence is provenance",
    "occurrence roles remain provenance",
    "role-list association is retained as provenance",
    "the role evidence is used to test the output context",
    "current role-task records:",
    "role-record task evidence excerpt:",
    "authoritative task/profile sources:",
    "not proven by item identity alone",
)
GENERIC_PROVENANCE_PREFIX = "the item may support the recorded role work only when"
AUDIT_TRAIL_MARKERS = INTERNAL_COPY_MARKERS

ROLE_OUTPUT_OVERRIDES = {
    "role-item:100:maintain-relations-with-local-representatives-optional": (
        "a consultation log that records who was contacted, when, what perspective or evidence they offered, how it bears on the economic question, and any unresolved caveats; note when suitable published data is sufficient",
        "economic_adviser_task_specific_consultation_output",
    ),
    "role-item:59:analyse-legislation-essential": (
        "a dated historical-context note that names the jurisdiction and source record, quotes or summarizes only the relevant provision, and explains what it can establish for the family-history question",
        "bounded_historical_legal_context",
    ),
    "role-item:93:company-policies-essential": (
        "a short note naming the specific policy and version, the organizational decision it governs, and what the available evidence can and cannot establish",
        "bounded_policy_context",
    ),
    "role-item:111:interpret-pedigree-charts-essential": (
        "a sourced pedigree that records reported biological relationships and any trait information in scope, marks missing or uncertain information, and separates documentary claims from possible inheritance patterns",
        "NHGRI_pedigree_definition_and_limited_genealogy_context",
    ),
}

ITEM_USE_OVERRIDES = {
    "role-item:100:maintain-relations-with-local-representatives-optional": (
        "consulting local scientific, economic or civil-society representatives when their knowledge or evidence is relevant to an economic question, then checking how it fits with the other evidence"
    ),
    "role-item:93:company-policies-essential": (
        "checking a named, current company policy only when it governs the economic decision being analysed"
    ),
    "role-item:111:interpret-pedigree-charts-essential": (
        "reading a family diagram that shows biological relationships across generations and may mark a trait or condition to illustrate possible inheritance patterns"
    ),
}

PEDIGREE_SOURCE_ID = "src:nhgri-pedigree-glossary-2026-12-05"
PEDIGREE_SOURCE_URL = "https://www.genome.gov/genetics-glossary/Pedigree"


def apply_curated_item_copy_fixes(graph: dict[str, Any], nodes: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """Apply narrowly sourced corrections for internal/ambiguous item copy."""
    node = nodes.get("role-item:111:interpret-pedigree-charts-essential")
    if not node:
        raise ValueError("Expected pedigree-chart learning item is missing")
    meaning = (
        "A pedigree chart lays out biological relationships across generations and can mark a trait or health condition "
        "to show a possible pattern of inheritance. In genealogy, use this specialized chart only when a biological "
        "or inheritance question is in scope; it is not a general family tree or proof of legal relationships."
    )
    why = (
        "It can help a genealogist interpret a biological family-history question when inherited traits are relevant, "
        "while keeping reported relationships and uncertain information clearly marked."
    )
    use = (
        "Use it only for a biological or inheritance question. Do not use a pedigree to diagnose a condition, "
        "establish legal parentage, or replace documentary family-history evidence; seek qualified genetic guidance "
        "if the interpretation could affect health decisions."
    )
    output = (
        "A sourced pedigree that records reported biological relationships and any trait information in scope, "
        "marks missing or uncertain information, and separates documentary claims from possible inheritance patterns."
    )
    for field in ("meaning", "plain_language_meaning", "what_it_is"):
        node[field] = meaning
    node["why_it_matters"] = why
    node["contextual_use"] = use
    node["role_application"] = use
    node["learner_output"] = output
    node["task_output"] = output
    node["source_refs"] = sorted(set(node.get("source_refs") or []) | {PEDIGREE_SOURCE_URL})
    locator = "Definition: a pedigree diagrams a trait or health condition through family generations and shows family relationships when available."
    node["source_locators"] = list(dict.fromkeys([*(node.get("source_locators") or []), f"NHGRI, Pedigree glossary: {locator} {PEDIGREE_SOURCE_URL}"]))
    contract = node.get("role_item_contract") or {}
    contract["plain_language_meaning"] = meaning
    contract["role_application"] = use
    contract["task_output"] = output
    evidence = contract.setdefault("evidence", [])
    evidence = [r for r in evidence if r.get("url") != PEDIGREE_SOURCE_URL]
    evidence.append({
        "source": "National Human Genome Research Institute (NHGRI), Pedigree glossary",
        "url": PEDIGREE_SOURCE_URL,
        "locator": locator,
        "supports": "A pedigree is a family chart used to show relationships across generations and, when available, whether family members have a trait or condition of interest.",
        "limits": "This source supports the genetics meaning of pedigree; it does not establish that genetic interpretation is a general genealogist duty or grant clinical authority.",
        "access_date": AS_OF,
        "scope": "global_definition_source",
        "evidence_kind": "item_definition_and_context_limit",
    })
    contract["evidence"] = evidence
    contract["resolved_source_urls"] = sorted(set(contract.get("resolved_source_urls") or []) | {PEDIGREE_SOURCE_URL})
    node["role_item_contract"] = contract
    registry = graph.setdefault("external_source_registry", {})
    registry[PEDIGREE_SOURCE_ID] = {
        "title": "NHGRI: Pedigree glossary",
        "url": PEDIGREE_SOURCE_URL,
        "supports": "Defines a pedigree as a diagram of a trait or health condition through family generations, showing relationships among family members and trait status when available.",
        "limits": "Supports the genetics meaning, not a general genealogy role duty or clinical authority.",
        "accessed_on": AS_OF,
    }
    pedigree_fix = {
        "item_id": node["id"],
        "source_id": PEDIGREE_SOURCE_ID,
        "source_url": PEDIGREE_SOURCE_URL,
        "fields_rewritten": ["meaning", "plain_language_meaning", "what_it_is", "why_it_matters", "contextual_use", "role_application", "learner_output", "task_output"],
        "role_fit_or_lane_changed": False,
    }
    representative_item = nodes.get("role-item:100:maintain-relations-with-local-representatives-optional")
    if not representative_item:
        raise ValueError("Expected local-representative learning item is missing")
    representative_meaning = (
        "Maintain professional relationships with local scientific, economic and civil-society representatives, "
        "and draw on their knowledge when it is relevant to the question."
    )
    representative_why = (
        "For economic advice, local representatives can add context or evidence about a place or group. "
        "Their views are one input and should be considered alongside relevant data."
    )
    representative_use = (
        "When local perspectives matter to the economic question, record who was consulted, when, what they "
        "contributed and any unresolved caveats. Use suitable published data when it answers the question without new consultation."
    )
    representative_output = (
        "A consultation log recording who was contacted, when, what perspective or evidence they offered, how it bears on the "
        "economic question, and any unresolved caveats; note when suitable published data is sufficient."
    )
    for field in ("meaning", "plain_language_meaning", "what_it_is"):
        representative_item[field] = representative_meaning
    representative_item["why_it_matters"] = representative_why
    representative_item["contextual_use"] = representative_use
    representative_item["role_application"] = representative_use
    representative_item["learner_output"] = representative_output
    representative_item["task_output"] = representative_output
    representative_contract = representative_item.get("role_item_contract") or {}
    representative_contract["plain_language_meaning"] = representative_meaning
    representative_contract["role_application"] = representative_use
    representative_contract["task_output"] = representative_output
    representative_item["role_item_contract"] = representative_contract
    representative_fix = {
        "item_id": representative_item["id"],
        "source_ids": [
            "external:http://data.europa.eu/esco/skill/1ad823ab-5eb5-4377-a24a-d3deca1f7bfd",
            "external:https://data.europa.eu/esco/skill/1ad823ab-5eb5-4377-a24a-d3deca1f7bfd",
        ],
        "fields_rewritten": ["meaning", "plain_language_meaning", "what_it_is", "why_it_matters", "contextual_use", "role_application", "learner_output", "task_output"],
        "role_fit_or_lane_changed": False,
    }
    return [pedigree_fix, representative_fix]


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json_atomic(path: Path, value: Any, *, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            json.dump(value, stream, ensure_ascii=False, separators=(",", ":") if compact else None)
            stream.write("\n")
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def atomic_bytes(path: Path, data: bytes) -> None:
    fd, tmp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def clean_student_definition(node: dict[str, Any]) -> str:
    text = str(node.get("meaning") or node.get("plain_language_meaning") or "").strip()
    text = re.sub(r"^In professional terms, this item concerns\s+", "", text, flags=re.I)
    text = re.sub(r"^ESCO(?:\s+\w+)? URI\s+[^;]+;\s*(?:saved definition:\s*)?", "", text, flags=re.I)
    text = re.sub(r"^ESCO URI\s+[^;]+;\s*", "", text, flags=re.I)
    text = re.sub(r"\s+", " ", text).strip()
    return text.rstrip(".; ")


def role_specific_output(
    item: dict[str, Any], role_label: str, roles: dict[str, dict[str, Any]]
) -> tuple[str, str]:
    """Prefer the reviewed output for this role from the item reconciliation.

    Multi-role items store role-specific task/output clauses in
    role_task_basis. Extracting the selected role's clause prevents one
    generic artifact from being repeated across otherwise different routes.
    """
    contract = item.get("role_item_contract") or {}
    basis = str(contract.get("role_task_basis") or item.get("role_task_basis") or "")
    role_labels = sorted(
        {str(role.get("label") or "").strip() for role in roles.values() if role.get("label")},
        key=len,
        reverse=True,
    )
    starts: list[tuple[int, str, int]] = []
    for label in role_labels:
        for match in re.finditer(r"(?i)(?<![\w])" + re.escape(label) + r"\s*:", basis):
            starts.append((match.start(), label, match.end()))
    starts.sort()
    selected = next((entry for entry in starts if entry[1].casefold() == role_label.casefold()), None)
    if selected:
        start, _, body_start = selected
        next_start = next((entry[0] for entry in starts if entry[0] > start), len(basis))
        segment = basis[body_start:next_start]
        match = re.search(
            r"(?is)\bOutput:\s*(.+?)(?=\s+Role-record task evidence excerpt:|\s+Authoritative task/profile sources:|$)",
            segment,
        )
        if match:
            output = clean_role_copy(match.group(1))
            if output:
                return output, "role_specific_output_from_item_reconciliation"

    output = clean_role_copy(contract.get("task_output") or item.get("task_output") or item.get("learner_output"))
    output = re.sub(r"^Task/output basis:\s*", "", output, flags=re.I)
    output = re.sub(r"\s+(?:The role evidence is used to test the output context|Current role-task records:).*?$", "", output, flags=re.I)
    if output:
        return output.rstrip(".; "), "item_task_output_fallback"
    return "", "no_supported_work_product"


def clean_role_copy(text: Any) -> str:
    value = re.sub(r"\s+", " ", str(text or "")).strip()
    # Student fields must not carry staff-only source provenance paragraphs.
    markers = [value.lower().find(marker) for marker in AUDIT_TRAIL_MARKERS if value.lower().find(marker) >= 0]
    if markers:
        value = value[: min(markers)].strip()
    value = re.sub(r"^Task/output basis:\s*", "", value, flags=re.I)
    return value.rstrip(" .;:")


def area_names(task: dict[str, Any], nodes: dict[str, dict[str, Any]]) -> list[str]:
    result = []
    for area_id in task.get("area_ids") or []:
        area = nodes.get(str(area_id), {})
        if area.get("kind") != "area_of_specialization":
            area = next((
                n for n in nodes.values()
                if n.get("kind") == "area_of_specialization" and str(n.get("area_id")) == str(area_id)
            ), {})
        label = str(area.get("label") or "").strip()
        if not label:
            raise ValueError(f"No canonical area-of-specialization node resolves role task area_id {area_id}")
        if label not in result:
            result.append(label)
    return result


def make_context_copy(
    item: dict[str, Any], task: dict[str, Any], role: dict[str, Any], areas: list[str],
    roles: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    role_label = str(role.get("label") or "the selected role").strip()
    role_key = role_label.casefold()
    focus = ROLE_TASK_FOCUS.get(role_key)
    if not focus:
        raise ValueError(f"No reviewed role-task focus for {role_label} ({task.get('id')})")
    item_label = str(item.get("label") or "this item").strip()
    area_text = " and ".join(areas) if areas else "the selected area"
    item_use = ITEM_ACTIONS.get(str(item.get("id"))) or ITEM_USE_OVERRIDES.get(str(item.get("id")))
    if not item_use:
        item_use = clean_student_definition(item)
    if not item_use:
        raise ValueError(f"Missing student-use wording for role item {item.get('id')}")
    output, output_basis = ROLE_OUTPUT_OVERRIDES.get(str(item.get("id")), (None, None))
    if not output:
        output, output_basis = role_specific_output(item, role_label, roles)
    if not output:
        raise ValueError(f"No supported learner/work output for {item.get('id')} / {task.get('id')}")
    # Shared definitions stay attached to the item. Application copy uses the
    # item-specific action and the selected role's reconciled work product.
    why = (
        f"In {area_text}, {item_label} can support {role_label} work on {focus} "
        f"when the question draws on this specific use: {item_use}."
    )
    use = f"For this {role_label} task, a useful practice target is: {output}."
    return {
        "role_id": task.get("role_id"),
        "role_name": role_label,
        "task_id": task.get("id"),
        "task_context": str(task.get("label") or ""),
        "task_focus": focus,
        "area_names": areas,
        "area_context": area_text,
        "item_use_basis": item_use,
        "practice_output": output,
        "practice_output_basis": output_basis,
        "why_it_matters": why,
        "contextual_use": use,
        "source_ids": [],
        "evidence_basis": "reviewed_role_task_support_edge_and_item_sources",
    }


def main() -> None:
    graph = read_json(GRAPH)
    ui = read_json(UI)
    nodes = {n["id"]: n for n in graph["nodes"]}
    curated_item_fixes = apply_curated_item_copy_fixes(graph, nodes)
    canonical_area_labels = {
        str(node.get("label") or "").strip()
        for node in graph["nodes"]
        if node.get("kind") == "area_of_specialization" and str(node.get("label") or "").strip()
    }
    node_ids_before = sorted(nodes)
    edge_ids_before = sorted(e.get("id", "") for e in graph["edges"])
    invariants_before = {
        node_id: (
            node.get("requirement_lane"), node.get("requirement_level"),
            tuple(node.get("role_owner_ids") or []), tuple(node.get("role_ids") or []),
            node.get("student_visible"), node.get("student_selectable"),
        )
        for node_id, node in nodes.items()
    }
    role_tasks = {n["id"]: n for n in graph["nodes"] if n.get("kind") == "role_task_family"}
    roles = {n["id"]: n for n in graph["nodes"] if n.get("kind") == "role"}
    context_edges: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
    for edge in graph["edges"]:
        if edge.get("relationship") != "role_task_supports_role_item":
            continue
        task = role_tasks.get(str(edge.get("source")))
        item = nodes.get(str(edge.get("target")))
        if task and item and item.get("kind") == "role_item_candidate" and item.get("student_visible") is True:
            context_edges[item["id"]].append(edge)

    updated_nodes = []
    audit_internal_fields_removed = collections.Counter()
    role_copy_rows = []
    for item_id, edges in context_edges.items():
        item = nodes[item_id]
        contexts: dict[str, dict[str, Any]] = {}
        for edge in edges:
            task = role_tasks[str(edge["source"])]
            role = roles.get(str(task.get("role_id")))
            if not role:
                raise ValueError(f"Missing role endpoint for role task {task.get('id')}")
            areas = area_names(task, nodes)
            copy = make_context_copy(item, task, role, areas, roles)
            curated_source_ids = {
                source_id
                for fix in curated_item_fixes
                if fix["item_id"] == item_id
                for source_id in fix.get("source_ids", [])
            }
            if item_id == "role-item:111:interpret-pedigree-charts-essential":
                curated_source_ids.add(PEDIGREE_SOURCE_ID)
            copy["source_ids"] = sorted(set(edge.get("evidence_source_ids") or []) | curated_source_ids)
            contexts[task["id"]] = copy
            role_copy_rows.append({
                "item_id": item_id,
                "item_label": item.get("label"),
                "role_id": role.get("id"),
                "role_name": role.get("label"),
                "task_id": task.get("id"),
                "task_context": task.get("label"),
                "task_focus": copy["task_focus"],
                "item_use_basis": copy["item_use_basis"],
                "practice_output": copy["practice_output"],
                "practice_output_basis": copy["practice_output_basis"],
                "area_names": areas,
                "why_it_matters": copy["why_it_matters"],
                "contextual_use": copy["contextual_use"],
                "source_ids": copy["source_ids"],
            })
        item["role_task_context_copy"] = contexts
        updated_nodes.append(item_id)

        # Preserve an existing meaningful general use sentence, but strip the
        # staff-only provenance tail. Replace blanket boilerplate with a safe
        # fallback; the selected task's unique copy is rendered in the role card.
        fallback = "This item is explained for the selected role task. Its use depends on that task's question and output."
        for field in ("contextual_use", "role_application", "why_it_matters"):
            value = str(item.get(field) or "")
            if any(marker in value.lower() for marker in INTERNAL_COPY_MARKERS):
                cleaned = clean_role_copy(value)
                if not cleaned or cleaned.lower().startswith(GENERIC_PROVENANCE_PREFIX):
                    cleaned = fallback
                item[field] = cleaned
                audit_internal_fields_removed[field] += 1
        for field in ("meaning", "plain_language_meaning", "what_it_is"):
            value = str(item.get(field) or "")
            if value.startswith("In professional terms, this item concerns") or value.startswith("ESCO URI "):
                item[field] = clean_student_definition(item)
                audit_internal_fields_removed[field] += 1
        for field in ("learner_output", "task_output"):
            value = str(item.get(field) or "")
            cleaned = clean_role_copy(value)
            if cleaned != value:
                item[field] = cleaned
                audit_internal_fields_removed[field] += 1

    for node_id, node in nodes.items():
        current = (
            node.get("requirement_lane"), node.get("requirement_level"),
            tuple(node.get("role_owner_ids") or []), tuple(node.get("role_ids") or []),
            node.get("student_visible"), node.get("student_selectable"),
        )
        if current != invariants_before[node_id]:
            raise ValueError(f"A protected lane/owner/visibility field changed for {node_id}")
    if sorted(nodes) != node_ids_before or sorted(e.get("id", "") for e in graph["edges"]) != edge_ids_before:
        raise ValueError("Node or edge IDs changed")

    role_copy_signatures = {
        (row["role_id"], row["task_id"], row["item_label"].casefold(), row["item_use_basis"].casefold(), tuple(row["area_names"]))
        for row in role_copy_rows
    }
    for row in role_copy_rows:
        for required in (row["role_name"], row["item_label"], row["task_focus"]):
            if required.casefold() not in (row["why_it_matters"] + " " + row["contextual_use"]).casefold():
                raise ValueError(f"Role/task copy lost required context {required}: {row['item_id']}")
        if not row["source_ids"]:
            raise ValueError(f"Missing edge evidence references for {row['item_id']} / {row['task_id']}")

    text_groups: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
    for row in role_copy_rows:
        normalized = re.sub(r"\s+", " ", row["why_it_matters"] + " " + row["contextual_use"]).strip().casefold()
        text_groups[normalized].append(row)
    allowed_same_context_duplicates = []
    for group in text_groups.values():
        if len(group) < 2:
            continue
        signatures = {
            (row["role_id"], row["task_id"], row["item_label"].casefold(), row["item_use_basis"].casefold(), tuple(row["area_names"]))
            for row in group
        }
        if len(signatures) != 1:
            raise ValueError("Role/task explanations repeat across distinct contexts")
        allowed_same_context_duplicates.append([row["item_id"] for row in group])

    # Role-item copy must differ in the item use, task focus or work product
    # across distinct contexts. Name swaps alone do not satisfy this gate.
    content_by_item_and_context: dict[str, dict[tuple[str, str, str], list[dict[str, Any]]]] = collections.defaultdict(lambda: collections.defaultdict(list))
    for row in role_copy_rows:
        content_signature = (row["item_use_basis"].casefold(), row["task_focus"].casefold(), row["practice_output"].casefold())
        context_signature = (row["role_id"], row["task_id"])
        content_by_item_and_context[row["item_label"].casefold()][content_signature].append(row)
    name_swap_only_repeats = []
    for item_label, by_content in content_by_item_and_context.items():
        contexts_by_content = {
            signature: {(r["role_id"], r["task_id"]) for r in rows}
            for signature, rows in by_content.items()
        }
        for signature, contexts in contexts_by_content.items():
            if len(contexts) > 1:
                name_swap_only_repeats.append({"item_label": item_label, "content_signature": list(signature), "contexts": sorted([list(x) for x in contexts])})
    if name_swap_only_repeats:
        raise ValueError(f"Role/task copy repeats the same item use and work product across distinct contexts: {name_swap_only_repeats[:5]}")

    ui_nodes = ui.get("nodes_by_id", {})
    for item_id in updated_nodes:
        if item_id not in ui_nodes:
            raise ValueError(f"Runtime projection is missing role item {item_id}")
        ui_nodes[item_id]["role_task_context_copy"] = nodes[item_id]["role_task_context_copy"]
        for field in ("contextual_use", "role_application", "why_it_matters", "meaning", "plain_language_meaning", "what_it_is", "learner_output", "task_output"):
            if field in nodes[item_id]:
                ui_nodes[item_id][field] = nodes[item_id][field]

    alt_edges = [e for e in graph["edges"] if e.get("relationship") in {
        "alternative_to", "alternative_tool_option", "tool_alternative_for_role_task"
    } and e.get("student_visible") is True]
    noncanonical_area_contexts = [
        {"role_id": row["role_id"], "task_id": row["task_id"], "item_id": row["item_id"], "area_names": row["area_names"]}
        for row in role_copy_rows
        if not row["area_names"] or any(area not in canonical_area_labels for area in row["area_names"])
    ]
    report = {
        "as_of": AS_OF,
        "scope": "student-visible D078 role-item copy keyed to reviewed role-task support edges",
        "curated_item_copy_fixes": curated_item_fixes,
        "role_item_nodes_with_task_specific_copy": len(updated_nodes),
        "role_task_item_context_records": len(role_copy_rows),
        "distinct_role_task_item_context_signatures": len(role_copy_signatures),
        "distinct_role_item_use_task_output_signatures": len({(row["item_label"].casefold(), row["item_use_basis"].casefold(), row["task_focus"].casefold(), row["practice_output"].casefold()) for row in role_copy_rows}),
        "role_specific_output_records": sum(row["practice_output_basis"] == "role_specific_output_from_item_reconciliation" for row in role_copy_rows),
        "item_output_fallback_records": sum(row["practice_output_basis"] == "item_task_output_fallback" for row in role_copy_rows),
        "name_swap_only_repeats_across_role_task_contexts": name_swap_only_repeats,
        "duplicate_explanation_groups_for_same_concept_and_task": allowed_same_context_duplicates,
        "internal_provenance_copy_cleaned_by_field": dict(sorted(audit_internal_fields_removed.items())),
        "role_task_item_contexts": role_copy_rows,
        "protected_node_and_edge_ids_unchanged": True,
        "requirement_lanes_and_role_owners_unchanged": True,
        "alternative_comparison_relationship_count": len(alt_edges),
        "alternative_comparison_relationship_ids": sorted(e["id"] for e in alt_edges),
        "all_role_task_contexts_have_evidence_ids": all(row["source_ids"] for row in role_copy_rows),
        "all_role_task_contexts_use_canonical_area_names": not noncanonical_area_contexts,
        "noncanonical_area_contexts": noncanonical_area_contexts,
        "all_context_copy_mentions_role_item_and_task_focus_and_output": all(
            row["role_name"].casefold() in (row["why_it_matters"] + row["contextual_use"]).casefold()
            and row["item_label"].casefold() in (row["why_it_matters"] + row["contextual_use"]).casefold()
            and row["task_focus"].casefold() in (row["why_it_matters"] + row["contextual_use"]).casefold()
            and row["practice_output"].casefold() in row["contextual_use"].casefold()
            for row in role_copy_rows
        ),
        "student_copy_internal_provenance_absent_from_updated_fields": not any(
            marker in str(nodes[item_id].get(field) or "").casefold()
            for item_id in updated_nodes
            for field in ("contextual_use", "role_application", "why_it_matters", "meaning", "plain_language_meaning", "what_it_is", "learner_output", "task_output")
            for marker in INTERNAL_COPY_MARKERS
        ) and not any(
            marker in (row["why_it_matters"] + " " + row["contextual_use"]).casefold()
            for row in role_copy_rows
            for marker in INTERNAL_COPY_MARKERS
        ),
    }
    if (not report["all_role_task_contexts_have_evidence_ids"]
        or not report["all_context_copy_mentions_role_item_and_task_focus_and_output"]
        or not report["all_role_task_contexts_use_canonical_area_names"]
        or not report["student_copy_internal_provenance_absent_from_updated_fields"]):
        raise ValueError("Role-context copy validation failed")

    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_json_atomic(GRAPH, graph)
    atomic_bytes(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    write_json_atomic(UI, ui, compact=True)
    write_json_atomic(REPORT_JSON, report)
    md = [
        "# D078 Role-Task Context Copy Repair",
        "",
        f"**As of:** {AS_OF}",
        "**Scope:** student-facing wording on existing role-owned learning items, keyed to existing reviewed role-task links.",
        "",
        "## Result",
        "",
        f"- Added selected-role-task copy to **{report['role_item_nodes_with_task_specific_copy']}** existing role-item nodes across **{report['role_task_item_context_records']}** role/task/item contexts.",
        f"- Every context explanation names the role, item and task focus. Of the **{report['role_task_item_context_records']}** contexts, **{report['role_specific_output_records']}** use role-specific reconciled outputs and **{report['item_output_fallback_records']}** use item-level output fallbacks that still need a context-fit review.",
        f"- Removed internal provenance/audit wording from student-copy fields: **{sum(report['internal_provenance_copy_cleaned_by_field'].values())}** field values. Detailed source locators remain in audit fields and edge records.",
        f"- Preserved all **{report['alternative_comparison_relationship_count']}** student-visible alternative/comparison relationships and IDs.",
        "- No role fit, requirement lane, ownership, item selectability, task relationship, sequence or route field changed.",
        f"- Rewrote the pedigree-chart item with an NHGRI-bounded definition and replaced internal source-boundary wording on the local-representative item with learner-facing use and output copy.",
        "",
        "## How the selected context is used",
        "",
        "The canonical node holds `role_task_context_copy`, keyed by the existing role-task node ID. Shared item definitions may stay the same, but role application draws on the item's meaning and selected task focus. It uses a role-specific reconciled practice output when available; item-level fallbacks remain open for substantive fit review. The audit rejects identical item-use/task-focus/work-product signatures across distinct contexts; changing only role, area or task names does not pass. Duplicate source records for the same concept in the same role/task context may share copy.",
        "",
        "Existing task-item edges supply the evidence IDs. The copy describes a bounded possible use and does not turn an optional/conditional item into a role requirement or job-readiness claim.",
        "",
        "## Structural checks",
        "",
        f"- Node/edge IDs unchanged: **{report['protected_node_and_edge_ids_unchanged']}**.",
        f"- Requirement lanes and role owners unchanged: **{report['requirement_lanes_and_role_owners_unchanged']}**.",
        f"- Context records with evidence IDs: **{sum(bool(r['source_ids']) for r in role_copy_rows)}/{len(role_copy_rows)}**.",
        f"- Context records using canonical area-of-specialization labels: **{len(role_copy_rows) - len(noncanonical_area_contexts)}/{len(role_copy_rows)}**.",
        f"- Internal provenance text absent from updated student fields: **{report['student_copy_internal_provenance_absent_from_updated_fields']}**.",
        "- Graph gzip was regenerated from the written graph JSON. Runtime role-item copy was updated in the same pass.",
        "",
        "## Review limits",
        "",
        f"This validates structure, field coverage and context-specific wording against existing graph records. The {report['item_output_fallback_records']} item-level output fallbacks still need a substantive fit review against their selected role tasks. It does not establish rendered acceptance, reader comprehension or new role/task fit. The relationship-panel component was not edited.",
        "",
        "## Changed files",
        "",
        "- `data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json` and `.json.gz`",
        "- `src/data/d078MethodAwareUiData.json`",
        "- `src/screens/careerIntelligence/D078MethodAwareJourney.tsx`",
        "- `data/career-mapping/_audit/export_d078_method_aware_ui_data_2026_10_19.py`",
        "- `data/career-mapping/_audit/apply_d078_role_task_context_copy_2026_12_05.py`",
        "- this report and its JSON companion",
        "",
    ]
    REPORT_MD.write_text("\n".join(md), encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key != "role_task_item_contexts"}, indent=2))


if __name__ == "__main__":
    main()
