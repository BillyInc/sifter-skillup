"""Clarify seven Politics/Governance D078 learning items and their task links.

Copy-only: no item/edge IDs, ownership, requirement lanes, selection, route,
visibility, or sequence fields may change.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH4.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH4.md"
AS_OF = "2026-12-08"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-oecd-ria-2020": {
        "title": "Regulatory Impact Assessment: OECD Best Practice Principles for Regulatory Policy",
        "publisher": "Organisation for Economic Co-operation and Development",
        "url": "https://www.oecd.org/en/publications/regulatory-impact-assessment_7a9638cb-en.html",
        "locator": "Abstract and minimum elements: define the problem and objective; identify regulatory and non-regulatory alternatives; analyze likely benefits and costs; identify a preferred solution; plan monitoring and evaluation. It describes RIA as decision support.",
        "supports": "A general explanation of RIA as a structured comparison of the likely effects of proposed or existing rules and alternatives, informed by evidence.",
        "limits": "OECD best-practice guidance is not Nigerian law and does not establish that every Nigerian decision requires an RIA.",
        "accessed": AS_OF,
    },
    "src:d078-oecd-citizen-participation-2022": {
        "title": "OECD Guidelines for Citizen Participation Processes",
        "publisher": "Organisation for Economic Co-operation and Development",
        "url": "https://www.oecd.org/en/publications/2022/09/oecd-guidelines-for-citizen-participation-processes_63b34541.html",
        "locator": "Ten-step planning path and quality principles: participation should link to a real decision, have a clear purpose, reduce barriers, protect privacy, explain how input will be used, and report back to participants.",
        "supports": "Explaining decision-linked participation, access and inclusion planning, and the need to communicate how public input was considered.",
        "limits": "OECD guidance is methodological; it does not define Nigerian legal duties or replace the rules of the responsible authority.",
        "accessed": AS_OF,
    },
    "src:d078-nilds-oversight-manual-2022": {
        "title": "Legislative Oversight Manual",
        "publisher": "National Institute for Legislative and Democratic Studies, Nigeria",
        "url": "https://nilds.gov.ng/wp-content/uploads/2022/10/oversight_manual.pdf",
        "locator": "Chapter 5.12, printed pp. 50–55 / PDF pp. 58–63: community scorecard purpose, group and provider dialogue, school-service examples, input tracking, scorecard and action-planning outputs, and local facilitation needs.",
        "supports": "A Nigerian legislative-oversight example of community scorecards and locally scoped service monitoring, including the steps and possible work products.",
        "limits": "A legislative practice manual; it does not validate causal impact, prove statutory audit findings, or show that one scorecard design fits every service.",
        "accessed": AS_OF,
    },
    "src:d078-nsib-rulemaking-handbook-2023": {
        "title": "Investigation Rulemaking Handbook, Issue 02 Revision 0",
        "publisher": "Nigerian Safety Investigation Bureau",
        "url": "https://edoc.nsib.gov.ng/app/static/images/Uploaded/Investigation_RuleMaking_Handbook_Issue_01_Rev_01_Sept_2023.pdf",
        "locator": "Chapter 6, printed pp. 46–54 / PDF pp. 50–58: RIA definition, comparison of regulatory and non-regulatory alternatives, decision-support role and bureau-specific rulemaking process.",
        "supports": "A concrete Nigerian agency example defining RIA and using it to inform that bureau's rulemaking decisions.",
        "limits": "The handbook concerns the NSIB and its rulemaking process; it does not establish a universal procedure for all Nigerian regulators.",
        "accessed": AS_OF,
    },
}

SOURCE_IDS_BY_ITEM = {
    "area_enrichment_item:d078-a34-a03-competency-inclusion-response-accountability": ["src:d078-oecd-citizen-participation-2022"],
    "area_enrichment_item:d078-a34-a03-competency-options-impact-analysis": ["src:d078-oecd-ria-2020", "src:d078-nsib-rulemaking-handbook-2023"],
    "area_enrichment_item:d078-a34-a03-knowledge-regulatory-policy-cycle": ["src:d078-oecd-ria-2020", "src:d078-nsib-rulemaking-handbook-2023"],
    "area_enrichment_item:d078-a34-a03-method-community-scorecard": ["src:d078-nilds-oversight-manual-2022"],
    "area_enrichment_item:d078-a34-a03-method-participation-design": ["src:d078-oecd-citizen-participation-2022"],
    "area_enrichment_item:d078-a34-a03-method-ria": ["src:d078-oecd-ria-2020", "src:d078-nsib-rulemaking-handbook-2023"],
    "area_enrichment_item:d078-a34-a03-skill-public-evidence-tracking": ["src:d078-nilds-oversight-manual-2022", "src:d078-tool-imonitor-2026-12-03"],
}

COPY: dict[str, dict[str, Any]] = {
    "area_enrichment_item:d078-a34-a03-competency-inclusion-response-accountability": {
        "meaning": "An inclusive participation plan explains how people affected by a public decision can contribute and what access support may help them take part. Closing the feedback loop means telling participants how their input was considered and what happened next; it does not promise that their proposal will be adopted.",
        "plain_language_meaning": "An inclusive participation plan explains how people affected by a public decision can contribute and what access support may help them take part. Closing the feedback loop means telling participants how their input was considered and what happened next; it does not promise that their proposal will be adopted.",
        "why_it_matters": "If a public decision is still open to change, a clear response plan helps people understand whether their input reached the decision-maker and how it was used.",
        "field_context": "In Politics, Governance and Public Policy, participation should connect to a named decision and the body responsible for it. The process should also make clear who may respond to the contributions and when.",
        "contextual_use": "Before inviting views on a local service plan, identify what can still change, which affected groups may face barriers, what support they need, who will record the input and who will explain the authority's response afterward.",
        "learner_output": "An inclusion and response plan naming the decision, who can contribute, access supports, how input will be recorded, who will consider it, and how participants will hear what happened.",
        "limitations": [
            "A checklist cannot guarantee that every group has an equal voice or that the authority will change its decision.",
            "Tracking a response does not guarantee policy change.",
            "Privacy and safety safeguards depend on the people, information and setting involved.",
        ],
        "prerequisites": [
            "A clear participation purpose and a decision that can still be influenced.",
            "Knowledge of who may be affected and what could make it harder for them to take part.",
            "A named person or body responsible for responding to contributions.",
        ],
        "valid_alternatives": [
            "Offer more than one way to take part, such as online and in-person options, when one format may exclude people.",
            "Use targeted invitations or supported participation when an open invitation alone is unlikely to reach affected groups.",
        ],
        "complements": [
            "Map affected people and groups before designing the invitation.",
            "Facilitation—helping a group discuss the question fairly and stay on topic.",
            "Summarize the views received and explain the authority's response.",
        ],
    },
    "area_enrichment_item:d078-a34-a03-competency-options-impact-analysis": {
        "meaning": "Compare realistic rule choices by asking how each may address a stated problem and what effects it could have. An affected-group impact is who may benefit, face a cost or experience a change in access; it should be described for the evidence available, not assumed.",
        "plain_language_meaning": "Compare realistic rule choices by asking how each may address a stated problem and what effects it could have. An affected-group impact is who may benefit, face a cost or experience a change in access; it should be described for the evidence available, not assumed.",
        "why_it_matters": "Comparing options makes the goal, evidence, assumptions and trade-offs visible, so a reader can see why one option appears more suitable and what remains uncertain.",
        "field_context": "For a regulatory-impact assessment, compare the proposed rule with keeping the current arrangement and with feasible non-rule options. Consider effects on different people or organizations as well as implementation constraints.",
        "contextual_use": "When assessing a proposed or existing rule, state the problem and objective, compare feasible options, and record the evidence for likely benefits, costs and other effects. Identify who may gain or bear a burden, and distinguish measured evidence from judgement.",
        "learner_output": "An options table showing the objective, each feasible choice, evidence about likely effects, who may be affected, implementation limits and important unknowns.",
        "limitations": [
            "Choosing comparison criteria involves judgement; state them so readers can see what mattered.",
            "A filled-in table can still hide missing evidence or groups who were not considered.",
            "An analysis supports decision-makers; it does not give the learner authority to issue a rule or legal advice.",
        ],
        "prerequisites": [
            "Know the steps for comparing a rule with realistic alternatives.",
            "Be able to check what a source supports and where it is uncertain.",
            "Identify affected groups and separate evidence from value judgements.",
        ],
        "valid_alternatives": [
            "A multi-criteria comparison scores options against several stated goals when putting effects into money would be misleading or unsuitable.",
            "A short initial screen can compare the main options when the decision is small or the available evidence is limited; record what that quick review leaves unanswered.",
        ],
        "complements": [
            "Map who may be affected and who has information about the decision.",
            "Compare costs and benefits, or how effects differ across groups, when the evidence and question support those calculations.",
            "Write a short policy brief that states the evidence, judgement and uncertainty separately.",
        ],
    },
    "area_enrichment_item:d078-a34-a03-knowledge-regulatory-policy-cycle": {
        "meaning": "The regulatory policy cycle is the set of steps around a rule: identifying a problem, preparing or changing a rule, asking for views, putting it into practice, checking how it works and reviewing it later. The exact steps and responsible bodies depend on the jurisdiction and regulator.",
        "plain_language_meaning": "The regulatory policy cycle is the set of steps around a rule: identifying a problem, preparing or changing a rule, asking for views, putting it into practice, checking how it works and reviewing it later. The exact steps and responsible bodies depend on the jurisdiction and regulator.",
        "why_it_matters": "Knowing where a decision sits helps an analyst find the right evidence and see whether advice can still affect the rule or should instead examine its implementation.",
        "field_context": "In regulatory assessment, this knowledge connects an options review to the authority, decision point, implementation setting and later review. Use the actual process for the rule being studied rather than assuming every regulator follows one template.",
        "contextual_use": "For a specific rule, identify who has authority, whether the rule is proposed or already in force, when affected people can comment, who puts it into practice, and what records can show how it works. Check the current process for that regulator and place.",
        "learner_output": "A simple process map naming the rule, decision point, responsible body, opportunity to comment, implementing organization, records to check and possible review stage.",
        "limitations": [
            "There is no single cycle that describes every regulator or jurisdiction.",
            "A process map does not prove that a rule is lawful, followed or effective.",
        ],
        "prerequisites": [
            "A focused question about a rule or regulatory decision.",
            "The ability to identify an institution and check whether a source is current and authoritative.",
        ],
        "valid_alternatives": [
            "Map the specific administrative or legal steps when formal authority or required procedure is the main question; use current official sources for that jurisdiction.",
        ],
        "complements": [
            "Identify the public body and rules relevant to the decision.",
            "Use the RIA method to compare options where that assessment fits the task.",
            "Review policy documents to see what process and responsibilities they describe.",
        ],
    },
    "area_enrichment_item:d078-a34-a03-method-community-scorecard": {
        "meaning": "A community scorecard is a structured local discussion in which service users and providers compare how a specific public service is working against criteria the community helps set. They record evidence, discuss gaps and agree on actions and follow-up. It is a way to seek a clear response from service providers, not a formal financial or legal audit.",
        "plain_language_meaning": "A community scorecard is a structured local discussion in which service users and providers compare how a specific public service is working against criteria the community helps set. They record evidence, discuss gaps and agree on actions and follow-up. It is a way to seek a clear response from service providers, not a formal financial or legal audit.",
        "why_it_matters": "It gives community members and service providers a shared record of what is working, what evidence is missing and which local improvements need follow-up.",
        "field_context": "In public-service oversight, the method is locally scoped: community members discuss a service, providers review their own performance, and both sides meet to agree on possible actions. The Nigerian legislative manual gives school-service examples such as textbooks, class size and furniture.",
        "contextual_use": "For a local school-service question, compare community observations about items such as textbooks or classroom furniture with relevant project or service records. Record how service users and providers explain the gap, agree on follow-up and note what remains unverified.",
        "learner_output": "A community scorecard listing the service, community-chosen measures and evidence, plus an action log naming the provider response, agreed next step and follow-up date.",
        "limitations": [
            "A scorecard records a local discussion and assessment; it does not by itself show that the service caused an outcome to change.",
            "A difference between a record and a community account raises a question to check; it does not prove wrongdoing.",
            "Participation may be unequal, and a result from one service or location may not fit another without adaptation.",
            "A scorecard is not a formal audit or proof of financial misconduct.",
        ],
        "prerequisites": [
            "A clearly defined community, service or project to examine.",
            "A plan for safe, inclusive participation and for which evidence will be discussed.",
            "A person able to guide the discussion and a way for service providers to respond.",
            "An agreed route for recording actions and checking them later.",
        ],
        "valid_alternatives": [
            "A citizen report card gathers service users' ratings or experiences; a community scorecard adds a structured discussion with providers and action planning.",
            "A social audit examines public work or spending with community evidence; it is related but is not the same as a scorecard dialogue.",
            "A legislative site visit lets an elected body inspect a service or project as part of formal oversight.",
            "A public hearing gathers views in a formal session; use it when the task requires that process, not as a substitute for local follow-up.",
        ],
        "complements": [
            "Programme evaluation—examine how a service is designed, delivered and what changes are observed.",
            "Review budget and expenditure records when they are relevant and available.",
            "Use a participation plan to decide who can contribute and how their input will be handled.",
            "Compare community accounts with service records or direct observation where safe and appropriate.",
        ],
    },
    "area_enrichment_item:d078-a34-a03-method-participation-design": {
        "meaning": "Citizen participation is a planned way for the public or affected groups to contribute views or evidence to a public decision. Designing the process means deciding what is still open, who can take part, how they can contribute, and how decision-makers will consider and respond to the input.",
        "plain_language_meaning": "Citizen participation is a planned way for the public or affected groups to contribute views or evidence to a public decision. Designing the process means deciding what is still open, who can take part, how they can contribute, and how decision-makers will consider and respond to the input.",
        "why_it_matters": "A clear plan helps match the way people are invited to the decision being made, make participation accessible and explain what the authority can do with the input.",
        "field_context": "In Politics, Governance and Public Policy, this method supports a decision-linked process. It is useful only when the responsible body has a genuine opportunity to consider public input and can explain what follows.",
        "contextual_use": "Before asking for views on a policy or service, confirm that the decision is still open, define what input could affect, identify groups who may face barriers, choose a suitable format, and state how the authority will respond. Do not promise that every suggestion will be adopted.",
        "learner_output": "A participation plan naming the decision and purpose, who can contribute, format and access supports, staff and time needed, how input will be summarized, and how participants will receive a response.",
        "limitations": [
            "A participation process is not automatically representative of everyone affected or binding on the decision-maker.",
            "Asking for input without a real decision link or response plan can create expectations the authority cannot meet.",
            "OECD examples need to be adapted to the responsible institution and local setting.",
            "Public input cannot guarantee a particular policy choice.",
        ],
        "prerequisites": [
            "A decision that is still open to influence.",
            "A clear purpose and scope for the public input.",
            "An understanding of who may take part and what access support they need.",
            "Time, resources and a named authority willing to consider and respond to the input.",
        ],
        "valid_alternatives": [
            "An information-only approach explains a decision but does not collect public input.",
            "A targeted consultation invites specified groups to comment; a public hearing is a formal session for receiving public views.",
            "A deliberative process gives a selected group time to examine evidence and discuss a complex question; it needs more preparation than a simple comment period.",
        ],
        "complements": [
            "Map the people and organizations affected before choosing whom to invite.",
            "Use consultation, community monitoring or citizen science when the method fits the purpose and evidence needs.",
            "Report the findings in a brief that distinguishes public input from measured evidence and recommendations.",
        ],
    },
    "area_enrichment_item:d078-a34-a03-method-ria": {
        "meaning": "Regulatory impact assessment (RIA) is a structured review of a proposed or existing rule. It clarifies the problem and goal, compares the rule with realistic alternatives, and examines likely effects, costs and benefits using evidence. It supports decision-makers; it does not decide whether a rule should be adopted.",
        "plain_language_meaning": "Regulatory impact assessment (RIA) is a structured review of a proposed or existing rule. It clarifies the problem and goal, compares the rule with realistic alternatives, and examines likely effects, costs and benefits using evidence. It supports decision-makers; it does not decide whether a rule should be adopted.",
        "why_it_matters": "Comparing likely effects before a decision can show whether a rule addresses the stated problem, what other choices are possible, who may be affected and what the evidence cannot yet establish.",
        "field_context": "In Politics, Governance and Public Policy, RIA is a method for examining rulemaking or reviewing an existing rule. OECD material describes general practice; the Nigerian Safety Investigation Bureau handbook is a specific agency example, not a process for every regulator.",
        "contextual_use": "For a rulemaking question, compare the current arrangement, the proposed rule and feasible non-rule options. State the problem and objective, gather evidence about likely effects and costs, identify groups who may be affected, and explain uncertainty and how implementation could be checked.",
        "learner_output": "An options table and short assessment explaining the problem, goal, choices compared, evidence about likely benefits and costs, affected groups, implementation concerns and remaining uncertainty.",
        "limitations": [
            "RIA informs a decision; it does not settle value choices or give the analyst authority to make the rule.",
            "The assessment cannot remove uncertainty or measure every possible effect.",
            "OECD guidance is not Nigerian law; check current rules for the responsible authority.",
            "A Nigerian agency example does not prove that the same procedure applies across the country.",
        ],
        "prerequisites": [
            "A defined rule or regulatory decision to examine.",
            "The ability to compare evidence and identify what remains unknown.",
            "Knowledge of the relevant authority and its current process.",
            "Enough data and analytical support for the size and importance of the decision.",
        ],
        "valid_alternatives": [
            "A proportionate first screen compares the main choices briefly when the issue is limited; state what that screen does not assess.",
            "Keeping the current arrangement and a non-rule response are options to compare within an RIA, not separate methods that replace it.",
            "For an existing rule, a review after implementation examines what happened; it answers a different question from predicting likely effects before a decision.",
        ],
        "complements": [
            "Review policy evidence and explain its strengths and gaps.",
            "Map affected people and organizations so the comparison does not overlook who may bear costs.",
            "Consult affected groups, then monitor how the rule works and review it after implementation where the process calls for this.",
        ],
    },
    "area_enrichment_item:d078-a34-a03-skill-public-evidence-tracking": {
        "meaning": "Track a public commitment—such as a stated project, budget item or service standard—against dated official records and community observations. Record where each piece of information came from and what has not been checked; neither a document nor an account should be treated as proof by itself.",
        "plain_language_meaning": "Track a public commitment—such as a stated project, budget item or service standard—against dated official records and community observations. Record where each piece of information came from and what has not been checked; neither a document nor an account should be treated as proof by itself.",
        "why_it_matters": "A source-linked record helps readers see what was promised, what evidence was found, what differs and what should be verified next without turning a gap into an accusation.",
        "field_context": "In local service oversight, this can connect a public project or service promise with budget, project or service records and what community members report. The Nigerian oversight manual includes input tracking and follow-up as parts of a community scorecard process.",
        "contextual_use": "For a defined service or project, record the commitment and source date, compare it with available public records and safely gathered community accounts, note differences and missing information, then identify who could verify the next step. A difference is a question to investigate, not proof of misconduct.",
        "learner_output": "A tracking table linking each commitment to its source and date, recorded status, community evidence, unresolved gap, responsible body response and next verification step.",
        "limitations": [
            "A difference between a promise and available evidence does not by itself prove misconduct.",
            "Public portals and documents may be incomplete, delayed or out of date; record the date checked.",
            "A community account can identify an issue but may not represent every service user.",
            "This tracking table is not a formal financial audit or statutory assurance.",
        ],
        "prerequisites": [
            "A defined commitment, service or public standard to check.",
            "The ability to record where a document came from and when it was published.",
            "A safe and permission-aware plan for gathering community accounts.",
        ],
        "valid_alternatives": [
            "Review an official administrative dashboard when field access is not available; state that the dashboard may not show every local experience.",
            "Use a formal audit when the question requires an independent financial examination under the applicable rules.",
        ],
        "complements": [
            "Use a community scorecard when service users and providers can discuss evidence and agree local actions.",
            "Read official statistics and budget records to understand what was measured or funded.",
            "Use direct observation or service-user feedback when safe, permitted and relevant.",
        ],
    },
}

TASK_EXPLANATIONS = {
    "area-task:d078-politics-governance-public-policy-citizen-participation-process|area_enrichment_item:d078-a34-a03-competency-inclusion-response-accountability": "For a decision-linked participation process, plan who may be left out, what access support may help, how contributions will be recorded, and who will tell participants how the authority considered them. A response plan supports accountability; it does not promise that public suggestions will be adopted.",
    "area-task:d078-politics-governance-public-policy-regulatory-impact-assessment|area_enrichment_item:d078-a34-a03-competency-options-impact-analysis": "When comparing rule options, state the problem and goal, examine realistic alternatives, and show what evidence suggests about likely effects on different groups. Make assumptions and missing evidence visible; an options table informs the decision but does not make it.",
    "area-task:d078-politics-governance-public-policy-regulatory-impact-assessment|area_enrichment_item:d078-a34-a03-knowledge-regulatory-policy-cycle": "Use this context to locate the decision in the specific regulator's process: who has authority, whether the rule is proposed or active, when views can be given, who implements it and what records can be checked later. Procedures differ by authority and jurisdiction.",
    "area-task:d078-politics-governance-public-policy-legislative-community-scorecard-oversight|area_enrichment_item:d078-a34-a03-method-community-scorecard": "For local service oversight, bring service-user evidence and relevant public records into a structured discussion with providers, then record agreed actions and follow-up. A community scorecard can flag issues to verify; it is not a formal audit or proof of wrongdoing.",
    "area-task:d078-politics-governance-public-policy-citizen-participation-process|area_enrichment_item:d078-a34-a03-method-participation-design": "Use this when a public decision is still open and the authority can consider public input. Choose a format that fits the question and affected groups, plan access and response, and explain what input can influence. Participation is not automatically representative or binding.",
    "area-task:d078-politics-governance-public-policy-regulatory-impact-assessment|area_enrichment_item:d078-a34-a03-method-ria": "Use a regulatory impact assessment to compare a proposed or existing rule with realistic alternatives, including non-rule options where relevant. State the problem, evidence, likely effects, costs and uncertainties; it supports the responsible authority and does not itself make the rule.",
    "area-task:d078-politics-governance-public-policy-legislative-community-scorecard-oversight|area_enrichment_item:d078-a34-a03-skill-public-evidence-tracking": "Link a defined public commitment to dated official records and safely gathered community observations. Record gaps and the next verification step; a mismatch prompts follow-up but does not establish misconduct or replace a formal audit.",
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        for field in fields:
            node.pop(field, None)
        for context in node.get("area_task_contexts", []) or []:
            if f"{context.get('task_family_id')}|{node_id}" in TASK_EXPLANATIONS:
                context.pop("explanation", None)
    for node_id in SOURCE_IDS_BY_ITEM:
        nodes[node_id].pop("evidence", None)
        nodes[node_id].pop("source_references", None)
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


def make_source_reference(source_id: str, registry: dict[str, Any], node: dict[str, Any]) -> dict[str, Any]:
    source = registry.get(source_id)
    if source is None:
        source = next((ref for field in ("evidence", "source_references") for ref in node.get(field, []) or [] if isinstance(ref, dict) and ref.get("id") == source_id), None)
    if source is None:
        raise KeyError(f"Source record/reference not found: {source_id}")
    return {"id": source_id, "title": source.get("title", source_id), "url": source.get("url", ""), "locator": source.get("locator", source.get("supports", "")), "source_role": "area_item_evidence"}


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise ValueError(f"Missing nodes: {sorted(set(COPY) - set(nodes))}")
    if len(COPY) != 7 or len(TASK_EXPLANATIONS) != 7:
        raise AssertionError("Frozen batch must contain exactly seven items and task links")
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
        before_fields = {field: copy.deepcopy(node.get(field)) for field in fields}
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        refs = [make_source_reference(source_id, registry, node) for source_id in SOURCE_IDS_BY_ITEM.get(node_id, [])]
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
        raise AssertionError(f"Task edges missing: {sorted(set(TASK_EXPLANATIONS) - seen)}")
    for node_id in COPY:
        for context in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{context.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                nested_rows.append({"node_id": node_id, "task_family_id": context.get("task_family_id"), "old_explanation": context.get("explanation"), "new_explanation": TASK_EXPLANATIONS[pair]})
                context["explanation"] = TASK_EXPLANATIONS[pair]
    if len(edge_rows) != 7 or len(nested_rows) != 7:
        raise AssertionError(f"Expected 7 task edges and contexts; got {len(edge_rows)} and {len(nested_rows)}")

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
        "scope": "Seven existing selectable Politics, Governance and Public Policy area items, their seven task-item edge explanations and embedded task contexts, plus four official source registry entries.",
        "source_search": {
            "queries": [
                "OECD guidance on decision-linked citizen participation, inclusion, response and feedback",
                "OECD Regulatory Impact Assessment principles and minimum elements",
                "Nigerian Safety Investigation Bureau rulemaking handbook definition and limits of RIA",
                "Nigerian NILDS Legislative Oversight Manual community scorecard stages, outputs and limits",
            ],
            "source_ids": list(SOURCES),
            "limits": "OECD material is methodological guidance, not Nigerian law. The NSIB rulemaking handbook is bureau-specific. The NILDS manual supports a Nigerian legislative/service-oversight example but does not establish causal impact or formal audit conclusions.",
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
        "# D078 Area Context Copy Repair — Batch 4",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote seven existing Politics, Governance and Public Policy items: inclusive participation and response, regulatory-option impact comparison, the regulatory policy cycle, community scorecards, participation-process design, regulatory impact assessment, and public-evidence tracking. Technical terms are defined in context; examples are tied to the existing tasks and source records.",
        "",
        "Replaced seven internal 'source contract places this item under...' task explanations and synchronized the seven embedded task contexts. No lanes, ownership, route links, visibility, selectability or sequence changed.",
        "",
        "## Sources checked",
        "",
        "- [OECD Regulatory Impact Assessment](https://www.oecd.org/en/publications/regulatory-impact-assessment_7a9638cb-en.html) — compares likely effects of rules and alternatives as decision support; not Nigerian law.",
        "- [OECD Guidelines for Citizen Participation Processes](https://www.oecd.org/en/publications/2022/09/oecd-guidelines-for-citizen-participation-processes_63b34541.html) — decision link, inclusion, response and feedback.",
        "- [NILDS Legislative Oversight Manual](https://nilds.gov.ng/wp-content/uploads/2022/10/oversight_manual.pdf) — Nigerian community-scorecard steps, school-service examples and action planning; not causal or formal audit evidence.",
        "- [Nigerian Safety Investigation Bureau Rulemaking Handbook](https://edoc.nsib.gov.ng/app/static/images/Uploaded/Investigation_RuleMaking_Handbook_Issue_01_Rev_01_Sept_2023.pdf) — a specific agency's RIA process, not a universal procedure for all regulators.",
        "",
        "## Validation",
        "",
        "- 7 item nodes, 7 task edges and 7 embedded task contexts updated.",
        "- Protected-field hash matched before and after; IDs, ownership, visibility, selectability, requirement lanes, route links, selection policy and sequence were preserved.",
        "- Canonical graph JSON and compressed graph round-trip matched.",
        "- Runtime export and rendered/mobile/desktop review remain open.",
        "",
        "Full before/after fields and edge explanations are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH4.json`.",
    ]
    REPORT_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "nested_contexts": len(nested_rows), "protected_hash_match": before == after, "graph_gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
