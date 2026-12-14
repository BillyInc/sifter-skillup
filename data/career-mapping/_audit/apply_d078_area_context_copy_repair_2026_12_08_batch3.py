"""Clarify four D078 Social Behaviour area items and their task links.

This is a copy-only repair. It preserves item/edge IDs, ownership, learning
lanes, visibility, route membership, and selection/sequence policy.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH3.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH3.md"
AS_OF = "2026-12-08"

NEW_SOURCES: dict[str, dict[str, str]] = {
    "src:d078-pandas-data-analysis-2026": {
        "title": "Getting Started: pandas Documentation",
        "publisher": "pandas development team",
        "url": "https://pandas.pydata.org/pandas-docs/stable/getting_started/",
        "locator": "Getting started: pandas handles tabular data and supports exploring, cleaning, processing, importing/exporting and calculating summaries; pandas is a Python library, not Python itself.",
        "supports": "Explaining that Python data-analysis workflows use separate libraries, including pandas for working with tables and summary calculations.",
        "limits": "pandas documentation describes this library's capabilities; it does not establish that a particular statistical method is suitable for a research question.",
        "accessed": AS_OF,
    },
    "src:d078-statsmodels-statistical-models-2026": {
        "title": "statsmodels Documentation",
        "publisher": "statsmodels development team",
        "url": "https://www.statsmodels.org/stable/",
        "locator": "Introduction: Python module for statistical models, hypothesis tests and data exploration; Getting Started demonstrates fitting a model and examining diagnostic plots.",
        "supports": "Explaining that statistical modelling and tests in Python are provided by specialist libraries such as statsmodels.",
        "limits": "The library's feature list does not establish that a model or test is appropriate for every dataset or question.",
        "accessed": AS_OF,
    },
}

EXISTING_SOURCES_BY_ITEM: dict[str, list[str]] = {
    "area_enrichment_item:d078-a04-skill-group-pattern-interpretation": [
        "src:d078-openstax-social-psychology",
    ],
    "area_enrichment_item:d078-a04-skill-measurement-analysis": [
        "APA_GUIDELINES",
    ],
    "area_enrichment_item:d078-a04-tools-quantitative-alternatives": [
        "external:r-project-about-2026",
        "src:d078-tool-python-2026-12-03",
        "external:ibm-spss-regression-2026",
        "external:stata-why-use-stata-2026",
        "src:d078-pandas-data-analysis-2026",
        "src:d078-statsmodels-statistical-models-2026",
    ],
}

COPY: dict[str, dict[str, Any]] = {
    "area_enrichment_item:d078-a04-method-qualitative-group-inquiry": {
        "meaning": "Qualitative research uses words, people's accounts and observed actions to understand what people mean and how they interact. Here, interviews let people describe experiences, observation records what happens in a setting, and document analysis examines existing written or digital records.",
        "plain_language_meaning": "Qualitative research uses words, people's accounts and observed actions to understand what people mean and how they interact. Here, interviews let people describe experiences, observation records what happens in a setting, and document analysis examines existing written or digital records.",
        "why_it_matters": "These approaches help when a question asks how people experience or make sense of an interaction, not only how often it happens. Choose the approach that can provide the evidence your question needs.",
        "field_context": "In Social Behaviour and Interaction, the focus is how people respond to one another and to group or institutional settings. Interviews, observation and records can each answer a different part of that question.",
        "contextual_use": "For a study of participation in a group, interviews can show how members describe taking part, observation can record how interaction unfolds, and meeting notes or rules can show the written context. Use sources that fit the question and that you can access with appropriate permission.",
        "learner_output": "A field note recording what was observed or said, a coding guide—a list of categories used to sort the material—and a short interpretation that points to the supporting evidence.",
        "limitations": [
            "These methods can explain meanings and differences in experience, but one account or setting cannot show how common a view is across a wider population.",
            "Interviews, observation or document analysis alone do not show that one factor caused another.",
        ],
        "prerequisites": [
            "A clear study question and the ability to distinguish what a source says from the researcher's explanation.",
            "A plan for access, consent, privacy and safeguarding that follows the rules for the study setting.",
            "A plan for who or what can be observed or interviewed, how permission will be handled, and how notes or records will be organized.",
        ],
        "valid_alternatives": [
            "A survey can compare answers from more people; existing statistics or records can answer questions with information already collected; and an experiment—a study that deliberately assigns a condition—can test a planned change when that design is appropriate and ethical. These approaches do not provide the same detail as an interview or observation.",
        ],
        "complements": [
            "Thematic analysis—grouping recurring ideas in words or observations.",
            "Reflexive notes—recording how the researcher's choices or position may affect the study.",
            "Compare accounts with documents or survey findings when each source answers a related part of the question.",
        ],
    },
    "area_enrichment_item:d078-a04-skill-group-pattern-interpretation": {
        "meaning": "In social-behaviour research, a group pattern is a similarity or difference found across groups, settings or times. Describe it at the level measured: a group average or survey result does not tell you what every member thinks or does.",
        "plain_language_meaning": "In social-behaviour research, a group pattern is a similarity or difference found across groups, settings or times. Describe it at the level measured: a group average or survey result does not tell you what every member thinks or does.",
        "why_it_matters": "Keeping a group finding at the group level helps prevent a result from becoming an unsupported claim or stereotype about an individual or an entire community.",
        "field_context": "When studying how identity, group membership or institutions relate to attitudes and participation, this skill helps describe the evidence without treating group membership as a complete explanation.",
        "contextual_use": "When comparing groups' reported attitudes or participation, name the groups, setting and measure; consider other reasons for the difference; and report only what the evidence shows. For example, a gap in average survey answers does not reveal what any one person believes.",
        "learner_output": "A short findings note naming the groups and evidence, describing the observed pattern, and stating what the results cannot tell us about an individual or a wider group.",
        "limitations": [
            "Careful wording cannot remove every bias or turn limited evidence into a claim about all people or cultures.",
            "Check who was included, how the question or measure was used, which languages and settings were covered, and whose views may be missing. A chart or model does not fix these gaps.",
        ],
        "prerequisites": [
            "A clear question and the ability to distinguish a recorded result from an explanation of that result.",
            "Appropriate permission and privacy safeguards when people or sensitive information are involved.",
        ],
        "valid_alternatives": [
            "Organize interview or observation material into clear categories, compare the measured results in a table, or use a statistical calculation suited to the data. The choice depends on the question and the evidence available.",
        ],
        "complements": [
            "Check who answered, how questions were worded and whether groups had a fair chance to take part.",
            "Explain uncertainty—what is not yet known or how much the result may vary.",
            "Consider cultural and setting differences before comparing groups.",
        ],
    },
    "area_enrichment_item:d078-a04-skill-measurement-analysis": {
        "meaning": "To operationalise an idea means to define how you will observe or measure it in this study. If you study participation, for example, decide whether you will record attendance, speaking, voting or another specific action. Then analyse the records and explain what the measure can and cannot show.",
        "plain_language_meaning": "To operationalise an idea means to define how you will observe or measure it in this study. If you study participation, for example, decide whether you will record attendance, speaking, voting or another specific action. Then analyse the records and explain what the measure can and cannot show.",
        "why_it_matters": "A clear measure lets another reader see what was counted or scored and judge whether it answers the question. It prevents a broad idea such as participation from being treated as if it had only one meaning.",
        "field_context": "In Social Behaviour and Interaction, this skill connects ideas such as attitudes or participation to answers, observations or other recorded information. The specific measure depends on the behaviour, group and question being studied.",
        "contextual_use": "When a task needs numerical evidence about behaviour or attitudes, define what will be asked, counted or scored; check how the information was recorded; and compare results only in ways the data support. State uncertainty and do not describe a relationship as proof that one factor caused another.",
        "learner_output": "A short analysis note explaining the idea being measured, how it was recorded, the main result, and one limit of the measure or data.",
        "limitations": [
            "A calculation cannot by itself show that the measure captures the idea you intended, that the people studied reflect a wider population, or that one factor caused another.",
        ],
        "prerequisites": [
            "A clear question and the ability to read a table of data and distinguish a result from an explanation.",
            "Follow required ethics, permission, privacy and data-protection rules for the study setting.",
            "A defined behaviour or idea, a suitable measure and a plan for checking the recorded data.",
        ],
        "valid_alternatives": [
            "Use interviews, observations or document analysis when the question is about meaning or experience; combine those with numerical evidence when each answers a different part of the question. Mixed methods means using and explaining both kinds of evidence in one study.",
        ],
        "complements": [
            "Choose one analysis program from the related software options; first check that it supports the calculation the question needs.",
            "Visualisation—charts that help readers see measured patterns.",
            "Check whether the measure gives consistent results and captures the idea it is meant to represent.",
        ],
    },
    "area_enrichment_item:d078-a04-tools-quantitative-alternatives": {
        "meaning": "R, Python, SPSS and Stata are software choices for organizing, analysing and presenting numerical data. R is a language and environment built for statistical computing and graphics; Python is a general programming language, with libraries such as pandas and statsmodels adding table handling and statistical functions; SPSS and Stata are statistical software packages. They overlap but are not identical, and no learner needs all four for one task.",
        "plain_language_meaning": "R, Python, SPSS and Stata are software choices for organizing, analysing and presenting numerical data. R is a language and environment built for statistical computing and graphics; Python is a general programming language, with libraries such as pandas and statsmodels adding table handling and statistical functions; SPSS and Stata are statistical software packages. They overlap but are not identical, and no learner needs all four for one task.",
        "why_it_matters": "A suitable program can help organize records, run the planned calculation and keep a clear record of the steps. The research question, measure and analysis choice still come first; software does not make those choices for you.",
        "field_context": "For measured behaviour or attitudes, these are optional ways to carry out an analysis after the question, measure and method have been chosen. The right choice depends on the procedure needed, available access, team practice and how the work will be checked or repeated.",
        "contextual_use": "First decide what behaviour or attitude you will measure and which calculation answers the question. Then choose one program that supports that calculation and fits your access and team needs. Save the commands or steps and report how you checked the result; follow applicable data privacy rules.",
        "learner_output": "A checked data table, a saved analysis file or script—a set of computer instructions—and a short result summary with steps another person can inspect or repeat.",
        "limitations": [
            "Using a program does not show that you chose the right calculation, interpreted results correctly, protected participants' information or are qualified to practise psychology.",
            "The programs do not support every procedure in the same way. Check the exact feature, version, license and team requirements before choosing one.",
        ],
        "prerequisites": [
            "A clear question, an analysis plan and the ability to read a table of data.",
            "Follow required permissions, privacy and data-protection rules for the study setting.",
        ],
        "valid_alternatives": [
            "R, Python, SPSS and Stata support overlapping analyses, but differ in features, cost or access, menus and commands, and how work is recorded. Choose one that supports the exact procedure and fits the project's access, team and reproducibility needs; they are not interchangeable for every method.",
        ],
        "complements": [
            "A data dictionary—a short guide to what each column and code in the data means.",
            "Visualisation—charts that help readers see patterns in the measured data.",
            "Statistical reasoning—choosing and interpreting a calculation that fits the question and data.",
        ],
    },
}

TASK_EXPLANATIONS = {
    "area-task:d078-psychology-social-behaviour-qualitative-group-inquiry|area_enrichment_item:d078-a04-method-qualitative-group-inquiry": "For a group-interaction question, interviews help learners hear how participants describe an experience, observation records what happens, and document review shows what written rules or accounts say. Choose the source that fits the question and access plan; this optional link does not require every method.",
    "area-task:d078-psychology-social-behaviour-group-identity-and-participation|area_enrichment_item:d078-a04-skill-group-pattern-interpretation": "Use this for a question comparing how identity, group membership or setting relates to attitudes or participation. Name the groups and measure, consider other explanations, and describe the pattern only for the people and setting studied; do not assume it describes every person.",
    "area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis|area_enrichment_item:d078-a04-skill-measurement-analysis": "Use this when the task needs a numerical measure of behaviour or attitudes. Define what will be asked, counted or scored, check that it fits the question, and explain what the result can and cannot show. This supports careful analysis; it does not make one measure compulsory for every task.",
    "area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis|area_enrichment_item:d078-a04-tools-quantitative-alternatives": "Choose one software route after deciding the measure and analysis. R, Python, SPSS and Stata offer overlapping but not identical features; select a program that supports the planned calculation and fits access, team and record-keeping needs. This tool choice is optional.",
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
    for node_id in EXISTING_SOURCES_BY_ITEM:
        nodes[node_id].pop("evidence", None)
        nodes[node_id].pop("source_references", None)
    for source_id in NEW_SOURCES:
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


def source_reference(source_id: str, registry: dict[str, Any], node: dict[str, Any]) -> dict[str, Any]:
    source = registry.get(source_id)
    if source is None:
        source = next(
            (
                ref
                for field in ("evidence", "source_references")
                for ref in node.get(field, []) or []
                if isinstance(ref, dict) and ref.get("id") == source_id
            ),
            None,
        )
    if source is None:
        raise KeyError(f"Missing graph source record or item reference: {source_id}")
    return {
        "id": source_id,
        "title": source.get("title", source_id),
        "url": source.get("url", ""),
        "locator": source.get("locator", source.get("supports", "")),
        "source_role": "area_item_evidence",
    }


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise ValueError(f"Missing nodes: {sorted(set(COPY) - set(nodes))}")
    if len(COPY) != 4 or len(TASK_EXPLANATIONS) != 4:
        raise AssertionError("The frozen batch must contain exactly four items and four task links")

    registry = graph.setdefault("external_source_registry", {})
    if not isinstance(registry, dict):
        raise TypeError("Expected external_source_registry to be a mapping")
    for source_id, source in NEW_SOURCES.items():
        existing = registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source

    item_rows = []
    source_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("student_visible") is not True or node.get("student_selectable") is not True:
            raise AssertionError(f"Expected visible/selectable existing item: {node_id}")
        before_fields = {field: copy.deepcopy(node.get(field)) for field in fields}
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        added_ids = EXISTING_SOURCES_BY_ITEM.get(node_id, [])
        refs = [source_reference(source_id, registry, node) for source_id in added_ids]
        for collection_name in ("evidence", "source_references"):
            collection = node.setdefault(collection_name, [])
            for ref in refs:
                key = (ref.get("id"), ref.get("url"), ref.get("locator"))
                if not any((row.get("id"), row.get("url"), row.get("locator")) == key for row in collection if isinstance(row, dict)):
                    collection.append(copy.deepcopy(ref))
        item_rows.append({"node_id": node_id, "area_id": node.get("area_id"), "fields_before": before_fields, "fields_after": copy.deepcopy(fields), "added_source_ids": added_ids})
        if refs:
            source_rows.append({"node_id": node_id, "source_ids": added_ids})

    edge_rows = []
    nested_rows = []
    seen_pairs: set[str] = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if edge.get("relationship") == "task_has_area_learning_item" and pair in TASK_EXPLANATIONS:
            explanation = TASK_EXPLANATIONS[pair]
            edge_rows.append({"edge_id": edge["id"], "pair": pair, "relationship": edge["relationship"], "old_explanation": edge.get("explanation"), "new_explanation": explanation})
            edge["explanation"] = explanation
            seen_pairs.add(pair)
    if seen_pairs != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Task edges missing: {sorted(set(TASK_EXPLANATIONS) - seen_pairs)}")
    for node_id in COPY:
        for context in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{context.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                nested_rows.append({"node_id": node_id, "task_family_id": context.get("task_family_id"), "old_explanation": context.get("explanation"), "new_explanation": TASK_EXPLANATIONS[pair]})
                context["explanation"] = TASK_EXPLANATIONS[pair]
    if len(edge_rows) != 4 or len(nested_rows) != 4:
        raise AssertionError(f"Expected 4 matching task edges and contexts; got {len(edge_rows)} and {len(nested_rows)}")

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
        "scope": "Four existing selectable Social Behaviour and Interaction area items, their four task-item edge explanations and embedded task contexts, plus two official Python data-analysis source records.",
        "source_search": {
            "queries": [
                "official introductory sources on qualitative interviews, observation and document research strengths/limits",
                "APA undergraduate psychology guidance on operational definitions, measurement and scientific reasoning",
                "OpenStax social psychology explanation of how situations and groups relate to individual behaviour",
                "official documentation for R, Python, pandas, statsmodels, SPSS and Stata analysis capabilities",
            ],
            "new_source_ids": list(NEW_SOURCES),
            "existing_source_ids_attached": sorted({source_id for ids in EXISTING_SOURCES_BY_ITEM.values() for source_id in ids if source_id not in NEW_SOURCES}),
            "limits": "Official and university sources support method and software descriptions; they do not establish that a particular measure, software procedure or conclusion fits every study. Nigerian task context remains tied to the existing D078 area/task records.",
        },
        "counts": {
            "item_nodes_rewritten": len(item_rows),
            "student_visible_task_item_edge_explanations_rewritten": len(edge_rows),
            "embedded_task_context_explanations_rewritten": len(nested_rows),
            "new_source_registry_records": len(NEW_SOURCES),
            "existing_source_references_attached": sum(len(row["source_ids"]) for row in source_rows),
        },
        "items": item_rows,
        "task_edges": edge_rows,
        "embedded_task_contexts": nested_rows,
        "source_attachments": source_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime projection and rendered first-use checks remain open.",
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    md = [
        "# D078 Area Context Copy Repair — Batch 3",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four existing Social Behaviour and Interaction items: qualitative group inquiry, interpretation of group patterns, behavioural measurement and analysis, and the optional R/Python/SPSS/Stata choice. The copy defines unfamiliar terms in context, explains when each item helps, and keeps its limits beside the claim.",
        "",
        "Replaced the four internal 'source contract places this item under...' task-edge explanations with task-specific learner guidance, and synchronized the four embedded task-context explanations. All four edges remain optional; item lanes and route availability are unchanged.",
        "",
        "## Source support",
        "",
        "Existing OpenStax and APA references support the research-method, social-behaviour and measurement explanations. Two official project references were added for Python's data-analysis ecosystem:",
        "",
        "- [pandas documentation](https://pandas.pydata.org/pandas-docs/stable/getting_started/) — working with tabular data, cleaning, processing and summaries.",
        "- [statsmodels documentation](https://www.statsmodels.org/stable/) — statistical models, hypothesis tests and data exploration in Python.",
        "- Existing official sources are attached for [R](https://www.r-project.org/about.html), [Python](https://docs.python.org/3/tutorial/), [SPSS](https://www.ibm.com/docs/en/spss-statistics/32.0.0), and [Stata](https://www.stata.com/why-use-stata/). They document overlapping capabilities, not full interchangeability.",
        "",
        "Official/product sources describe capabilities; method choice still depends on the study question, data, assumptions and applicable safeguards.",
        "",
        "## Validation",
        "",
        f"- {len(item_rows)} existing item nodes updated; {len(edge_rows)} task edges and {len(nested_rows)} embedded contexts synchronized.",
        "- Protected-field hash matched before and after; IDs, ownership, visibility, selectability, requirement lanes, route links, sequence and selection policy were preserved.",
        "- Canonical graph JSON and compressed graph round-trip matched.",
        "- Runtime projection export and full copy sweep are still required after this edit; no rendered/mobile/desktop review is claimed.",
        "",
        "Full before/after text is in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_08_BATCH3.json`.",
    ]
    REPORT_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "nested_contexts": len(nested_rows), "protected_hash_match": before == after, "graph_gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
