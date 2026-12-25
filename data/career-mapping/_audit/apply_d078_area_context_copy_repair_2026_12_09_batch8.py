"""Clarify four computational-social-science workflow and text-model items."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH8.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH8.md"
AS_OF = "2026-12-09"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-pandas-getting-started-2026": {
        "title": "Getting started with pandas",
        "publisher": "pandas documentation",
        "url": "https://pandas.pydata.org/pandas-docs/stable/getting_started/",
        "locator": "Getting started: pandas works with tabular data stored in spreadsheets or databases and supports exploring, cleaning and processing it; a DataFrame is its table structure.",
        "supports": "Describing pandas as a Python library for working with rows and columns, including reading, selecting, transforming and summarizing tables.",
        "limits": "The documentation describes software operations, not a suitable measurement, social-science cleaning decision, permission or interpretation.",
        "accessed": AS_OF,
    },
    "src:d078-afrisenti-benchmark-paper-2023": {
        "title": "AfriSenti: A Twitter Sentiment Analysis Benchmark for African Languages",
        "publisher": "Association for Computational Linguistics / EMNLP 2023",
        "url": "https://arxiv.org/abs/2302.08956",
        "locator": "Abstract: annotated Twitter sentiment dataset in 14 African languages, including Hausa, Igbo, Nigerian Pidgin and Yoruba; paper describes collection and annotation methods and baseline experiments.",
        "supports": "A source-backed example of supervised sentiment classification in African-language social-media text and the need to respect dataset, language and annotation scope.",
        "limits": "A benchmark of labeled posts does not establish population sentiment, predict intentions, or validate transfer to a different platform, period, language or social concept.",
        "accessed": AS_OF,
    },
    "src:d078-python-tutorial-docs-2026": {
        "title": "The Python Tutorial",
        "publisher": "Python documentation",
        "url": "https://docs.python.org/3/tutorial/",
        "locator": "Tutorial sections on Python as a programming language, data structures, files, modules and running programs.",
        "supports": "Distinguishing Python, the programming language, from libraries such as pandas and environments such as Jupyter.",
        "limits": "The general-language tutorial does not establish the suitability of Python for a particular study or the validity of an analysis.",
        "accessed": AS_OF,
    },
    "src:d078-world-bank-dime-data-cleaning-handbook": {
        "title": "Development Research in Practice: The DIME Analytics Data Handbook — Cleaning and processing research data",
        "publisher": "World Bank, DIME Analytics",
        "url": "https://worldbank.github.io/dime-data-handbook/processing",
        "locator": "Chapter 5: structured preparation for analysis; identify missing and duplicate records, use repeatable transformations, document variables, check outputs and examine whether cleaning choices bias analysis.",
        "supports": "Explaining a documented, ordered data-preparation workflow and why cleaning decisions and output checks should be traceable.",
        "limits": "The handbook is practical guidance, not a universal rule that every questionable value must be removed or changed.",
        "accessed": AS_OF,
    },
    "src:d078-jpal-data-cleaning-management": {
        "title": "Data cleaning and management",
        "publisher": "J-PAL",
        "url": "https://www.povertyactionlab.org/resource/data-cleaning-and-management",
        "locator": "Guidance on documenting coding decisions in code/comments and checking missing values across variables.",
        "supports": "The practical need to document data-cleaning decisions and inspect missing values rather than silently changing records.",
        "limits": "A methods resource; project-specific choices still depend on the source, study design, data meaning and ethics.",
        "accessed": AS_OF,
    },
}

PANDAS = "area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data"
PREDICTIVE_TEXT = "area_enrichment_item:d078-computational-digital-social-science-predictive-text-modeling"
PYTHON = "area_enrichment_item:d078-computational-digital-social-science-python-social-data-workflow"
CLEANING = "area_enrichment_item:d078-computational-digital-social-science-reproducible-data-cleaning"

COPY: dict[str, dict[str, Any]] = {
    PANDAS: {
        "label": "pandas: work with survey and administrative-data tables in Python",
        "meaning": "pandas is a Python library—a collection of ready-made data operations—for working with rows and columns. Its table structure, called a DataFrame, can read, select, combine, reshape, check and summarize records such as survey answers or administrative data.",
        "plain_language_meaning": "pandas is a Python library—a collection of ready-made data operations—for working with rows and columns. Its table structure, called a DataFrame, can read, select, combine, reshape, check and summarize records such as survey answers or administrative data.",
        "why_it_matters": "It can handle the table-preparation part of a documented analysis. It does not decide what a survey answer means, which records should be excluded or whether the analysis answers the social question.",
        "field_context": "In Computational and Digital Social Science, pandas supports table operations in a Python workflow. It is a software library, not a research method; it is most relevant when the input is structured in rows and columns.",
        "contextual_use": "For a survey or administrative dataset, use pandas to read the file, select the fields needed for a stated question, check missing or duplicate records, apply documented changes and produce a summary table. Keep the original source and record each transformation so another person can see what changed.",
        "learner_output": "A prepared table with a data dictionary—notes explaining each field—a log of the operations applied, and checks showing what was missing, duplicated or changed.",
        "limitations": [
            "pandas does not choose meaningful variables, repair a poor measure, establish causality or protect personal data automatically.",
            "A transformation can change a result if its rule is undocumented or incorrectly applied.",
            "A clean-looking table may still omit people or contain inaccurate source records.",
        ],
        "prerequisites": [
            "Basic Python programming and an understanding of how a table's rows and fields represent the source records.",
            "A data dictionary and documented source/access conditions.",
            "Clear rules for missing values, duplicates and other changes before editing the working copy.",
        ],
        "valid_alternatives": [
            "Use R data frames when the project already uses R and its table tools fit the workflow.",
            "Use SPSS, Stata or a spreadsheet for a suitable data-management task when the project and scale fit those tools.",
            "Use OpenRefine for supported cleaning and reconciliation tasks when its record-matching workflow fits the data.",
        ],
        "complements": [
            "Python is the language that runs the instructions; pandas supplies table operations written for that language.",
            "Jupyter can display pandas code, explanations and outputs in one notebook; it is not required to use pandas.",
            "statsmodels can fit statistical models to prepared data when the question and design call for modelling; it does not replace data preparation.",
        ],
    },
    PREDICTIVE_TEXT: {
        "label": "Predict a defined text category with a model, then check its errors",
        "meaning": "A predictive text model uses examples whose categories were assigned by people to learn patterns in text and assign a category to new text. For sentiment classification, the categories may be positive, negative or neutral. A predicted label is the model's best category guess under its training and evaluation conditions; it is not direct evidence of a writer's true feeling or of public opinion.",
        "plain_language_meaning": "A predictive text model uses examples whose categories were assigned by people to learn patterns in text and assign a category to new text. For sentiment classification, the categories may be positive, negative or neutral. A predicted label is the model's best category guess under its training and evaluation conditions; it is not direct evidence of a writer's true feeling or of public opinion.",
        "why_it_matters": "This is a specialist option when a defined text question requires consistent labels across many records. The AfriSenti research dataset includes labeled Twitter posts in 14 African languages, including Hausa, Igbo, Nigerian Pidgin and Yoruba; its labels and results do not stand for all speakers or all social questions.",
        "field_context": "In Computational and Digital Social Science, use text prediction only after defining the idea to be classified, the label rules, the source and the people or languages covered. The recorded AfriSenti example concerns sentiment labels in posts; it does not support predicting unrelated attitudes, behaviour or intentions.",
        "contextual_use": "For a sentiment-classification study using the AfriSenti example, first explain what positive, negative and neutral mean for the research question. Fit the model on one set of human-labeled posts, then check it on separate examples that were not used to fit it. Review mistakes by language and label, including code-mixed wording, and state that the result describes model performance on the tested data—not population sentiment.",
        "learner_output": "A model-evaluation report stating the text source and languages, label definitions, how examples were divided for model fitting and checking, errors by language and category, human-review findings, and where the model should not be used.",
        "limitations": [
            "A high score on held-out examples—records kept separate from model fitting—does not prove that the categories measure the intended social idea or that the result transfers to another platform, time or language.",
            "One overall accuracy score, the share of correct labels, can hide frequent errors for a smaller language or category.",
            "Sentiment labels in posts do not establish a person's lasting attitude, motive, behaviour or the opinion of a wider population.",
        ],
        "prerequisites": [
            "A clear social idea and explicit category rules that people can apply to the text.",
            "Human-labeled examples, appropriate access and an evaluation plan that keeps checking examples separate from those used to fit the model.",
            "Basic understanding of classification errors, differences between language groups and the limits of the data source.",
        ],
        "valid_alternatives": [
            "Use manual content analysis when the text set is small or its meaning depends strongly on context.",
            "Use interviews or another qualitative method when the question asks how people explain an experience rather than which label a model assigns.",
            "Do not use prediction when the proposed labels cannot be defined or checked well enough for the decision at hand.",
        ],
        "complements": [
            "Human coding creates and reviews example labels; a model extends those rules to other text but can reproduce mistakes in the labels.",
            "scikit-learn provides software tools for turning text into model inputs, fitting classifiers and evaluating their predictions; it does not decide whether the labels are socially valid.",
            "Data-protection and research-ethics review checks the planned use of text and the risks to people; a good model score cannot replace it.",
        ],
    },
    PYTHON: {
        "label": "Python for a repeatable social-science data workflow",
        "meaning": "Python is a programming language used to write instructions a computer can run. In a social-science workflow, a script can read a dataset, apply documented steps, run a suitable analysis and prepare a table or chart. Python is the language; packages such as pandas add reusable operations, while the research method comes from the question and design.",
        "plain_language_meaning": "Python is a programming language used to write instructions a computer can run. In a social-science workflow, a script can read a dataset, apply documented steps, run a suitable analysis and prepare a table or chart. Python is the language; packages such as pandas add reusable operations, while the research method comes from the question and design.",
        "why_it_matters": "A written workflow can repeat the same documented steps and make changes easier to inspect. It is useful when the task needs code-based processing; it does not make programming a general requirement for social-science research.",
        "field_context": "In Computational and Digital Social Science, Python can connect data preparation, analysis and reporting when the question benefits from repeatable code. It is distinct from pandas, a table-processing library, and Jupyter, an optional place to combine code and explanation.",
        "contextual_use": "For a bounded survey or administrative dataset, write a small script that reads the permitted input, applies the documented cleaning rules, produces the stated analysis and saves a result that can be checked. Keep research decisions in the explanation: code performs the steps but cannot decide whether a measure represents the social idea.",
        "learner_output": "A commented Python script or notebook that reads a documented dataset, applies stated steps, produces the requested output and explains the method, checks and limits.",
        "limitations": [
            "Python does not supply research design, validate a social measure, establish causality or prove that an interpretation is sound.",
            "Code can repeat an incorrect or biased step consistently; repeatability is not the same as validity.",
            "A package's technical capabilities do not prove that it fits a particular area task or role.",
        ],
        "prerequisites": [
            "A defined computational task and basic programming concepts such as variables, data structures and functions.",
            "A suitable dataset with documented source, meaning and permission for the planned use.",
            "A research design that states what the output should help answer.",
        ],
        "valid_alternatives": [
            "Use R, SPSS or Stata when their language or interface fits the analysis, available skills and project workflow.",
            "Use a spreadsheet or manual process for a small, transparent task when it remains accurate and repeatable enough.",
        ],
        "complements": [
            "pandas adds table-reading and table-processing operations to Python; it is a library, not a competing programming language.",
            "Jupyter can show Python code, notes and results together; plain scripts can also run a documented workflow.",
            "statsmodels, NetworkX or Mesa adds different capabilities for statistical models, network data or simulations; use each only when the question calls for that kind of analysis.",
        ],
    },
    CLEANING: {
        "label": "Clean and document data so the same preparation can be checked and repeated",
        "meaning": "Data cleaning checks and prepares a working copy of records: for example, it identifies missing values, duplicates, inconsistent formats or impossible entries. A reproducible cleaning workflow records the rule for each change so another person can follow it with the same source data. Cleaning means documenting decisions, not changing records to obtain a preferred result.",
        "plain_language_meaning": "Data cleaning checks and prepares a working copy of records: for example, it identifies missing values, duplicates, inconsistent formats or impossible entries. A reproducible cleaning workflow records the rule for each change so another person can follow it with the same source data. Cleaning means documenting decisions, not changing records to obtain a preferred result.",
        "why_it_matters": "Unexplained changes can hide errors or remove meaningful cases. A written log and checks make it possible to see what was changed, why, and how those decisions may affect the later analysis.",
        "field_context": "In Computational and Digital Social Science, data cleaning prepares records for a stated analysis while keeping their source and meaning visible. It is a workflow step, not a statistical method and not permission to discard inconvenient evidence.",
        "contextual_use": "For a survey or administrative dataset, keep an unchanged source copy, inspect each field against its documented meaning, and record how missing, duplicate or inconsistent entries are handled. Check the resulting counts and summaries against the source. If a change could remove a group or alter a result, describe that effect before analysis.",
        "learner_output": "A prepared working dataset, a cleaning log explaining each rule and change, a data dictionary, checks comparing source and prepared records, and a note on how cleaning choices could affect the findings.",
        "limitations": [
            "A script that runs does not prove that the source data are accurate, the measures are valid or the eventual inference is sound.",
            "Removing or recoding cases can change who remains in the analysis; keep a record and explain the decision.",
            "Cleaning cannot recover information the source never collected or make an unrepresentative dataset representative.",
        ],
        "prerequisites": [
            "Permission to use the source data and a record of where they came from.",
            "A data dictionary and understanding of what each important field means.",
            "Basic knowledge of missing values, duplicates and how the planned analysis will use the fields.",
        ],
        "valid_alternatives": [
            "Use a transparent spreadsheet or OpenRefine workflow for a small dataset when the steps can still be checked and repeated.",
            "Use documented data-management tools in SPSS or Stata when they better fit the team's workflow; keep the same source and change log.",
        ],
        "complements": [
            "pandas or R can carry out table changes in code; the cleaning rules still need to be decided and explained.",
            "Jupyter or a script can record the operations; version control can preserve changes to those files.",
            "A data dictionary explains fields, while a cleaning log records the changes applied to their values.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    PANDAS: ["src:d078-pandas-getting-started-2026"],
    PREDICTIVE_TEXT: ["src:d078-afrisenti-benchmark-paper-2023"],
    PYTHON: ["src:d078-python-tutorial-docs-2026"],
    CLEANING: ["src:d078-world-bank-dime-data-cleaning-handbook", "src:d078-jpal-data-cleaning-management"],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{PANDAS}": "Choose pandas when this workflow needs Python code to read, check, reshape or summarize a table. It is a table-processing library, not the research method: the learner still defines the variables, decides how records should be handled and documents each change.",
    f"area-task:d078-computational-digital-social-science-digital-trace-content-analysis|{PREDICTIVE_TEXT}": "This optional model route fits only when text categories are clearly defined, suitable human-labeled examples and permitted data are available, and errors can be checked on separate records. The AfriSenti example concerns sentiment labels in specified African-language posts; its scores do not establish public opinion or transfer to another language, platform or social question.",
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{PYTHON}": "Choose Python when the dataset task benefits from a written sequence of code-based steps. Python is the language; pandas is a library for table operations and Jupyter is one optional way to present code with explanations. None of these choices replaces the research design or makes programming necessary for every workflow.",
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{CLEANING}": "Use this workflow before analysis to inspect fields, handle missing or duplicate records under stated rules, preserve the original source, and log each transformation. It differs from using pandas or another package: the cleaning item explains the decisions and checks, while software carries them out.",
}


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


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise ValueError(f"Missing nodes: {sorted(set(COPY) - set(nodes))}")
    registry = graph.setdefault("external_source_registry", {})
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source

    item_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("student_visible") is not True or node.get("student_selectable") is not True:
            raise AssertionError(f"Expected visible/selectable item: {node_id}")
        if node.get("area_id") != "D078:computational-digital-social-science":
            raise AssertionError(f"Unexpected area ownership: {node_id}")
        before_fields = {field: copy.deepcopy(node.get(field)) for field in fields}
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        refs = [{"id": sid, "title": registry[sid]["title"], "url": registry[sid]["url"], "locator": registry[sid]["locator"], "source_role": "area_item_evidence"} for sid in SOURCE_IDS_BY_ITEM.get(node_id, [])]
        for collection_name in ("evidence", "source_references"):
            collection = node.setdefault(collection_name, [])
            for ref in refs:
                key = (ref["id"], ref["url"], ref["locator"])
                if not any((r.get("id"), r.get("url"), r.get("locator")) == key for r in collection if isinstance(r, dict)):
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
        raise AssertionError(f"Expected 4 task edges and contexts, got {len(edge_rows)} and {len(nested_rows)}")
    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside the explicit copy/source scope changed")

    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph does not match canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_only_batch",
        "scope": "Four existing selectable Computational and Digital Social Science items covering table processing, predictive text modeling, Python workflows and reproducible cleaning; four task explanations, four nested contexts and five official/research source records.",
        "source_search": {
            "queries": [
                "pandas official tabular-data operations and DataFrame workflow",
                "AfriSenti research benchmark: dataset language and label scope, collection and annotation",
                "Python official tutorial: language, files and data structures",
                "World Bank DIME and J-PAL guidance on documented, reproducible research-data cleaning",
            ],
            "source_ids": list(SOURCES),
            "limits": "AfriSenti supports a labeled sentiment-classification example, not population opinion or unrestricted transfer. pandas and Python documentation describe software, not method validity. World Bank and J-PAL cleaning guidance does not make one treatment of missing or duplicate records correct for every dataset.",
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
        "# D078 Area Context Copy Repair — Batch 8",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four selectable Computational and Digital Social Science items: pandas, predictive text modeling, Python workflow and reproducible data cleaning. Their explanations now distinguish a Python language, pandas table library, Jupyter presentation environment and the data-cleaning decisions carried out by those tools. The predictive-text example accurately scopes AfriSenti's 14-language dataset, including four Nigerian languages, and states that labeled post sentiment is not public opinion or a person's underlying feeling.",
        "",
        "Four task-item edge explanations and four nested graph contexts were rewritten to make each option's use distinct. No item IDs, ownership, requirement lanes, visibility, selectability, route links, edges or sequence changed.",
        "",
        "## Sources checked",
        "",
        "- [pandas Getting Started](https://pandas.pydata.org/pandas-docs/stable/getting_started/) — table data and DataFrame operations.",
        "- [AfriSenti research benchmark](https://arxiv.org/abs/2302.08956) — annotated social-media sentiment data in 14 African languages, including Hausa, Igbo, Nigerian Pidgin and Yoruba; not population sentiment.",
        "- [Python Tutorial](https://docs.python.org/3/tutorial/) — Python language concepts; it does not validate a research method.",
        "- [World Bank DIME Analytics Data Handbook](https://worldbank.github.io/dime-data-handbook/processing) and [J-PAL data cleaning guidance](https://www.povertyactionlab.org/resource/data-cleaning-and-management) — documentation, repeatability and data checks; project-specific decisions remain necessary.",
        "",
        "## Validation",
        "",
        "- 4 item nodes, 4 task edges and 4 embedded task contexts updated.",
        "- Protected-field hash matched before and after; IDs, ownership, lanes, visibility, selectability, route links and sequence were preserved.",
        "- Canonical graph JSON and compressed graph round-trip matched.",
        "- Runtime projection and rendered desktop/mobile review remain open.",
        "",
        "Field-level before/after values are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH8.json`.",
    ]
    REPORT_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "nested_contexts": len(nested_rows), "protected_hash_match": before == after, "graph_gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
