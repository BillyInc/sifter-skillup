"""Add source-backed explanations and learner outputs to six D078 task cards.

Only `task_evidence_text` and `learner_output` are changed on the six named
Sociology/Social Anthropology task-family nodes. Routes, selection state,
ownership, requirement lanes, and relationships are protected by a hash.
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
UI = ROOT / "src/data/d078MethodAwareUiData.json"
REPORT = ROOT / "data/career-mapping/_audit/D078_SOCIETY_TASK_COPY_REPAIR_2026_12_13_BATCH18.json"
REPORT_MD = ROOT / "docs/manual-review/D078_SOCIETY_TASK_COPY_REPAIR_2026_12_13_BATCH18.md"

COPY = {
    "area-task:d078-social-anthro-computational-social-inquiry": {
        "task_evidence_text": (
            "Examine text, links, or other records created when people use websites, apps, or digital services to answer a social question. "
            "Describe where the records came from, how you chose them, and whose activity the service may not record. "
            "Then summarize patterns in the records while keeping their social setting in view."
        ),
        "learner_output": (
            "A report that records where the digital material came from and how it was chosen; steps another person could follow to repeat the analysis; "
            "a description or comparison checked for errors and gaps; and a note about whose activity the service may not record."
        ),
        "basis": "Paraphrases the area task-family record's task and learner_output; retains source selection, repeatability, checking, context, and limits.",
    },
    "area-task:d078-social-anthro-fieldwork-and-community-evidence": {
        "task_evidence_text": (
            "Use interviews, group discussions, or observation to learn about a social question in the setting where it happens. "
            "Keep notes about what people said or did and about the setting. Explain the study and obtain permission before gathering personal information. "
            "Keep a clear account of how the interpretation connects to what was observed."
        ),
        "learner_output": (
            "Notes about what happened in the setting, records of interviews or group discussions, a short description of the setting, "
            "and an explanation of how information was gathered and permission was handled."
        ),
        "basis": "Paraphrases the area task-family record's fieldwork task/output and the existing research-ethics references; does not claim that every project uses the same consent procedure.",
    },
    "area-task:d078-social-anthro-qualitative-and-mixed-analysis": {
        "task_evidence_text": (
            "Qualitative analysis examines words, observations, images, or documents rather than treating everything as numbers. "
            "Sort the material into themes or categories, compare cases, and look for examples that do not fit. "
            "If the study also uses numerical results, explain where the two kinds of evidence agree, differ, or answer different parts of the question."
        ),
        "learner_output": (
            "An analysis note showing how words, observations, or documents were sorted and compared, with examples that fit and do not fit the interpretation. "
            "If numerical results are included, explain how both kinds of evidence were brought together."
        ),
        "basis": "Paraphrases the area task-family record; the mixed-method wording follows the existing mixed-method design sources, which require an explained point of integration.",
    },
    "area-task:d078-social-anthro-secondary-and-documentary-research": {
        "task_evidence_text": (
            "Study documents, records, or archived material that already exists, whether it was first collected for research or another purpose. "
            "Note who made each source, when and why it was created, how sources were chosen and compared, and what the material does not show about the question you are asking now."
        ),
        "learner_output": (
            "A list of the documents or records used, plus a note on who created them, when and why they were made, how sources were chosen and compared, "
            "and what they cannot tell you."
        ),
        "basis": "Paraphrases the area task-family record's source inventory, provenance, context, selection, comparison, and reuse limits.",
    },
    "area-task:d078-social-anthro-survey-design-and-analysis": {
        "task_evidence_text": (
            "A survey asks a planned set of questions of a defined group of people. Set out who the survey is meant to describe, how people will be selected, "
            "and how the questions will be checked. When analyzing answers, explain any adjustment used to account for how people were selected and how much "
            "the results may vary; say which people the results may or may not describe."
        ),
        "learner_output": (
            "A copy of the survey questions, a note on who they were meant to describe and how people were selected, and a results table or short report. "
            "Explain any adjustment to how much each answer counts, if used, how much results may vary under this survey design, "
            "and which people the results can or cannot describe."
        ),
        "basis": "Paraphrases the area task-family learner_output and existing AAPOR/ONS/UK Data Service references; uncertainty and adjustments are conditional on the sample design.",
    },
    "area-task:soc-05": {
        "task_evidence_text": (
            "An agent-based simulation is a simplified computer version of a social process. It represents people or organizations separately and sets rules for how they act and interact. "
            "Run it with different starting conditions or rules to see what patterns those rules produce, then compare results with relevant theory or real-world evidence. "
            "These results are simulated; they are not records of what real people did."
        ),
        "learner_output": (
            "A computer simulation another person can run again, a list of what the model assumes and the rules followed by the simulated people or organizations, "
            "results under different starting conditions or rules, and a note that these are simulated results—not records of real people's actions."
        ),
        "basis": "Paraphrases the SOC-05 task-family learner_output; the source-backed documentation and limits follow the existing ODD protocol and JASSS model-validation references.",
    },
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_graph_hash(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    for node_id in COPY:
        for field in ("task_evidence_text", "learner_output"):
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
    missing = set(COPY) - set(nodes)
    if missing:
        raise KeyError(f"Canonical task nodes are missing: {sorted(missing)}")
    before_hash = protected_graph_hash(graph)
    records = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("kind") != "area_task_family" or node.get("student_visible") is not True:
            raise ValueError(f"Unexpected task node or visibility for {node_id}")
        if node.get("area_id") != "D078:sociology-social-anthropology":
            raise ValueError(f"Unexpected ownership for {node_id}: {node.get('area_id')}")
        old = {field: node.get(field) for field in ("task_evidence_text", "learner_output")}
        if any(value not in (None, "", []) for value in old.values()):
            raise ValueError(f"Refusing to overwrite existing copy on {node_id}: {old}")
        refs = node.get("task_preparation_context", {}).get("source_references", [])
        source_ids = list(dict.fromkeys(ref.get("id") for ref in refs if isinstance(ref, dict) and ref.get("id")))
        for field in ("task_evidence_text", "learner_output"):
            node[field] = fields[field]
        records.append({
            "node_id": node_id,
            "label": node.get("label"),
            "fields_before": old,
            "fields_after": {field: fields[field] for field in ("task_evidence_text", "learner_output")},
            "source_ids_already_attached_to_task": source_ids,
            "source_record_locator": (node.get("source_artifacts") or [None])[0],
            "copy_basis": fields["basis"],
        })

    after_hash = protected_graph_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("Fields outside the six task-copy records changed")
    graph_raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, graph_raw)
    atomic_write(GRAPH_GZ, gzip.compress(graph_raw, mtime=0))
    reread = json.loads(GRAPH.read_text(encoding="utf-8"))
    compressed = json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8"))
    if reread != graph or compressed != graph:
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    if protected_graph_hash(reread) != before_hash:
        raise AssertionError("Canonical graph protected-field hash changed after write")

    report = {
        "as_of": "2026-12-13",
        "batch": 18,
        "status": "canonical_task_copy_applied_runtime_projection_pending",
        "scope": "Six student-visible Sociology/Social Anthropology task families; task explanation and useful learner result only.",
        "items": records,
        "counts": {"task_families": len(records), "copy_fields": len(records) * 2},
        "protected_graph_hash_before": before_hash,
        "protected_graph_hash_after": after_hash,
        "protected_graph_hash_match": before_hash == after_hash,
        "routes_requirement_lanes_ownership_and_relationships_changed": False,
        "gzip_matches_canonical_json": True,
        "external_review_basis": [
            {"id": "src:d078-aapor-survey-best-practices", "url": "https://aapor.org/standards-and-ethics/best-practices/", "used_for": "survey sample, question testing, appropriate reporting and limits"},
            {"id": "src:mixed-methods-designs", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC4097839/", "used_for": "explain how qualitative and quantitative components are integrated"},
            {"id": "src:d078-odd-agent-based-model-protocol-2020", "url": "https://doi.org/10.18564/jasss.4259", "used_for": "state model purpose, entities, rules, assumptions and outputs"},
            {"id": "src:d078-ukds-computational-social-science", "url": "https://ukdataservice.ac.uk/learning-hub/computational-social-science/", "used_for": "computational social-science task scope and data-use limits"},
        ],
        "rendered_review": "Not performed; copy fields and data projection do not prove rendered appearance or learner comprehension.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Sociology Task Copy Repair — Batch 18",
        "",
        "**As of:** 2026-12-13  ",
        "**Status:** Canonical copy saved; runtime projection and refreshed census pending.",
        "",
        "## Scope",
        "",
        "Added an explanatory task description and a concrete learner work product to six existing, student-visible Sociology/Social Anthropology task families. The descriptions translate the existing task contracts into student-facing language. No area ownership, route, selection behavior, relationship, or requirement lane changed.",
        "",
        "| Task family | Added copy |",
        "|---|---|",
    ]
    for row in records:
        fields = row["fields_after"]
        lines.append(f"| `{row['node_id']}` | `task_evidence_text` and `learner_output` |")
    lines += [
        "",
        "## Source basis",
        "",
        "The six task-family records already carry their supporting sources. The copy was checked against the area task-family contracts and these external references: [AAPOR Best Practices for Survey Research](https://aapor.org/standards-and-ethics/best-practices/) for survey design/reporting; [Fetters, Curry and Creswell on mixed-method integration](https://pmc.ncbi.nlm.nih.gov/articles/PMC4097839/); [the ODD protocol update for agent-based and other simulation models](https://doi.org/10.18564/jasss.4259); and [UK Data Service Computational Social Science](https://ukdataservice.ac.uk/learning-hub/computational-social-science/). These sources support the described practices and limits; they do not make every listed output mandatory for every project.",
        "",
        "## Integrity and acceptance",
        "",
        f"- Task families updated: {len(records)}; copy fields added: {len(records) * 2}.",
        f"- Protected graph hash unchanged outside the six copy records: `{before_hash == after_hash}`.",
        "- Canonical JSON and compressed graph round-trip match.",
        "- Runtime projection remains pending in this script; census refresh and human first-use review remain open.",
        "- No browser-rendered acceptance or student comprehension is claimed.",
        "",
        f"Machine-readable record: `{REPORT.relative_to(ROOT).as_posix()}`",
        "",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({"task_families": len(records), "copy_fields": len(records) * 2, "protected_graph_hash_match": before_hash == after_hash, "gzip_match": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
