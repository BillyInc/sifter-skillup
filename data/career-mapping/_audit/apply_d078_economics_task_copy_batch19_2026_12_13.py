"""Add plain-language explanations and learner outputs to seven D078 Economics tasks."""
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
UI = ROOT / "src/data/d078MethodAwareUiData.json"
REPORT = ROOT / "data/career-mapping/_audit/D078_ECONOMICS_TASK_COPY_REPAIR_2026_12_13_BATCH19.json"
REPORT_MD = ROOT / "docs/manual-review/D078_ECONOMICS_TASK_COPY_REPAIR_2026_12_13_BATCH19.md"

COPY = {
    "area-task:d078-econ-computational-economic-scenarios": {
        "label": "Explore how economic rules shape results in a computer model",
        "task_evidence_text": (
            "A computer model is a simplified version of an economic process that follows stated rules. Use one to explore how choices by people, businesses, or governments may interact. "
            "Run it with different starting conditions and assumptions (what the model treats as true), then see which results change. Compare those results with economic theory or observed records. "
            "The model shows what follows from its rules; it does not prove that the same process happens in real life."
        ),
        "learner_output": (
            "A saved model and notes another person can use to run it again; a list of its rules, starting values, and other conditions; results from more than one run; "
            "checks showing how results change when assumptions change; and a note that the results are simulated, not observed economic outcomes or a forecast."
        ),
        "basis": "Paraphrases the area task-family task/output; simulation alternatives and limits remain in the linked source-backed route.",
    },
    "area-task:d078-econ-construct-and-analyze-data": {
        "label": "Prepare economic information and explain the results",
        "task_evidence_text": (
            "Start with a clear question about prices, work, income, spending, or another economic issue. Choose information and measures that fit the question; check their definitions, units, dates, and missing records. "
            "Record each step used to prepare and analyze the information, then summarize results in tables or charts. A pattern by itself does not show what caused it."
        ),
        "learner_output": (
            "An organized, documented file of economic information; an analysis file, tables, or charts with steps another person can follow; and a short note explaining what the results show, "
            "which people or periods they cover, and what they cannot establish."
        ),
        "basis": "Paraphrases the area task-family task/output; keeps tool choice separate from whether information represents the group or whether an estimate is valid.",
    },
    "area-task:d078-econ-distribution-development-and-welfare": {
        "label": "Compare income, poverty, work, and development across groups",
        "task_evidence_text": (
            "Compare economic results across groups, places, or time. Define what each measure means and which people it covers; consider whether prices, household size, or missing records affect the comparison. "
            "Group averages can hide differences within a group. A difference in the numbers can describe a pattern, but it does not by itself explain why the pattern occurred."
        ),
        "learner_output": (
            "A comparison of economic measures across groups or places, with each measure defined, sources and time period named, and a careful note on differences, missing coverage, "
            "and possible explanations that the information can or cannot support."
        ),
        "basis": "Paraphrases the area task-family task/output; preserves the source limits about welfare definitions, price adjustment, coverage, and aggregate averages.",
    },
    "area-task:d078-econ-official-statistics-sector-and-policy-analysis": {
        "label": "Use official figures to explain production, work, and government budgets",
        "task_evidence_text": (
            "Use published economic figures to describe an economy or a part of it. National accounts organize estimates of production, income, and spending; labour statistics describe employment and work; "
            "government-budget statistics track public revenue, spending, and borrowing. Check each figure's meaning, unit, dates, area or organizations covered, category system, revisions, and known limits. "
            "Do not assume figures from different sources are directly comparable just because they share a name."
        ),
        "learner_output": (
            "A short report or chart that names each figure's source and release date, explains its meaning and unit, identifies the people or organizations and period covered, "
            "shows a suitable comparison, and notes revisions or other limits."
        ),
        "basis": "Paraphrases the area task-family task/output and source-vintage constraints; makes no claim that a particular Nigerian series has adopted a newer international standard.",
    },
    "area-task:d078-econ-policy-and-program-evaluation": {
        "label": "Assess the results of an economic or public programme",
        "task_evidence_text": (
            "Study what an economic or public programme did, who it reached, and whether the results match its aims. State what changes were expected and what information can show. "
            "A theory-of-change diagram, which maps how activities are expected to lead to results, can help when it fits the programme. Compare results before and after or across groups only when the comparison is appropriate. "
            "A change over time alone does not prove that the programme caused it; explain assumptions, other possible explanations, and limits."
        ),
        "learner_output": (
            "An evaluation question and plan; where useful, a simple diagram or written chain linking programme activities to expected results; an analysis and results summary; "
            "and a recommendation limited to what the information supports. Separate observed change from any claim about what caused it."
        ),
        "basis": "Paraphrases the area task-family task/output and evaluation alternatives; preserves the distinction between descriptive/process evaluation and causal conclusions.",
    },
    "area-task:econ-03": {
        "label": "Estimate an economic measure for now or a future period",
        "task_evidence_text": (
            "A nowcast estimates a value for the current period before complete official figures are available; a forecast estimates a future value. Use past and currently available economic measures, "
            "compare the result with a simple starting estimate, and record which data releases and dates you used. Show a range or alternative cases to explain uncertainty. "
            "These estimates depend on the information and assumptions available at the time; a shock or later revision can change them."
        ),
        "learner_output": (
            "A chart or table with a current or future estimate, a simple comparison estimate, the period being estimated, and a range or alternative cases showing uncertainty; "
            "notes on the data sources and release dates; and a short explanation of assumptions, risks, and limits. State that the estimate is conditional, not a promise."
        ),
        "basis": "Paraphrases the ECON-03 task/output; defines nowcast and forecast in the task explanation and retains the source record's baseline, uncertainty, data-date, and structural-change caveats.",
    },
    "area-task:econ-04": {
        "label": "Use computer tools to create and check economic measures from records",
        "task_evidence_text": (
            "Artificial intelligence and machine learning are computer methods that find patterns in examples; they can, for instance, label text or images to create an economic measure. "
            "First define what the measure is meant to represent. Compare computer-generated values with examples checked by people, count missed or incorrect labels, and see whether errors differ across relevant groups, languages, or periods. "
            "Measurement error means that the generated value does not match the idea it is meant to measure. Use an analysis that accounts for this error and its assumptions. Accurate labels alone do not guarantee a sound economic conclusion."
        ),
        "learner_output": (
            "A short definition of the economic idea being measured; the written rules used to create labels or values; examples checked by people; a report of missed and incorrect labels and how they vary across groups or periods; "
            "and an analysis note explaining how remaining errors affect the estimate and conclusions."
        ),
        "basis": "Paraphrases the ECON-04 task/output and existing AEA AI/ML-generated-covariate evidence; distinguishes classification accuracy from measurement quality and valid economic conclusions.",
    },
}


def digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()


def protected_hash(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    for node_id in COPY:
        for field in ("label", "task_evidence_text", "learner_output"):
            nodes[node_id].pop(field, None)
    return digest(view)


def atomic_write(path: Path, raw: bytes) -> None:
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


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise KeyError(f"Missing graph task nodes: {sorted(set(COPY) - set(nodes))}")
    before_hash = protected_hash(graph)
    items = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("kind") != "area_task_family" or node.get("student_visible") is not True:
            raise ValueError(f"Unexpected task node or visibility: {node_id}")
        if node.get("area_id") != "D078:economics-applied-analysis":
            raise ValueError(f"Unexpected ownership for {node_id}: {node.get('area_id')}")
        old = {key: node.get(key) for key in fields if key != "basis"}
        if old.get("task_evidence_text") not in (None, "", []) or old.get("learner_output") not in (None, "", []):
            raise ValueError(f"Refusing to overwrite existing task explanation/output: {node_id}")
        if not old.get("label"):
            raise ValueError(f"Task label missing: {node_id}")
        refs = node.get("task_preparation_context", {}).get("source_references", [])
        source_ids = list(dict.fromkeys(r.get("id") for r in refs if isinstance(r, dict) and r.get("id")))
        for key in ("label", "task_evidence_text", "learner_output"):
            node[key] = fields[key]
        items.append({
            "node_id": node_id,
            "label_before": old["label"],
            "label_after": fields["label"],
            "fields_before": {"task_evidence_text": old.get("task_evidence_text"), "learner_output": old.get("learner_output")},
            "fields_after": {key: fields[key] for key in ("label", "task_evidence_text", "learner_output")},
            "source_ids_already_attached_to_task": source_ids,
            "source_record_locator": (node.get("source_artifacts") or [None])[0],
            "copy_basis": fields["basis"],
        })
    after_hash = protected_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("Fields outside the seven Economics task-copy records changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")):
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    report = {
        "as_of": "2026-12-13",
        "batch": 19,
        "status": "canonical_economics_task_copy_applied_runtime_projection_pending",
        "scope": "Seven existing student-visible Economics task families; task labels, explanatory task copy, and learner outputs only.",
        "items": items,
        "counts": {"task_families": len(items), "copy_fields": len(items) * 3},
        "protected_graph_hash_before": before_hash,
        "protected_graph_hash_after": after_hash,
        "protected_graph_hash_match": before_hash == after_hash,
        "routes_requirement_lanes_ownership_and_relationships_changed": False,
        "gzip_matches_canonical_json": True,
        "external_reference_basis": [
            {"id": "src:d078-aea-text-as-data-economic-analysis-2025", "url": "https://www.aeaweb.org/articles?id=10.1257/jep.20231365", "scope": "text-derived economic measures and limits"},
            {"id": "src:d078-aea-generated-covariates-2026", "url": "https://www.aeaweb.org/articles?id=10.1257/pandp.20261020", "scope": "measurement error in generated economic variables and assumptions for inference"},
            {"id": "src:d078-aapor-survey-best-practices", "url": "https://aapor.org/standards-and-ethics/best-practices/", "scope": "transparent reporting and limits for survey-derived measures where relevant"},
        ],
        "rendered_review": "Not performed; data integrity checks do not establish browser rendering or learner comprehension.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Economics Task Copy Repair — Batch 19",
        "",
        "**As of:** 2026-12-13  ",
        "**Status:** Canonical task copy saved; runtime projection and refreshed census pending.",
        "",
        "## Scope",
        "",
        "Added plain labels, student-facing task explanations, and useful learner outputs to seven existing Economics task families. The outputs are study artifacts, not job-qualification promises. No ownership, route, requirement lane, relationship or sequence field changed.",
        "",
        "| Task family | Student-facing label |",
        "|---|---|",
    ]
    for row in items:
        lines.append(f"| `{row['node_id']}` | {row['label_after']} |")
    lines += [
        "",
        "## Source basis",
        "",
        "The source task records already attached to each graph node provide the primary task/output basis. The copy was checked against [AEA's text-as-data overview](https://www.aeaweb.org/articles?id=10.1257/jep.20231365), [AEA guidance on AI/ML-generated economic variables](https://www.aeaweb.org/articles?id=10.1257/pandp.20261020), and [AAPOR survey research guidance](https://aapor.org/standards-and-ethics/best-practices/) where a task uses survey measures. These sources support relevant methods and caveats; they do not validate a specific dataset or estimate.",
        "",
        "## Integrity and remaining checks",
        "",
        f"- Task families updated: {len(items)}; copy fields added: {len(items) * 3}.",
        f"- Protected graph hash unchanged outside the seven copy records: `{before_hash == after_hash}`.",
        "- Canonical graph JSON and gzip round-trip match.",
        "- Runtime projection, refreshed census, human term accuracy/first-use review, and rendered review remain pending.",
        "- No tests or browser-rendered acceptance are claimed.",
        "",
        f"Machine-readable record: `{REPORT.relative_to(ROOT).as_posix()}`",
        "",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({"task_families": len(items), "copy_fields": len(items) * 3, "protected_graph_hash_match": before_hash == after_hash, "gzip_match": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
