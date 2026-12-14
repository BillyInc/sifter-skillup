"""Clarify four Social Behaviour and Interaction items and their task contexts.

Copy/source only. This repair must not alter taxonomy, item ownership,
requirement disposition, selectability, route topology, or sequence.
"""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
import os
import tempfile
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH5.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH5.md"
AS_OF = "2026-12-09"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-undp-conflict-development-analysis-2017": {
        "title": "Conducting a Conflict and Development Analysis",
        "publisher": "United Nations Development Programme",
        "url": "https://www.undp.org/publications/conducting-conflict-and-development-analysis",
        "locator": "Publication overview: structured gathering and analysis of conflict-context information to support evidence-based decisions; may inform programme planning and conflict-sensitivity frameworks.",
        "supports": "Defining conflict analysis as a structured examination of a particular context whose findings can inform policy and programme decisions.",
        "limits": "The guide describes an analytical approach; it is not a current assessment of any specific community and does not guarantee prediction or prevention of conflict.",
        "accessed": AS_OF,
    },
    "src:d078-undp-conflict-sensitivity-monitoring-toolbox-2024": {
        "title": "Conflict Sensitivity and Monitoring & Evaluation Toolbox",
        "publisher": "United Nations Development Programme",
        "url": "https://www.undp.org/media/document/1196401",
        "locator": "Official publication page lists the title and links the PDF. It confirms that an official resource on conflict sensitivity and monitoring/evaluation exists; the PDF contents were not extracted.",
        "supports": "A pointer to an official resource covering conflict sensitivity and monitoring/evaluation; no detailed procedure or substantive claim in the student copy depends on this source.",
        "limits": "Only the title and official publication record were verified. The full PDF text was not extracted; do not attribute a specific checklist, practice or finding without consulting it.",
        "accessed": AS_OF,
    },
    "src:d078-who-evaluate-behaviour-health-interventions-2024": {
        "title": "Evaluating the impact of interventions addressing health behaviour: considerations and tools for policy-makers",
        "publisher": "World Health Organization, Regional Office for Europe",
        "url": "https://www.who.int/europe/publications/i/item/WHO-EURO-2024-10200-49972-75147",
        "locator": "Overview: evaluation asks why, when, what and how to evaluate, whether an implemented intervention achieved its expected goal, and why it did or did not work; recommends engaging an expert evaluator as appropriate.",
        "supports": "Explaining evaluation as a planned assessment of implementation and intended results, interpreted in relation to behavioural and cultural context.",
        "limits": "The guide concerns health-behaviour interventions in the WHO European Region. It supports general evaluation concepts, not a claim that every design or conclusion transfers to all domains or Nigerian settings.",
        "accessed": AS_OF,
    },
}

CONFLICT_SENSITIVITY = "area_enrichment_item:d078-a34-a04-competency-conflict-sensitivity"
INTERVENTION_EVALUATION = "area_enrichment_item:d078-a34-a04-competency-contextual-intervention-evaluation"
BEHAVIOURAL_CYCLE = "area_enrichment_item:d078-a34-a04-method-behavioural-insights-cycle"
CONFLICT_ANALYSIS = "area_enrichment_item:d078-a34-a04-method-conflict-analysis"

COPY: dict[str, dict[str, Any]] = {
    CONFLICT_SENSITIVITY: {
        "meaning": "Check how programme choices—such as where it operates, who receives resources, who delivers a service and how people are engaged—could affect relationships or tensions already present in that setting. A conflict analysis is a structured look at the people and groups involved, what may be driving or easing tension, and how they interact. The aim is to reduce foreseeable harm; the check cannot guarantee a peaceful result.",
        "plain_language_meaning": "Check how programme choices—such as where it operates, who receives resources, who delivers a service and how people are engaged—could affect relationships or tensions already present in that setting. A conflict analysis is a structured look at the people and groups involved, what may be driving or easing tension, and how they interact. The aim is to reduce foreseeable harm; the check cannot guarantee a peaceful result.",
        "why_it_matters": "A programme can change who has access, influence or resources. Making likely effects visible helps a team reconsider a risky choice and decide what signs to watch as the work proceeds.",
        "field_context": "In Social Behaviour and Interaction, use this competency when group relationships or local conflict could affect a programme. It applies context analysis to a particular programme choice; conflict analysis itself studies the wider setting.",
        "contextual_use": "If a service is planned in a place where groups already have tense relations, check whether its location, eligibility rules, staffing or communication could be seen as favouring one group. Link each concern to evidence, name a response and responsible person, and state what change or event should prompt follow-up.",
        "learner_output": "A risk-and-response note that connects a programme choice to an evidence-backed context finding, a practical response, the person responsible and a monitoring trigger—a change or event that should prompt a check or action.",
        "limitations": [
            "A checklist can help a team notice foreseeable risks; it cannot guarantee that a programme will cause no harm.",
            "A conflict-sensitive design does not by itself create peacebuilding results.",
            "High-risk decisions may need specialist security, human-rights or legal advice.",
        ],
        "prerequisites": [
            "A conflict analysis: a structured account of the local actors, pressures, relationships and events relevant to the programme.",
            "A basic programme design: what will be done, where, by whom and for whom.",
            "A plan to revisit assumptions when the local situation changes.",
        ],
        "valid_alternatives": [
            "Pause, change or stop the activity when serious risks cannot be responsibly reduced.",
            "Ask an independent conflict-sensitivity specialist to review a high-risk setting or decision.",
        ],
        "complements": [
            "Conflict analysis describes the setting; this competency checks how a particular programme choice may interact with it.",
            "A do-no-harm review asks whether an activity could worsen existing tensions and what change may reduce that risk; it cannot promise zero harm.",
            "Stakeholder and gender analysis can show who is affected and how power or gender may shape different experiences.",
            "Monitoring and adaptive management mean checking what happens and adjusting the programme when evidence or conditions change.",
        ],
    },
    INTERVENTION_EVALUATION: {
        "meaning": "Evaluate a planned change to a service, policy or message that was designed using evidence about people's behaviour. Check separately what was delivered, whether the intended behaviour or other outcome changed, for whom it changed, and how the setting may have shaped the result. Use the findings to decide whether to continue, adapt or stop the intervention.",
        "plain_language_meaning": "Evaluate a planned change to a service, policy or message that was designed using evidence about people's behaviour. Check separately what was delivered, whether the intended behaviour or other outcome changed, for whom it changed, and how the setting may have shaped the result. Use the findings to decide whether to continue, adapt or stop the intervention.",
        "why_it_matters": "Completing an activity does not show that people's behaviour changed. Separating delivery from results helps a team see what happened, for whom, and what the evidence can support before making a decision.",
        "field_context": "For Social Behaviour and Interaction, this competency evaluates a behaviourally informed response in the setting where it was used. It complements diagnosis and design by checking delivery and results, including differences between groups or places.",
        "contextual_use": "Before a behaviour-change activity begins, state what behaviour it aims to influence and how delivery and change will be checked. During and after delivery, compare the plan with what people actually received, examine the outcome evidence and feedback, and record how local conditions or differences between groups may affect the interpretation.",
        "learner_output": "An evaluation note naming the intended behaviour, what was delivered, evidence of change, differences between groups or settings, limits of the evaluation, and a reasoned continue, adapt or stop recommendation.",
        "limitations": [
            "A before-and-after difference alone does not show that the intervention caused the change; other events may explain it.",
            "Findings from one group or setting may not apply elsewhere without supporting evidence.",
            "A measured outcome does not by itself show that people found the intervention acceptable or that its effects were fair across groups.",
        ],
        "prerequisites": [
            "A clear description of the behaviour or outcome the intervention aims to change.",
            "A plan for measuring both what was delivered and what changed, with suitable timing.",
            "Basic understanding of what the chosen evaluation design can and cannot show, plus an appropriate ethics and data-protection plan.",
        ],
        "valid_alternatives": [
            "Use a process evaluation—an examination of how an intervention was delivered and received—when the immediate question is about implementation.",
            "Use contribution analysis—checking a stated explanation against several kinds of evidence—when it is not possible to isolate the intervention's effect.",
            "When it is ethical, feasible and suitable, use a randomized or quasi-experimental comparison to strengthen an estimate of effects; these designs still need careful assumptions and interpretation.",
        ],
        "complements": [
            "A behavioural-insights cycle organizes diagnosis, response design, testing and evaluation; this competency gives more attention to judging delivery and results in context.",
            "Implementation monitoring records what was delivered, when and to whom; outcome measures record the intended change.",
            "Participant feedback can help explain why delivery or results differed between groups or settings.",
        ],
    },
    BEHAVIOURAL_CYCLE: {
        "meaning": "A structured way to investigate what people do and what may shape it, then design, test and evaluate a response. The response may change a message, service or policy; it is not limited to a small 'nudge' or to individual choices, because social conditions and institutions can also shape behaviour.",
        "plain_language_meaning": "A structured way to investigate what people do and what may shape it, then design, test and evaluate a response. The response may change a message, service or policy; it is not limited to a small 'nudge' or to individual choices, because social conditions and institutions can also shape behaviour.",
        "why_it_matters": "The cycle connects evidence about a behaviour to a response that can be tried and checked. It gives the team a way to revise the response when the evidence or setting does not support the original idea.",
        "field_context": "In Social Behaviour and Interaction, use this approach for a defined behaviour-related question: understand the behaviour and its social setting, work with affected people on a response, then test and assess it. It is a focused way of working, not a required method for every area task.",
        "contextual_use": "For a task about low use of a public service, first describe the action people are being asked to take and gather evidence about practical, social and institutional barriers. Work with affected people to design a response that fits those conditions, then pilot it and check both delivery and intended results before adapting it.",
        "learner_output": "A short cycle record: the behaviour and setting being studied; evidence about what shapes the behaviour; the response chosen and why; how it will be tried; what delivery and outcome evidence will be collected; and what would lead the team to revise or stop it.",
        "limitations": [
            "A behavioural explanation should not assume that people act only because of personal preference; access, costs, rules, relationships and available services can shape choices.",
            "The cycle does not prove that a proposed response will work; results depend on design, delivery, evidence quality and context.",
            "WHO sources linked to this item use public-health examples. Those examples do not establish that the same intervention or result transfers unchanged to another field or population.",
        ],
        "prerequisites": [
            "A specific behaviour and the people or setting it concerns.",
            "Evidence-gathering skills, such as interviews, observation or suitable records, with attention to ethics and privacy.",
            "A measurable way to describe the behaviour and a realistic plan for testing the response.",
        ],
        "valid_alternatives": [
            "When access, rules or service design are the main barriers, change those conditions directly instead of relying only on messages or individual-level techniques.",
            "Adapt an existing response with relevant evidence when the local problem and setting are sufficiently similar; check that the adaptation still fits.",
            "Gather more evidence before designing an intervention when the causes of the behaviour are not yet clear.",
        ],
        "complements": [
            "Qualitative inquiry can help explain how people understand a situation and what they say shapes their actions.",
            "Behavioural measurement specifies exactly what action, response or event will be observed or counted.",
            "Contextual intervention evaluation examines delivery and results, including what the evidence can and cannot say about change.",
        ],
    },
    CONFLICT_ANALYSIS: {
        "meaning": "A structured study of a particular conflict setting: its history and conditions, the people and groups involved or affected, factors that may drive or reduce tension, and the relationships and events through which conflict changes. It uses evidence to inform decisions; it is not a prediction of exactly what will happen.",
        "plain_language_meaning": "A structured study of a particular conflict setting: its history and conditions, the people and groups involved or affected, factors that may drive or reduce tension, and the relationships and events through which conflict changes. It uses evidence to inform decisions; it is not a prediction of exactly what will happen.",
        "why_it_matters": "A clear account of the setting helps a team check whether its explanation fits the available evidence and consider how a policy or programme might interact with local relationships and pressures.",
        "field_context": "In Social Behaviour and Interaction, the focus is how groups and institutions relate within a defined conflict context. This is different from diagnosing an individual or delivering security operations; the analysis can inform programme choices but does not decide them.",
        "contextual_use": "Set a clear place, time period and decision question. Bring together reliable records and perspectives from affected people, then distinguish what is known from what is uncertain. Describe relevant groups and institutions, the pressures that raise or reduce tension, their relationships and changes over time, and questions that should be checked as the context changes.",
        "learner_output": "A scoped context analysis that names the place, period and question; describes relevant actors, pressures, relationships and changes; cites the evidence and its limits; and lists monitoring questions for future review.",
        "limitations": [
            "Conflict settings can change, so an analysis may become outdated and should not be treated as a forecast.",
            "Evidence may be incomplete or contested; explain whose perspectives are missing and how confident each conclusion is.",
            "Collecting or sharing sensitive information can create risks; use appropriate safety, consent and data-protection practices.",
            "The 2002 Nigeria Strategic Conflict Assessment is a historical example of a Nigerian analysis process, not evidence of current conflict conditions.",
        ],
        "prerequisites": [
            "A bounded question and a defined place and time period.",
            "Knowledge of the social and political setting, with methods for checking information from more than one source or perspective.",
            "Safe and ethical ways to handle sensitive information and to involve affected people when appropriate.",
        ],
        "valid_alternatives": [
            "Use a rapid conflict scan—a brief first look at context, actors and tensions—when a time-limited decision needs an initial screen; record that it is less detailed.",
            "Use political economy analysis—a study of how power, institutions and interests shape decisions and resources—when those forces are central; it can complement rather than replace conflict analysis.",
            "Do not conduct new field inquiry when doing so would create unacceptable risk; seek safer evidence or specialist advice instead.",
        ],
        "complements": [
            "Gender-responsive analysis checks how gender roles and power relations shape experiences of the same conflict setting.",
            "Stakeholder analysis identifies people and institutions connected to a decision and their interests or influence.",
            "Conflict-sensitivity review applies context findings to a particular programme choice; it is a separate question from describing the conflict setting.",
            "Monitoring revisits important conditions and signals because conflict relationships can change over time.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    CONFLICT_SENSITIVITY: ["src:d078-undp-conflict-development-analysis-2017", "src:d078-undp-conflict-sensitivity-monitoring-toolbox-2024"],
    INTERVENTION_EVALUATION: ["src:d078-who-evaluate-behaviour-health-interventions-2024"],
    BEHAVIOURAL_CYCLE: ["src:d078-who-evaluate-behaviour-health-interventions-2024"],
    CONFLICT_ANALYSIS: ["src:d078-undp-conflict-development-analysis-2017"],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-psychology-social-behaviour-conflict-context-analysis|{CONFLICT_SENSITIVITY}": "Use this option when the chosen task involves deciding how a programme may interact with existing tensions. Connect a proposed choice to evidence about the setting, name a response and responsible person, and state what change should prompt follow-up. This item is conditional; it is not required for every area task.",
    f"area-task:d078-psychology-social-behaviour-behavioural-insights-intervention|{INTERVENTION_EVALUATION}": "Use this skill after a behaviour-related response is designed or delivered: check what people actually received, whether the intended behaviour changed, for whom, and what else in the setting may help explain the result. A before-and-after difference alone does not show that the response caused the change.",
    f"area-task:d078-psychology-social-behaviour-behavioural-insights-intervention|{BEHAVIOURAL_CYCLE}": "Use this approach when the task is to understand what shapes a behaviour and design a response: define the behaviour, examine evidence and conditions, involve affected people, then try and assess a suitable response. It provides a way to organize the work; it does not guarantee an effective intervention.",
    f"area-task:d078-psychology-social-behaviour-conflict-context-analysis|{CONFLICT_ANALYSIS}": "Use this item to understand conflict in a defined social setting. It organizes evidence about the people and groups involved, pressures that may raise or ease tension, and changing relationships. A separate conflict-sensitivity check applies that context to a particular programme choice; neither step predicts violence or guarantees a peaceful outcome.",
}

COPY_FIELDS = {node_id: set(fields) for node_id, fields in COPY.items()}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    source_ids = {source_id for refs in SOURCE_IDS_BY_ITEM.values() for source_id in refs}
    for node_id, fields in COPY_FIELDS.items():
        node = nodes[node_id]
        for field in fields:
            node.pop(field, None)
        for collection_name in ("evidence", "source_references"):
            refs = node.get(collection_name)
            if isinstance(refs, list):
                node[collection_name] = [r for r in refs if not (isinstance(r, dict) and r.get("id") in source_ids)]
        for context in node.get("area_task_contexts", []) or []:
            pair = f"{context.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                context.pop("explanation", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    for edge in view["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if edge.get("relationship") == "task_has_area_learning_item" and pair in TASK_EXPLANATIONS:
            edge.pop("explanation", None)
    return digest(view)


def write_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
        os.replace(temp, path)
    except Exception:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


def make_source_reference(source_id: str, registry: dict[str, Any]) -> dict[str, Any]:
    source = registry[source_id]
    return {
        "id": source_id,
        "title": source["title"],
        "url": source["url"],
        "locator": source["locator"],
        "source_role": "area_item_evidence",
    }


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise ValueError(f"Missing nodes: {sorted(set(COPY) - set(nodes))}")
    if len(COPY) != 4 or len(TASK_EXPLANATIONS) != 4:
        raise AssertionError("Frozen batch must contain exactly four items and task links")

    registry = graph.setdefault("external_source_registry", {})
    if not isinstance(registry, dict):
        raise TypeError("Expected external_source_registry to be a mapping")
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source

    item_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("student_visible") is not True or node.get("student_selectable") is not True:
            raise AssertionError(f"Expected existing visible/selectable item: {node_id}")
        if node.get("area_id") != "D078:psychology-social-behaviour":
            raise AssertionError(f"Unexpected area ownership for {node_id}: {node.get('area_id')}")
        before_fields = {field: copy.deepcopy(node.get(field)) for field in fields}
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        refs = [make_source_reference(source_id, registry) for source_id in SOURCE_IDS_BY_ITEM.get(node_id, [])]
        for collection_name in ("evidence", "source_references"):
            collection = node.setdefault(collection_name, [])
            for ref in refs:
                key = (ref.get("id"), ref.get("url"), ref.get("locator"))
                if not any((row.get("id"), row.get("url"), row.get("locator")) == key for row in collection if isinstance(row, dict)):
                    collection.append(copy.deepcopy(ref))
        item_rows.append({"node_id": node_id, "area_id": node.get("area_id"), "fields_before": before_fields, "fields_after": copy.deepcopy(fields), "added_source_ids": SOURCE_IDS_BY_ITEM.get(node_id, [])})

    edge_rows = []
    nested_rows = []
    seen: set[str] = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if edge.get("relationship") == "task_has_area_learning_item" and pair in TASK_EXPLANATIONS:
            edge_rows.append({"edge_id": edge["id"], "pair": pair, "old_explanation": edge.get("explanation"), "new_explanation": TASK_EXPLANATIONS[pair]})
            edge["explanation"] = TASK_EXPLANATIONS[pair]
            seen.add(pair)
    if seen != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Task edges missing or duplicated: {sorted(set(TASK_EXPLANATIONS) - seen)}")
    for node_id in COPY:
        for context in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{context.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                nested_rows.append({"node_id": node_id, "task_family_id": context.get("task_family_id"), "old_explanation": context.get("explanation"), "new_explanation": TASK_EXPLANATIONS[pair]})
                context["explanation"] = TASK_EXPLANATIONS[pair]
    if len(edge_rows) != 4 or len(nested_rows) != 4:
        raise AssertionError(f"Expected 4 task edges and embedded contexts; got {len(edge_rows)} and {len(nested_rows)}")

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside the explicitly allowed copy/source scope changed")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph does not match canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_only_batch",
        "scope": "Four existing selectable Social Behaviour and Interaction items, their four task-item edge explanations and four embedded task contexts, plus three official source registry records.",
        "source_search": {
            "queries": [
                "UNDP conflict analysis purpose, scope and use in programme decisions",
                "UNDP conflict-sensitivity monitoring and evaluation guidance",
                "WHO evaluation of behaviourally and culturally informed health interventions: implementation, intended results, context and interpretation",
                "Institute for Peace and Conflict Resolution Nigeria Strategic Conflict Assessment: analytical process and historical limits",
            ],
            "source_ids": list(SOURCES),
            "limits": "The WHO evaluation guide is health-focused and published by the WHO Regional Office for Europe. The 2002 Nigerian assessment is a historical method example, not a current conflict profile. The UNDP toolbox page links a PDF whose full text was not exposed in the page extraction; no detailed checklist claim is attributed to it.",
        },
        "counts": {"item_nodes_rewritten": len(item_rows), "student_visible_task_item_edge_explanations_rewritten": len(edge_rows), "embedded_task_context_explanations_rewritten": len(nested_rows), "new_source_registry_records": len(SOURCES)},
        "items": item_rows,
        "task_edges": edge_rows,
        "embedded_task_contexts": nested_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime projection and rendered first-use checks remain open.",
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    md = [
        "# D078 Area Context Copy Repair — Batch 5",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four existing Social Behaviour and Interaction items: conflict-sensitive programme decisions, evaluation of behaviourally informed interventions, the behavioural-insights cycle, and conflict analysis. The revised copy defines specialist terms in the same flow, distinguishes the broader analysis of a setting from applying it to a particular programme choice, and states what evaluation can and cannot establish.",
        "",
        "Replaced four generic task-link explanations and synchronized their four embedded task contexts. Existing requirement lanes, visibility, selectability, ownership, item and task IDs, topology, route behaviour and sequence were preserved. Alternative and complementary notes remain explanatory prose; this batch created no selectable destinations or new dependencies.",
        "",
        "## Sources checked",
        "",
        "- [UNDP, Conducting a Conflict and Development Analysis](https://www.undp.org/publications/conducting-conflict-and-development-analysis) — structured analysis of a defined context used to support decisions; not a current local assessment or a prediction.",
        "- [UNDP, Conflict Sensitivity and Monitoring & Evaluation Toolbox](https://www.undp.org/media/document/1196401) — official record and PDF link; the full PDF text was not available through the page extraction, so no unverified checklist detail is claimed.",
        "- [WHO, Evaluating the impact of interventions addressing health behaviour](https://www.who.int/europe/publications/i/item/WHO-EURO-2024-10200-49972-75147) — planning evaluation of intended results and why an intervention did or did not work; health-focused and region-specific limits are retained.",
        "- [IPCR, Strategic Conflict Assessment of Nigeria](https://ipcr.gov.ng/wp-content/uploads/2021/07/Strategic-Conflict-Assessment-of-Nigeria.-Executive-Summary.pdf) — Nigerian historical example of analysis and programme-interaction questions; it does not describe current conditions.",
        "",
        "## Validation",
        "",
        "- 4 item nodes, 4 task edges and 4 embedded task contexts updated.",
        "- Protected-field hash matched before and after; IDs, ownership, requirement lanes, visibility, selectability, alternatives, route links and sequence were preserved.",
        "- Canonical graph JSON and compressed graph round-trip matched.",
        "- Runtime projection and rendered desktop/mobile review remain open.",
        "",
        "Field-level before/after values are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH5.json`.",
    ]
    REPORT_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "nested_contexts": len(nested_rows), "protected_hash_match": before == after, "graph_gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
