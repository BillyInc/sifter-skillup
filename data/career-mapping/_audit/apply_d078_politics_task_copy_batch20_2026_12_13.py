"""Add plain-language task explanations and learner outputs to nine D078 policy tasks."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_POLITICS_TASK_COPY_REPAIR_2026_12_13_BATCH20.json"
REPORT_MD = ROOT / "docs/manual-review/D078_POLITICS_TASK_COPY_REPAIR_2026_12_13_BATCH20.md"

COPY = {
    "area-task:d078-politics-governance-public-policy-ai-supported-policy-evidence-synthesis": {
        "label": "Review policy research with carefully checked computer assistance",
        "task_evidence_text": (
            "Evidence synthesis is a structured review that finds and compares existing studies about a question. For policy work, define the question and the rules for which studies count, "
            "search relevant sources, record why each study is included or left out, and compare findings and limits. Artificial intelligence (AI) tools may help with selected high-volume steps, "
            "but a person must check their decisions and keep a record another reviewer can follow."
        ),
        "learner_output": (
            "A review table or evidence map showing the question, search sources, selection rules, checked study records, key findings, disagreements, limitations, and relevance to the policy choice; "
            "include a record of any AI assistance and human checks."
        ),
        "basis": "The emerging-task supplement specifies a reproducible evidence map/review table and human verification; this wording defines the review and selection steps in plain language.",
    },
    "area-task:d078-politics-governance-public-policy-citizen-participation-process": {
        "label": "Plan how citizens can influence an open public decision",
        "task_evidence_text": (
            "Citizen participation is useful only when there is a real decision people can still influence. Name the decision and when public input can affect it; decide who should take part and why; "
            "choose an accessible way to gather views; and plan how the input will be reviewed, what decision-makers will do with it, and how participants will hear back."
        ),
        "learner_output": (
            "A participation plan naming the decision and decision window, who will be invited and why, the chosen method and access arrangements, information provided, "
            "how input will be considered, how officials will respond, and how the process will be reviewed."
        ),
        "basis": "The extended area task contract and OECD participation guidance specify a decision-linked process, inclusion, method choice, feedback and evaluation.",
    },
    "area-task:d078-politics-governance-public-policy-computational-policy-text-analysis": {
        "label": "Study policy documents and speeches with computer-based text analysis",
        "task_evidence_text": (
            "Computer-based text analysis turns selected documents into counts or labels that can be compared. Start with a policy question and a defined set of texts; decide what feature to measure, "
            "such as topic or policy position; document how the texts were chosen; then check a sample against careful human reading. A label is useful only if it reflects the document's meaning in context; "
            "a text score does not directly show how people behaved or what the public believes."
        ),
        "learner_output": (
            "A list of included texts and selection rules, a guide explaining each label or measure, checked labels or counts, a comparison chart, "
            "and a note about the texts' coverage, checking method and limits."
        ),
        "basis": "The emerging-task supplement specifies a documented text collection, codebook, checked measures and sampling/validation limits; Georgetown's policy course supports the text-as-data context.",
    },
    "area-task:d078-politics-governance-public-policy-evaluate-ai-enabled-public-interventions": {
        "label": "Evaluate a policy or public service that uses artificial intelligence",
        "task_evidence_text": (
            "An artificial-intelligence (AI) system uses computer methods to make predictions, classifications, recommendations or generated content. Evaluate whether a public service using it changes an outcome, "
            "for whom, and compared with what alternative. State the starting condition and comparison; consider different groups, public views, data risks and unintended effects. "
            "A before-and-after difference alone does not show that the service caused a change."
        ),
        "learner_output": (
            "An evaluation plan stating the intended change, starting condition and comparison, outcomes (what changes), groups to check, public-attitude and data-risk questions, "
            "study design, and limits on what the findings can establish."
        ),
        "basis": "The emerging-task supplement and UK Magenta Book AI-intervention guidance require a clear baseline/comparison, group differences, public perceptions, risks and transparent limits.",
    },
    "area-task:d078-politics-governance-public-policy-institution-and-policy-analysis": {
        "label": "Understand who makes and carries out policy decisions",
        "task_evidence_text": (
            "For a political or policy issue, identify the public body with authority to decide, the rules that shape its choice, the organizations that put the decision into practice, and the groups affected. "
            "Check current records for the relevant place and time. A formal chart or written rule shows assigned responsibility, but other evidence may be needed to understand how decisions and services work in practice."
        ),
        "learner_output": (
            "A short decision map or brief naming the responsible body, decision rule, implementing organizations, affected groups, decision stage, source documents, "
            "and any responsibilities that remain unclear or unverified."
        ),
        "basis": "The reviewed area checkpoint defines the task; this example learning artifact is derived from that task and the attached political-science, governance and policy-analysis sources, not claimed as a universal job deliverable.",
    },
    "area-task:d078-politics-governance-public-policy-legislative-community-scorecard-oversight": {
        "label": "Use community accounts and public records to check local services",
        "task_evidence_text": (
            "A community scorecard compares agreed service standards with community members' experiences and available public records. Choose a local service or project, gather residents' accounts and relevant records, "
            "compare what was promised with what people experienced, and discuss the differences with service providers. Record agreed actions, who will take them, and when progress will be checked."
        ),
        "learner_output": (
            "A scorecard comparing agreed service standards, community observations and relevant public records, with provider responses, agreed improvement actions, "
            "the person or body responsible for each action, and a follow-up date."
        ),
        "basis": "The extended enrichment record and the Nigerian National Institute for Legislative and Democratic Studies oversight manual identify the community scorecard and action-planning record as key outputs.",
    },
    "area-task:d078-politics-governance-public-policy-monitoring-evaluation": {
        "label": "Track programme delivery and examine its results",
        "task_evidence_text": (
            "Monitoring checks whether planned activities happen and who they reach; evaluation asks what changed, for whom, and what evidence supports an explanation. Define questions, measures, data sources and timing; "
            "check both delivery and results. Describe what the evidence can establish and what it cannot. A simple before-and-after comparison does not prove that the programme caused a change."
        ),
        "learner_output": (
            "A plan linking questions to measures, data sources and collection times; a summary of delivery and results; a statement of changes by group or setting; "
            "and recommendations limited to the evidence, with uncertainty and limits explained."
        ),
        "basis": "The reviewed area checkpoint specifies implementation and results, conditions and uncertainty; OECD public-policy guidance treats monitoring and evaluation as distinct but related questions.",
    },
    "area-task:d078-politics-governance-public-policy-regulatory-impact-assessment": {
        "label": "Compare the likely effects of proposed or existing rules",
        "task_evidence_text": (
            "A regulatory impact assessment (RIA) compares ways to address a public problem, including making a rule, using a non-regulatory approach, or making no change. Define the problem and goal; "
            "consider effects on affected groups and the practical steps needed for each option; consult people who may be affected where appropriate. State evidence gaps and uncertainty. "
            "The assessment informs a decision but cannot guarantee that an option will work."
        ),
        "learner_output": (
            "A comparison table listing the problem, goal, options (including no change), affected groups, likely costs, benefits or other effects, sources, consultation, "
            "implementation and follow-up assumptions, uncertainty, and limits on the recommendation."
        ),
        "basis": "The extended task contract and OECD RIA guidance specify the problem, objective, alternatives, effects, consultation, implementation and monitoring; Nigerian RIA references provide local context.",
    },
    "area-task:d078-politics-governance-public-policy-strategic-foresight-and-policy-scenarios": {
        "label": "Consider possible futures and test policy plans against them",
        "task_evidence_text": (
            "Strategic foresight explores several plausible future conditions to prepare decisions; it is not a prediction of one future. Scan trends and uncertainties, describe different scenarios (possible future situations), "
            "consider how they may affect people and policy goals, then test whether a policy plan works across them. State the assumptions and identify actions that can be taken now."
        ),
        "learner_output": (
            "A map of important trends and uncertainties, several scenario descriptions with their assumptions, groups that may be affected, "
            "a comparison of policy options under each future, and practical actions or signs to monitor."
        ),
        "basis": "The emerging-task supplement and OECD Strategic Foresight Toolkit specify trend scanning, multiple plausible scenarios, strategy stress-testing, assumptions and actions; scenarios are not forecasts.",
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
        if node.get("area_id") != "D078:politics-governance-public-policy":
            raise ValueError(f"Unexpected ownership for {node_id}: {node.get('area_id')}")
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
        raise AssertionError("Fields outside the nine policy-task copy records changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")):
        raise AssertionError("Canonical JSON/gzip graph round-trip differs")
    report = {
        "as_of": "2026-12-13",
        "batch": 20,
        "status": "canonical_politics_task_copy_applied_runtime_projection_pending",
        "scope": "Nine existing student-visible Politics, Governance and Public Policy task families; plain labels, task explanations and learner outputs only.",
        "items": items,
        "counts": {"task_families": len(items), "copy_fields": len(items) * 3},
        "protected_graph_hash_before": before_hash,
        "protected_graph_hash_after": after_hash,
        "protected_graph_hash_match": before_hash == after_hash,
        "routes_requirement_lanes_ownership_and_relationships_changed": False,
        "gzip_matches_canonical_json": True,
        "external_sources_checked": [
            {"title": "OECD Guidelines for Citizen Participation Processes", "url": "https://www.oecd.org/en/publications/2022/09/oecd-guidelines-for-citizen-participation-processes_63b34541.html", "scope": "decision window, inclusion, method, feedback and evaluation"},
            {"title": "OECD Regulatory Impact Assessment", "url": "https://www.oecd.org/en/publications/2020/02/regulatory-impact-assessment_0bf78a03.html", "scope": "problem, objectives, options, effects, consultation and monitoring"},
            {"title": "OECD Strategic Foresight Toolkit for Resilient Public Policy", "url": "https://www.oecd.org/en/publications/foresight-toolkit-for-resilient-public-policy_bcdd9304-en.html", "scope": "multiple plausible scenarios and stress-testing; not prediction"},
            {"title": "UK Magenta Book Guidance on the Impact Evaluation of AI Interventions", "url": "https://www.gov.uk/government/publications/the-magenta-book/guidance-on-the-impact-evaluation-of-ai-interventions-html", "scope": "baseline/comparison, subgroup variation, public views and unintended effects"},
            {"title": "Responsible Integration of AI in Rapid Reviews (RAISE/Cochrane)", "url": "https://onlinelibrary.wiley.com/doi/full/10.1002/cesm.70063", "scope": "human verification and boundaries for AI-assisted evidence synthesis"},
            {"title": "Georgetown PPOL 6801: Text as Data", "url": "https://tiagoventura.github.io/PPOL_6801/", "scope": "policy documents and political speech analysed as text for policy/social-science questions"},
            {"title": "NILDS Legislative Oversight Manual", "url": "https://nilds.gov.ng/wp-content/uploads/2022/10/oversight_manual.pdf", "scope": "community-generated service scorecards and action-planning records in a Nigerian legislative-oversight context"},
            {"title": "OECD Public Policy Monitoring and Evaluation", "url": "https://www.oecd.org/en/topics/public-policy-monitoring-and-evaluation.html", "scope": "monitoring implementation and evaluating policy outcomes"},
        ],
        "output_provenance_note": "Two task families in the reviewed checkpoint do not specify a learner_output field. Their student artifacts are explicitly proposed practice products derived from the recorded task descriptions and attached evidence; they are not represented as universal occupational deliverables.",
        "rendered_review": "Not performed; data integrity checks do not establish browser rendering or learner comprehension.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Politics Task Copy Repair — Batch 20",
        "",
        "**As of:** 2026-12-13  ",
        "**Status:** Canonical task copy saved; runtime projection and refreshed census pending.",
        "",
        "## Scope",
        "",
        "Added plain labels, explanatory task copy and learner outputs to nine existing Politics, Governance and Public Policy task families. The outputs are practice artifacts, not job qualification promises. No route, ownership, requirement lane, relationship or sequence field changed.",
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
        "Primary task descriptions and outputs come from the existing D078 extended-enrichment, emerging-task supplement and area-checkpoint records linked on the task nodes. External checks used [OECD citizen-participation guidance](https://www.oecd.org/en/publications/2022/09/oecd-guidelines-for-citizen-participation-processes_63b34541.html), [OECD regulatory-impact-assessment guidance](https://www.oecd.org/en/publications/2020/02/regulatory-impact-assessment_0bf78a03.html), the [OECD Strategic Foresight Toolkit](https://www.oecd.org/en/publications/foresight-toolkit-for-resilient-public-policy_bcdd9304-en.html), [UK Magenta Book AI evaluation guidance](https://www.gov.uk/government/publications/the-magenta-book/guidance-on-the-impact-evaluation-of-ai-interventions-html), [Cochrane/RAISE AI evidence-synthesis guidance](https://onlinelibrary.wiley.com/doi/full/10.1002/cesm.70063), [Georgetown's policy text-as-data course](https://tiagoventura.github.io/PPOL_6801/), the [NILDS Legislative Oversight Manual](https://nilds.gov.ng/wp-content/uploads/2022/10/oversight_manual.pdf), and [OECD public-policy monitoring and evaluation](https://www.oecd.org/en/topics/public-policy-monitoring-and-evaluation.html).",
        "",
        "Two checkpoint task records define work but no learner-output field. Their short decision map and monitoring/evaluation plan are explicitly framed as practice artifacts derived from the documented tasks and sources, not universal job deliverables.",
        "",
        "## Integrity and remaining checks",
        "",
        f"- Task families updated: {len(items)}; copy fields added: {len(items) * 3}.",
        f"- Protected graph hash unchanged outside the nine task-copy records: `{before_hash == after_hash}`.",
        "- Canonical graph JSON and gzip round-trip match.",
        "- Runtime projection, refreshed census, human term/first-use review, and rendered review remain pending.",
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
