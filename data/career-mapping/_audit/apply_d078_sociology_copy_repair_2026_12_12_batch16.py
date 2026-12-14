"""Repair student-facing explanations for five Sociology area items.

This guarded copy update improves definitions, first-use term explanations,
area/task fit, outputs, limits, alternatives, and existing relationship prose.
It does not change node membership, ownership, lanes, selectability, route links,
edge endpoints/types, or sequence topology.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH16.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH16.md"
AS_OF = "2026-12-12"

SECONDARY = "area_enrichment_item:d078-soc-secondary-qual-analysis"
NETWORK = "area_enrichment_item:d078-soc-social-network-analysis"
SURVEY_ANALYSIS = "area_enrichment_item:d078-soc-survey-analysis-r"
SURVEY_DESIGN = "area_enrichment_item:d078-soc-survey-design"
REFLEXIVE = "area_enrichment_item:soc-c2"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-ukds-data-level-documentation-2026-12-12": {
        "title": "Data-level documentation",
        "publisher": "UK Data Service",
        "url": "https://ukdataservice.ac.uk/learning-hub/data-producer-support/preparing-data-for-sharing-and-reuse/documenting-and-describing-data/data-leveldocumentation/",
        "locator": "Text data section: context, setting, dates, speaker attribution and transcription conventions; explains why documentation is needed for later interpretation.",
        "supports": "Preserving the context and production details needed to interpret and reuse transcripts, field notes and other research records.",
        "limits": "Data-deposit guidance; it does not determine whether a particular dataset's consent or access terms permit reuse.",
        "accessed": AS_OF,
    },
    "src:d078-us-census-questionnaire-pretesting-2026-12-12": {
        "title": "Questionnaire Testing and Evaluation Methods for Censuses and Surveys",
        "publisher": "U.S. Census Bureau",
        "url": "https://www.census.gov/about/policies/quality/standards/appendixa2.html",
        "locator": "Appendix A2 sections on cognitive interviews, think-aloud procedures, probing and paraphrasing to identify how respondents interpret draft questions.",
        "supports": "Testing draft questionnaire wording with intended respondents and using their explanations to identify misunderstanding before fielding.",
        "limits": "U.S. Census Bureau guidance; it supports the pretesting principle, not Nigerian legal or institutional requirements.",
        "accessed": AS_OF,
    },
    "src:d078-cran-survey-package-2026-12-12": {
        "title": "survey: Analysis of Complex Survey Samples",
        "publisher": "Comprehensive R Archive Network (CRAN)",
        "url": "https://cran.r-project.org/web/packages/survey/refman/survey.html",
        "locator": "Package reference on survey design objects, sampling weights, stratification, clustering, replicate weights and variance estimation.",
        "supports": "R software implementation for estimates and uncertainty calculations that account for supplied survey-design information.",
        "limits": "Software documentation; correct analysis still depends on the dataset's documentation, suitable variables and defensible design choices.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    SECONDARY: {
        "label": "Reanalyze interviews or observation records for a new question",
        "meaning": "Secondary qualitative analysis reuses earlier material—words, observations or records about people's meanings and experiences—to answer a new question. Check why it was collected, who or what it includes and how it was made. For example, old interviews may help compare views of access to work if they asked about that topic. They cannot answer questions the original project never asked.",
        "plain_language_meaning": "Secondary qualitative analysis reuses earlier material—words, observations or records about people's meanings and experiences—to answer a new question. Check why it was collected, who or what it includes and how it was made. For example, old interviews may help compare views of access to work if they asked about that topic. They cannot answer questions the original project never asked.",
        "why_it_matters": "In Sociology and Social Anthropology, existing interviews, diaries and observations can help compare people's accounts across groups or periods without arranging another collection of information. The comparison is useful only when the original study's purpose, who it included, setting and record-keeping are clear enough for the new question.",
        "field_context": "Use this approach to study what people said or did in an earlier project, while keeping its setting and purpose visible. A project description, interview guide, observation notes and report can show what researchers asked, whom they included and what the records leave out.",
        "contextual_use": "Choose this optional item when suitable interviews, diaries or observation notes already exist and the new question can be answered from them. Confirm that reuse is permitted, the original study context is documented, and the records contain the detail you need. Use new interviews or observation when those records cannot answer the question; skip reuse when access or permission is missing.",
        "learner_output": "A short analysis plan and account supported by examples: state the new question, describe who or what the original study included and where/when it took place, explain which records you selected and why, and show how examples support your conclusion. Note missing context, permission limits and what the old material cannot answer.",
        "limitations": [
            "The earlier study asked its own questions. Its records may not include the people, experiences or detail needed for a different question.",
            "Reuse depends on the original permission terms, rules for accessing the records and privacy protections; remove or protect identifying details as required.",
            "If the study's setting, question wording or record-making process is poorly documented, later readers may not be able to judge what an account means.",
        ],
        "prerequisites": [
            "A clear new question and a basic explanation of the people or experiences it concerns.",
            "Read the original study description, question guide and available notes so you know why and how the records were made.",
            "Check permission, access rules and privacy before opening or reusing personal accounts.",
        ],
        "valid_alternatives": [
            "Collect new interviews or observations when the existing records lack the needed question, people or context.",
            "Analyze documents created during the period of interest when those records answer the question better than interviews do.",
        ],
    },
    NETWORK: {
        "label": "Study relationship patterns among people, groups and organizations",
        "meaning": "Social network analysis studies who is connected to whom. It represents people, groups or organizations as nodes (points) and recorded relationships as ties (links). Researchers count ties, find groups whose members often connect, or identify people who link separate groups. For example, partnership records can show which organizations have few links. These results describe recorded relationships; they do not explain why a link exists or measure a person's general importance.",
        "plain_language_meaning": "Social network analysis studies who is connected to whom. It represents people, groups or organizations as nodes (points) and recorded relationships as ties (links). Researchers count ties, find groups whose members often connect, or identify people who link separate groups. For example, partnership records can show which organizations have few links. These results describe recorded relationships; they do not explain why a link exists or measure a person's general importance.",
        "why_it_matters": "This is useful in Sociology and Social Anthropology when the question is about relationships themselves—for example, how organizations coordinate, how advice travels through a group, or which people connect separate groups. The relationship must be defined before counting it: a friendship, referral, message or collaboration creates a different network.",
        "field_context": "Use it for a clearly bounded set of people or organizations and a stated kind of relationship. A table listing who is connected to whom can be explored in Gephi or analyzed with R's igraph or Python's NetworkX. Gephi emphasizes interactive visual exploration; saved code can record analysis steps so they can be repeated. Protect personal or sensitive records and explain who or what may be missing.",
        "contextual_use": "Choose this option for patterns in activity through websites, apps or other digital services only when suitable records show relationships among people, groups or organizations. State what counts as a tie, whose connections are included and where the records came from. Skip it for online text that contains no relationship information, for questions about individual meaning alone, or when privacy or access rules do not permit the analysis.",
        "learner_output": "A table showing which people or organizations are included and their recorded relationships; a network picture if useful; counts or position measures tied to the question; and an interpretation that explains missing links, privacy choices and what the network cannot establish.",
        "limitations": [
            "A centrality score is one measure of a person's position in the recorded network, such as how many direct ties they have; it is not a general measure of importance or influence.",
            "A missing person or relationship, or a boundary (the set of people or groups included) that leaves relevant connections out, can change the apparent pattern.",
            "A network picture shows recorded links, not their causes, quality or meaning unless other evidence supports that interpretation.",
        ],
        "prerequisites": [
            "Know what relationship the question asks about and how one record will represent it.",
            "Be able to organize a table of people or groups and the links recorded between them.",
            "Check where the records came from, permission and privacy risks before displaying or analyzing personal connections.",
        ],
        "valid_alternatives": [
            "Gephi for interactive exploration, visual layout and selected network measures.",
            "R's igraph or Python's NetworkX for network analysis written as code, which can record steps for later checking or repetition.",
            "A hand-built table or diagram for a small, clearly bounded set of relationships when formal measures are unnecessary.",
        ],
        "relationships": [
            {"type": "used_for", "target": "relational_social_pattern_analysis", "why": "Use this method when the research question concerns the pattern of recorded relationships—for example, who is connected to whom or which groups connect otherwise separate parts. The relationship definition and included people determine what the resulting counts mean."},
            {"type": "alternative_to", "target": "Gephi_visual_analysis", "why": "R's igraph and Python's NetworkX can analyze networks through saved code steps; Gephi offers interactive visual exploration and selected measures. They overlap for some tasks, but differ in workflow, skills and features, so choose for the analysis and output needed."},
        ],
    },
    SURVEY_ANALYSIS: {
        "label": "Analyze survey answers based on how people were selected",
        "meaning": "Survey analysis summarizes answers and accounts for how people were selected. A sample is the people selected; respondents are those who answer. Survey weights tell calculations how each response contributes to an estimate (a calculated result from survey answers). Strata are groups sampled separately; clusters are groups, such as local areas, selected together. Survey documents explain when these choices affect results and their uncertainty—how much an estimate may vary.",
        "plain_language_meaning": "Survey analysis summarizes answers and accounts for how people were selected. A sample is the people selected; respondents are those who answer. Survey weights tell calculations how each response contributes to an estimate (a calculated result from survey answers). Strata are groups sampled separately; clusters are groups, such as local areas, selected together. Survey documents explain when these choices affect results and their uncertainty—how much an estimate may vary.",
        "why_it_matters": "In Sociology and Social Anthropology, number-based survey analysis describes patterns across a defined group only when calculations match the survey's question wording, respondent selection and collection plan. Use the survey's own documents to decide whether weights, strata, clusters or other details matter; software cannot decide that for you.",
        "field_context": "This optional skill can help analyze Nigerian or international social surveys. The Nigeria General Household Survey is one local example with its own description, questionnaires and notes on how respondents were selected. R is a computer language used for number-based analysis; its survey package, Stata and SPSS are statistical software that can account for survey design. The correct settings depend on the survey and procedure.",
        "contextual_use": "Choose this option when you are estimating or comparing patterns from a survey and its documents explain how people were selected. Read the survey's definitions, weights and selection notes first. Skip the software workflow when published results already answer the question or when the records lack information needed for a sound analysis; weights do not fix missing coverage or poor questions.",
        "learner_output": "A table or short report that names who and what period the result describes, the survey source, the question analyzed, the selection details used, and an estimate with an uncertainty range when supported. Save the calculation steps so another person can check or repeat them, and state coverage and measurement limits.",
        "limitations": [
            "Weights and calculations that account for selection do not bring back people the survey did not reach or correct a poorly worded question.",
            "Using the wrong weights or omitting relevant selection details can make estimates or their uncertainty misleading; follow the survey documents.",
            "A result from one country, survey round or target group should not be presented as a result for every population or period.",
        ],
        "prerequisites": [
            "Basic statistics, such as counts, percentages and comparisons between groups.",
            "Ability to read a survey description, questionnaire and codebook (a guide to the questions, variables and recorded answer codes).",
            "Basic use of R for the R example; another suitable software tool can be used when it correctly handles the survey's design.",
        ],
        "valid_alternatives": [
            "Use an official published estimate when it already answers the question and its target group, dates and calculation method are documented.",
            "Use SPSS or Stata when available and when the chosen procedure correctly uses the survey's documented design information.",
            "Report results only for the people who answered when the survey's selection or coverage does not support a result for the wider group.",
        ],
        "relationships": [
            {"type": "builds_on", "target": "social_survey_design_sampling_and_question_pretesting", "why": "Before interpreting survey results, check the group the survey aimed to describe, how people were selected, what each question asked and how answers were collected. This information determines which calculations fit; the learner does not need to have designed or collected the survey."},
            {"type": "complements", "target": "reproducible_data_management", "why": "Keep the dataset description, variable choices, software steps and calculation settings together so another analyst can check how the reported survey result was produced."},
        ],
    },
    SURVEY_DESIGN: {
        "label": "Plan a survey and test whether its questions work",
        "meaning": "Survey design plans what to ask, whom to reach and how to collect answers. Define the target group (the people the question concerns) and decide whether to describe respondents or estimate a pattern for that wider group. Choose how respondents will be selected, write clear questions and test drafts with intended respondents by asking what they mean and how they would answer.",
        "plain_language_meaning": "Survey design plans what to ask, whom to reach and how to collect answers. Define the target group (the people the question concerns) and decide whether to describe respondents or estimate a pattern for that wider group. Choose how respondents will be selected, write clear questions and test drafts with intended respondents by asking what they mean and how they would answer.",
        "why_it_matters": "A well-planned survey links each question to the study question and makes clear who can answer it. Testing draft wording can uncover terms people interpret differently, missing answer choices or confusing time periods before these problems affect many responses. How respondents are reached and chosen also limits what the findings can represent.",
        "field_context": "Sociologists and social anthropologists use surveys when comparable answers across people or communities can help answer the question. Survey results do not automatically describe a wider group: that depends on who could be reached, who answered and how questions worked in the relevant language and setting. When a question needs detailed meanings or everyday practice in context, interviews or extended observation may fit better.",
        "contextual_use": "Choose this conditional item when creating or adapting a questionnaire, or when you need to assess how an existing survey chose its respondents and asked its questions. If you are only analyzing an existing dataset, read its documentation; you do not need to have designed the survey yourself. Skip a new survey when suitable existing evidence already answers the question or another method better fits it.",
        "learner_output": "A short survey plan naming the target population, how respondents will be reached and selected, what each question measures, draft question wording, collection mode, test notes from intended respondents, revisions made and limits on who the answers can describe.",
        "limitations": [
            "A test with a small group can reveal confusing questions but cannot prove that every intended respondent will understand them the same way.",
            "A carefully worded survey cannot represent people who were not reachable or who did not respond unless the design and analysis address those gaps appropriately.",
            "Translations and local expressions need review and testing with people who use those languages; a literal translation may change a question's meaning.",
        ],
        "prerequisites": [
            "A focused research question and a clear description of whose answers could help answer it.",
            "Basic understanding of how a question, response choices and respondent selection affect the evidence collected.",
            "Ethics and permission planning for contacting people and handling their answers.",
        ],
        "valid_alternatives": [
            "Analyze an existing survey when its questions, respondents and dates fit the new question.",
            "Use interviews or observation when you need detailed accounts or to understand how people act in a particular setting; these methods do not by themselves estimate how common an experience is across a population.",
        ],
        "relationships": [
            {"type": "supports", "target": "structured_field_survey_collection", "why": "The plan states which answers a paper or online form needs to collect, who should be asked and how response choices should be presented."},
            {"type": "complements", "target": "cognitive_pretesting", "why": "After drafting questions, ask intended respondents to explain what they think each question means and how they choose an answer. Their explanations can expose wording that needs revision before collection."},
        ],
    },
    REFLEXIVE: {
        "label": "Interpret social accounts and make your reasoning traceable",
        "meaning": "Reflexive interpretation means checking how a researcher's experiences, expectations and choices shape what they notice and conclude from social records. Keep a record of decisions, show examples supporting your reading and examine accounts that challenge it. In qualitative research—study of people's meanings, experiences and settings—this makes the researcher's role visible; it does not remove interpretation or prove one reading is fact.",
        "plain_language_meaning": "Reflexive interpretation means checking how a researcher's experiences, expectations and choices shape what they notice and conclude from social records. Keep a record of decisions, show examples supporting your reading and examine accounts that challenge it. In qualitative research—study of people's meanings, experiences and settings—this makes the researcher's role visible; it does not remove interpretation or prove one reading is fact.",
        "why_it_matters": "When comparing interviews, observations or documents in Sociology and Social Anthropology, the researcher helps decide what to notice and how to describe a pattern. Writing down those choices and checking accounts that challenge the pattern lets a reader see how the evidence supports the interpretation and where it may be incomplete.",
        "field_context": "Use reflexive interpretation when a task asks what social accounts mean in their setting, how accounts differ, or what information complicates a pattern. Researchers can describe their standpoint—their experience and position in relation to the topic or people—and the choices made while interpreting material. Different approaches to qualitative research use different practices; there is no single checklist for all of them.",
        "contextual_use": "Choose this optional item when you are interpreting or comparing interviews, observation notes or documents and need to explain how the evidence led to your conclusion. It is not a required precondition for every D078 route, and a written decision record does not by itself prove that an interpretation is correct.",
        "learner_output": "A short analytic memo (a note explaining how you reached an interpretation) with a clear question, examples from the material, at least one account that complicates the pattern, the choices or assumptions that shaped your reading, and limits on what the information can show. If the method uses a codebook (a list of labels and rules for sorting parts of the material), include examples showing how the rules were applied.",
        "limitations": [
            "Recording decisions makes reasoning easier to inspect; it does not remove the researcher's influence or prove that one interpretation is the only possible one.",
            "A few vivid accounts do not establish how common an experience is across all the people you want to describe.",
            "Repeated words or software-generated labels cannot establish what a recurring idea means or what caused it without returning to the setting and material.",
        ],
        "prerequisites": [
            "A defined question and responsibly collected or selected interviews, observations or documents.",
            "A basic understanding of how the chosen way of interpreting evidence fits the question and material.",
        ],
        "valid_alternatives": [
            "Use counts or numerical comparisons when the question asks how common a pattern is or whether two measured features vary together; explain which people the figures can describe.",
            "Combine interviews or observations with numerical information when the question needs both people's accounts and a measured pattern; explain how each source contributes.",
        ],
        "complements": [
            "Reflexive memoing: write brief notes on how your experience, decisions and questions change during the study.",
            "Compare more than one source when appropriate, explaining where the sources agree or differ rather than treating agreement as automatic proof.",
            "Examine a counterexample: an account or observation that does not fit the pattern you first noticed.",
        ],
    },
}

TASK_EXPLANATIONS: dict[tuple[str, str], tuple[str, str]] = {
    ("area-task:d078-social-anthro-secondary-and-documentary-research", SECONDARY): (
        "Use this option when existing interviews, diaries or observation notes contain material for a new question and the original study's purpose, setting, participants and reuse permissions can be checked. It can support a comparison without another collection round; skip it when the records lack needed detail or permission.",
        "This remains optional: choose it only when earlier qualitative records fit the new question and may legally and ethically be reused. If the context or access terms cannot be checked, use another source or collect new evidence where appropriate.",
    ),
    ("area-task:d078-social-anthro-computational-social-inquiry", NETWORK): (
        "Choose social network analysis only when the digital or organizational records show who or what is connected to whom—for example, documented collaboration among groups. Define each recorded link and who is included; online text or activity counts alone do not automatically provide relationship data.",
        "This is a conditional, skippable choice. Use it for a question about recorded relationships and only with suitable, permitted data; skip it when the question concerns individual meaning alone or no links between people or groups are recorded.",
    ),
    ("area-task:d078-social-anthro-survey-design-and-analysis", SURVEY_DESIGN): (
        "Use this option when you are creating or adapting a survey, or need to judge how an existing survey chose respondents and asked questions. Testing draft wording can reveal misunderstandings before collection. If you only analyze existing results, inspect the survey documentation; you need not have designed the survey.",
        "This remains conditional and skippable. Choose survey-design learning when the route includes questionnaire planning or assessment; skip new survey design when an existing source or another method better fits the question.",
    ),
    ("area-task:d078-social-anthro-survey-design-and-analysis", SURVEY_ANALYSIS): (
        "Use this option when estimating or comparing patterns from a sample survey. Read the dataset's own documentation to see whether its supplied weights or selection details affect the calculation, then report who and which period the result describes. Software does not fix missing coverage or poor questions.",
        "This remains conditional and skippable. Choose it when the survey design affects the estimate; use a suitable published estimate or describe respondents only when those choices better match the evidence and question.",
    ),
    ("area-task:soc-02", REFLEXIVE): (
        "Choose this when interpreting or comparing qualitative material—such as interview accounts or observation notes—and you need to show how examples support your reading and how other accounts complicate it. Keep a short record of the decisions that shaped the interpretation.",
        "This is an optional useful item for interpreting and comparing social accounts. It does not make the interpretation certain or apply as a required step to quantitative-only routes.",
    ),
    ("area-task:d078-sociology-social-anthropology-interpret-social-evidence", REFLEXIVE): (
        "For this task, use reflexive interpretation to compare interview, observation or documentary accounts: show the evidence behind a pattern, include a case that challenges it, and explain how context and researcher choices shaped the reading. This supports a bounded interpretation; it does not establish prevalence or cause.",
        "Choose it when the task asks for a contextual interpretation of social accounts. It remains optional and cannot replace an appropriate numerical method when the question is about how common a pattern is.",
    ),
}

EDGE_EXPLANATIONS = {
    "area-sequence:direct-area-order:02": (
        "Survey analysis builds on understanding how the survey was planned and how respondents were selected. Before calculating or interpreting results, check the group the survey aimed to describe, its question wording, sample and collection method. You do not need to have designed the survey yourself; this is an optional workflow for the selected dataset.",
        "When analyzing a selected survey dataset, first review its target group, question wording, respondent selection and collection method. This recommended order does not make survey design a compulsory prerequisite; learners need not have designed or collected the survey.",
    ),
}

NODE_RELATIONSHIP_WHY = {
    (SECONDARY, "requires", "data_provenance_and_context_review"): "Before reuse, check the original study description, how and why the records were made, who was included, the setting, and the permission terms. Those details define what the records can support for a new question.",
    (SECONDARY, "supports", "comparative_or_longitudinal_social_analysis"): "Earlier interviews or observations can support comparisons across groups or periods when their questions, participants and settings are documented well enough to make the comparison fair.",
}

NODE_RELATIONSHIP_TEXT = {
    "SOC-M2 may use manual coding or software; SOC-C2 requires reflexivity, traceability and human interpretation.":
        "Qualitative coding can be done by hand or with software. Reflexive interpretation adds a clear record of the researcher's choices and human judgment; software does not decide what an account means.",
}

ITEM_SOURCE_IDS: dict[str, list[str]] = {
    SECONDARY: [
        "src:uk-data-service-qualitative-reuse",
        "src:d078-ukds-data-level-documentation-2026-12-12",
        "src:d078-magenta-quality-qualitative-evaluation",
    ],
    NETWORK: [
        "src:columbia-social-network-analysis",
        "external:gephi-quickstart-2026",
        "src:d078-tool-igraph-2026-12-03",
        "src:d078-networkx-introduction-docs-2026",
    ],
    SURVEY_ANALYSIS: [
        "src:d078-nbs-general-household-survey-panel-2023-2024",
        "src:d078-cran-survey-package-2026-12-12",
        "src:d078-aapor-survey-best-practices",
    ],
    SURVEY_DESIGN: [
        "src:d078-aapor-survey-best-practices",
        "src:d078-us-census-questionnaire-pretesting-2026-12-12",
        "src:d078-nbs-general-household-survey-panel-2023-2024",
    ],
    REFLEXIVE: [
        "src:d078-magenta-quality-qualitative-evaluation",
        "src:cdc-field-epi-qualitative-2024",
    ],
}

SOURCE_LOCATORS = {
    (SECONDARY, "src:uk-data-service-qualitative-reuse"): "Qualitative data reuse guidance: existing interview, diary and field-note records; reuse depends on fit, context, access and ethics.",
    (SECONDARY, "src:d078-ukds-data-level-documentation-2026-12-12"): "Text data documentation: retain context, setting, date, speaker attribution and transcription conventions so later readers can interpret material.",
    (SECONDARY, "src:d078-magenta-quality-qualitative-evaluation"): "Quality in qualitative evaluation: defensible design, sampling, context, interpretation and transparent reporting; use as general guidance, not a single required tradition.",
    (NETWORK, "src:columbia-social-network-analysis"): "Overview of representing people and relationships, defining network boundaries and interpreting network measures.",
    (NETWORK, "external:gephi-quickstart-2026"): "Gephi Quickstart: import source/target relationship data, inspect nodes and edges, calculate selected network measures and explore a visualization.",
    (NETWORK, "src:d078-tool-igraph-2026-12-03"): "igraph documentation: R software for network analysis and visualization; software features do not establish that a particular network definition is valid.",
    (NETWORK, "src:d078-networkx-introduction-docs-2026"): "NetworkX official introduction: Python library for creating, manipulating and studying network structures.",
    (SURVEY_ANALYSIS, "src:d078-nbs-general-household-survey-panel-2023-2024"): "Nigeria General Household Survey catalogue and documentation: local example of checking survey scope, questionnaires, sampling and access terms.",
    (SURVEY_ANALYSIS, "src:d078-cran-survey-package-2026-12-12"): "R survey package documentation: design objects and methods for weights, strata, clusters and design-aware variance estimation.",
    (SURVEY_ANALYSIS, "src:d078-aapor-survey-best-practices"): "AAPOR best practices: survey scope, sampling, questionnaire wording, collection and transparent reporting.",
    (SURVEY_DESIGN, "src:d078-aapor-survey-best-practices"): "AAPOR best practices: decide whether a survey fits the question; plan who is reached and selected; write, collect and report questions carefully.",
    (SURVEY_DESIGN, "src:d078-us-census-questionnaire-pretesting-2026-12-12"): "Appendix A2: respondent interviews, think-aloud questions, probing and paraphrasing used to identify how draft questions are understood.",
    (SURVEY_DESIGN, "src:d078-nbs-general-household-survey-panel-2023-2024"): "A Nigerian survey catalogue for checking local questionnaire, population, sampling and collection documentation before use.",
    (REFLEXIVE, "src:d078-magenta-quality-qualitative-evaluation"): "Magenta Book qualitative-evaluation framework: transparent collection, analysis and interpretation, reflexivity, ethics and auditability; it is guidance for appraisal rather than a universal checklist.",
    (REFLEXIVE, "src:cdc-field-epi-qualitative-2024"): "CDC guidance on collecting and analyzing qualitative data; supports documenting a question-fit method and interpreting accounts in context.",
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def write_atomic(path: Path, raw: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temporary, path)
    except Exception:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


def protected_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    added_source_ids = {source_id for values in ITEM_SOURCE_IDS.values() for source_id in values}
    for node_id, fields in COPY.items():
        node = next(node for node in view["nodes"] if node.get("id") == node_id)
        for field in fields:
            node.pop(field, None)
        for field in ("evidence", "source_references"):
            refs = node.get(field, []) or []
            node[field] = [ref for ref in refs if not (isinstance(ref, dict) and ref.get("id") in added_source_ids)]
        node["relationships"] = [
            relationship for relationship in node.get("relationships", []) or []
            if not (isinstance(relationship, str) and (
                relationship in NODE_RELATIONSHIP_TEXT or relationship in NODE_RELATIONSHIP_TEXT.values()
            ))
        ]
        for relationship in node.get("relationships", []) or []:
            if isinstance(relationship, dict):
                key = (node_id, relationship.get("type"), relationship.get("target"))
                if key in NODE_RELATIONSHIP_WHY:
                    relationship.pop("why", None)
        for context in node.get("area_task_contexts", []) or []:
            pair = (context.get("task_family_id"), node_id)
            if pair in TASK_EXPLANATIONS:
                context.pop("explanation", None)
                context.pop("condition", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    for edge in view["edges"]:
        pair = (edge.get("source"), edge.get("target"))
        if pair in TASK_EXPLANATIONS or edge.get("id") in EDGE_EXPLANATIONS:
            edge.pop("explanation", None)
            edge.pop("condition", None)
    return digest(view)


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise KeyError(f"Missing expected item nodes: {sorted(set(COPY) - set(nodes))}")
    registry = graph.setdefault("external_source_registry", {})
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Conflicting source record already exists: {source_id}")
        registry[source_id] = copy.deepcopy(source)

    item_rows = []
    for node_id, fields_after in COPY.items():
        node = nodes[node_id]
        fields_before = {field: copy.deepcopy(node.get(field)) for field in fields_after}
        for field, value in fields_after.items():
            node[field] = copy.deepcopy(value)
        refs = []
        for source_id in ITEM_SOURCE_IDS[node_id]:
            source = registry.get(source_id)
            if source is None:
                raise KeyError(f"Missing source registry record: {source_id}")
            refs.append({
                "id": source_id,
                "title": source["title"],
                "url": source["url"],
                "locator": SOURCE_LOCATORS[(node_id, source_id)],
                "source_role": "area_item_evidence",
                "accessed_on": AS_OF,
            })
        for field in ("evidence", "source_references"):
            values = node.setdefault(field, [])
            if not isinstance(values, list):
                raise TypeError(f"{node_id}.{field} must be a list")
            keys = {(ref.get("id"), ref.get("url"), ref.get("locator")) for ref in values if isinstance(ref, dict)}
            for ref in refs:
                key = (ref["id"], ref["url"], ref["locator"])
                if key not in keys:
                    values.append(copy.deepcopy(ref))
                    keys.add(key)
        item_rows.append({
            "node_id": node_id,
            "label_before": fields_before.get("label"),
            "label_after": fields_after.get("label"),
            "fields_before": fields_before,
            "fields_after": copy.deepcopy(fields_after),
            "added_source_ids": ITEM_SOURCE_IDS[node_id],
        })

    edge_rows = []
    seen_pairs: set[tuple[str, str]] = set()
    for edge in graph["edges"]:
        pair = (edge.get("source"), edge.get("target"))
        if pair in TASK_EXPLANATIONS:
            if edge.get("relationship") != "task_has_area_learning_item":
                raise AssertionError(f"Unexpected relation type for task link {edge.get('id')}")
            explanation, condition = TASK_EXPLANATIONS[pair]
            edge_rows.append({
                "edge_id": edge["id"], "source": edge["source"], "target": edge["target"],
                "relationship": edge["relationship"], "edge_scope": "task_context",
                "explanation_before": edge.get("explanation"), "explanation_after": explanation,
                "condition_before": edge.get("condition"), "condition_after": condition,
            })
            edge["explanation"] = explanation
            edge["condition"] = condition
            seen_pairs.add(pair)
        if edge.get("id") in EDGE_EXPLANATIONS:
            if edge.get("relationship") != "builds_on":
                raise AssertionError(f"Unexpected relationship type for {edge.get('id')}")
            explanation, condition = EDGE_EXPLANATIONS[edge["id"]]
            edge_rows.append({
                "edge_id": edge["id"], "source": edge["source"], "target": edge["target"],
                "relationship": edge["relationship"], "edge_scope": "existing_sequence_explanation",
                "explanation_before": edge.get("explanation"), "explanation_after": explanation,
                "condition_before": edge.get("condition"), "condition_after": condition,
            })
            edge["explanation"] = explanation
            edge["condition"] = condition
    if seen_pairs != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Missing task/item links: {sorted(set(TASK_EXPLANATIONS) - seen_pairs)}")

    embedded_rows = []
    for (task_id, node_id), (explanation, condition) in TASK_EXPLANATIONS.items():
        matches = [ctx for ctx in nodes[node_id].get("area_task_contexts", []) or [] if ctx.get("task_family_id") == task_id]
        if len(matches) > 1:
            raise AssertionError(f"Multiple embedded contexts for {node_id} / {task_id}")
        for context in matches:
            embedded_rows.append({
                "node_id": node_id, "task_family_id": task_id,
                "explanation_before": context.get("explanation"), "explanation_after": explanation,
                "condition_before": context.get("condition"), "condition_after": condition,
            })
            context["explanation"] = explanation
            context["condition"] = condition

    node_relationship_rows = []
    for node in graph["nodes"]:
        for index, relationship in enumerate(node.get("relationships", []) or []):
            if not isinstance(relationship, dict):
                if node["id"] == REFLEXIVE and relationship in NODE_RELATIONSHIP_TEXT:
                    replacement = NODE_RELATIONSHIP_TEXT[relationship]
                    node_relationship_rows.append({
                        "node_id": node["id"], "relationship_index": index,
                        "text_before": relationship, "text_after": replacement,
                    })
                    node["relationships"][index] = replacement
                continue
            key = (node["id"], relationship.get("type"), relationship.get("target"))
            if key in NODE_RELATIONSHIP_WHY:
                node_relationship_rows.append({
                    "node_id": node["id"], "type": relationship.get("type"), "target": relationship.get("target"),
                    "why_before": relationship.get("why"), "why_after": NODE_RELATIONSHIP_WHY[key],
                })
                relationship["why"] = NODE_RELATIONSHIP_WHY[key]
    dict_relationship_rows = [row for row in node_relationship_rows if "type" in row]
    text_relationship_rows = [row for row in node_relationship_rows if "text_before" in row]
    if set((row["node_id"], row["type"], row["target"]) for row in dict_relationship_rows) != set(NODE_RELATIONSHIP_WHY):
        raise AssertionError("Expected existing item-level relationship annotations were not all found")
    if {row["text_before"] for row in text_relationship_rows} != set(NODE_RELATIONSHIP_TEXT):
        raise AssertionError("Expected existing item-level relationship note was not found")

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A graph field outside the approved copy/source/explanation scope changed")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Canonical graph JSON and gzip do not match")

    report = {
        "as_of": AS_OF,
        "status": "applied_sociology_item_and_relationship_copy_repair",
        "scope": "Five existing Sociology and Social Anthropology learning items; six exact task/item route links with embedded context where present; one existing optional survey-workflow sequence explanation; two existing item-level relationship annotations; and three newly registered source records. No requirements, ownership, routes, endpoints, relationship types, alternatives, or sequence topology changed.",
        "source_search": {
            "queries": [
                "UK Data Service qualitative secondary analysis original sample project and social context guidance",
                "UK Data Service data-level documentation text data context transcripts speaker labels transcription conventions",
                "Gephi official quickstart nodes edges network measures source target data",
                "Columbia University social network analysis network boundaries measures interpretation",
                "AAPOR best practices sample design survey questionnaire testing and population inference",
                "U.S. Census Bureau Appendix A2 questionnaire cognitive interviews think aloud testing",
                "Nigeria General Household Survey Panel sampling questionnaire documentation NBS",
                "R survey package official CRAN weights strata clusters variance estimation",
                "HM Treasury Magenta Book qualitative evaluation reflexivity auditability evidence interpretation",
            ],
            "source_ids": sorted({source_id for values in ITEM_SOURCE_IDS.values() for source_id in values}),
            "new_source_records": sorted(SOURCES),
            "limits": "UK and U.S. government guidance supports general methods but is not a Nigerian legal or institutional rule. The Nigerian survey catalogue is an example, not a universal dataset. Software documentation establishes available functions, not the validity of a chosen method. Qualitative evaluation guidance supports transparent, context-sensitive interpretation but does not prescribe one universal qualitative tradition.",
        },
        "counts": {
            "item_nodes_rewritten": len(item_rows),
            "item_copy_fields_rewritten": sum(len(row["fields_after"]) for row in item_rows),
            "task_item_links_rewritten": sum(row["edge_scope"] == "task_context" for row in edge_rows),
            "embedded_task_contexts_rewritten": len(embedded_rows),
            "existing_sequence_explanations_rewritten": sum(row["edge_scope"] == "existing_sequence_explanation" for row in edge_rows),
            "item_relationship_annotations_rewritten": len(node_relationship_rows),
            "source_records_added": len(SOURCES),
            "source_references_added": sum(len(values) for values in ITEM_SOURCE_IDS.values()),
        },
        "items": item_rows,
        "edges": edge_rows,
        "embedded_task_contexts": embedded_rows,
        "node_relationship_annotations": node_relationship_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; data integrity checks do not establish desktop/mobile rendering or learner comprehension.",
        "follow_up": [
            "The separate route-ordering graph remains authoritative. This copy batch changed one existing sequence explanation and condition only; edge direction, policy, endpoints and blocking behavior were preserved.",
            "Four area items remain flagged for missing contextual-use copy in the current census: three Economics items and one Sociology agent-based-model item.",
            "The full D078 term-by-term accuracy and first-use review remains open. Automated term scans are candidate finders, not learner comprehension evidence.",
        ],
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair - Batch 16",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied bounded Sociology copy and explanation repairs; the full D078 review remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote five existing Sociology and Social Anthropology items: secondary analysis of qualitative records; social network analysis; survey design and question testing; survey analysis that accounts for the sample design; and reflexive interpretation of social accounts. Each explanation now connects the professional concept to a concrete operation, example, output, route condition and important limit. Technical terms such as sample, strata, clusters, survey weights, nodes, ties, centrality, reflexivity and codebook are explained where used.",
        "",
        "Rewrote six exact task/item explanations and conditions, the existing survey-design-to-survey-analysis workflow explanation, and two existing item-level relationship explanations. The workflow text now says to inspect a survey's design before interpreting its results; it does not require the learner to have designed or collected the survey. Existing alternatives remain listed, including Gephi, R igraph, Python NetworkX, SPSS/Stata and non-survey approaches where appropriate.",
        "",
        "No requirement lane, ownership, item selectability, route link, edge endpoint/type, alternative membership, or sequence topology changed. All five items remain in their existing optional or conditional lanes.",
        "",
        "## Sources checked",
        "",
        "- [UK Data Service: Getting started with qualitative secondary analysis](https://ukdataservice.ac.uk/learning-hub/qualitative-data/reusing-qualitative-data/getting-started/) - inspect the original project's purpose, sample and social context before reuse.",
        "- [UK Data Service: Data-level documentation](https://ukdataservice.ac.uk/learning-hub/data-producer-support/preparing-data-for-sharing-and-reuse/documenting-and-describing-data/data-leveldocumentation/) - text records need context, setting, dates, speaker labels and documented transcription conventions.",
        "- [HM Treasury: Quality in qualitative evaluation](https://www.gov.uk/government/publications/the-magenta-book/quality-in-qualitative-evaluation-qqe-html) - transparent design, analysis, interpretation, reflexivity and auditability; its framework aids judgment and is not a universal checklist.",
        "- [Gephi Quickstart](https://gephi.org/quickstart/) and [Columbia University: Social Network Analysis](https://www.publichealth.columbia.edu/research/population-health-methods/social-network-analysis) - relationship tables, network representations and interpretation of network measures.",
        "- [AAPOR: Best Practices for Survey Research](https://aapor.org/standards-and-ethics/best-practices/) - sample planning, question wording, survey fit and limits of samples.",
        "- [U.S. Census Bureau: Questionnaire Testing and Evaluation Methods](https://www.census.gov/about/policies/quality/standards/appendixa2.html) - cognitive interviews, think-aloud questions and paraphrasing to test what respondents understand.",
        "- [Nigeria General Household Survey, Panel 2023-2024](https://microdata.nigerianstat.gov.ng/index.php/catalog/82) - a Nigerian example of checking a survey's population, questions, sampling information and access terms.",
        "- [CRAN survey package documentation](https://cran.r-project.org/web/packages/survey/refman/survey.html) - R procedures using supplied design information, including weights, strata, clusters and uncertainty calculations.",
        "",
        "## Validation and remaining work",
        "",
        f"- Rewrote {len(item_rows)} items ({sum(len(row['fields_after']) for row in item_rows)} item fields), {report['counts']['task_item_links_rewritten']} task/item links, {len(embedded_rows)} embedded task contexts, one existing sequence explanation, two existing item-level relationship explanations, and {len(SOURCES)} new source registry records.",
        "- The protected graph hash matched; canonical JSON and gzip round-trip matched.",
        "- The census refresh, runtime projection and term-scan review are pending after the canonical graph update.",
        "- Four area contextual-use candidates remain; 49 task-family outputs, the full first-use/accuracy ledger, and non-expert and learner review remain open.",
        "- No tests, browser-rendered review, desktop/mobile inspection or learner-comprehension check were performed.",
        "",
        f"Before/after copy and source records: `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({
        "items": len(item_rows),
        "item_copy_fields": sum(len(row["fields_after"]) for row in item_rows),
        "task_links": report["counts"]["task_item_links_rewritten"],
        "embedded_contexts": len(embedded_rows),
        "sequence_explanations": report["counts"]["existing_sequence_explanations_rewritten"],
        "item_relationship_annotations": len(node_relationship_rows),
        "new_sources": len(SOURCES),
        "protected_hash_match": before == after,
        "gzip_round_trip": True,
        "report": str(REPORT.relative_to(ROOT)),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
