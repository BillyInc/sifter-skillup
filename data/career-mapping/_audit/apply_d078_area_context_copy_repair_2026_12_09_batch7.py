"""Clarify four computational-social-science methods/tools and task contexts."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH7.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH7.md"
AS_OF = "2026-12-09"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-total-error-digital-traces-sen-2021": {
        "title": "A Total Error Framework for Digital Traces of Human Behavior on Online Platforms",
        "publisher": "Public Opinion Quarterly",
        "url": "https://doi.org/10.1093/poq/nfab018",
        "locator": "Abstract and framework: platform-user selection, platform affordances, measurement and representation errors, and limits on generalizing from platform users to a wider target population.",
        "supports": "Explaining why the platform, its recording practices and the selection of users and posts affect what digital-trace data can measure and whom they represent.",
        "limits": "A methodological framework, not a guarantee that every source has the same errors; findings depend on the platform, construct and study design.",
        "accessed": AS_OF,
    },
    "src:d078-jupyter-notebook-docs-2026": {
        "title": "What is Jupyter?",
        "publisher": "Project Jupyter documentation",
        "url": "https://docs.jupyter.org/en/latest/what_is_jupyter.html",
        "locator": "Overview of a computational notebook as a shareable document combining code, explanatory text, data, outputs and visualizations.",
        "supports": "Defining the notebook format and explaining what it can display together for a computational workflow.",
        "limits": "The format does not guarantee that code can be rerun, inputs are available, software versions match, results are valid or sensitive data are safe to share.",
        "accessed": AS_OF,
    },
    "src:d078-networkx-introduction-docs-2026": {
        "title": "Introduction to NetworkX",
        "publisher": "NetworkX documentation",
        "url": "https://networkx.org/documentation/stable/reference/introduction.html",
        "locator": "Introduction: graph objects, nodes, edges and attributes; documentation describes how the library represents and operates on graph data.",
        "supports": "Explaining NetworkX as software for representing and analyzing graph data, not as the definition or justification of a social tie.",
        "limits": "Software documentation does not establish that a chosen tie is meaningful, complete or representative, or that a network result is causal.",
        "accessed": AS_OF,
    },
    "src:d078-statsmodels-regression-docs-2026": {
        "title": "Linear Regression and Regression Diagnostics",
        "publisher": "statsmodels documentation",
        "url": "https://www.statsmodels.org/stable/regression.html",
        "locator": "Linear regression module overview and examples; linked diagnostics cover residual patterns, heteroskedasticity, leverage and influential observations.",
        "supports": "Describing statistical software that fits regression models and provides outputs and diagnostic tools that researchers must interpret.",
        "limits": "The package documentation demonstrates implementation; it does not choose a valid research design, make coefficients causal, or prove that variables measure the intended social concepts.",
        "accessed": AS_OF,
    },
}

TRACES = "area_enrichment_item:d078-computational-digital-social-science-digital-trace-construct-and-sampling"
STAT_MODEL = "area_enrichment_item:d078-computational-digital-social-science-interpretable-statistical-modeling"
JUPYTER = "area_enrichment_item:d078-computational-digital-social-science-jupyter-reproducible-environment"
NETWORK = "area_enrichment_item:d078-computational-digital-social-science-network-analysis-method"

COPY: dict[str, dict[str, Any]] = {
    TRACES: {
        "label": "Digital-trace sampling: define what a platform records and who is represented",
        "meaning": "Digital traces are records created when people use online services, such as posts, replies or account links. This item asks how a platform creates and selects those records, which users and time periods they cover, and what social idea they can measure. It helps define the study's scope; it does not make platform data a representative sample of everyone.",
        "plain_language_meaning": "Digital traces are records created when people use online services, such as posts, replies or account links. This item asks how a platform creates and selects those records, which users and time periods they cover, and what social idea they can measure. It helps define the study's scope; it does not make platform data a representative sample of everyone.",
        "why_it_matters": "If the question is about public opinion, activity on one platform shows only what its users did there and what the service recorded. Defining the platform, users, period and measured idea helps prevent claims about people the records do not cover.",
        "field_context": "In Computational and Digital Social Science, this item sets the boundaries for research using records from websites, apps or other digital services. It asks whether the records measure the social idea of interest and which people or activity are missing before text or network analysis begins.",
        "contextual_use": "Before classifying posts or mapping online relationships, name the idea being studied, explain what each record means, identify the platform and time period, and describe how records entered the sample. State whether the intended conclusion concerns the platform's recorded users or a wider group, and explain why that wider claim is or is not supported.",
        "learner_output": "A digital-trace scope note defining the social idea being measured, the platform and records included, users and time period covered, selection method, access conditions and what the sample cannot represent.",
        "limitations": [
            "People who use a platform may differ from people who do not; a large number of records does not remove that difference.",
            "Platform features and recording rules affect which actions leave a trace and how they appear in the data.",
            "Access terms, privacy expectations and ethical duties depend on the data and proposed research use; a public page is not automatic permission for every use.",
        ],
        "prerequisites": [
            "A defined social idea to measure, such as reported concern about a policy; this is often called the study's construct.",
            "A clear target group, time period and source of records.",
            "Basic sampling and evidence appraisal, including who or what may be absent.",
        ],
        "valid_alternatives": [
            "Use interviews, surveys, documents or observation when platform records do not measure the idea or do not cover the people needed for the question.",
            "Combine a platform source with another suitable source only when the sources can be compared responsibly and their differences are reported.",
        ],
        "complements": [
            "Content analysis examines what the selected text says or how it is categorized; the trace-scope review checks which text and users entered the dataset.",
            "Data provenance records where the records came from, how they were collected and changed, and what access conditions applied.",
            "Human-reviewed examples can check the meaning of computer-generated labels; they do not correct missing platform users or prove representativeness.",
        ],
    },
    STAT_MODEL: {
        "label": "Interpretable statistical modelling: explain what a model estimates and its limits",
        "meaning": "Statistical modelling uses a mathematical description to summarize or estimate a relationship in data. An interpretable model is one the researcher can explain in terms of what each variable measures, what comparison or change the result describes, and what assumptions and uncertainty matter. A model can show an association; a causal conclusion needs a design and assumptions that support it.",
        "plain_language_meaning": "Statistical modelling uses a mathematical description to summarize or estimate a relationship in data. An interpretable model is one the researcher can explain in terms of what each variable measures, what comparison or change the result describes, and what assumptions and uncertainty matter. A model can show an association; a causal conclusion needs a design and assumptions that support it.",
        "why_it_matters": "A software summary is not an answer by itself. Explaining the measured variables, model assumptions and uncertainty helps readers see what comparison the result supports and where it may be misleading.",
        "field_context": "In Computational and Digital Social Science, use statistical modelling only when the research question, measurements and study design support it. The method estimates a stated relationship from data; statistical software computes results but cannot establish that the measure or interpretation fits the social question.",
        "contextual_use": "For a question about whether reported service use differs by access, define how access and use are measured, which people are compared, and why the selected model fits those records. Report the estimated relationship with uncertainty, check relevant model assumptions, and avoid describing an association as a programme effect unless the study design supports that conclusion.",
        "learner_output": "A model report stating the question, measured variables, comparison, model form, assumptions and checks, estimate and uncertainty, alternative explanations, and a plain-language interpretation with limits.",
        "limitations": [
            "A fitted model is not causal proof; study design, measurement, omitted factors and assumptions affect the interpretation.",
            "A model can fit the available records well while measuring the social idea poorly or failing to apply to another group or setting.",
            "More complex models do not automatically produce more useful or trustworthy conclusions.",
        ],
        "prerequisites": [
            "A quantitative research design, suitable measurements and prepared data.",
            "Basic statistical ideas, including uncertainty and the difference between an association and a cause.",
            "A clearly stated result to estimate and enough appropriate data for the chosen model.",
        ],
        "valid_alternatives": [
            "Use descriptive summaries when the question is to report observed counts, averages or group differences without estimating a model.",
            "Use qualitative analysis when the question concerns meaning, experience or process that the available numbers do not capture.",
            "Use a simpler model when it answers the question with fewer assumptions and the data do not justify added complexity.",
        ],
        "complements": [
            "Statistical software such as statsmodels can fit models and produce diagnostics; the researcher remains responsible for checking the design, measurements and meaning.",
            "Data-quality checks identify missing, inconsistent or implausible records before model fitting.",
            "Domain knowledge helps decide whether the variables and comparison make sense for the social process being studied.",
        ],
    },
    JUPYTER: {
        "label": "Jupyter notebooks: record analysis steps with code, notes and results",
        "meaning": "Jupyter is an interactive environment for computational notebooks—documents that can combine code, explanatory text, data outputs and visualizations. A notebook can make an analysis easier to inspect, but a repeatable workflow also needs accessible inputs, software versions, documented steps and safe handling of data.",
        "plain_language_meaning": "Jupyter is an interactive environment for computational notebooks—documents that can combine code, explanatory text, data outputs and visualizations. A notebook can make an analysis easier to inspect, but a repeatable workflow also needs accessible inputs, software versions, documented steps and safe handling of data.",
        "why_it_matters": "Keeping the code beside explanations and results can show a reader how a dataset was changed and analyzed. It also makes it easier to spot where a step is missing or a result was misunderstood.",
        "field_context": "In Computational and Digital Social Science, Jupyter is an optional workspace for documenting data cleaning, analysis and charts. It is a software format, not a research method or a guarantee that the analysis can be rerun or trusted.",
        "contextual_use": "For a bounded social-science dataset, use a notebook to explain each major step, show the code and output that follow it, and state why the step is appropriate. Record the data source and version, required software and any random seed, and remove or protect information that should not be shared before sending the notebook to another person.",
        "learner_output": "A notebook with a short explanation of the question, data source and version, documented analysis steps, code and outputs, software requirements, interpretation and limits, plus a clear note on how to rerun it safely.",
        "limitations": [
            "A notebook can preserve a flawed analysis or produce a result that cannot be repeated; the format alone does not check the method.",
            "A notebook may depend on files, software or settings that another reader does not have.",
            "Sharing a notebook can expose personal data, credentials or private file paths if it is not checked first.",
        ],
        "prerequisites": [
            "A defined question and a documented data-handling plan.",
            "Basic Python or R skills, depending on the notebook kernel—the language engine that runs its code cells.",
            "A way to record input versions, software requirements and changes to the analysis.",
        ],
        "valid_alternatives": [
            "Use a plain code script with a README—an explanation of how to run it—when a linear workflow is easier to maintain.",
            "Use R Markdown, Quarto or another reporting format when it better fits the team's tools and reproducibility needs.",
        ],
        "complements": [
            "Python or R runs the analysis code; Jupyter presents code, explanation and outputs together.",
            "A data dictionary explains what each dataset field means; a notebook records how the analysis uses the data.",
            "Version control records changes to the project files; it does not by itself document the social meaning or permission of the data.",
        ],
    },
    NETWORK: {
        "label": "Network analysis: study recorded ties among people, groups or organizations",
        "meaning": "Network analysis represents a defined set of people, groups or organizations as nodes and their recorded relationships as ties (also called edges). It examines patterns in those connections. The researcher must define what counts as a tie and which nodes belong in the network; software cannot decide whether that relationship is meaningful.",
        "plain_language_meaning": "Network analysis represents a defined set of people, groups or organizations as nodes and their recorded relationships as ties (also called edges). It examines patterns in those connections. The researcher must define what counts as a tie and which nodes belong in the network; software cannot decide whether that relationship is meaningful.",
        "why_it_matters": "When relationships are central to a question, a network can show who is connected, how connections are distributed or where groups form. If the relationship definition or records are incomplete, the picture can change substantially.",
        "field_context": "In Computational and Digital Social Science, network analysis is relevant when the data contain relationships such as replies, referrals, collaboration or group membership. It is different from classifying what a text says; text-only data do not automatically provide valid relationship ties.",
        "contextual_use": "For the linked digital-trace task, first check that the source records an interaction relevant to the question—for example, replies between public accounts if those replies are the relationship being studied. Define who or what counts as a node, which recorded event counts as a tie, the time period and missing connections, then analyze and explain the resulting pattern without treating it as proof of influence or cause.",
        "learner_output": "A network-analysis report defining the nodes and ties, source and time period, missing or excluded connections, analysis performed, pattern shown, interpretation and limits on claims about influence, groups or the wider population.",
        "limitations": [
            "Measures such as centrality or community groups depend on the network boundary and tie definition; they do not automatically show social importance or causal influence.",
            "Missing, private or platform-specific ties can change the network pattern and who appears central.",
            "A network of recorded accounts or organizations is not necessarily a representative network of all people in a population.",
        ],
        "prerequisites": [
            "A research question where relationships are part of what needs to be explained.",
            "A defensible definition of a node and tie, and a source that records the relevant relationship.",
            "Awareness of network boundaries, missing ties, privacy and the limits of the source.",
        ],
        "valid_alternatives": [
            "Use ordinary tables or regression when the question concerns counts or outcomes rather than who is connected to whom.",
            "Use careful manual relationship coding for a small case when automated network construction adds no clear value.",
        ],
        "complements": [
            "NetworkX is a Python library for constructing and analyzing graph data; it does not define the social meaning of a tie.",
            "Gephi supports visual exploration and display of a supplied network; a layout is not evidence that the groups shown are real social communities.",
            "Qualitative evidence and domain knowledge can help explain what recorded ties mean and what a network pattern leaves out.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    TRACES: ["src:d078-total-error-digital-traces-sen-2021"],
    STAT_MODEL: ["src:d078-statsmodels-regression-docs-2026"],
    JUPYTER: ["src:d078-jupyter-notebook-docs-2026"],
    NETWORK: ["src:d078-networkx-introduction-docs-2026"],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-computational-digital-social-science-digital-trace-content-analysis|{TRACES}": "Before classifying text or mapping relationships, define the social idea being studied, which users and records the platform includes, and how they were selected. This helps the learner judge who or what the source misses. It does not make the records representative of everyone or settle whether their use is permitted.",
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{STAT_MODEL}": "Use a statistical model only when the question, measurements and study design support one. State what the variables mean, what comparison is estimated, and which assumptions and uncertainty matter; software output alone is not an interpretation, and an association is not automatically a cause.",
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{JUPYTER}": "Use a notebook when code, explanations and outputs together make this dataset workflow easier to inspect. Record inputs and software versions, explain important steps, and check that the notebook can be rerun without exposing protected data. A notebook is optional; a documented script can serve the same workflow.",
    f"area-task:d078-computational-digital-social-science-digital-trace-content-analysis|{NETWORK}": "This task link fits only when the digital traces contain relationships relevant to the question, such as recorded replies or referrals. Define who counts as a node and what recorded event counts as a tie; text classification alone does not create a network. The result describes recorded connections, not necessarily influence or the wider population.",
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
        raise AssertionError(f"Expected four task edges and contexts, got {len(edge_rows)} and {len(nested_rows)}")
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
        "scope": "Four existing selectable Computational and Digital Social Science area items, their four task-item explanations and embedded task contexts, plus four official or peer-reviewed source records.",
        "source_search": {
            "queries": [
                "Digital-trace error frameworks: platform-user selection, coverage, measurement and limits on population claims",
                "Project Jupyter explanation of notebooks as documents combining code, text, data and outputs",
                "NetworkX documentation on nodes, edges and graph representation",
                "statsmodels documentation on regression models and diagnostics",
            ],
            "source_ids": list(SOURCES),
            "limits": "The digital-trace article explains general error sources but does not diagnose every platform dataset. Jupyter, NetworkX and statsmodels document software behavior, not social validity, representativeness or causal identification. Existing network, sampling and model-design evidence remains attached to the nodes.",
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
        "# D078 Area Context Copy Repair — Batch 7",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four selectable Computational and Digital Social Science items: digital-trace sampling, interpretable statistical modelling, Jupyter notebooks and network analysis. The revised copy defines digital traces, the measured social idea, network nodes and ties, model interpretation and the notebook format in context.",
        "",
        "The four task explanations now state their actual conditions. In particular, network analysis is linked to digital-trace work only when the records contain relationships relevant to the question; text classification alone is not a network. Jupyter is an optional recording environment, not a method requirement. No edge membership, dependency, ownership, lane, route or sequence changed.",
        "",
        "## Sources checked",
        "",
        "- [Sen et al., Total Error Framework for Digital Traces](https://doi.org/10.1093/poq/nfab018) — platform selection and measurement/representation limits; not a dataset-specific diagnosis.",
        "- [Project Jupyter, What is Jupyter?](https://docs.jupyter.org/en/latest/what_is_jupyter.html) — notebook contents and format; not a reproducibility guarantee.",
        "- [NetworkX Introduction](https://networkx.org/documentation/stable/reference/introduction.html) — nodes, edges and graph representation; software docs do not define valid social ties.",
        "- [statsmodels Linear Regression](https://www.statsmodels.org/stable/regression.html) — regression implementation and linked diagnostics; not design or causal validation.",
        "",
        "## Validation",
        "",
        "- 4 item nodes, 4 task edges and 4 embedded task contexts updated.",
        "- Protected-field hash matched before and after; IDs, ownership, lanes, visibility, selectability, routes and sequence were preserved.",
        "- Canonical graph JSON and compressed graph round-trip matched.",
        "- Runtime projection and rendered desktop/mobile review remain open.",
        "",
        "Field-level before/after values are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH7.json`.",
    ]
    REPORT_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "nested_contexts": len(nested_rows), "protected_hash_match": before == after, "graph_gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
