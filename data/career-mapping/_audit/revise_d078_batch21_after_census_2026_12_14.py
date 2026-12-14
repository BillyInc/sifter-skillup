"""Shorten and clarify D078 Batch 21 copy flagged by the full census."""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
UI = ROOT / "src/data/d078MethodAwareUiData.json"
BATCH = ROOT / "data/career-mapping/_audit/D078_SOCIAL_BEHAVIOUR_TASK_COPY_REPAIR_2026_12_14_BATCH21.json"
SYNC = BATCH.with_name(BATCH.stem + "_RUNTIME_SYNC.json")

REVISIONS = {
    "area-task:d078-psychology-social-behaviour-behavioural-insights-intervention": {
        "task_evidence_text": (
            "Behavioural insights research studies how a specific action is shaped by people's thoughts, relationships, culture and surroundings. Name the action, people and setting; gather evidence about what helps or hinders it; choose a response that fits and develop it with affected people. Check whether it is workable and what changes. If the barrier lies in a service or policy, changing that system may fit better than targeting individuals."
        ),
    },
    "area-task:d078-social-behaviour-interaction-digital-trace-and-online-network-research": {
        "label": "Use online posts and interactions to study social behaviour",
        "task_evidence_text": (
            "Digital traces are records created as people use online services, such as posts or recorded interactions. Researchers can study who interacts with whom or patterns in online messages, but platform design shapes what gets recorded and nonusers are missing. Name the source, records and time period; check privacy, consent, access rules and applicable law. Visible records do not represent everyone or show people's full lives."
        ),
        "learner_output": (
            "A data-source and collection note, a description of how records were selected, a documented text analysis or map/table of observed connections, checked findings, and a statement of privacy, coverage and interpretation limits."
        ),
    },
    "area-task:d078-social-behaviour-interaction-human-in-the-loop-ai-qualitative-analysis": {
        "label": "Use computer-generated suggestions to organize research text, then check the source",
        "task_evidence_text": (
            "Language models produce or sort text from instructions. In qualitative research, which studies people's words and experiences, they can organize appropriately protected material, summarize passages or suggest short labels for ideas. Researchers check suggestions against the source, correct errors and disclose the model's role. Do not upload personal data without permission and suitable safeguards. Generated text is not participant evidence or a finding by itself."
        ),
        "learner_output": (
            "A human-checked list of labels and meanings, a memo showing which computer suggestions were accepted, changed or rejected after checking the original passages, a disclosure of model use, and a data-handling note."
        ),
    },
    "area-task:d078-social-behaviour-interaction-study-ai-mediated-social-behaviour-and-simulation": {
        "label": "Study how computer systems shape social interaction or simulate social processes",
        "task_evidence_text": (
            "Researchers can study how artificial-intelligence (AI) systems—computer tools that make predictions or generate responses—shape social interaction, or use computer-controlled characters to explore a social process. Such a computer simulation can test assumptions or suggest questions, but plausible outputs do not show how people behave. State the rules, test how changing assumptions changes results, and compare with suitable human evidence before making claims. Label untested results exploratory."
        ),
        "learner_output": (
            "Either a safeguarded study plan and analysis with human participants, or a clearly labelled exploratory simulation showing its rules, assumptions, tests of how results change when assumptions vary, any comparison with human data, and a statement that unvalidated results cannot be generalized to people or a wider population."
        ),
    },
    "area-task:d078-psychology-social-behaviour-conflict-context-analysis": {
        "label": "Map why tensions arise and how a programme may affect them",
    },
    "area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis": {
        "task_evidence_text": (
            "Quantitative behavioural analysis turns a defined idea, such as participation or trust, into numbers and checks patterns with summaries or statistical tests. Explain how each measure was created, whose information is included, how missing or unusual values were handled, and what limits apply. Results can describe or compare the groups studied; software output alone does not show that a measure captures its intended idea, represents a wider group, or explains what caused an outcome."
        ),
        "learner_output": (
            "A note explaining each recorded variable and value, a reason for each measure, a reproducible summary or suitable statistical analysis, clear tables or figures, and a note on who or what the data cover, uncertainty and what the results cannot establish."
        ),
    },
    "area-task:d078-social-behaviour-interaction-culturally-grounded-measure-adaptation": {
        "label": "Check whether a questionnaire or scale works in a new language and setting",
        "task_evidence_text": (
            "Measure adaptation checks whether a questionnaire or scale keeps its intended meaning in a different language, culture or social setting. Start with the idea and target group; check the original source and permission; involve language and local subject experts; ask intended users how they understand each question; and try a revised version with a small pilot group. Translation alone does not show that questions work as intended. Compare scores across groups only when evidence supports that comparison."
        ),
        "learner_output": (
            "An adaptation record defining the idea and target group, recording the source and permissions, expert and language-review decisions, participant pretest findings, pilot changes, evidence that questions work as intended and when scores can or cannot be compared, and the populations or comparisons the evidence does not yet support."
        ),
    },
    "area-task:d078-psychology-social-behaviour-qualitative-group-inquiry": {
        "learner_output": (
            "For a practice study: a focused question and method choice, a consent and access plan, a de-identified field record or document set, a short list of labels used to group recurring ideas and their meanings, and an analytic memo linking interpretations to evidence and limits."
        ),
    },
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_hash(payload: dict[str, Any], ids: list[str], keyed_nodes: str) -> str:
    view = copy.deepcopy(payload)
    nodes = view["nodes"] if keyed_nodes == "list" else list(view["nodes_by_id"].values())
    by_id = {node["id"]: node for node in nodes}
    for node_id in ids:
        for field in ("label", "task_evidence_text", "learner_output"):
            by_id[node_id].pop(field, None)
    return digest(view)


def main() -> None:
    batch = json.loads(BATCH.read_text(encoding="utf-8"))
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    payload = json.loads(UI.read_text(encoding="utf-8"))
    rows = {row["node_id"]: row for row in batch["items"]}
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    runtime_nodes = payload["nodes_by_id"]
    ids = list(REVISIONS)
    if set(ids) - set(rows) or set(ids) - set(graph_nodes) or set(ids) - set(runtime_nodes):
        raise KeyError("A reviewed Batch 21 node is missing from the report, graph or runtime payload")
    graph_before = protected_hash(graph, ids, "list")
    runtime_before = protected_hash(payload, ids, "map")
    refinement_rows = []
    for node_id, fields in REVISIONS.items():
        row = rows[node_id]
        for field, after in fields.items():
            before = row["fields_after"][field]
            if graph_nodes[node_id].get(field) != before or runtime_nodes[node_id].get(field) != before:
                raise ValueError(f"Refusing to overwrite copy changed outside this reviewed batch: {node_id}.{field}")
            graph_nodes[node_id][field] = after
            runtime_nodes[node_id][field] = after
            row["fields_after"][field] = after
            refinement_rows.append({"node_id": node_id, "field": field, "before": before, "after": after, "reason": "shortened or clarified after full-copy census; kept source-backed meaning and limits"})
    graph_after = protected_hash(graph, ids, "list")
    runtime_after = protected_hash(payload, ids, "map")
    if graph_before != graph_after or runtime_before != runtime_after:
        raise AssertionError("A protected graph or runtime field changed during the copy refinement")
    graph_raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_graph = GRAPH.with_suffix(GRAPH.suffix + ".tmp")
    atomic_graph.write_bytes(graph_raw)
    atomic_graph.replace(GRAPH)
    GRAPH_GZ.write_bytes(gzip.compress(graph_raw, mtime=0))
    ui_raw = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    atomic_ui = UI.with_suffix(UI.suffix + ".tmp")
    atomic_ui.write_bytes(ui_raw)
    atomic_ui.replace(UI)
    reread_graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    reread_ui = json.loads(UI.read_text(encoding="utf-8"))
    if json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8")) != reread_graph:
        raise AssertionError("Canonical graph and gzip differ after refinement")
    for row in batch["items"]:
        for field, expected in row["fields_after"].items():
            if graph_nodes[row["node_id"]].get(field) != expected or reread_ui["nodes_by_id"][row["node_id"]].get(field) != expected:
                raise AssertionError(f"Graph/runtime copy mismatch at {row['node_id']}.{field}")
    batch.setdefault("post_census_copy_refinements", []).extend(refinement_rows)
    batch["status"] = "canonical_and_runtime_social_behaviour_task_copy_refined_census_pending"
    batch["refinement_integrity"] = {
        "revised_fields": len(refinement_rows),
        "protected_graph_hash_match": graph_before == graph_after,
        "protected_runtime_hash_match": runtime_before == runtime_after,
        "canonical_runtime_copy_match": True,
        "gzip_matches_canonical_json": True,
    }
    BATCH.write_text(json.dumps(batch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if SYNC.exists():
        sync = json.loads(SYNC.read_text(encoding="utf-8"))
        sync["post_census_refinements"] = len(refinement_rows)
        sync["protected_runtime_hash_match"] = runtime_before == runtime_after
        sync["canonical_runtime_copy_match"] = True
        sync["rendered_review"] = "Not performed; data parity does not prove browser rendering or learner comprehension."
        SYNC.write_text(json.dumps(sync, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report_md = ROOT / "docs/manual-review/D078_SOCIAL_BEHAVIOUR_TASK_COPY_REPAIR_2026_12_14_BATCH21.md"
    with report_md.open("a", encoding="utf-8") as stream:
        stream.write("\n## Census-driven copy refinements\n\n")
        stream.write(f"The first full census identified four explanations above the 70-word review threshold. The wording was shortened, and several outputs were clarified to replace terms such as ‘data dictionary’ or ‘sensitivity checks’ with plain descriptions. {len(refinement_rows)} fields were revised across {len(REVISIONS)} task cards; canonical graph/runtime parity and protected hashes were rechecked.\n")
        stream.write("\nThe refreshed census is pending. No rendered or learner-comprehension acceptance is claimed.\n")
    print(json.dumps({"revised_fields": len(refinement_rows), "task_cards_touched": len(REVISIONS), "protected_graph_hash_match": graph_before == graph_after, "protected_runtime_hash_match": runtime_before == runtime_after, "canonical_runtime_copy_match": True, "gzip_matches_canonical_json": True}, ensure_ascii=True))


if __name__ == "__main__":
    main()
