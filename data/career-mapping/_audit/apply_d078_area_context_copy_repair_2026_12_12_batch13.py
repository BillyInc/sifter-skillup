"""Clarify four Sociology computational-research items and their existing task links."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH13.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH13.md"
AS_OF = "2026-12-12"

AI_SURVEY = "area_enrichment_item:d078-soc-ai-survey-question-drafting"
DIGITAL_TRACE = "area_enrichment_item:d078-soc-digital-trace-ethics"
LLM_CODING = "area_enrichment_item:d078-soc-llm-assisted-coding"
SYNTHETIC = "area_enrichment_item:d078-soc-llm-synthetic-pilot"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-aapor-responsible-ai-survey-research-2026": {
        "title": "Responsible AI Integration in Survey Research",
        "publisher": "American Association for Public Opinion Research (AAPOR)",
        "url": "https://aapor.org/wp-content/uploads/2026/05/Responsible-AI-Integration-In-Survey-Research.pdf",
        "locator": "2026 Task Force report, sections 3.4 and 4.1–4.3 (printed pp. 25–47): AI-assisted question writing/editing/translation; human review, cognitive testing, documentation, task-specific evaluation, and synthetic responses for pre-collection survey-flow checks.",
        "supports": "AI-generated survey wording can be reviewed and tested as a draft; performance must be evaluated for the specific task. Simulated answers may help check survey logic but are not automatically valid evidence about real respondents.",
        "limits": "Professional survey guidance and a synthesis of a rapidly changing field; it does not validate a particular model, questionnaire, language version, or use of simulated respondents.",
        "accessed": AS_OF,
    },
    "src:d078-aoir-internet-research-ethics-3-2020": {
        "title": "Internet Research: Ethical Guidelines 3.0",
        "publisher": "Association of Internet Researchers",
        "url": "https://aoir.org/reports/ethics3.pdf",
        "locator": "2020 guidelines, sections 2.3.5 and 3: assess venue, expectations, people and communities, consent, law, risk, and secure data management in the specific research context; public or technically accessible content can still carry privacy expectations.",
        "supports": "Context-sensitive ethical review of online material, including access expectations, consent, privacy, risk and data management.",
        "limits": "Ethical guidance, not a substitute for applicable law, institutional review, platform terms, or local community engagement; its questions guide decisions rather than prescribe one universal procedure.",
        "accessed": AS_OF,
    },
    "src:d078-ukds-computational-social-science": {
        "title": "Computational social science",
        "publisher": "UK Data Service",
        "url": "https://ukdataservice.ac.uk/learning-hub/computational-social-science/",
        "locator": "Learning Hub overview and linked modules on computational social science, web-scraping and APIs, machine learning, synthetic data, text mining and social network analysis.",
        "supports": "Examples of online and other computational data, access methods, and computational techniques used for social-science questions.",
        "limits": "A learning-resource index; platform examples and access procedures can change, and the page does not establish that a particular dataset is representative or ethically reusable.",
        "accessed": AS_OF,
    },
    "src:d078-epjds-llm-qual-coding-2025": {
        "title": "Scaling hermeneutics: a guide to qualitative coding with LLMs for reflexive content analysis",
        "publisher": "EPJ Data Science, Springer Nature",
        "url": "https://link.springer.com/article/10.1140/epjds/s13688-025-00548-8",
        "locator": "Open-access 2025 article; abstract and workflow describe a hybrid approach to codebook development and model-assisted categorization, while retaining human researchers' interpretive leadership.",
        "supports": "A documented example of language-model assistance within a researcher-led qualitative coding workflow, including the need to preserve interpretation and evaluate model behavior.",
        "limits": "A particular proposed and demonstrated workflow; it is not evidence that model-assisted coding is valid for every topic, population, language, or qualitative tradition.",
        "accessed": AS_OF,
    },
    "src:d078-ashwin-llm-qual-analysis-bias-2025": {
        "title": "Using Large Language Models for Qualitative Analysis can Introduce Serious Bias",
        "publisher": "Sociological Methods & Research, SAGE Publications",
        "url": "https://journals.sagepub.com/doi/10.1177/00491241251338246",
        "locator": "Open-access article first published online 27 May 2025; abstract reports that LLM annotation errors in one study of interview transcripts were related to participant characteristics and could produce misleading inferences.",
        "supports": "The need to check whether language-model coding errors differ across relevant participant groups rather than treating overall agreement as sufficient.",
        "limits": "An empirical study in a specific interview corpus and task; it does not show that every model or every coding use has the same bias or error pattern.",
        "accessed": AS_OF,
    },
    "src:d078-pnas-llm-social-data-realism-2026": {
        "title": "Evaluating the statistical realism of LLM-generated social science data",
        "publisher": "Proceedings of the National Academy of Sciences (PNAS)",
        "url": "https://doi.org/10.1073/pnas.2538145123",
        "locator": "2026 article; evaluates 15 language models against four longitudinal and three cross-sectional social-science surveys; under sparse conditioning, generated data often compressed variation and failed to reproduce population statistics.",
        "supports": "A concrete limit on treating generated social-science responses as real or representative population evidence, especially when little context is supplied.",
        "limits": "Results depend on the benchmark, model, prompts and conditioning used; they do not establish that every possible synthetic-data use fails.",
        "accessed": AS_OF,
    },
    "src:d078-frontiers-synthetic-respondents-review-2026": {
        "title": "Using large language models to generate synthetic respondents in survey research: a scoping review of applications, validity, and methodological challenges",
        "publisher": "Frontiers in Research Metrics and Analytics",
        "url": "https://doi.org/10.3389/frma.2026.1995393",
        "locator": "2026 scoping review; maps 58 studies and describes an emerging, varied field. The review states that it did not formally appraise the methodological quality of included studies.",
        "supports": "The research area is active but uses varied terms, goals and methods; no single settled procedure should be implied.",
        "limits": "A scoping map, not a quality-weighted estimate of whether synthetic respondents are valid; individual claims require primary study evidence.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    AI_SURVEY: {
        "label": "Draft survey questions with a text-generating AI",
        "meaning": "Text-generating AI is software that creates or edits words from instructions. For a survey, it can suggest question drafts. A researcher checks each draft against the idea to be measured, asks subject and language reviewers to assess it, and tests how intended respondents understand it. Fluent wording does not prove that a question is clear, fair, or measures the intended idea.",
        "plain_language_meaning": "Text-generating AI is software that creates or edits words from instructions. For a survey, it can suggest question drafts. A researcher checks each draft against the idea to be measured, asks subject and language reviewers to assess it, and tests how intended respondents understand it. Fluent wording does not prove that a question is clear, fair, or measures the intended idea.",
        "why_it_matters": "For example, it may suggest ways to ask about access to a service. Drafts can help a researcher spot unclear or leading wording before the survey is run. The tool cannot tell whether people in a community use the words as intended, so people with relevant knowledge must review and test them.",
        "field_context": "In Sociology and Social Anthropology, survey wording affects which experiences people can report and how answers can be compared. Check the idea being measured and the wording with relevant subject and language reviewers, then ask intended respondents to explain how they understood the question. Do not assume a draft works across Nigerian languages or communities because it reads smoothly.",
        "contextual_use": "Use this optional method when preparing a survey and you want draft wording to compare. Record the tool and version, check each suggestion against the idea being measured, have subject and language reviewers assess it, and test the selected wording with intended respondents. Keep the final choice and changes under researcher control.",
        "learner_output": "A record of the tool and version, draft suggestions, questions kept or rejected and why, reviewer comments, a short test of how intended respondents understood the selected wording, and the final revisions.",
        "limitations": [
            "A model can suggest biased, confusing or culturally mismatched wording, especially for groups or languages poorly represented in the material used to build it.",
            "Good-sounding wording does not show that a question measures the intended idea or works across groups; testing is still needed.",
            "Do not enter private participant information into an AI service unless its use is authorized and protected.",
        ],
        "prerequisites": [
            "Know what idea the survey question is meant to measure and who will answer it.",
            "Know how to review question wording, answer choices and how respondents understand them.",
            "Check privacy and confidentiality before using an AI service.",
        ],
        "valid_alternatives": [
            "Write questions with subject experts and review them with people who know the intended language and community. This avoids AI-generated wording but still needs testing with respondents.",
            "Use cognitive interviews: ask people from the intended group what a question means to them and how they chose an answer. This directly checks understanding, but takes time to plan and conduct.",
        ],
        "complements": [
            "Test the final draft with intended respondents even when AI was not used; this checks understanding that a text-generating tool cannot observe.",
            "Use a qualified language reviewer for each translated version, then test it with speakers from the intended community; a fluent translation alone does not establish equal meaning.",
        ],
    },
    DIGITAL_TRACE: {
        "label": "Check where online activity records came from and how they can be used",
        "meaning": "Digital traces are records left by online activity, such as posts, comments, clicks or links between accounts. A researcher checks where the records came from, how they were collected, who is included or missing, and whether the intended use fits platform rules, privacy expectations and research ethics. An API is a platform-provided data connection; its rules can limit which records are visible.",
        "plain_language_meaning": "Digital traces are records left by online activity, such as posts, comments, clicks or links between accounts. A researcher checks where the records came from, how they were collected, who is included or missing, and whether the intended use fits platform rules, privacy expectations and research ethics. An API is a platform-provided data connection; its rules can limit which records are visible.",
        "why_it_matters": "A dataset from one social platform describes activity visible there; it does not automatically represent everyone or all social life. Platform design, moderation, account access, search choices and removed material shape what appears. A source-and-access log helps readers understand what the records can and cannot show.",
        "field_context": "Social scientists may study online activity or how it changes over time. Public visibility does not mean people expect their posts to be reused, that quoting them is safe, or that collection is permitted. Check research-ethics requirements, applicable rules about personal information and platform terms; protect details that could identify a person.",
        "contextual_use": "Use this optional item when analyzing online posts, comments, clicks or account links. Record the platform and dates; how records were accessed (including an API, the platform's data connection, if used); search filters; permissions and terms; privacy risks; and content or groups likely to be missing. State what the records can support; they do not represent everyone unless the study design supports that conclusion.",
        "learner_output": "A data-source and access log naming the platform and dates, how records were obtained, the rules used to include or exclude them, relevant permissions and platform terms, privacy risks and protections, and likely coverage gaps or missing groups.",
        "limitations": [
            "People who do not use a platform, cannot access it, or keep activity private may be missing; records may also be removed or hidden.",
            "A platform record captures activity on that service, not everything a person thinks, says, or does offline.",
            "Access rules and platform features can change, so another researcher may not be able to collect the same records later.",
        ],
        "prerequisites": [
            "A focused question that can be answered with the online activity records being considered.",
            "A permitted, secure way to access and store the records, with privacy and ethics checks appropriate to the people and setting.",
            "A plan to record dates, collection choices, filters, and what the available records leave out.",
        ],
        "valid_alternatives": [
            "Use a documented archive or survey when it better fits the question. Check how its records were created and who is missing; a different source does not automatically remove coverage limits.",
            "Collect new information with participants' knowledge and appropriate consent when the study needs people to explain their experiences or reasons. This requires suitable ethics and privacy safeguards.",
            "Use non-digital records or observation when online activity is not the evidence the question needs.",
        ],
        "complements": [
            "Interviews or surveys can help explain motivations or experiences that platform records do not show. Keep those accounts separate from observed online activity before comparing them.",
            "A documented record of access choices makes later text, network, or time-based analysis easier to interpret and reproduce.",
        ],
    },
    LLM_CODING: {
        "label": "Test AI help for labeling interview text",
        "meaning": "Large language models (LLMs) are text-generating AI systems. In qualitative research—study of detailed accounts, such as interview answers—they can suggest short labels for passages or find passages matching a request. A code is a label for an idea in a passage. Researchers define the labels, compare suggestions with researcher-labeled examples, investigate errors and group differences, and make the final interpretation.",
        "plain_language_meaning": "Large language models (LLMs) are text-generating AI systems. In qualitative research—study of detailed accounts, such as interview answers—they can suggest short labels for passages or find passages matching a request. A code is a label for an idea in a passage. Researchers define the labels, compare suggestions with researcher-labeled examples, investigate errors and group differences, and make the final interpretation.",
        "why_it_matters": "For a large set of interview text, AI may help find passages or suggest labels for review. But its mistakes can differ across people or groups and change the apparent result. Comparing suggestions with the original text and examples labeled by a researcher helps reveal missed context or unsupported ideas.",
        "field_context": "In Sociology and Social Anthropology, words can carry meaning from a person's setting, relationships, language and experience. A computer-generated label may miss that context or flatten differences between groups. Choose the analysis approach first; automatic labeling may not fit an approach where the researcher's interpretation throughout the reading is central.",
        "contextual_use": "Consider this optional method when a large collection makes computer-assisted finding or labeling worth testing. Start with a small test: define the researcher's labels, compare AI suggestions with researcher-labeled passages, examine errors for relevant groups, and record the tool, version and instructions. Keep original passages available; researchers remain responsible for the interpretation.",
        "learner_output": "A short pilot report with the research question and label definitions; the passages reviewed by a researcher; the AI tool, version and instructions; comparison results and errors, including relevant group differences; corrections; and a final interpretation supported by original passages.",
        "limitations": [
            "A model may miss irony, local expressions, context, or meanings that do not match its learned patterns.",
            "Errors may affect groups differently and can create misleading comparisons; a high overall match rate does not rule this out.",
            "Some approaches depend on researchers interpreting the material throughout. Automated labeling may conflict with those aims and must not replace the chosen method's analytic work.",
            "Do not upload identifiable or restricted interview text to a tool unless its use is authorized and the data are protected.",
        ],
        "prerequisites": [
            "Be able to read the original accounts and explain how a label connects to the research question.",
            "A human-reviewed set of labeled passages to use as a comparison for the pilot.",
            "A privacy-safe, authorized way to handle interview text and record the model and instructions used.",
        ],
        "valid_alternatives": [
            "Manual coding: a researcher reads and labels each relevant passage. This fits a smaller collection or work that needs close interpretation, but takes more time as the collection grows.",
            "Software for organizing interview text can store passages, labels and notes while people do the analysis. It supports the work; it does not decide what a passage means.",
            "Another option is software trained on examples that researchers have already labeled, to sort new text into those categories. It may fit repeated tasks when enough reliable examples exist, but still needs checks for errors and group differences.",
        ],
        "complements": [
            "Keep excerpts, labels and researcher notes linked in qualitative-data software if that helps the team review the work; the software is an organizer, not an independent interpretation.",
            "Discuss how the chosen analysis approach treats interpretation before adding automated labeling; methods should not be combined just because a tool offers both.",
        ],
    },
    SYNTHETIC: {
        "label": "Test a survey with generated answers, not people's responses",
        "meaning": "A large language model can create fictional survey answers from instructions. A researcher may use them to check survey mechanics, such as whether a path through questions works or analysis code handles expected examples. The answers are made by software, not collected from people. Realistic-sounding text does not show how people think, how they would answer, or how common an answer is.",
        "plain_language_meaning": "A large language model can create fictional survey answers from instructions. A researcher may use them to check survey mechanics, such as whether a path through questions works or analysis code handles expected examples. The answers are made by software, not collected from people. Realistic-sounding text does not show how people think, how they would answer, or how common an answer is.",
        "why_it_matters": "Generated answers can expose a broken question path or a software error before a real study. But they can sound convincing while missing real people's range of views and experiences. A 2026 comparison of language models with social surveys found that, with little information, generated answers often compressed variation and missed wider-group patterns.",
        "field_context": "For computer-based social research, generated answers can be test inputs for a survey-processing or analysis workflow. Keep them separate from participant responses and online activity records. They are not evidence about actual people or communities and cannot replace a real respondent test or sample.",
        "contextual_use": "Use this optional method only for a labelled early check, such as sending generated examples through survey logic or analysis code to catch technical errors. Record the tool, version and instructions, label every output as simulated, and list what was checked. Do not use these answers to estimate how common a view is, describe group differences, or claim an intervention worked; use suitable real-world evidence for those questions.",
        "learner_output": "A test log naming the model, version and instructions; generated inputs clearly labelled as simulated; the question paths or analysis steps checked; errors and changes made; and a visible note that the outputs are not human evidence.",
        "limitations": [
            "Generated answers are not collected from people and do not establish what any person or group thinks or does.",
            "Models can produce narrow or stereotyped patterns and miss variation across people, communities, languages, or settings.",
            "A successful software-flow check does not validate survey wording, measure population patterns, or prove that a research conclusion is correct.",
            "This is an emerging use; results depend on the model, instructions, and information supplied.",
        ],
        "prerequisites": [
            "Know which technical behavior you want to test, such as question routing or whether code handles a type of input.",
            "Understand the difference between simulated examples and information collected from real participants.",
            "A plan to label, store, and report generated outputs separately from real study data.",
        ],
        "valid_alternatives": [
            "Cognitive interviews: ask intended respondents what a question means to them and how they choose an answer. This checks real people's understanding, which generated answers cannot do.",
            "Expert review: ask survey and subject specialists to inspect wording and question flow. It can find obvious problems without collecting responses, but is not a substitute for testing with intended respondents.",
            "A small, ethics-reviewed test with intended respondents checks the survey in real use. It takes time and privacy safeguards, but provides evidence from people rather than a model.",
        ],
        "complements": [
            "Use generated examples only for technical checks, then use expert review and real respondent testing for claims about wording, understanding, or response patterns.",
            "If generated inputs are also used to test an analysis script, keep a separate test file and label its simulated origin so it cannot be mistaken for study data.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    AI_SURVEY: ["src:d078-aapor-responsible-ai-survey-research-2026"],
    DIGITAL_TRACE: [
        "src:d078-aoir-internet-research-ethics-3-2020",
        "src:d078-ukds-computational-social-science",
    ],
    LLM_CODING: [
        "src:d078-epjds-llm-qual-coding-2025",
        "src:d078-ashwin-llm-qual-analysis-bias-2025",
    ],
    SYNTHETIC: [
        "src:d078-aapor-responsible-ai-survey-research-2026",
        "src:d078-pnas-llm-social-data-realism-2026",
        "src:d078-frontiers-synthetic-respondents-review-2026",
    ],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-social-anthro-survey-design-and-analysis|{AI_SURVEY}": "For this survey-design task, use text-generating AI only to create draft options. Compare each option with the idea being measured, have subject and language reviewers check it, then ask intended respondents how they understand the chosen wording. The AI does not establish that the question works.",
    f"area-task:d078-social-anthro-computational-social-inquiry|{DIGITAL_TRACE}": "When computational analysis uses online posts, comments, clicks, or account links, document where the records came from, how access and filters shaped them, and who may be missing. Check platform terms, privacy expectations, and research ethics before collection or reuse; public visibility alone does not settle those questions.",
    f"area-task:d078-social-anthro-qualitative-and-mixed-analysis|{LLM_CODING}": "For this task, first choose an analysis approach that fits the question and material. If a large text collection makes AI-assisted finding or labeling worth testing, compare suggestions with researcher-labeled passages, inspect errors and group differences, and keep interpretation linked to the original accounts. Do not treat the model's labels as findings.",
    f"area-task:d078-social-anthro-computational-social-inquiry|{SYNTHETIC}": "In a computational workflow, generated answers can be labelled test inputs for checking survey paths or whether analysis code handles expected cases. Keep them separate from real participant or platform data; they are not evidence about online activity, people's views, or population patterns.",
}

TASK_RELATIONSHIP_TYPES = {pair: "task_has_area_learning_item" for pair in TASK_EXPLANATIONS}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    source_ids = {source_id for refs in SOURCE_IDS_BY_ITEM.values() for source_id in refs}
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        for field in fields:
            node.pop(field, None)
        for name in ("evidence", "source_references"):
            if isinstance(node.get(name), list):
                node[name] = [ref for ref in node[name] if not (isinstance(ref, dict) and ref.get("id") in source_ids)]
        for context in node.get("area_task_contexts", []) or []:
            if f"{context.get('task_family_id')}|{node_id}" in TASK_EXPLANATIONS:
                context.pop("explanation", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    for edge in view["edges"]:
        if f"{edge.get('source')}|{edge.get('target')}" in TASK_EXPLANATIONS:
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


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = protected_snapshot(graph)
    previous_report = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.exists() else None
    if previous_report and previous_report.get("protected_graph_hash_before") != before:
        raise AssertionError("Protected graph fields changed since the first Batch 13 application")
    original_item_fields = {row["node_id"]: row["fields_before"] for row in (previous_report or {}).get("items", [])}
    original_edge_explanations = {row["pair"]: row["old_explanation"] for row in (previous_report or {}).get("task_edges", [])}
    original_context_explanations = {
        f"{row['task_family_id']}|{row['node_id']}": row["old_explanation"]
        for row in (previous_report or {}).get("embedded_task_contexts", [])
    }
    nodes = {node["id"]: node for node in graph["nodes"]}
    missing = set(COPY) - set(nodes)
    if missing:
        raise ValueError(f"Missing nodes: {sorted(missing)}")
    registry = graph.setdefault("external_source_registry", {})
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing and {key: value for key, value in existing.items() if key != "accessed"} != {key: value for key, value in source.items() if key != "accessed"}:
            raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source

    item_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("student_visible") is not True or node.get("student_selectable") is not True:
            raise AssertionError(f"Expected visible/selectable item: {node_id}")
        if node.get("area_id") != "D078:sociology-social-anthropology":
            raise AssertionError(f"Unexpected area ownership: {node_id} -> {node.get('area_id')}")
        if node.get("requirement_lane") != "conditional" or node.get("blocking_policy") != "never":
            raise AssertionError(f"Unexpected requirement/blocking lane on {node_id}")
        old_fields = copy.deepcopy(original_item_fields.get(node_id, {field: node.get(field) for field in fields}))
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        refs = [
            {
                "id": sid,
                "title": registry[sid]["title"],
                "url": registry[sid]["url"],
                "locator": registry[sid]["locator"],
                "source_role": "area_item_evidence",
            }
            for sid in SOURCE_IDS_BY_ITEM[node_id]
        ]
        for collection_name in ("evidence", "source_references"):
            collection = node.setdefault(collection_name, [])
            for ref in refs:
                key = (ref["id"], ref["url"], ref["locator"])
                if not any((current.get("id"), current.get("url"), current.get("locator")) == key for current in collection if isinstance(current, dict)):
                    collection.append(copy.deepcopy(ref))
        item_rows.append({"node_id": node_id, "area_id": node["area_id"], "fields_before": old_fields, "fields_after": copy.deepcopy(fields), "added_source_ids": SOURCE_IDS_BY_ITEM[node_id]})

    edge_rows = []
    seen = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if pair not in TASK_EXPLANATIONS:
            continue
        if edge.get("relationship") != TASK_RELATIONSHIP_TYPES[pair]:
            raise AssertionError(f"Unexpected relationship type for {pair}: {edge.get('relationship')}")
        edge_rows.append({"edge_id": edge["id"], "pair": pair, "relationship": edge["relationship"], "old_explanation": original_edge_explanations.get(pair, edge.get("explanation")), "new_explanation": TASK_EXPLANATIONS[pair]})
        edge["explanation"] = TASK_EXPLANATIONS[pair]
        seen.add(pair)
    if seen != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Expected task links missing or duplicated: {sorted(set(TASK_EXPLANATIONS) - seen)}")

    embedded_rows = []
    for node_id in COPY:
        for context in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{context.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                embedded_rows.append({"node_id": node_id, "task_family_id": context["task_family_id"], "old_explanation": original_context_explanations.get(pair, context.get("explanation")), "new_explanation": TASK_EXPLANATIONS[pair]})
                context["explanation"] = TASK_EXPLANATIONS[pair]
    if len(edge_rows) != 4 or len(embedded_rows) != 4:
        raise AssertionError(f"Expected four task edges and contexts, got {len(edge_rows)} and {len(embedded_rows)}")

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside item copy/source/task explanation scope changed")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_and_explanation_only_batch",
        "scope": "Four existing selectable Sociology and Social Anthropology computational-research items, their four existing task links and four embedded contexts. No graph membership, ownership, requirement lane, alternatives topology, route or sequence changed.",
        "source_search": {
            "queries": [
                "AAPOR 2026 generative AI survey question writing, review, cognitive testing, documentation, and simulated respondent limits",
                "Association of Internet Researchers Internet Research Ethics 3.0 public online content expectations, privacy, consent and contextual ethics",
                "UK Data Service computational social science online data access, APIs, synthetic data and computational methods",
                "EPJ Data Science 2025 researcher-led LLM-assisted qualitative coding workflow and limits",
                "Ashwin, Chhabra and Rao LLM qualitative coding measurement error and differential bias by participant characteristics",
                "PNAS 2026 statistical realism of LLM-generated social science survey data under sparse conditioning",
                "Frontiers 2026 scoping review of synthetic respondents and review-level evidence limits",
            ],
            "source_ids": list(SOURCES),
            "limits": "The sources support bounded explanations, not a universal protocol. AI question drafting still needs topic, language and respondent checks. Online-data ethics depends on setting, expectations, access terms and local rules. LLM coding error varies by task and may differ across groups. Synthetic outputs may help with clearly labelled technical dry-runs, but neither realistic prose nor a successful workflow test makes them human or population evidence. The scoping review maps an emerging field and did not formally appraise study quality.",
        },
        "counts": {"item_nodes_rewritten": len(item_rows), "task_edge_explanations_rewritten": len(edge_rows), "embedded_task_contexts_rewritten": len(embedded_rows), "source_records_added": len(SOURCES)},
        "items": item_rows,
        "task_edges": edge_rows,
        "embedded_task_contexts": embedded_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime projection is a data-parity check and does not prove rendered acceptance or learner comprehension.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair - Batch 13",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy/explanation-only repair; rendered and learner review remain open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four existing, selectable, conditional Sociology and Social Anthropology items: AI-supported survey question drafting, online activity-data provenance and ethics, AI-assisted qualitative coding, and synthetic survey answers. The definitions introduce each technical idea in ordinary language, explain when it fits its named research task, state what a learner should produce, and put the main evidence limits beside the method.",
        "",
        "The copy defines digital traces and an API at first use; explains a code as a short label for a passage and a large language model as text-generating AI; distinguishes generated test inputs from actual responses; and separates technical workflow checks from claims about people or populations. Alternative methods now say what each option does and when it provides different evidence.",
        "",
        "Four existing task-link explanations and four embedded task contexts were rewritten for survey drafting, computational use of online activity records, qualitative-text interpretation, and generated test inputs. Item IDs, ownership, optional/conditional lanes, selectability, task membership, relationship types, route logic and order were preserved.",
        "",
        "## Sources checked",
        "",
        "- [AAPOR, Responsible AI Integration in Survey Research (2026)](https://aapor.org/wp-content/uploads/2026/05/Responsible-AI-Integration-In-Survey-Research.pdf) — question drafting, human review, cognitive testing, documentation, and simulated survey responses.",
        "- [Association of Internet Researchers, Internet Research: Ethical Guidelines 3.0](https://aoir.org/reports/ethics3.pdf) — context, privacy expectations, consent, risks and data management for online research.",
        "- [UK Data Service, Computational social science](https://ukdataservice.ac.uk/learning-hub/computational-social-science/) — social-data access and computational method examples; platform examples can change.",
        "- [Dunivin (2025), EPJ Data Science](https://link.springer.com/article/10.1140/epjds/s13688-025-00548-8) — a researcher-led example of LLM-assisted qualitative coding.",
        "- [Ashwin, Chhabra and Rao (2025), Sociological Methods & Research](https://journals.sagepub.com/doi/10.1177/00491241251338246) — one study showing coding errors can differ with participant characteristics.",
        "- [PNAS (2026), Evaluating the statistical realism of LLM-generated social science data](https://doi.org/10.1073/pnas.2538145123) — benchmark evidence on limits in generated population patterns under sparse information.",
        "- [Frontiers (2026), scoping review of synthetic survey respondents](https://doi.org/10.3389/frma.2026.1995393) — maps 58 studies, with no formal methodological-quality appraisal.",
        "",
        "## Validation and limits",
        "",
        f"- {len(item_rows)} existing item nodes, {len(edge_rows)} task-link explanations, {len(embedded_rows)} embedded contexts and {len(SOURCES)} source records updated or added.",
        "- Protected-field hash matched; canonical graph JSON and gzip round-trip matched.",
        "- The guarded runtime projection, rendered desktop/mobile review, direct-entry first-use review and learner-comprehension check remain separate gates.",
        "- No item, lane, route, relationship type, alternative topology or sequence was changed.",
        "",
        f"Before/after copy and relationship values are recorded in `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "contexts": len(embedded_rows), "sources": len(SOURCES), "protected_hash_match": before == after, "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
