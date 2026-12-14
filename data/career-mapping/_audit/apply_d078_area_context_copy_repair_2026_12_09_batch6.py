"""Clarify four computational-social-science area items and task contexts."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH6.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH6.md"
AS_OF = "2026-12-09"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-odd-agent-based-model-protocol-2020": {
        "title": "The ODD Protocol for Describing Agent-Based and Other Simulation Models: A Second Update",
        "publisher": "Journal of Artificial Societies and Social Simulation",
        "url": "https://doi.org/10.18564/jasss.4259",
        "locator": "Abstract and article sections: Overview, Design concepts and Details (ODD) is a standardized way to describe model structure and dynamics; the update adds guidance on design rationale and evaluation and discusses limits to replication and fitness-for-purpose assessment.",
        "supports": "Explaining why a social simulation should document its purpose, agents, rules, design choices, procedures, outputs and evaluation limits.",
        "limits": "ODD is a reporting and design aid, not proof that a model is valid or a universal validation test. It was developed across modelling disciplines, not solely for social science.",
        "accessed": AS_OF,
    },
    "src:d078-mesa-first-model-docs-2026": {
        "title": "Creating Your First Model — Mesa documentation",
        "publisher": "Mesa project documentation",
        "url": "https://mesa.readthedocs.io/stable/tutorials/0_first_model.html",
        "locator": "Tutorial sections on agent/model classes, step-by-step agent activation and interaction, repeated model runs, data collection and visualization.",
        "supports": "Describing Mesa as Python software that implements agent-based models and collects or visualizes model outputs.",
        "limits": "A software tutorial demonstrates implementation, not the social validity of a chosen model or the truth of its output.",
        "accessed": AS_OF,
    },
    "src:d078-scikit-learn-user-guide-2026": {
        "title": "scikit-learn User Guide",
        "publisher": "scikit-learn project",
        "url": "https://scikit-learn.org/stable/user_guide.html",
        "locator": "Sections on text feature extraction, supervised learning, model selection and evaluation, and common pitfalls.",
        "supports": "Explaining that text can be converted into features for classification models and that models require suitable evaluation, not merely a score from training data.",
        "limits": "Technical documentation does not establish that a text label measures the intended social concept, that a sample represents a population, or that data collection is ethical or lawful.",
        "accessed": AS_OF,
    },
    "src:d078-nigeria-data-protection-act-2023": {
        "title": "Nigeria Data Protection Act, 2023",
        "publisher": "Nigeria Data Protection Commission",
        "url": "https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf",
        "locator": "Sections 24–28: data-processing principles and lawful basis, clear information to data subjects, and data privacy impact assessment where processing is likely to create high risk to rights and freedoms.",
        "supports": "The Nigeria-specific point that research involving personal data must consider applicable data-protection requirements, purpose and risk; public availability alone does not settle whether a proposed use is appropriate.",
        "limits": "This is a legal source, not legal advice. Applicability depends on facts and current rules; students should not infer that every dataset needs consent or that consent is the only lawful basis.",
        "accessed": AS_OF,
    },
}

ABM = "area_enrichment_item:d078-computational-digital-social-science-agent-based-social-simulation"
QUESTION = "area_enrichment_item:d078-computational-digital-social-science-computational-question-formulation"
TEXT = "area_enrichment_item:d078-computational-digital-social-science-content-analysis-and-text-classification"
PROVENANCE = "area_enrichment_item:d078-computational-digital-social-science-data-provenance-and-digital-ethics"

COPY: dict[str, dict[str, Any]] = {
    ABM: {
        "label": "Agent-based modelling: explore how stated social rules could produce group patterns",
        "meaning": "In agent-based modelling, a computer represents people or groups as separate units—called agents—that follow stated rules and interact. Researchers run the model to explore what those assumptions could produce. The result shows what happens under the chosen rules; it does not by itself show what real people will do.",
        "plain_language_meaning": "In agent-based modelling, a computer represents people or groups as separate units—called agents—that follow stated rules and interact. Researchers run the model to explore what those assumptions could produce. The result shows what happens under the chosen rules; it does not by itself show what real people will do.",
        "why_it_matters": "A simulation is useful only when the researcher can explain the social process being represented and what question the model can answer. Stating rules and checking how results change when assumptions change makes the model easier to understand and assess.",
        "field_context": "In Computational and Digital Social Science, agent-based modelling explores how stated actions and interactions may produce larger patterns. It is one kind of computational method; Mesa and Casevo are separate software frameworks that can implement some models.",
        "contextual_use": "For a question about how a social pattern could emerge through interaction, describe each agent, its available actions, the rules for interaction and the setting. Use relevant evidence to justify assumptions, run the model more than once where randomness matters, and compare results under alternative assumptions. Keep model runs separate from observations of real people.",
        "learner_output": "A documented simulation record stating the question, agents, rules, assumptions and evidence used; how the model was run; how results changed across runs or assumptions; and what the model cannot establish.",
        "limitations": [
            "Simulated patterns depend on the model's rules, starting conditions and parameters; they do not establish real-world prevalence, causal truth or prediction accuracy.",
            "A clear or realistic-looking display does not validate the model.",
            "The ODD protocol can help describe a model's purpose, design, procedures and evaluation, but using it does not prove fitness for purpose.",
        ],
        "prerequisites": [
            "A social process that can be described as actions and interaction rules.",
            "Basic programming or model-configuration skills, depending on the software used.",
            "A plan to document assumptions and compare model output with relevant evidence or alternative assumptions.",
        ],
        "valid_alternatives": [
            "Use survey, interview or administrative-record analysis when the question is about behaviour or outcomes that were actually observed; a simulation cannot replace those observations.",
            "Use a non-simulation statistical or theoretical model when it answers the question with fewer assumptions about individual interactions.",
        ],
        "complements": [
            "Mesa is a Python framework for implementing and examining agent-based models; its tutorial shows agents acting under rules and collecting results.",
            "Casevo is a separate experimental framework for networked social simulations with language-model-enabled agents; it is not interchangeable with every Mesa model and does not validate simulated behaviour.",
            "Empirical evidence—information collected from real settings—can inform or challenge model assumptions; the model output remains simulated evidence.",
        ],
    },
    QUESTION: {
        "label": "Turn a social question into a clear computer-based analysis",
        "meaning": "Before choosing software, decide what the social question asks, what records or data could answer it, what computer-run operation fits, and what result should be produced. Options include repeatable data-processing steps, text analysis, network analysis—a study of recorded relationships—or simulation—a computer run of stated rules.",
        "plain_language_meaning": "Before choosing software, decide what the social question asks, what records or data could answer it, what computer-run operation fits, and what result should be produced. Options include repeatable data-processing steps, text analysis, network analysis—a study of recorded relationships—or simulation—a computer run of stated rules.",
        "why_it_matters": "Starting with the question and expected result helps a learner choose a suitable method and data source instead of starting with a popular programming language or package and forcing the question to fit it.",
        "field_context": "In Computational and Digital Social Science, this planning skill connects a social-science question to a specific computational operation and an interpretable result. It is not itself code, a software tool or evidence that the chosen data can answer the question.",
        "contextual_use": "For a study of whether a public discussion changes over time, specify what counts as a discussion record, which time period and sources are covered, whether the task is to compare text or count a pattern, and what table or chart would answer the question. State how missing records and a different possible explanation will be checked before selecting a package.",
        "learner_output": "A task specification naming the social question, data source and coverage, planned operation, expected result, checks and limits; for example, a table comparing a clearly defined pattern across stated time periods.",
        "limitations": [
            "A clear computational plan does not prove that the data capture the social idea of interest or cover the people the question is about.",
            "A technically possible operation is not automatically relevant to the social question.",
            "Software implements selected steps; it does not decide whether the measure, comparison or interpretation is appropriate.",
        ],
        "prerequisites": [
            "A bounded social question and a basic understanding of the evidence it needs.",
            "Ability to describe what one row or record represents and what each important field means.",
            "The distinction between a research method and software that carries out part of it.",
        ],
        "valid_alternatives": [
            "Use a manual or spreadsheet workflow for a small, simple dataset when it is accurate, transparent and repeatable enough for the task.",
            "Choose interviews, observation or other non-computational research when computer processing adds no defensible value to the question.",
        ],
        "complements": [
            "Research design clarifies the question, evidence and comparison before the computational steps are selected.",
            "Data provenance records where the data came from and how they were changed, so the analysis can be traced.",
            "Python, R and Jupyter are different optional tools for carrying out and recording suitable computational work; choosing one does not define the method.",
        ],
    },
    TEXT: {
        "label": "Analyze digital text with computer-assisted coding checked by people",
        "meaning": "Text analysis can be done by people or with computer support. A researcher may apply a written set of coding rules, a word list or a model trained on examples to sort text into categories. They then compare some results with human-reviewed examples, record errors and explain what the approach may miss.",
        "plain_language_meaning": "Text analysis can be done by people or with computer support. A researcher may apply a written set of coding rules, a word list or a model trained on examples to sort text into categories. They then compare some results with human-reviewed examples, record errors and explain what the approach may miss.",
        "why_it_matters": "A computer can sort many text records quickly, but its categories may not match the social meaning a researcher wants to study. Checking examples by people and reporting errors helps readers judge how much to trust the result.",
        "field_context": "In Computational and Digital Social Science, this item applies to a defined text or digital-content question. It supports consistent sorting or pattern-finding; the researcher still decides what the categories mean and whether the source, sample and interpretation fit the question.",
        "contextual_use": "If the question is how people describe a policy change in public posts, define what counts as a relevant post and what each category means before processing. Check a sample of the computer's labels against careful human review, including local wording, irony and context, and state which people or posts the sample may miss. Collect or reuse the posts only when the planned use is permitted and ethically justified.",
        "learner_output": "A text-analysis report stating the source and sample, the categories or word rules, how human checks were done, what errors were found, which groups or language forms may be missed, and what conclusions the method can support.",
        "limitations": [
            "A high classification score does not prove that the categories capture the intended social idea or that the sample represents a wider population.",
            "Automated labels can miss context, irony, dialect, code-switching or local language meaning.",
            "Text patterns alone do not establish why people wrote something or whether one event caused another.",
            "Publicly viewable text is not automatically ethically appropriate or legally available for every research use.",
        ],
        "prerequisites": [
            "A clearly defined idea to study and a documented set of text sources and selection limits.",
            "Permission and ethical handling appropriate to the source, people and planned use.",
            "For supervised classification, a set of examples reviewed and labelled by people using clear rules.",
        ],
        "valid_alternatives": [
            "Use manual coding when the text set is small enough for careful reading or when meaning depends strongly on context.",
            "Use interviews, surveys or document research when the question needs people's accounts or a source designed to answer that question rather than patterns in online traces.",
        ],
        "complements": [
            "Qualitative reading can explain why a pattern or category may carry different meanings in different contexts.",
            "Digital-trace sampling analysis examines who or what the platform records and who may be absent before results are generalized.",
            "A human-reviewed validation sample checks whether the computer's categories agree with carefully reviewed examples; it does not settle representativeness or ethical permission.",
        ],
    },
    PROVENANCE: {
        "label": "Record where digital data came from and how they were handled",
        "meaning": "Data provenance is the record of where data came from and what happened to them. In digital research, document the source, how records were collected, access permission, each cleaning or conversion step, privacy risks, platform limits and version changes so readers can trace the analysis back to its inputs.",
        "plain_language_meaning": "Data provenance is the record of where data came from and what happened to them. In digital research, document the source, how records were collected, access permission, each cleaning or conversion step, privacy risks, platform limits and version changes so readers can trace the analysis back to its inputs.",
        "why_it_matters": "A traceable record helps another researcher understand how a result was produced and helps the team notice when data use, privacy or platform conditions make an analysis unsafe or misleading.",
        "field_context": "In Computational and Digital Social Science, this skill is especially relevant when records come from websites, apps, administrative systems or other digital services. A public link does not by itself establish permission, participant expectations or suitability for research.",
        "contextual_use": "Before analyzing records from a digital service, note who created the source, how the records were obtained, what use was authorized, what was removed or recoded, which version was analyzed and what the platform does not show. If people can be identified or harmed, use safeguards and seek the required institutional or specialist guidance before collection or sharing.",
        "learner_output": "A data-handling record listing the source and date, collection method and permission, transformations, version, access controls, retention plan and known coverage or privacy limits; a data dictionary explains what each field means.",
        "limitations": [
            "A provenance record makes data handling more transparent; it does not by itself make collection lawful, ethical or representative.",
            "Removing names or using code does not guarantee that people cannot be identified from other details.",
            "A record cannot recover information that the platform never collected or that the researcher could not access.",
        ],
        "prerequisites": [
            "Know the data source, intended research use and people or groups the records may concern.",
            "Understand basic file, field and version records so that changes can be documented.",
            "Check the ethical review, access terms and current data-protection requirements that apply to the planned project.",
        ],
        "valid_alternatives": [
            "Use a sufficiently detailed aggregate or open dataset when individual-level records are unnecessary and the source supports the question.",
            "Use document or other non-digital evidence when platform collection is not permitted, safe or suitable; changing the source does not remove the need to assess privacy and ethics.",
        ],
        "complements": [
            "A data dictionary defines the meaning and format of each recorded field; it helps interpret a dataset but does not identify its source or permissions.",
            "A reproducible notebook records analysis steps; provenance records where the inputs came from and how they changed before analysis.",
            "Ethics and data-protection review assesses risks and permitted use; a provenance log supplies evidence for that review but cannot replace it.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    ABM: ["src:d078-odd-agent-based-model-protocol-2020", "src:d078-mesa-first-model-docs-2026"],
    QUESTION: [],
    TEXT: ["src:d078-scikit-learn-user-guide-2026"],
    PROVENANCE: ["src:d078-nigeria-data-protection-act-2023"],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{ABM}": "An agent-based simulation is a fit for this dataset workflow only when the question asks what stated interaction rules could produce and the model is informed by documented social evidence. Record the data's role, model rules, runs and checks. Skip the simulation when the task is only to summarize observed records; a model run does not predict real behaviour by itself.",
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{QUESTION}": "Use this planning skill before choosing software: state the social question, what each record represents, the operation to perform, the expected result and how it will be checked. It helps the learner choose a workable analysis rather than starting with Python, R or a package and forcing the question to fit.",
    f"area-task:d078-computational-digital-social-science-digital-trace-content-analysis|{TEXT}": "Use this item after defining the text source, the idea to classify and the records included. It can help sort many texts consistently, but compare a human-reviewed sample, report errors and explain who or what the source may miss. Choose it only when text data and their permitted use fit the question.",
    f"area-task:d078-computational-digital-social-science-reproducible-social-data|{PROVENANCE}": "Use this skill throughout the data workflow: record the source, access permission, collection, cleaning or recoding steps, version and limits so a reader can trace how inputs became the analyzed dataset. This documents data handling; it does not replace the analysis method or ethics review.",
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
    if len(COPY) != 4 or len(TASK_EXPLANATIONS) != 4:
        raise AssertionError("Frozen batch must contain exactly four items and task links")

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
            raise AssertionError(f"Expected existing visible/selectable item: {node_id}")
        if node.get("area_id") != "D078:computational-digital-social-science":
            raise AssertionError(f"Unexpected area ownership for {node_id}: {node.get('area_id')}")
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
        raise AssertionError(f"Expected 4 task edges and contexts; got {len(edge_rows)} and {len(nested_rows)}")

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
        "scope": "Four existing selectable Computational and Digital Social Science area items, their four task-item edge explanations and four embedded task contexts, plus four official or peer-reviewed source records.",
        "source_search": {
            "queries": [
                "ODD protocol for describing agent-based models: design, assumptions, replication and evaluation limits",
                "Mesa official first-model documentation: agents, rules, repeated runs and outputs",
                "scikit-learn official text-feature, classification and model-evaluation documentation",
                "Nigeria Data Protection Act 2023: lawful processing, clear information and risk assessment for personal data",
            ],
            "source_ids": list(SOURCES),
            "limits": "Mesa and scikit-learn documentation establish software behavior, not the validity of a social model or construct. ODD guides reporting and design but does not prove validity. The NDPA is law, not individualized legal advice; no blanket consent or DPIA claim is made.",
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
        "# D078 Area Context Copy Repair — Batch 6",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four selectable Computational and Digital Social Science items: agent-based modelling, computational question formulation, computer-assisted text classification, and data provenance/digital-research ethics. Technical terms are explained in the same flow. The item copy distinguishes a simulation from observations of real people, software from a method, and data traceability from legal or ethical approval.",
        "",
        "Replaced four generic task-item edge explanations and synchronized the four embedded task contexts. The ABM explanation states the narrow condition under which a simulation fits the existing dataset-workflow task and says when to skip it; no route or edge membership was changed. Item lanes, ownership, visibility, selectability, route links and sequence remain unchanged.",
        "",
        "## Sources checked",
        "",
        "- [ODD protocol update](https://doi.org/10.18564/jasss.4259) — model description, assumptions, design rationale, evaluation and limits; a protocol is not proof of validity.",
        "- [Mesa first-model documentation](https://mesa.readthedocs.io/stable/tutorials/0_first_model.html) — software implementation of agents, rules, repeated runs and outputs; not evidence that a model represents society correctly.",
        "- [scikit-learn User Guide](https://scikit-learn.org/stable/user_guide.html) — text features, classification and model evaluation; not construct validity, representativeness or ethical permission.",
        "- [Nigeria Data Protection Act, 2023](https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf) — relevant personal-data principles and risk review; no individual legal conclusion or blanket consent claim is made.",
        "",
        "## Validation",
        "",
        "- 4 item nodes, 4 task edges and 4 embedded task contexts updated.",
        "- Protected-field hash matched before and after; IDs, ownership, requirement lanes, visibility, selectability, route links and sequence were preserved.",
        "- Canonical graph JSON and compressed graph round-trip matched.",
        "- Runtime projection and rendered desktop/mobile review remain open.",
        "",
        "Field-level before/after values are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH6.json`.",
    ]
    REPORT_MD.write_text("\n".join(md) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "nested_contexts": len(nested_rows), "protected_hash_match": before == after, "graph_gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
