"""Add plain-language explanations and learner outputs to eight D078 social-behaviour tasks."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_SOCIAL_BEHAVIOUR_TASK_COPY_REPAIR_2026_12_14_BATCH21.json"
REPORT_MD = ROOT / "docs/manual-review/D078_SOCIAL_BEHAVIOUR_TASK_COPY_REPAIR_2026_12_14_BATCH21.md"

AREA_IDS = {
    "D078:psychology-social-behaviour",
    "D078:social-behaviour-interaction",
}

COPY = {
    "area-task:d078-psychology-social-behaviour-behavioural-insights-intervention": {
        "label": "Find what shapes a behaviour and design a response with affected people",
        "task_evidence_text": (
            "Behavioural insights research studies how a specific action is shaped by people's thoughts, relationships, culture and surroundings. Name the action, people and setting; gather evidence about what makes the action easier or harder; then choose a response that fits the evidence and develop it with affected people. Check whether the response is workable and what changes. If the barrier lies in a service or policy, changing that system may fit better than targeting individuals."
        ),
        "learner_output": (
            "A behaviour and context map; evidence about barriers and supports; a reason for the chosen response; a plan developed with affected people; a feasibility check; evaluation questions; and a note on how findings may lead to changes."
        ),
        "basis": "The existing area task contract specifies behaviour, actors, context, evidence, barriers/enablers, co-design, feasibility, evaluation and refinement. WHO guidance supports a context-sensitive, participatory cycle; health-specific examples are not presented as universal rules.",
    },
    "area-task:d078-psychology-social-behaviour-conflict-context-analysis": {
        "label": "Map conflict dynamics and check how a programme may affect them",
        "task_evidence_text": (
            "Conflict analysis is a structured study of a particular place and period: what drives tension, who is involved, how groups relate, and what may connect or divide them. It also asks how a programme could affect those dynamics, intentionally or not. Use current, varied evidence, record uncertainty, and consider safety before collecting sensitive accounts. The analysis can inform options; it cannot predict violence or replace security, legal or mediation expertise."
        ),
        "learner_output": (
            "A dated context summary, actor and relationship map, findings on factors that connect or divide groups, an assessment of how a programme may interact with conflict, source and uncertainty notes, and practical questions for monitoring change."
        ),
        "basis": "The existing task contract and UNDP Conflict and Development Analysis support context-specific drivers, actors, relationships, programme interaction and evidence-bounded options. Its limits preserve the source's context dependence and avoid claiming prediction or professional authority.",
    },
    "area-task:d078-psychology-social-behaviour-qualitative-group-inquiry": {
        "label": "Use interviews, group discussions, observation or documents to study interaction",
        "task_evidence_text": (
            "Qualitative inquiry uses people's words, observed actions or records to understand how they experience and interpret social situations. Choose interviews, group discussions, observation or documents to answer a focused question; note who is included, how material was recorded and how interpretations were developed. This can explain meanings and differences, but it does not by itself show how common a view is or prove what caused an outcome."
        ),
        "learner_output": (
            "For a practice study: a focused question and method choice, a consent and access plan, a de-identified field record or document set, a short list of coding labels and their meanings, and an analytic memo linking interpretations to evidence and limits."
        ),
        "basis": "The existing area checkpoint links this task to qualitative inquiry and coding tools. Its learner output is explicitly framed as a practice artifact; OpenStax and the recorded psychology/research-methods sources support method purpose and limits.",
    },
    "area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis": {
        "label": "Measure behaviour and describe or compare numerical patterns",
        "task_evidence_text": (
            "Quantitative behavioural analysis represents a defined idea, such as participation or trust, with recorded values and examines patterns using numerical summaries or statistical tests. Explain how each measure was created, who the data cover, how missing or unusual values were handled, and which assumptions matter. Results may describe or compare observed groups; software output alone does not make a measure valid, a sample representative or an association causal."
        ),
        "learner_output": (
            "A note explaining each recorded variable and value, a reason for each measure, a reproducible summary or suitable statistical analysis, clear tables or figures, and a note on who or what the data cover, uncertainty and what the results cannot establish."
        ),
        "basis": "The area checkpoint defines operationalising, analysing and communicating behavioural measures; the artifact follows its output and preserves limits on validity, representation and causal inference.",
    },
    "area-task:d078-social-behaviour-interaction-culturally-grounded-measure-adaptation": {
        "label": "Adapt and test a measure for the people and setting where it will be used",
        "task_evidence_text": (
            "Measure adaptation checks whether a questionnaire or scale keeps its intended meaning in a different language, culture or social setting. Start with the concept and target group; check the source and permission; involve relevant language and subject experts; ask people how they understand the questions; and pilot the revised version. Translation alone does not validate a measure. Compare scores across groups only when evidence supports that particular comparison."
        ),
        "learner_output": (
            "An adaptation record defining the concept and target group, recording the source and permissions, expert and language-review decisions, participant pretest findings, pilot changes, evidence about measurement and comparability, and the populations or comparisons the evidence does not yet support."
        ),
        "basis": "The emerging-task supplement and International Test Commission guidelines support context-sensitive adaptation, expert involvement, pretesting, piloting, documentation and bounded score comparisons. The task is research measurement, not clinical diagnosis or permission to use restricted tests.",
    },
    "area-task:d078-social-behaviour-interaction-digital-trace-and-online-network-research": {
        "label": "Study online interaction through records left by digital activity",
        "task_evidence_text": (
            "Digital traces are records produced when people use online services, such as posts or recorded interactions. Researchers can study communication or network patterns in these records, but platforms shape what gets recorded and people who are absent from a platform are missing from its data. Define the source, unit and time period; assess privacy, consent, access rules and applicable law; and do not treat visible records as a complete or representative account of people's lives."
        ),
        "learner_output": (
            "A data-source and collection note, a description of how records were selected, a documented text analysis or map/table of observed connections, checked descriptive findings, and a statement of privacy, coverage and interpretation limits."
        ),
        "basis": "The emerging-task contract specifies source, unit, provenance, missing populations, platform effects and privacy limits. AoIR Internet Research Ethics and the Nigerian Data Protection Act are cited for context-sensitive ethics and local data obligations.",
    },
    "area-task:d078-social-behaviour-interaction-human-in-the-loop-ai-qualitative-analysis": {
        "label": "Use AI to help organize qualitative material, then check it against the source",
        "task_evidence_text": (
            "A large language model (LLM) is software trained on large text collections to generate or transform language from instructions. In qualitative research, it may help organize de-identified material, summarize passages or suggest coding labels—short tags for ideas in text. The researcher must compare suggestions with the original material, correct errors and explain the model's contribution. Do not upload personal data without permission and suitable privacy safeguards; generated text is not participant evidence or a finding by itself."
        ),
        "learner_output": (
            "A human-checked list of coding labels and meanings, a memo showing which AI suggestions were accepted, changed or rejected against original passages, a disclosure of model use, and a data-handling decision note."
        ),
        "basis": "The existing emerging-task contract frames AI as bounded assistance and requires source-level checking, disclosure and data protection. AAPOR's 2026 responsible-AI report and the task's recorded qualitative-method sources support human review and transparent limits.",
    },
    "area-task:d078-social-behaviour-interaction-study-ai-mediated-social-behaviour-and-simulation": {
        "label": "Study AI-shaped social interaction and test social-agent simulations carefully",
        "task_evidence_text": (
            "This work can study how AI systems shape people's interactions, or use simulated agents to explore how programmed choices may affect a social process. An AI agent is a computer program that produces actions or responses from its instructions and data. Simulations can test assumptions or suggest questions for later research, but a plausible response is not proof of how people behave. State the rules and assumptions, test how results change, and compare with suitable human evidence before making claims about people."
        ),
        "learner_output": (
            "Either a safeguarded study plan and analysis with human participants, or a clearly labelled exploratory simulation showing its rules, assumptions, tests of how results change when assumptions vary, any comparison with human data, and a statement that unvalidated results cannot be generalized to people or a wider population."
        ),
        "basis": "The emerging-task contract allows both AI-mediated human-participant research and exploratory agent simulation, while requiring explicit assumptions, sensitivity checks and human-data comparison for claims. Stanford HAI and empirical LLM-as-human-surrogate research support the distinction between plausible simulation and validated evidence.",
    },
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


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
    missing = set(COPY) - set(nodes)
    if missing:
        raise KeyError(f"Missing graph task nodes: {sorted(missing)}")
    before_hash = protected_hash(graph)
    items = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("kind") != "area_task_family" or node.get("student_visible") is not True:
            raise ValueError(f"Unexpected task node or visibility: {node_id}")
        if node.get("area_id") not in AREA_IDS:
            raise ValueError(f"Unexpected area ownership for {node_id}: {node.get('area_id')}")
        if node.get("task_evidence_text") not in (None, "", []) or node.get("learner_output") not in (None, "", []):
            raise ValueError(f"Refusing to overwrite existing task explanation/output: {node_id}")
        old_label = node.get("label")
        if not old_label:
            raise ValueError(f"Task label missing: {node_id}")
        refs = node.get("task_preparation_context", {}).get("source_references", [])
        source_ids = list(dict.fromkeys(r.get("id") for r in refs if isinstance(r, dict) and r.get("id")))
        for field in ("label", "task_evidence_text", "learner_output"):
            node[field] = fields[field]
        items.append({
            "node_id": node_id,
            "label_before": old_label,
            "fields_before": {"task_evidence_text": None, "learner_output": None},
            "fields_after": {field: fields[field] for field in ("label", "task_evidence_text", "learner_output")},
            "source_ids_already_attached_to_task": source_ids,
            "source_record_locator": (node.get("source_artifacts") or [None])[0],
            "copy_basis": fields["basis"],
        })
    after_hash = protected_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("Fields outside the eight social-behaviour task-copy records changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    round_trip = json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8"))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != round_trip:
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    report = {
        "as_of": "2026-12-14",
        "batch": 21,
        "status": "canonical_social_behaviour_task_copy_applied_runtime_projection_pending",
        "scope": "Eight existing student-visible Social Behaviour and Interaction task families; plain labels, task explanations and learner outputs only.",
        "items": items,
        "counts": {"task_families": len(items), "copy_fields": len(items) * 3},
        "protected_graph_hash_before": before_hash,
        "protected_graph_hash_after": after_hash,
        "protected_graph_hash_match": before_hash == after_hash,
        "routes_requirement_lanes_ownership_and_relationships_changed": False,
        "gzip_matches_canonical_json": True,
        "external_sources_checked": [
            {"title": "WHO, Principles and steps for applying a behavioural perspective to public health", "url": "https://cdn.who.int/media/docs/default-source/documents/bi-tag-technical-note1_principles-and-steps.pdf", "scope": "specific behaviour, interacting psychological/social/environmental influences, evidence, participation, intervention and evaluation; health-focused scope retained"},
            {"title": "UNDP, Conducting a Conflict and Development Analysis", "url": "https://www.undp.org/publications/conducting-conflict-and-development-analysis", "scope": "context-specific conflict analysis used to inform evidence-based decisions; not deterministic prediction"},
            {"title": "International Test Commission, Guidelines for Translating and Adapting Tests", "url": "https://www.intestcom.org/files/guideline_test_adaptation_2ed.pdf", "scope": "cultural/linguistic adaptation, expert review, pretesting, evidence and documentation"},
            {"title": "Association of Internet Researchers, Internet Research: Ethical Guidelines 3.0", "url": "https://aoir.org/reports/ethics3.pdf", "scope": "context-sensitive internet-research ethics, privacy, identifiability and data reuse"},
            {"title": "Nigeria Data Protection Act 2023, NDPC", "url": "https://www.ndpc.gov.ng/ndp-act-2023/", "scope": "local data-protection context for Nigerian digital or participant data"},
            {"title": "AAPOR, Responsible AI Integration in Survey Research", "url": "https://aapor.org/announcements/task-force-on-responsible-ai-integration-in-survey-research-report/", "scope": "human oversight, data quality, transparency, ethics and disclosure for AI-assisted research"},
            {"title": "Stanford HAI, Simulating Human Behavior with AI Agents", "url": "https://hai.stanford.edu/policy/simulating-human-behavior-with-ai-agents", "scope": "a specific empirically evaluated agent approach and privacy/over-reliance limits; not universal validity"},
            {"title": "Take caution in using LLMs as human surrogates", "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC12184514/", "scope": "empirical caution against treating plausible model behavior as human evidence without task-specific validation"},
        ],
        "output_provenance_note": "The two existing checkpoint task records without an explicit learner output now show practice artifacts based on their task descriptions and linked sources. They are not presented as universal occupational deliverables.",
        "rendered_review": "Not performed; data integrity checks do not establish browser rendering or learner comprehension.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Social Behaviour Task Copy Repair — Batch 21",
        "",
        "**As of:** 2026-12-14  ",
        "**Status:** Canonical task copy saved; runtime projection and refreshed census pending.",
        "",
        "## Scope",
        "",
        "Added plain labels, explanations and learner practice outputs to eight existing Social Behaviour and Interaction task families. Outputs derived where the checked-in checkpoint lacked one are practice artifacts, not claims about every job. No route, ownership, requirement lane, relationship or sequence field changed.",
        "",
        "| Task family | Student-facing label |",
        "|---|---|",
    ]
    for row in items:
        lines.append(f"| `{row['node_id']}` | {row['fields_after']['label']} |")
    lines += [
        "",
        "## Source checks",
        "",
        "Task scope and learner outputs come from the existing D078 checkpoint and emerging-task supplement attached to each graph node. External checks used [WHO behavioural-insights guidance](https://cdn.who.int/media/docs/default-source/documents/bi-tag-technical-note1_principles-and-steps.pdf), [UNDP conflict-analysis guidance](https://www.undp.org/publications/conducting-conflict-and-development-analysis), the [International Test Commission adaptation guideline](https://www.intestcom.org/files/guideline_test_adaptation_2ed.pdf), [AoIR Internet Research Ethics 3.0](https://aoir.org/reports/ethics3.pdf), the [Nigeria Data Protection Act](https://www.ndpc.gov.ng/ndp-act-2023/), [AAPOR responsible-AI guidance](https://aapor.org/announcements/task-force-on-responsible-ai-integration-in-survey-research-report/), [Stanford HAI on AI-agent simulation](https://hai.stanford.edu/policy/simulating-human-behavior-with-ai-agents), and an empirical [caution on using LLMs as human surrogates](https://pmc.ncbi.nlm.nih.gov/articles/PMC12184514/).",
        "",
        "Two checkpoint tasks described work without specifying a learner output. Their artifacts are explicitly practice products derived from those task descriptions and sources, not universal occupational deliverables. The AI-simulation text distinguishes studying AI-shaped human interaction from using simulated agents; simulated responses alone are not treated as evidence about a wider population.",
        "",
        "## Integrity and remaining checks",
        "",
        f"- Task families updated: {len(items)}; copy fields added: {len(items) * 3}.",
        f"- Protected graph hash unchanged outside the eight task-copy records: `{before_hash == after_hash}`.",
        "- Canonical graph JSON and gzip round-trip match.",
        "- Runtime projection, refreshed census, human term/first-use review and rendered review remain pending.",
        "- No tests or browser-rendered acceptance are claimed.",
        "",
        f"Machine-readable record: `{REPORT.relative_to(ROOT).as_posix()}`",
        "",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({"task_families": len(items), "copy_fields": len(items) * 3, "protected_graph_hash_match": before_hash == after_hash, "gzip_match": True}, ensure_ascii=True))


if __name__ == "__main__":
    main()
