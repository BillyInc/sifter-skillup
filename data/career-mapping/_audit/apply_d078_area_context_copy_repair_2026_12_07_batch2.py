"""Repair 12 D078 area item contexts and their existing explanation edges.

This is a copy-only batch. It freezes item IDs, route/edge topology, ownership,
lanes, selection, and sequence data, then writes a before/after review report.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_07_BATCH2.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_07_BATCH2.md"
AS_OF = "2026-12-08"

SOURCES = {
    "src:cdc-program-evaluation-framework-2024": {
        "title": "CDC Program Evaluation Framework, 2024",
        "publisher": "U.S. Centers for Disease Control and Prevention",
        "url": "https://www.cdc.gov/mmwr/volumes/73/rr/rr7306a1.htm",
        "locator": "Types of Evaluation: process/implementation evaluation examines delivery; outcome evaluation measures whether intended outcomes were achieved and cannot attribute causality; impact evaluation estimates outcomes with and without the programme to assess causal effects.",
        "supports": "Defining and distinguishing process, outcome and impact evaluation, including the limit that outcome evaluation alone does not establish causation.",
        "limits": "CDC framework; used for general evaluation concepts, not Nigerian policy or legal requirements.",
        "accessed": AS_OF,
    },
    "src:aapor-sample-design-standards": {
        "title": "Standards and Ethics: Designing Your Sample",
        "publisher": "American Association for Public Opinion Research",
        "url": "https://aapor.org/standards-and-ethics/",
        "locator": "Designing Your Sample: a sampling frame is the list or information that makes it possible to contact potential respondents from the population; discussion of frame coverage and matching a sample to the population of study.",
        "supports": "Defining a sampling frame in survey work and explaining why its coverage matters for whom the sample can represent.",
        "limits": "Professional survey guidance, not a guarantee of representativeness or a local legal standard.",
        "accessed": AS_OF,
    },
}

SOURCE_IDS_BY_ITEM = {
    "area_enrichment_item:d078-a03-method-programme-evaluation": ["src:cdc-program-evaluation-framework-2024"],
    "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence": ["src:cdc-program-evaluation-framework-2024"],
    "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement": ["src:aapor-sample-design-standards"],
}


COPY: dict[str, dict[str, Any]] = {
    "area_enrichment_item:d078-a03-competency-evaluation-judgement": {
        "label": "Interpret programme findings in their real-world setting",
        "meaning": "Evaluation judgement is a reasoned conclusion about a programme's value or results, based on evidence and stated criteria. A context-sensitive judgement also considers the setting, who was reached, stakeholder perspectives and uncertainty.",
        "what_it_is": "It explains which criteria were applied, what evidence supports the conclusion, whose experience is represented and which conditions may change how the result should be understood.",
        "why_it_matters": "The same reported result can have different implications across communities or delivery settings. Showing context helps prevent a finding from being applied more broadly than the evidence allows.",
        "field_context": "In public-policy evaluation, this is the interpretation step after evidence has been gathered. It connects measured results with implementation conditions and affected groups without replacing the evidence with opinion.",
        "contextual_use": "When reviewing a public intervention, compare what the records show with who received the service, how it was delivered and whose views may be missing. State which parts of the conclusion are well supported and where context or uncertainty limits it.",
        "limitations": [
            "Context can help explain why findings differ, but it cannot repair weak measures, missing records or a study design that cannot answer the question.",
            "Stakeholder views should be represented accurately; no single interview or group automatically speaks for everyone affected.",
        ],
        "valid_alternatives": [
            "Routine monitoring can show whether activities or targets were recorded; an audit can examine compliance or financial controls; statistical analysis can estimate patterns. Each answers a narrower question and does not, by itself, provide a context-grounded evaluation judgement.",
        ],
    },
    "area_enrichment_item:d078-a03-knowledge-institutions-policy": {
        "label": "Map who makes, carries out and is affected by public decisions",
        "meaning": "Political institutions are the bodies and rules that organize public authority. Policy process is how a public issue is considered, decided, put into practice and reviewed; this knowledge identifies the responsible bodies and affected groups.",
        "what_it_is": "For a specific decision, identify the level and body responsible, the rules or mandate it works under, the agencies that carry it out and the people or organizations affected.",
        "why_it_matters": "Public decisions often involve several institutions. Knowing who decides and who implements helps direct research to the right records and prevents responsibility from being assigned to the wrong body.",
        "field_context": "In Politics, Governance and Public Policy, this provides the subject knowledge for analyzing authority, policy choices and implementation. The relevant institutions depend on the issue and jurisdiction being studied.",
        "contextual_use": "Before analyzing a public decision, trace the issue from the body that has authority through the organizations responsible for delivery, then identify groups affected. Use current laws, official records and credible local evidence for the specific jurisdiction.",
        "limitations": [
            "A map of institutions does not establish that a policy was implemented as intended or explain its effects; those claims need evidence about implementation and outcomes.",
            "Institutional responsibilities can change. Check current authoritative records for the jurisdiction rather than relying on a general description.",
        ],
        "valid_alternatives": [
            "Comparative politics is useful when the question compares political systems or institutions; public administration focuses more closely on how public organizations operate; legal analysis interprets laws and powers. These are different lenses, not interchangeable names for policy-process knowledge.",
        ],
    },
    "area_enrichment_item:d078-a03-method-policy-evidence-review": {
        "label": "Compare possible public actions using relevant information",
        "meaning": "A policy evidence review defines a decision question and assesses relevant research or records. Options appraisal compares feasible responses against stated criteria, expected effects, trade-offs and uncertainty; it does not by itself prove that an option will cause a particular result.",
        "what_it_is": "The review makes its question, search or evidence sources, comparison criteria and reasoning visible. An appraisal then uses that evidence to compare policy choices, including important costs, benefits, distributional effects or practical constraints when those are supported by the available evidence.",
        "why_it_matters": "Decision-makers need to see both what evidence says and how each option compares. Making assumptions and trade-offs explicit reduces the risk that a preferred option is presented as the only evidence-based choice.",
        "field_context": "In governance and public policy, this item supports a bounded review when a decision requires comparing possible responses to an issue. The depth of appraisal should match the decision, available evidence and project resources.",
        "contextual_use": "Start with the decision that needs to be made. Gather evidence relevant to the issue and affected groups, compare the feasible options using clear criteria, and state where expected effects or trade-offs remain uncertain. Keep evidence-based findings separate from value choices.",
        "limitations": [
            "A comparison is only as credible as its evidence, criteria and assumptions. It is not automatically a formal cost-benefit, regulatory or legal assessment.",
            "An evidence review can identify likely effects and gaps; it cannot guarantee how a policy will work in a setting that has not been studied.",
        ],
        "valid_alternatives": [
            "A literature review summarizes scholarship; a rapid evidence assessment uses a narrower, time-bounded search; programme evaluation examines a particular intervention's delivery or results. Choose the narrower approach when the task is to summarize research, answer quickly or assess one programme rather than compare policy choices.",
        ],
    },
    "area_enrichment_item:d078-a03-method-programme-evaluation": {
        "label": "Assess a programme and map how it is expected to create change",
        "meaning": "A theory of change describes how a programme's activities are expected to lead to intended results and states the assumptions behind that pathway. Programme evaluation assesses the programme against a stated purpose using evidence about its design, delivery or results.",
        "what_it_is": "A process evaluation checks how a programme was delivered and whom it reached. An outcome evaluation—a planned check of whether intended changes were observed—examines those changes. An impact evaluation estimates whether the programme caused them using a design that supports that comparison. A theory-of-change map describes expectations, not proof that the pathway occurred.",
        "why_it_matters": "Separating the expected pathway from observed evidence helps show whether a programme was delivered, whether outcomes changed and whether the programme can credibly be said to have caused those changes.",
        "field_context": "For a public intervention, this combines a programme explanation with questions about implementation and results. The evaluation type should follow the decision and evidence required; not every programme review needs a causal impact estimate.",
        "contextual_use": "Describe the programme's activities, intended results and assumptions, then identify whether the task is to check delivery, observe changes or estimate causal effects. Match the evidence and comparison design to that question, and state what the design cannot establish.",
        "limitations": [
            "A theory-of-change diagram records an expected explanation; it does not show that the programme caused the results.",
            "Causal impact claims require a credible comparison and explicit assumptions. Simple before-and-after change alone may reflect other events.",
        ],
        "valid_alternatives": [
            "Routine monitoring tracks ongoing activities or indicators; an audit checks specified controls or compliance; implementation research studies how delivery happens. Use these for their focused questions. They do not replace an outcome or impact evaluation when the decision requires evidence about change or causation.",
        ],
        "requirement_reason": "Useful when your selected task examines how a programme is delivered or what changes it produces. A policy-process or evidence-review task may not need programme evaluation, so this remains optional and skippable.",
    },
    "area_enrichment_item:d078-a03-method-survey-sampling": {
        "label": "Design a survey with clear questions and a sound coverage plan",
        "meaning": "Survey design plans how to ask comparable questions and collect answers from a defined population. It specifies question wording, how people or cases are included, how answers are measured and how the survey is delivered.",
        "what_it_is": "A survey may question everyone in a defined group or select a sample. Its plan records the target population, the source used to reach them, question wording, collection mode and likely nonresponse. These choices affect which opinions the results can describe.",
        "why_it_matters": "People may understand a question differently, be missed by the way the survey is distributed or choose not to answer. Reviewing wording and coverage helps readers judge what the results represent.",
        "field_context": "In political-opinion research, a survey can describe reported views at a stated time. It does not automatically measure every resident's opinion or explain why people hold a view.",
        "contextual_use": "For an opinion question, define whose views are needed, write and test questions that ask about that issue, choose a suitable collection mode and document who could be missed or decline to answer. Report the population and dates the results cover.",
        "limitations": [
            "A large number of responses does not by itself make results representative; coverage, selection, wording, mode and nonresponse also matter.",
            "Survey answers describe reported responses under the study conditions; they do not necessarily predict behaviour or establish causes.",
        ],
        "valid_alternatives": [
            "Interviews can explore how individuals explain a view; focus groups examine discussion among participants; document analysis examines recorded statements; observation records behaviour in a setting. Choose among them based on whether the question needs comparable answers, detailed accounts, existing records or observed action.",
        ],
    },
    "area_enrichment_item:d078-a03-skill-policy-brief-writing": {
        "label": "Write a short decision note about a public issue",
        "meaning": "A policy brief is a short, decision-focused document that summarizes relevant evidence, explains its meaning and limits, and may set out options or recommendations.",
        "what_it_is": "A clear brief distinguishes findings (what the evidence shows), interpretation (what those findings may mean), values or priorities (what matters to decision-makers and affected groups) and recommendations (possible actions based on evidence and priorities).",
        "why_it_matters": "Readers can see which statements are evidence-based, where judgement enters and what remains uncertain before they decide whether to act.",
        "field_context": "In governance and public policy, the brief translates a bounded analysis for a particular decision and audience. Its format and length should fit that use rather than imitate a fixed template.",
        "contextual_use": "Name the policy question and intended readers, summarize the strongest relevant evidence, compare options or explain the finding, and place uncertainty and limitations next to the claim they affect. Label recommendations as recommendations rather than measured results.",
        "limitations": [
            "A concise brief cannot include every detail of a complex analysis; provide a fuller report or traceable sources when readers need to check methods and evidence.",
            "Clear writing does not make weak evidence stronger, and a recommendation may depend on values, costs or priorities that the evidence alone cannot settle.",
        ],
        "valid_alternatives": [
            "A technical report gives specialists more detail; an academic paper develops a scholarly argument; a presentation supports discussion. Use the format that fits the audience and decision, while keeping evidence and limitations clear.",
        ],
    },
    "area_enrichment_item:d078-a03-skill-stakeholder-mapping": {
        "label": "Map who decides, implements or is affected by a policy",
        "meaning": "Stakeholders are people, groups or organizations that influence a policy or experience its effects. Stakeholder mapping records their roles, interests, influence and evidence needs for a defined issue.",
        "what_it_is": "For one policy question, identify decision-makers, delivery organizations, funders where relevant, affected groups and other people with relevant knowledge. Record what is known about their roles and where information is missing.",
        "why_it_matters": "The map can reveal whose interests or experiences need attention and which institutions hold relevant information before evidence is gathered or findings are reported.",
        "field_context": "In public-policy analysis, stakeholder mapping helps define the decision context and the people affected. It supports planning and interpretation but is not itself a survey of public opinion.",
        "contextual_use": "Before reviewing a policy or programme, list who can make or carry out the decision, who may benefit or bear costs, and who can provide relevant evidence. Use the map to identify perspectives to investigate, not to claim that every group has been heard.",
        "limitations": [
            "A map can omit less visible groups or reflect the mapper's assumptions; record how names and roles were identified and update the map when evidence changes.",
            "Mapping is not consultation, consent, legal review or representative participation; those require their own processes when applicable.",
        ],
        "valid_alternatives": [
            "For a question limited to formal authority, an institution-and-responsibility map may be enough. If the task concerns lived experience or public opinion, interviews, consultation or a properly designed survey may be needed; a stakeholder map cannot stand in for those evidence sources.",
        ],
    },
    "area_enrichment_item:d078-a04-competency-ethical-cultural-reflexivity": {
        "label": "Protect participants and reflect on researcher influence",
        "meaning": "Ethical and cultural reflexivity means considering how research choices, researcher position and power relationships may affect participants, the evidence collected and its interpretation, while planning respectful and responsible practice.",
        "what_it_is": "Reflexivity is the researcher's ongoing examination of how assumptions, identity, relationships and decisions may shape access, interaction and interpretation. Ethical planning also addresses consent, privacy, potential harm and applicable review requirements.",
        "why_it_matters": "People may answer or behave differently depending on who asks, where the study happens and what they believe will happen to their information. Considering these conditions supports respectful participation and more careful interpretation.",
        "field_context": "In social-behavioural research, this matters when studying people in groups, institutions or sensitive settings. The safeguards depend on the participants, information, method and institutional or legal requirements.",
        "contextual_use": "When planning a behavioural study, consider whether recruitment, questions or the setting could pressure participants or reveal private information. Plan clear information and consent where appropriate, protect data, and note how the researcher's role may shape responses or interpretation.",
        "limitations": [
            "Reflection can identify risks and assumptions but cannot remove every bias or guarantee that no harm will occur.",
            "A learner's reflexive note does not replace institutional ethics review, required approvals or applicable law.",
        ],
        "valid_alternatives": [
            "Institutional ethics review is a formal oversight process where required; personal reflexivity is an ongoing research practice. One does not replace the other, and both may be needed.",
        ],
    },
    "area_enrichment_item:d078-a04-knowledge-behavioural-constructs": {
        "label": "Define the behaviour or idea you want to study",
        "meaning": "A construct is an idea such as attitude, identity, trust or a social norm that cannot usually be observed directly. Researchers define what it means in a particular study and decide what observable evidence could represent it.",
        "what_it_is": "For example, if a study concerns participation, the researcher must say whether that means attending, speaking, voting or another defined action. An indicator is the observable information used to represent the defined idea; it may capture only part of it.",
        "why_it_matters": "If a concept is vague, a question or measure may capture something different from what the researcher intends. A clear definition also helps readers judge whether results can be compared across groups or settings.",
        "field_context": "In social-behavioural research, construct definitions link ideas about attitudes, identity, norms or interaction to interviews, observations, surveys or other evidence. The meaning should fit the population and setting under study.",
        "contextual_use": "Before choosing questions or measures, write what the concept means for this study, who it refers to and what would count as evidence of it. Note what the chosen indicator leaves out instead of treating one measure as the whole concept.",
        "limitations": [
            "An indicator is an imperfect representation of a concept; consistent scores do not by themselves show that the intended idea was measured.",
            "A concept may be understood differently across groups or settings, so comparisons need a check that the definition and measure remain meaningful.",
        ],
        "valid_alternatives": [
            "Social psychology can focus on how people and immediate social situations shape behaviour; sociology can foreground institutions and social structure; anthropology can examine local meanings and practices. Choose the perspective that fits the question, and define any shared construct before comparing results.",
        ],
    },
    "area_enrichment_item:d078-a04-knowledge-identity-groups-context": {
        "label": "Study how group membership and setting relate to behaviour",
        "meaning": "Social identity concerns how people understand group membership; group processes describe how people influence and respond to one another; context includes the social setting and institutions in which interaction occurs.",
        "what_it_is": "This knowledge helps frame questions about how identity, group membership, norms or institutions relate to attitudes and participation. It distinguishes individual experience from group and setting-level explanations.",
        "why_it_matters": "A pattern seen in one group or setting may reflect several conditions, not identity alone. Naming the relevant context helps researchers consider alternative explanations and avoid stereotyping individuals from group-level results.",
        "field_context": "In the social-behaviour area, this supports research on attitudes, identity and participation across groups or settings. The concepts and comparisons should be chosen for the population and question rather than treated as universal categories.",
        "contextual_use": "Define the groups and setting being compared, then ask what social conditions may shape the pattern. Keep observations about groups separate from claims about any individual, and state when the evidence cannot distinguish identity from other differences in context.",
        "limitations": [
            "Group categories can conceal differences within a group; define them carefully and avoid treating membership as a complete explanation of behaviour.",
            "A comparison alone does not show that identity or setting caused a difference; that conclusion depends on the study design and evidence.",
        ],
        "valid_alternatives": [
            "A social-psychological lens may emphasize people and immediate interaction; a sociological lens may emphasize institutions and inequality; an anthropological lens may explore local meanings; a communication lens may examine messages and media. These can complement one another, but the question determines which lens is central.",
        ],
    },
    "area_enrichment_item:d078-a04-method-behavioural-research-design": {
        "label": "Plan how to study and measure behaviour",
        "meaning": "Behavioural research design links a question about people's actions, attitudes or interaction to a defined population, suitable evidence, a way to measure it and an analysis that can support the intended conclusion.",
        "what_it_is": "Observation records behaviour in a setting; a survey asks planned questions; an interview explores accounts in depth; an experiment deliberately assigns or changes a condition where this is ethical and feasible. Reliability means results are sufficiently consistent; validity concerns whether the evidence supports the intended interpretation.",
        "why_it_matters": "The design determines what information is collected and what conclusions it can support. A method that does not fit the question may produce detailed data that still cannot answer it.",
        "field_context": "In social-behavioural research, design choices depend on whether the question asks what people do, what they report, how they understand an experience or how behaviour changes under a specified condition.",
        "contextual_use": "For a defined behaviour or attitude, state who or what will be studied, how the concept will be measured and why the chosen method fits. Plan sampling and safeguards, then note whether the evidence supports description, comparison or a stronger causal claim.",
        "limitations": [
            "A measure can give consistent results while representing the intended idea poorly; reliability and validity are related but not the same.",
            "An experiment is not suitable or ethical for every question, and an observational or survey association alone does not establish causation.",
        ],
        "valid_alternatives": [
            "Observation is useful for recorded behaviour in context; surveys compare planned responses across people; interviews explore meanings and accounts; experiments examine responses to assigned conditions. Choose the approach that answers the question and is feasible and ethical; they are not interchangeable or steps every study must follow.",
        ],
    },
    "area_enrichment_item:d078-a04-method-comparative-mixed-analysis": {
        "label": "Compare group patterns and combine information when useful",
        "meaning": "Comparative analysis examines defined groups or settings for similarities and differences. Mixed-method analysis deliberately combines qualitative evidence, such as accounts or observations, with quantitative evidence, such as counts or measurements, and explains how the findings fit together. Comparison and mixed methods are related choices, not synonyms.",
        "what_it_is": "A comparison defines the groups or settings and checks whether the measures and evidence are comparable. A mixed-method study adds a planned connection between qualitative and quantitative parts, such as using accounts to explain or question a numerical pattern; simply collecting both kinds of data without integrating them is not enough.",
        "why_it_matters": "Comparison can show where patterns differ, while integrated evidence can add context to what a numerical result does or does not capture. Making the connection explicit helps readers see what each source contributes.",
        "field_context": "In social-behavioural research, this can support a question about how group membership or setting relates to attitudes or participation. Use a comparison, a mixed design or both only when they answer distinct parts of that question.",
        "contextual_use": "Define comparable groups and the pattern to examine. If accounts or observations are also needed, state which part of the question they answer and how those findings will be brought together with the numerical results. Report where groups, measures or data sources do not align.",
        "limitations": [
            "Differences between groups may reflect sampling, measurement or setting rather than group membership itself.",
            "Combining data does not automatically make a conclusion stronger; each part must be appropriate and the point of integration must be clear.",
        ],
        "valid_alternatives": [
            "A single-case qualitative study can explore meaning in depth; a survey can compare measured responses across a defined sample; an experiment can test responses to assigned conditions when ethical and feasible. Choose based on the question and available evidence; do not describe them as equivalent or combine them without a reason.",
        ],
    },
}

TASK_EXPLANATIONS = {
    "area-task:d078-politics-governance-public-policy-monitoring-evaluation|area_enrichment_item:d078-a03-competency-evaluation-judgement": "Use this when interpreting a public programme's evidence: connect the result to who was reached, how delivery differed across settings and whose experience is represented, then state what the evidence cannot settle.",
    "area-task:d078-politics-governance-public-policy-institution-and-policy-analysis|area_enrichment_item:d078-a03-knowledge-institutions-policy": "For an institution-and-policy analysis, trace the relevant decision to the body responsible, the organizations that implement it and the groups affected; check current records for that jurisdiction.",
    "area-task:d078-politics-governance-public-policy-policy-evidence-brief|area_enrichment_item:d078-a03-method-policy-evidence-review": "Use this when a governance question requires comparing policy responses: define the decision, assess relevant evidence and make the options, criteria, trade-offs and uncertainty visible.",
    "area-task:d078-politics-governance-public-policy-monitoring-evaluation|area_enrichment_item:d078-a03-method-programme-evaluation": "Use this task-linked item to decide whether the question concerns delivery, observed change or causal impact, then match the evaluation evidence and design to that question.",
    "area-task:d078-politics-governance-public-policy-political-survey-opinion|area_enrichment_item:d078-a03-method-survey-sampling": "For a political-opinion survey, define whose views the result should describe, test the wording and document the selection, collection mode, coverage and nonresponse limits.",
    "area-task:d078-politics-governance-public-policy-policy-evidence-brief|area_enrichment_item:d078-a03-skill-policy-brief-writing": "Use this when the evidence review needs to reach a defined policy audience; separate evidence, interpretation and recommendations so readers can judge the reasoning.",
    "area-task:d078-politics-governance-public-policy-institution-and-policy-analysis|area_enrichment_item:d078-a03-skill-stakeholder-mapping": "For an institution-and-policy analysis, identify decision-makers, delivery bodies and affected groups so the study can check whose roles, evidence and experiences need attention.",
    "area-task:d078-psychology-social-behaviour-behavioural-research-design|area_enrichment_item:d078-a04-competency-ethical-cultural-reflexivity": "Use this while planning a behavioural study to consider how recruitment, researcher-participant relationships, setting and data handling may affect participants and the evidence.",
    "area-task:d078-psychology-social-behaviour-behavioural-research-design|area_enrichment_item:d078-a04-knowledge-behavioural-constructs": "Before selecting measures for a behavioural study, define the attitude, identity or action being examined and specify what observable evidence will represent it in this population.",
    "area-task:d078-psychology-social-behaviour-group-identity-and-participation|area_enrichment_item:d078-a04-knowledge-identity-groups-context": "For a group-and-participation question, define the groups and setting, then consider how identity, interaction and institutions may relate to the pattern without treating group membership as a complete explanation.",
    "area-task:d078-psychology-social-behaviour-behavioural-research-design|area_enrichment_item:d078-a04-method-behavioural-research-design": "Use this to connect the behavioural question to its population, measure and design, and to limit conclusions to what that evidence can support.",
    "area-task:d078-psychology-social-behaviour-group-identity-and-participation|area_enrichment_item:d078-a04-method-comparative-mixed-analysis": "Use this when the task needs a defined group comparison; add qualitative evidence only if it answers a distinct part of the question, and state how both sources will be integrated.",
}

EDGE_EXPLANATIONS = {
    "area_has_foundation|area:d078-politics-governance-public-policy|area_enrichment_item:d078-a03-knowledge-institutions-policy": "For this area, identify the public body with authority, the organizations that carry out its decisions and the people affected. The selected task then determines which jurisdiction, records and policy process to examine.",
    "complements|area_enrichment_item:d078-a03-method-policy-evidence-review|domain-item:d078-document-analysis": "Document analysis can supply evidence for a policy review by examining laws, plans, reports or other records. The review uses relevant evidence to compare options; analyzing documents alone does not complete that comparison.",
    "area_has_foundation|area:d078-psychology-social-behaviour|area_enrichment_item:d078-a04-knowledge-behavioural-constructs": "Define the behaviour or social idea before choosing how to study it. The selected task then determines which population, measure and design are suitable; this foundation does not prescribe one method.",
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
            key = f"{context.get('task_family_id')}|{node_id}"
            if key in TASK_EXPLANATIONS:
                context.pop("explanation", None)
    for node_id in SOURCE_IDS_BY_ITEM:
        nodes[node_id].pop("evidence", None)
        nodes[node_id].pop("source_references", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    allowed_edge_keys = set(EDGE_EXPLANATIONS)
    allowed_task_keys = set(TASK_EXPLANATIONS)
    for edge in view["edges"]:
        key = f"{edge.get('relationship')}|{edge.get('source')}|{edge.get('target')}"
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if key in allowed_edge_keys or (edge.get("relationship") == "task_has_area_learning_item" and pair in allowed_task_keys):
            edge.pop("explanation", None)
    return digest(view)


def write_atomic(path: Path, raw: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temp, path)
    except Exception:
        try:
            os.unlink(temp)
        except OSError:
            pass
        raise


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    previous = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.exists() else {}
    old_rows = {row["node_id"]: row for row in previous.get("items", [])}
    old_tasks = {row["key"]: row["original_explanation"] for row in previous.get("task_edges", [])}
    old_edges = {row["key"]: row["original_explanation"] for row in previous.get("relationship_edges", [])}
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise ValueError(f"Missing nodes: {sorted(set(COPY) - set(nodes))}")
    if len(COPY) != 12:
        raise AssertionError("The frozen batch must contain exactly 12 items")

    item_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        first_values = old_rows.get(node_id, {}).get("fields_before", {})
        before_fields = {field: first_values.get(field, node.get(field)) for field in fields}
        for field, value in fields.items():
            node[field] = value
        item_rows.append({"node_id": node_id, "fields_before": before_fields, "fields_after": fields, "existing_source_ids": sorted({str(ref.get('id')) for ref in (node.get('evidence') or []) if isinstance(ref, dict) and ref.get('id')})})

    registry = graph.setdefault("external_source_registry", {})
    if not isinstance(registry, dict):
        raise TypeError("Expected external_source_registry to be a mapping")
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source
    for node_id, source_ids in SOURCE_IDS_BY_ITEM.items():
        node = nodes[node_id]
        for source_id in source_ids:
            ref = {"id": source_id, **SOURCES[source_id], "source_role": "area_item_evidence"}
            for collection in (node.setdefault("evidence", []), node.setdefault("source_references", [])):
                key = (ref.get("id"), ref.get("url"), ref.get("locator"))
                if not any((row.get("id"), row.get("url"), row.get("locator")) == key for row in collection if isinstance(row, dict)):
                    collection.append(ref)
    for row in item_rows:
        row["added_source_ids"] = SOURCE_IDS_BY_ITEM.get(row["node_id"], [])

    edge_rows = []
    for edge in graph["edges"]:
        key = f"{edge.get('relationship')}|{edge.get('source')}|{edge.get('target')}"
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if edge.get("relationship") == "task_has_area_learning_item" and pair in TASK_EXPLANATIONS:
            explanation = TASK_EXPLANATIONS[pair]
            edge_rows.append({"id": edge["id"], "key": pair, "relationship": edge["relationship"], "source": edge["source"], "target": edge["target"], "original_explanation": old_tasks.get(pair, edge.get("explanation")), "new_explanation": explanation})
            edge["explanation"] = explanation
        elif key in EDGE_EXPLANATIONS:
            explanation = EDGE_EXPLANATIONS[key]
            edge_rows.append({"id": edge["id"], "key": key, "relationship": edge["relationship"], "source": edge["source"], "target": edge["target"], "original_explanation": old_edges.get(key, edge.get("explanation")), "new_explanation": explanation})
            edge["explanation"] = explanation

    if len(edge_rows) != len(TASK_EXPLANATIONS) + len(EDGE_EXPLANATIONS):
        raise AssertionError(f"Expected 15 graph explanation rows, got {len(edge_rows)}")
    nested_rows = []
    for node_id in COPY:
        for context in nodes[node_id].get("area_task_contexts", []) or []:
            key = f"{context.get('task_family_id')}|{node_id}"
            if key in TASK_EXPLANATIONS:
                original = context.get("explanation")
                context["explanation"] = TASK_EXPLANATIONS[key]
                nested_rows.append({"node_id": node_id, "task_family_id": context.get("task_family_id"), "original_explanation": original, "new_explanation": TASK_EXPLANATIONS[key]})
    if len(nested_rows) != len(TASK_EXPLANATIONS):
        raise AssertionError(f"Expected {len(TASK_EXPLANATIONS)} embedded task contexts, got {len(nested_rows)}")

    for node_id in COPY:
        node = nodes[node_id]
        if node.get("student_visible") is not True or node.get("student_selectable") is not True:
            raise AssertionError(f"Expected an existing visible/selectable item: {node_id}")
        if node.get("blocking_policy") != "never" or node.get("skippable") is not True:
            raise AssertionError(f"Optional item became blocking: {node_id}")
        if node.get("requirement_lane") not in {"useful_optional", "conditional", "choose_one_alternative"}:
            raise AssertionError(f"Unexpected existing lane for {node_id}: {node.get('requirement_lane')}")
    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A protected graph field, route, lane, ownership, edge endpoint, or sequence value changed")

    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, raw)
    write_atomic(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")) != graph:
        raise AssertionError("Graph JSON/gzip round-trip failed")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_only_batch",
        "scope": "12 existing Politics/Governance/Public Policy and Psychology/Social Behaviour area learning items; their task-specific explanations, two area-foundation explanations and one complement explanation.",
        "source_basis": {
            "existing_item_evidence": "Kept the item-level official, professional and local references already attached to each graph node; this batch added no source or learning item.",
            "external_check": [
                {"title": "AEA Evaluator Competencies", "url": "https://www.eval.org/About/Competencies-Standards", "supports": "evaluation methodology, stakeholder/context interpretation, ethical and reflective practice", "limit": "professional competencies, not a local legal requirement"},
                {"title": "AEA Program Evaluation Standards", "url": "https://www.eval.org/About/Competencies-Standards/Program-Evaluation-Standards", "supports": "useful, feasible, fair and accurate evaluation, explicit context and reasoned conclusions", "limit": "evaluation quality standards, not proof about a particular programme"},
                {"title": "APA Guidelines for the Undergraduate Psychology Major, Version 3.0", "url": "https://www.apa.org/ed/precollege/undergraduate-major", "supports": "scientific inquiry, research design, measurement, ethics and interpreting psychological evidence", "limit": "educational guidelines, not a claim that this item is compulsory for every route"},
                {"title": "OpenStax Psychology 2e: Analyzing Findings", "url": "https://openstax.org/books/psychology-2e/pages/2-3-analyzing-findings", "supports": "distinguishing measurement consistency from whether a measure captures its intended concept", "limit": "introductory learning source; item context still comes from the D078 route contract"},
                {"title": "CDC Program Evaluation Framework, 2024", "url": "https://www.cdc.gov/mmwr/volumes/73/rr/rr7306a1.htm", "supports": "process, outcome and impact evaluation distinctions; an outcome evaluation does not establish causality", "limit": "general methodological guidance, not Nigerian policy or law"},
                {"title": "AAPOR Standards and Ethics: Designing Your Sample", "url": "https://aapor.org/standards-and-ethics/", "supports": "sampling-frame meaning and coverage considerations", "limit": "professional survey guidance; does not guarantee representativeness"},
            ],
            "new_source_record_ids": list(SOURCES),
        },
        "counts": {"items_rewritten": len(item_rows), "task_edge_explanations_rewritten": len(TASK_EXPLANATIONS), "embedded_task_context_explanations_synchronized": len(nested_rows), "other_relationship_explanations_rewritten": len(EDGE_EXPLANATIONS), "new_source_records": len(SOURCES)},
        "items": sorted(item_rows, key=lambda row: row["node_id"]),
        "task_edges": edge_rows[:len(TASK_EXPLANATIONS)],
        "relationship_edges": edge_rows[len(TASK_EXPLANATIONS):],
        "embedded_task_contexts": nested_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed. Runtime projection and visual/manual acceptance remain outstanding.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    source_links = "[AEA Evaluator Competencies](https://www.eval.org/About/Competencies-Standards), [AEA Program Evaluation Standards](https://www.eval.org/About/Competencies-Standards/Program-Evaluation-Standards), [APA Psychology Major Guidelines](https://www.apa.org/ed/precollege/undergraduate-major), and [OpenStax Psychology 2e](https://openstax.org/books/psychology-2e/pages/2-3-analyzing-findings)."
    summary = [
        "# D078 Area Context Copy Repair — Batch 2",
        "",
        "**Status:** Source-checked copy repair applied; rendered acceptance remains open.",
        "",
        "## Changes",
        "",
        f"- Rewrote {len(item_rows)} existing area items. The two areas are Politics, Governance and Public Policy and Psychology and Social Behaviour.",
        f"- Rewrote {len(TASK_EXPLANATIONS)} task-to-item explanations and synchronized their {len(nested_rows)} embedded graph context notes.",
        f"- Rewrote {len(EDGE_EXPLANATIONS)} area-foundation/complement explanations without changing relationship endpoints or types.",
        "- Clarified item definitions, task use, conditions, limits and meaningful comparisons; no item, lane, owner, route, or sequence was added or reclassified.",
        f"- Added {len(SOURCES)} official/professional claim-specific source records for evaluation-type distinctions and sampling-frame meaning; no learning-resource link was added.",
        "",
        "## Evidence reviewed",
        "",
        source_links,
        "",
        "The external standards and guidance support the wording of research/evaluation concepts. Local and professional item sources remain attached to the corresponding graph records. APA/AEA/CDC/AAPOR materials are guidance, not a Nigerian legal mandate.",
        "",
        "## Validation and limits",
        "",
        "- Protected graph hash before/after: identical.",
        "- Existing visibility, selectable status, optional/conditional lane, skippability, and nonblocking assertions: passed.",
        "- Graph JSON/gzip round-trip: passed.",
        "- No UI tests, TypeScript check, or rendered review run in this batch.",
        "",
        f"Detailed before/after fields and relationship rows: `{REPORT.relative_to(ROOT)}`.",
        "",
    ]
    REPORT_MD.write_text("\n".join(summary), encoding="utf-8")
    print(json.dumps(report["counts"], indent=2))
    print("Protected graph fields: PASS")
    print("Graph JSON/gzip round-trip: PASS")


if __name__ == "__main__":
    main()
