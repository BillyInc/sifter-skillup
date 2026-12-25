"""Repair the first bounded D078 item/context and relationship-copy batch.

Only student-facing text and source annotations are changed. The script guards
node identity, ownership, requirements, graph topology, route data, sequence
policy, and all non-copy edge fields before writing graph JSON/gzip and a row
level repair report.
"""
from __future__ import annotations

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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_07.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_07.md"
AS_OF = "2026-12-07"


SOURCES: dict[str, dict[str, str]] = {
    "src:cdc-evaluation-questions-design-2024": {
        "title": "Step 3 – Focus the Evaluation Questions and Design",
        "publisher": "U.S. Centers for Disease Control and Prevention",
        "url": "https://www.cdc.gov/evaluation/php/evaluation-framework-action-guide/step-3-focus-the-evaluation-questions-and-design.html",
        "locator": "Evaluation Framework Action Guide, Step 3: purpose, intended users and uses, evaluation questions, evaluation types, and design selection based on purpose, context, resources, and constraints.",
        "supports": "Explaining how evaluation purpose, intended use, questions, context, and feasible design guide one another; distinguishing process, outcome, and impact questions.",
        "limits": "CDC guidance is written for public-health evaluation and is used here for general evaluation-design concepts, not as Nigerian policy or law.",
        "accessed": AS_OF,
    },
    "src:cdc-evaluation-program-description-2024": {
        "title": "Step 2 – Describe the Program",
        "publisher": "U.S. Centers for Disease Control and Prevention",
        "url": "https://www.cdc.gov/evaluation/php/evaluation-framework-action-guide/step-2-describe-the-program.html",
        "locator": "Evaluation Framework Action Guide, Step 2: logic models communicate intended links between activities and outcomes; program description includes context, inputs, activities, outcomes, and stage of development.",
        "supports": "Defining logic models as ways to describe expected links between programme activities and intended outcomes, and distinguishing outputs from outcomes.",
        "limits": "A logic model describes an intended pathway; it does not establish that the pathway occurred or that the programme caused an outcome.",
        "accessed": AS_OF,
    },
    "src:cdc-evaluation-credible-evidence-2024": {
        "title": "Step 4 – Gather Credible Evidence",
        "publisher": "U.S. Centers for Disease Control and Prevention",
        "url": "https://www.cdc.gov/evaluation/php/evaluation-framework-action-guide/step-4-gather-credible-evidence.html",
        "locator": "Evaluation Framework Action Guide, Step 4: align data sources and measures with evaluation questions; select qualitative, quantitative, or integrated methods based on question, ethics, resources, scope, validity, and reliability.",
        "supports": "Explaining how questions guide evidence sources, measures, collection methods, and the conditions for combining qualitative and quantitative evidence.",
        "limits": "CDC guidance is an evaluation framework, not evidence that any one method is suitable for every project.",
        "accessed": AS_OF,
    },
    "src:aapor-best-practices-survey-research-2022": {
        "title": "Best Practices for Survey Research",
        "publisher": "American Association for Public Opinion Research",
        "url": "https://aapor.org/standards-and-ethics/best-practices/",
        "locator": "Best Practices for Survey Research: first ask whether a survey fits the research question, whether timely existing data are available, and whether focus groups, content analysis, or other data are more appropriate; guidance also addresses mode, data quality, and transparent reporting.",
        "supports": "Explaining that surveys are one evidence option and should be chosen in relation to the question, existing data, population coverage, survey mode, and quality constraints.",
        "limits": "Professional guidance, not a guarantee that a particular survey is valid, representative, or suitable.",
        "accessed": AS_OF,
    },
    "src:esrc-research-consent-guidance-2026": {
        "title": "Consent: Research Ethics Guidance",
        "publisher": "UK Research and Innovation, Economic and Social Research Council",
        "url": "https://www.ukri.org/councils/esrc/guidance-for-applicants/research-ethics-guidance/consent/",
        "locator": "Sections on participant information, voluntary participation, data management/security, anonymity, confidentiality, and non-consented administrative data.",
        "supports": "Explaining that participants should understand what happens to their information and that data-care planning continues through collection, analysis, storage, and reporting.",
        "limits": "UKRI/ESRC guidance; applicable institutional review and local law govern each study. It is not Nigerian legal advice.",
        "accessed": AS_OF,
    },
}


ITEM_IDS = {
    "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence",
    "area_enrichment_item:d078-social-research-evaluation-field-and-document-method-choice",
    "area_enrichment_item:d078-social-research-evaluation-programme-theory-and-logic",
    "area_enrichment_item:d078-social-research-evaluation-quantitative-analysis-choice",
    "area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship",
    "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement",
    "area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting",
    "area_enrichment_item:d078-social-research-evaluation-study-question-design",
}

COPY: dict[str, dict[str, Any]] = {
    "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence": {
        "label": "Select evaluation questions, design and credible evidence",
        "meaning": "Evaluation is a planned assessment of a programme's design, delivery or results. An evaluation design links the decision to questions and chooses credible evidence—information gathered and checked so it can answer those questions.",
        "what_it_is": "Choose the type that matches the question. Process evaluation checks delivery and who was reached; outcome evaluation checks intended changes, not what caused them. Impact evaluation estimates whether a programme caused change by comparing results with what might have happened without it. Value-for-money evaluation compares costs and results. An experiment assigns conditions by chance; a quasi-experiment makes a comparison without chance assignment. Both require suitable evidence and stated assumptions.",
        "why_it_matters": "The design should match the decision and evidence needed. This prevents a report from making a causal claim when its data only describe delivery or show that outcomes changed.",
        "field_context": "In Social Research and Evaluation, this item supports a specific evaluation task, such as checking delivery, intended changes, possible programme effects, or results in relation to cost. It is not a foundation required for every social-science path.",
        "contextual_use": "Start by asking who will use the findings and what decision they need to make. For a community service, distinguish whether the question is who it reached, how it was delivered, what changed, or whether it caused the change; then choose information and analysis that can answer that question.",
        "learner_output": "An evaluation design brief naming intended users and decisions, evaluation questions, the approach, data sources, measures, analysis, and limits on the conclusions.",
        "limitations": [
            "A change after a programme does not by itself show that the programme caused it. Causal conclusions need a suitable comparison or a carefully tested explanation of how change occurred.",
            "No design guarantees good evidence. Conclusions must fit the data, assumptions, context, and limits of the chosen approach.",
        ],
        "valid_alternatives": [
            "If the question is only whether activities were delivered as planned, a process evaluation can answer that narrower question without estimating impact.",
            "If a credible comparison is not feasible, a theory-based approach can test whether the expected pathway fits the evidence and consider other explanations; state clearly that it does not provide a precise impact estimate by itself.",
        ],
        "requirement_reason": "Useful when the selected programme-evaluation task needs a design that connects questions to evidence. A narrower delivery review may need less; this item can be skipped on other paths.",
    },
    "area_enrichment_item:d078-social-research-evaluation-field-and-document-method-choice": {
        "meaning": "Method choice matches a research question to the information source that can answer it, considering people, setting, access, sensitivity, and intended use. A survey asks planned questions across respondents; an interview is a guided conversation; a focus group is a facilitated group discussion; document analysis examines existing texts or records.",
        "what_it_is": "These options produce different evidence. Surveys can compare standardized answers across a defined group; interviews can explore individual accounts; focus groups can reveal how views agree or differ in discussion; documents show what was recorded, by whom, and for what purpose.",
        "why_it_matters": "Choosing by the question prevents treating surveys, interviews, group discussions, and documents as interchangeable or assuming every study needs all of them.",
        "field_context": "Within Social Research and Evaluation, this item guides the evidence-source choice for a particular study or evaluation. It is a choice among approaches, not a sequence of methods every learner must complete.",
        "contextual_use": "If you need comparable answers from many people, a survey may fit; if you need detailed accounts, interviews may fit; if interaction between participants matters, a focus group may help; if relevant records already exist, document analysis may be more suitable. Check access, who may be missing, and privacy before deciding.",
        "learner_output": "A short method-choice note explaining the question, chosen source, access and ethics considerations, and why the alternatives fit less well; add a draft question guide or document-selection rule when needed.",
        "limitations": [
            "A survey does not automatically represent a whole population; who can be reached and who responds matters.",
            "Interviews and focus groups provide situated accounts, not population percentages by themselves. Documents reflect their creators, purpose, and recording choices.",
        ],
        "valid_alternatives": [
            "Choose among a survey, interview, focus group, or document analysis according to the evidence needed; they are alternatives, not a cumulative checklist.",
            "Observation or existing records may fit better when the question concerns what people do or what a service recorded. Combine methods only when each answers a defined part of the question and the findings will be brought together deliberately.",
        ],
        "requirement_reason": "Choose the evidence-source option that fits your question. Surveys, interviews, focus groups, and document methods are not a checklist, and this item is not required on every area path.",
    },
    "area_enrichment_item:d078-social-research-evaluation-programme-theory-and-logic": {
        "meaning": "A theory of change explains how programme activities are expected to lead to changes, for whom, and under what conditions. A logic model is usually a compact map of the links among activities, outputs (what the programme delivers), and intended outcomes (the changes it hopes to support).",
        "what_it_is": "The two tools are related but not identical: a logic model lays out the pathway, while a theory of change explains why the links are expected to work and makes assumptions and context explicit. Both describe an expectation to examine, not proof that change occurred.",
        "why_it_matters": "Making the expected pathway clear helps evaluators ask whether the right activities and changes were measured and where the explanation may fail or differ across groups.",
        "field_context": "In Social Research and Evaluation, use this item when an evaluation needs to explain how a programme is expected to produce change and which assumptions or conditions need evidence.",
        "contextual_use": "For a job-support programme, map the expected steps from support offered, to participation or skills gained, to employment changes; note conditions such as access to training and available jobs. The map helps identify which steps need evidence and where unexpected results may occur.",
        "learner_output": "A one-page logic model or programme pathway plus a short explanation of assumptions, context, intended users, and evidence that could test each important link.",
        "limitations": [
            "A diagram records what is expected to happen; it does not show that the programme caused the intended outcome.",
            "The pathway may be incomplete or depend on local conditions. Check it with people who deliver or experience the programme and revise it when evidence changes.",
        ],
        "valid_alternatives": [
            "A descriptive review of activities and context may be enough when the question is only how the programme was delivered; a full theory-of-change account is not needed for every review.",
            "When the question concerns why or for whom change occurred, retain the pathway and test its assumptions with relevant evidence rather than treating the diagram as a result.",
        ],
        "requirement_reason": "Useful when the selected evaluation needs to examine how a programme is expected to create change. A descriptive delivery review may need only a programme description, so this item can be skipped there.",
    },
    "area_enrichment_item:d078-social-research-evaluation-quantitative-analysis-choice": {
        "label": "Analyze numerical results when the study plan supports it",
        "meaning": "Quantitative analysis examines numerical information, such as counts, scores, or dates, to summarize patterns or compare groups and time points. The analysis plan must fit the question, how outcomes were measured, the information available, and the study design.",
        "what_it_is": "Simple summaries, such as totals, percentages, or averages, show what was recorded. A statistical test checks whether a difference is larger than expected from chance variation under its assumptions; a statistical model describes or estimates relationships, sometimes adjusting for other measured factors. The study plan determines what conclusions these calculations support.",
        "why_it_matters": "This route can show the size and uncertainty of a measured pattern. It stops software output or a striking-looking result from being mistaken for proof that a programme caused change.",
        "field_context": "In Social Research and Evaluation, this is a conditional analysis route for evaluation questions that need numeric outcomes or comparisons. It is not the default for every evaluation question or design.",
        "contextual_use": "When an evaluation has attendance counts or survey scores, first check how the measure was defined, who is represented, and whether the design supports a group or time comparison. Then choose a suitable summary or model and report missing information and uncertainty.",
        "learner_output": "An analysis plan and a clearly labelled table or figure stating the measure, comparison, method, missing-data decisions, assumptions, uncertainty, and interpretation limits.",
        "limitations": [
            "Numerical analysis cannot repair weak measurement, missing groups, or biased data. Two measures moving together does not by itself show that one caused the other.",
            "A result that passes a statistical test is not automatically important in practice; explain its size, uncertainty, and context.",
        ],
        "valid_alternatives": [
            "If the question is how people experienced the programme or why delivery differed, qualitative interviews, observations, or document analysis may fit better than numerical analysis alone.",
            "If both the size of a pattern and the reasons behind it matter, combine numeric analysis with qualitative evidence and explain how the two findings will be interpreted together.",
        ],
        "requirement_reason": "Use this conditional branch only when the question, numeric measures, available data, and design support it. Otherwise choose a descriptive or qualitative approach; progression does not depend on this item.",
    },
    "area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship": {
        "label": "Protect participants and handle research information responsibly",
        "meaning": "Research ethics concerns how a study respects people and reduces avoidable harm. Data stewardship is the plan for how information is collected, accessed, protected, retained, linked, shared, and reported during and after the study.",
        "what_it_is": "For work involving people or information that could identify them or expose sensitive details, plan consent or permission, confidentiality, secure access, retention, and reporting together. Consent is a participant's informed, voluntary agreement after learning what taking part involves and how information will be used; confidentiality means preventing unauthorized disclosure of their information.",
        "why_it_matters": "Risks to people and their information can arise during collection, storage, analysis, and reporting. Planning protections at the design stage helps reduce avoidable harm and privacy exposure.",
        "field_context": "In Social Research and Evaluation, this focused plan applies when a task involves participants, identifiable or sensitive information, or linked records. The exact safeguards depend on the people, data, setting, and applicable review requirements.",
        "contextual_use": "Before interviewing people or using individual-level records, decide what information is needed, who can access it, how it will be protected, how long it will be kept, and whether quotations or linked details could identify someone. Follow the relevant institutional review and applicable local requirements.",
        "learner_output": "A study-specific ethics and data-care note covering consent or permission, information collected, access and security, retention, sharing, reporting, and remaining risks.",
        "limitations": [
            "A plan cannot remove every risk. Removing direct names may not prevent identification if records can be linked or the context is distinctive.",
            "Consent is one part of ethical practice, not a substitute for privacy safeguards, institutional review, or applicable legal requirements.",
        ],
        "valid_alternatives": [
            "When individual-level information is unnecessary, public aggregate data (summary counts that do not identify individuals) may reduce privacy exposure; small groups can still be identifiable, so check the source, permitted use, and coverage.",
            "Using existing records with direct identifiers, such as names, removed may avoid collecting new personal information, but does not remove the need to check access conditions, linkage risk, and review requirements.",
        ],
        "requirement_reason": "Use this conditional item when a task involves participants or identifiable or sensitive information. It adds a focused data-care plan; it does not imply that every evaluation collects personal data.",
    },
    "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement": {
        "label": "Choose who or what to study and how to record it",
        "meaning": "Sampling decides which people, cases, places, or records to study; measurement decides how an idea becomes an observed answer, category, indicator, or score. The population is the larger group a study wants to describe; a sample is the part actually observed.",
        "what_it_is": "A sampling frame is the list or source used to select cases. A sample can support claims about a wider group only when its selection and coverage reflect the parts of that group relevant to the question; some word-based studies choose cases for detailed insight and do not aim to represent the whole population statistically.",
        "why_it_matters": "Who is included and how a concept is measured shape what the evidence describes and what conclusions it can support.",
        "field_context": "In Social Research and Evaluation, this item supports study-design and evaluation tasks that must define who or what the evidence covers and how a social or programme concept will be observed.",
        "contextual_use": "For a programme survey, define who is eligible, where their contact information or records come from, how people will be selected, and how each outcome will be measured. Record who may be missed and what that means for claims about the wider group.",
        "learner_output": "A plan stating the group the study wants to describe, the list or source used to select cases, the selection method, who is included or left out, how concepts are recorded, likely gaps or bias, and limits on wider claims.",
        "limitations": [
            "A large sample is not automatically representative; coverage, selection, and who responds also matter.",
            "A qualitative case sample can be suitable for understanding experiences or processes without supporting statistical estimates for the whole population.",
        ],
        "valid_alternatives": [
            "For a numerical estimate about a defined population, probability sampling (selection with known chances) may fit when a suitable list or source and resources are available.",
            "For detailed understanding of selected cases, purposive sampling (choosing cases for their relevance to the question) may fit, but do not present it as an estimate for the whole population. Existing information may also fit when its coverage and measures answer the question.",
        ],
        "requirement_reason": "Use when a task selects people or cases, or measures a concept. A focused inquiry may not need a population estimate, so this item remains conditional and skippable.",
    },
    "area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting": {
        "meaning": "Evaluation reporting presents what the evidence shows and how it was gathered. Planning for use means identifying who needs the findings, what decision or learning they support, and how the findings can reach them.",
        "what_it_is": "Stakeholders are people who deliver, fund, use, or are affected by a programme. A clear report separates findings (what the evidence shows), interpretation (what those findings may mean), and recommendations (possible actions based on evidence and priorities).",
        "why_it_matters": "Readers can see what is known, what remains uncertain, and which statements are evidence-based findings versus proposed actions.",
        "field_context": "In Social Research and Evaluation, this item supports evaluation tasks where findings should inform decisions, accountability, or learning. The audience and format depend on the agreed purpose and intended use.",
        "contextual_use": "Before writing, identify who will use the evaluation and what they need to decide. Report the evidence and uncertainty first, distinguish interpretation from recommendation, and explain when a conclusion depends on resources, values, or assumptions.",
        "learner_output": "A reader-friendly evaluation brief with the question, evidence, methods, findings, uncertainty, limitations, alternative explanations, and recommendations clearly separated.",
        "limitations": [
            "Clear writing cannot strengthen weak evidence or remove disagreement about what should be done.",
            "A recommendation is not a measured finding; show how it follows from the evidence and identify any value or resource choices involved.",
        ],
        "valid_alternatives": [
            "A technical report with a plain-language summary may suit a specialist audience and a wider readership; a concise learning memo may suit an internal improvement decision. Both should report evidence and limits accurately.",
        ],
        "requirement_reason": "Useful when the evaluation needs findings to inform a decision or shared learning. Choose a format that fits the intended readers; this item is not required on every area path.",
    },
    "area_enrichment_item:d078-social-research-evaluation-study-question-design": {
        "meaning": "A study question states what the research needs to find out. Study design is the plan linking that question to the people, cases, or records to examine, the information to collect, the method, timing, safeguards, and analysis.",
        "what_it_is": "A feasible design states what answer would address the question and what evidence could support it. It also records what the planned evidence cannot establish; a protocol is the written plan for carrying out the study.",
        "why_it_matters": "A clear question directs data collection and method choice, helping prevent a study from gathering information that cannot answer its purpose.",
        "field_context": "Within Social Research and Evaluation, this area-level item turns a broad social question into a feasible evidence plan. It supports study tasks without becoming a prerequisite for every area or role route.",
        "contextual_use": "Turn a broad question such as 'Is this service reaching residents?' into a plan: which residents, what counts as being reached, which records or answers can show it, when they are observed, and whose experience might be missing. That plan then guides sampling, measures, and method choice.",
        "learner_output": "A study brief stating the question and purpose, population or cases, evidence sources, sampling and measurement choices, method, safeguards, analysis plan, feasibility, and limits on conclusions.",
        "limitations": [
            "A written plan is not evidence that a study was conducted or that its result is true.",
            "A feasible plan can still miss people or measure a concept poorly; review access, ethics, and likely sources of bias before collecting data.",
        ],
        "valid_alternatives": [
            "For an early exploratory question, a bounded review of existing documents may be enough to identify what is already known before designing new data collection.",
            "When the question is limited to describing existing records, a scoped secondary-data analysis can be narrower than a new field study; state the records' coverage and limits.",
        ],
        "requirement_reason": "Useful when your selected path involves planning a study. Exploratory or document-only tasks may need a narrower plan, so this item is optional and skippable.",
    },
}


TASK_EDGE_COPY = {
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-design-social-study->area_enrichment_item:d078-social-research-evaluation-study-question-design": "For this study-design task, use the item when you need to narrow the social question into a feasible evidence plan, including who or what to study and what the evidence can support.",
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-design-social-study->area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement": "Use this item when the study must state who or what it covers and how the key ideas will be recorded. It is useful when the study needs those choices.",
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-design-social-study->area_enrichment_item:d078-social-research-evaluation-field-and-document-method-choice": "For this study task, choose the evidence source that fits: planned questions to many people (a survey), a guided one-to-one conversation (an interview), a facilitated group discussion (a focus group), or review of existing records (document analysis). These are choices, not steps to complete together.",
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-design-social-study->area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship": "Use this focused item when the study involves participants or information that could identify them, so agreement to take part, access, storage, and reporting are planned for the actual information. It does not make this item a progression blocker.",
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-programme-evaluation->area_enrichment_item:d078-social-research-evaluation-programme-theory-and-logic": "When the evaluation needs to examine how a programme is expected to create change, use this item to map activities, intended changes, assumptions, and context. A descriptive delivery review may need only a shorter programme description.",
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-programme-evaluation->area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence": "Use this item when the task needs a plan for checking a programme: connect the intended readers and decisions to questions, information, and a suitable study design. It does not require every check to test whether the programme caused change.",
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-programme-evaluation->area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting": "Use this item when findings need to inform a decision or shared learning. It helps tailor the report to its readers while separating what the information shows, what remains uncertain, and which actions are recommendations.",
    "task_has_area_learning_item:area-task:d078-social-research-evaluation-programme-evaluation->area_enrichment_item:d078-social-research-evaluation-quantitative-analysis-choice": "Use this choice only when the question needs summaries or comparisons of numbers and the way results were recorded, available records, and study plan support them. Accounts of experience or a simple description of records remain available alternatives.",
}

SEQUENCE_EDGE_COPY = {
    "area-sequence:direct-area-order:18": "Frame the study question first, then decide which people or records to include and how to record the idea being studied. You can develop both together; the question determines which choices are relevant.",
    "area-sequence:direct-area-order:20": "When the review uses a written map of how programme activities are expected to bring about change, describe that pathway and its conditions before choosing what to ask and what information to gather. A simple check of delivery may not need a full map.",
    "area-sequence:direct-area-order:21-workflow": "Decide what you need to learn and how the study will check it first. If it calls for comparing numbers, choose an analysis that fits how results were recorded, the records available, and conditions treated as true; skip this branch when a number comparison is not suitable.",
}

NESTED_RELATIONSHIP_COPY = {
    ("area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence", "builds_on", "D078:social-research-evaluation:programme-theory-and-logic"): "When an evaluation uses a map of how a programme is expected to create change, that pathway and its intended use help shape the evaluation questions and evidence plan. A descriptive review may not need a full change model.",
    ("area_enrichment_item:d078-social-research-evaluation-field-and-document-method-choice", "supports", "D078:social-research-evaluation:study-question-design"): "Choosing an evidence source can refine a feasible study plan, but the question should determine what evidence is needed; method choice does not replace the question.",
    ("area_enrichment_item:d078-social-research-evaluation-quantitative-analysis-choice", "requires", "D078:social-research-evaluation:evaluation-design-and-evidence"): "Use analysis of numbers only after the question and study plan show that numerical information is needed and can support the comparison; this does not make the optional analysis item a progression requirement.",
    ("area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship", "requires", "D078:social-research-evaluation:sampling-and-measurement"): "Safeguards should fit who or what is included and what information will be collected. For participant or identifiable data, plan these choices together; this explanatory link is not a universal prerequisite.",
    ("area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement", "builds_on", "D078:social-research-evaluation:study-question-design"): "The question determines which people, cases, or measures can provide relevant evidence. Refine sampling and measurement with the question rather than treating them as a default checklist.",
    ("area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting", "supports", "D078:social-research-evaluation:evaluation-design-and-evidence"): "The evaluation's purpose and intended readers shape what findings need to be reported and how. Reporting should preserve the design's uncertainty and limits.",
}

ITEM_SOURCE_IDS = {
    "area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence": ["src:cdc-evaluation-questions-design-2024"],
    "area_enrichment_item:d078-social-research-evaluation-field-and-document-method-choice": ["src:cdc-evaluation-credible-evidence-2024", "src:aapor-best-practices-survey-research-2022"],
    "area_enrichment_item:d078-social-research-evaluation-programme-theory-and-logic": ["src:cdc-evaluation-program-description-2024"],
    "area_enrichment_item:d078-social-research-evaluation-quantitative-analysis-choice": ["src:cdc-evaluation-credible-evidence-2024"],
    "area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship": ["src:esrc-research-consent-guidance-2026"],
    "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement": ["src:cdc-evaluation-credible-evidence-2024", "src:aapor-best-practices-survey-research-2022"],
    "area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting": ["src:cdc-evaluation-questions-design-2024"],
    "area_enrichment_item:d078-social-research-evaluation-study-question-design": ["src:cdc-evaluation-questions-design-2024", "src:cdc-evaluation-credible-evidence-2024"],
}


def canonical_hash(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(graph: dict[str, Any]) -> dict[str, str]:
    node_copy_fields = set(COPY[next(iter(COPY))]) | {"evidence", "source_references"}
    nodes = []
    for node in graph["nodes"]:
        kept = {key: value for key, value in node.items() if key not in node_copy_fields | {"relationships"}}
        if "relationships" in node:
            kept["relationships"] = [
                {key: value for key, value in row.items() if key != "explanation"}
                if isinstance(row, dict) else row
                for row in node.get("relationships", [])
            ]
        nodes.append(kept)
    edges = [
        {key: value for key, value in edge.items() if key != "explanation"}
        for edge in graph["edges"]
    ]
    other_graph = {key: value for key, value in graph.items() if key not in {"nodes", "edges", "external_source_registry"}}
    return {
        "node_noncopy": canonical_hash(nodes),
        "edge_nonexplanation": canonical_hash(edges),
        "routes_and_contracts": canonical_hash(other_graph),
    }


def append_ref(rows: list[dict[str, Any]], reference: dict[str, Any]) -> None:
    key = (reference.get("id"), reference.get("url"), reference.get("locator"))
    if not any((row.get("id"), row.get("url"), row.get("locator")) == key for row in rows if isinstance(row, dict)):
        rows.append(reference)


def write_atomic(path: Path, payload: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(payload)
        os.replace(temp_name, path)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    previous_report = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.exists() else {}
    previous_item_rows = {row.get("node_id"): row for row in previous_report.get("items", []) if isinstance(row, dict)}
    previous_task_edges = {row.get("id"): row.get("old") for row in previous_report.get("task_item_edges", []) if isinstance(row, dict)}
    previous_sequence_edges = {row.get("id"): row.get("old") for row in previous_report.get("workflow_sequence_edges", []) if isinstance(row, dict)}
    previous_nested = {
        (row.get("node_id"), row.get("type"), row.get("target_id")): row.get("old")
        for row in previous_report.get("nested_item_relationships", []) if isinstance(row, dict)
    }
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    missing = sorted(ITEM_IDS - set(nodes))
    if missing:
        raise ValueError(f"Copy batch nodes not found: {missing}")
    if set(COPY) != ITEM_IDS:
        raise ValueError("Copy map and frozen item ID set differ")

    old_copy: dict[str, dict[str, Any]] = {}
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        first_seen = previous_item_rows.get(node_id, {}).get("fields_before", {})
        old_copy[node_id] = {
            field: first_seen.get(field, node.get(field))
            for field in fields
        }
        for field, value in fields.items():
            node[field] = value

    registry = graph.setdefault("external_source_registry", {})
    if not isinstance(registry, dict):
        raise TypeError("Expected external_source_registry to be a mapping")
    original_registry = graph.get("external_source_registry", {}).copy()
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Source ID already exists with different content: {source_id}")
        registry[source_id] = source
    for node_id, source_ids in ITEM_SOURCE_IDS.items():
        node = nodes[node_id]
        for source_id in source_ids:
            source = {"id": source_id, **SOURCES[source_id], "source_role": "area_item_evidence"}
            append_ref(node.setdefault("evidence", []), source)
            append_ref(node.setdefault("source_references", []), source)

    changed_task_edges: list[dict[str, Any]] = []
    changed_sequence_edges: list[dict[str, Any]] = []
    edge_map = {edge.get("id"): edge for edge in graph["edges"]}
    for edge_id, explanation in TASK_EDGE_COPY.items():
        edge = edge_map.get(edge_id)
        if edge is None:
            raise ValueError(f"Expected task edge not found: {edge_id}")
        changed_task_edges.append({"id": edge_id, "source": edge.get("source"), "target": edge.get("target"), "old": previous_task_edges.get(edge_id, edge.get("explanation")), "new": explanation})
        edge["explanation"] = explanation
    for edge_id, explanation in SEQUENCE_EDGE_COPY.items():
        edge = edge_map.get(edge_id)
        if edge is None:
            raise ValueError(f"Expected sequence edge not found: {edge_id}")
        if edge.get("sequence_policy") != "workflow" or edge.get("blocking_policy") != "never":
            raise ValueError(f"Unexpected sequence semantics on {edge_id}")
        changed_sequence_edges.append({"id": edge_id, "source": edge.get("source"), "target": edge.get("target"), "old": previous_sequence_edges.get(edge_id, edge.get("explanation")), "new": explanation})
        edge["explanation"] = explanation

    changed_nested: list[dict[str, Any]] = []
    for node_id, node in nodes.items():
        for relation in node.get("relationships", []) or []:
            if not isinstance(relation, dict):
                continue
            key = (node_id, relation.get("type"), relation.get("target_id"))
            if key in NESTED_RELATIONSHIP_COPY:
                updated = NESTED_RELATIONSHIP_COPY[key]
                nested_key = (node_id, relation.get("type"), relation.get("target_id"))
                changed_nested.append({"node_id": node_id, "type": relation.get("type"), "target_id": relation.get("target_id"), "old": previous_nested.get(nested_key, relation.get("explanation")), "new": updated})
                relation["explanation"] = updated
    if len(changed_nested) != len(NESTED_RELATIONSHIP_COPY):
        raise ValueError(f"Nested relationship count mismatch: {len(changed_nested)} != {len(NESTED_RELATIONSHIP_COPY)}")

    after = protected_snapshot(graph)
    if after != before:
        changed = [key for key in before if after.get(key) != before[key]]
        raise AssertionError(f"Protected D078 fields changed during the copy repair: {changed}")
    if any(registry.get(key) != value for key, value in original_registry.items()):
        raise AssertionError("A preexisting source-registry record was changed")
    if set(registry) != set(original_registry) | set(SOURCES):
        raise AssertionError("Source registry gained or lost records outside this repair batch")

    for node_id in ITEM_IDS:
        node = nodes[node_id]
        if node.get("requirement_lane") not in {"useful_optional", "choose_one_alternative", "conditional"}:
            raise AssertionError(f"Unexpected lane changed for {node_id}")
        if node.get("student_visible") is not True:
            raise AssertionError(f"Item is no longer visible: {node_id}")
        if node.get("blocking_policy") != "never" or node.get("skippable") is not True:
            raise AssertionError(f"Item blocking/skippable contract changed: {node_id}")

    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, raw)
    write_atomic(GRAPH_GZ, gzip.compress(raw, mtime=0))
    roundtrip = json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8"))
    if roundtrip != graph:
        raise AssertionError("Compressed graph does not round-trip to the updated graph")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_only_batch",
        "scope": "Eight existing student-visible area items in Social Research and Evaluation, their six nested item-relationship notes, eight task-item edges, and three workflow-sequence edge explanations.",
        "source_search": {
            "queries": [
                "official evaluation questions and design, intended users, evaluation types, and limits",
                "official logic model and theory of change definitions and limitations",
                "official evidence collection methods, sampling/measurement, and method choice",
                "official survey best practices and whether a survey fits the question",
                "official social-science research consent and participant data handling guidance",
            ],
            "source_ids": list(SOURCES),
            "search_complete_for_batch_claims": True,
            "limits": "Official CDC and UK Government/UKRI materials are methodological guidance, not Nigerian law. AAPOR is professional survey guidance. Existing item evidence and local task contracts remain the basis for D078 route fit.",
        },
        "counts": {
            "item_nodes_rewritten": len(old_copy),
            "student_visible_task_item_edge_explanations_rewritten": len(changed_task_edges),
            "workflow_sequence_edge_explanations_rewritten": len(changed_sequence_edges),
            "nested_item_relationship_explanations_rewritten": len(changed_nested),
            "new_source_registry_records": len(SOURCES),
        },
        "items": [
            {"node_id": node_id, "fields_before": old_copy[node_id], "fields_after": COPY[node_id], "source_ids": ITEM_SOURCE_IDS.get(node_id, [])}
            for node_id in sorted(ITEM_IDS)
        ],
        "task_item_edges": changed_task_edges,
        "workflow_sequence_edges": changed_sequence_edges,
        "nested_item_relationships": changed_nested,
        "invariant_hashes_before": before,
        "invariant_hashes_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; graph/runtime copy changes still need rendered acceptance.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    summary = [
        "# D078 Area Context Copy Repair — 7 December 2026",
        "",
        "**Status:** First source-checked copy batch applied; rendered acceptance remains open.",
        "",
        "## Scope and result",
        "",
        f"- Rewrote {len(old_copy)} existing Social Research and Evaluation item records, including meaning, concrete use, area context, outputs, limits, comparisons, and optional-choice explanations.",
        f"- Rewrote {len(changed_task_edges)} task-to-item explanations so each states how that item contributes to that specific area task.",
        f"- Rewrote {len(changed_sequence_edges)} workflow-order explanations to agree with their existing source/target and condition.",
        f"- Rewrote {len(changed_nested)} item-level relationship notes; endpoints and relationship types are unchanged.",
        f"- Added {len(SOURCES)} official/professional source records with claim locators and limits.",
        "- Preserved all item IDs, ownership, requirement lanes/reasons except student-facing wording, skippability, nonblocking policy, edge endpoints/types, route ordering, selection logic, and graph topology.",
        "",
        "## Source use",
        "",
        "CDC guidance supports the distinction among evaluation purpose, users, questions, design, and evidence collection. Its logic-model guidance distinguishes activities, outputs, and intended outcomes; the Magenta Book supports evaluation type and method distinctions and their limits. AAPOR supports question-led survey choice and considering other data sources. UKRI/ESRC supports planning participant information and data handling; it is not Nigerian law.",
        "",
        "Sources: [CDC Step 3](https://www.cdc.gov/evaluation/php/evaluation-framework-action-guide/step-3-focus-the-evaluation-questions-and-design.html), [CDC Step 2](https://www.cdc.gov/evaluation/php/evaluation-framework-action-guide/step-2-describe-the-program.html), [CDC Step 4](https://www.cdc.gov/evaluation/php/evaluation-framework-action-guide/step-4-gather-credible-evidence.html), [HM Treasury Magenta Book](https://www.gov.uk/government/publications/the-magenta-book/magenta-book-central-government-guidance-on-evaluation-html), [AAPOR Best Practices](https://aapor.org/standards-and-ethics/), and [UKRI/ESRC consent guidance](https://www.ukri.org/councils/esrc/guidance-for-applicants/research-ethics-guidance/consent/).",
        "",
        "## Remaining work",
        "",
        "This is one bounded batch, not completion of the full D078 copy audit. Review the remaining visible records and technical-term occurrences, reconcile the full census, assess the 103 role-output fallbacks, rebuild the runtime projection, run the required checks, and complete rendered programme-to-domain-to-area-to-role review. The relationship-panel component remains outside this copy batch.",
        "",
        "Detailed before/after fields, source IDs, edges, and invariant hashes are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_07.json`.",
        "",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(summary), encoding="utf-8")
    print(json.dumps(report["counts"], indent=2))
    print("Protected route, ownership, lane, visibility, sequence, and topology hashes: PASS")
    print("Graph JSON/gzip round-trip: PASS")


if __name__ == "__main__":
    main()
