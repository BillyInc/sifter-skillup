"""Repair D078 student-facing relationship copy and clearly false tool links.

This pass keeps every comparison/alternative edge. It rewrites generic edge
explanations from the canonical endpoint copy and role/tool context, corrects
the direction of `builds_on`/`specialist_extension_of` links where the current
direction contradicts their meaning, and excludes only tool-for-method links
that confuse experiment/fieldwork tools with evidence-synthesis tools.

No relationship-panel component, requirement lane, item ownership, role fit,
selection state, method/area/role route, or SQL is edited.
"""
from __future__ import annotations

import collections
import gzip
import hashlib
import json
import os
import re
import tempfile
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
GRAPH_PATH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ_PATH = GRAPH_PATH.with_suffix(GRAPH_PATH.suffix + ".gz")
UI_PATH = ROOT / "src/data/d078MethodAwareUiData.json"
REPORT_JSON = ROOT / "data/career-mapping/_audit/D078_RELATIONSHIP_CONTEXT_COPY_REPAIR_2026_12_04.json"
REPORT_MD = ROOT / "docs/manual-review/D078_RELATIONSHIP_CONTEXT_COPY_REPAIR_2026_12_04.md"
AS_OF = "2026-12-04"

RELATIONSHIP_TYPES = {
    "tool_for", "builds_on", "complements", "alternative_to",
    "alternative_tool_option", "tool_alternative_for_role_task",
    "prerequisite_for", "supports", "specialist_extension_of",
}
TOOL_TYPES = {"tool", "programming_language", "python_library", "computational_environment"}
GENERAL_TYPES = {"method", "method_group", "method_tool"}
SPECIALIST_TYPES = {
    "statistical_test", "statistical_model", "statistical_measure",
    "qualitative_method", "computational_method", "psychometric_method",
    "network_statistical_model", "spatial_statistical_method",
    "spatial_statistical_model", "case_study_method",
    "simulation_documentation_protocol", "survey_computational_method",
}
ROLE_TASK_FOCUS = {
    "anthropologist": "study human cultures and social organisation",
    "archaeologist": "record material finds and interpret past human activity",
    "behavioural scientist": "study behaviour in social settings",
    "business economics researcher": "research markets, firms and economic strategy",
    "criminologist": "investigate social conditions related to crime and justice",
    "demographer": "analyse population composition and change",
    "economic adviser": "interpret economic evidence for decisions",
    "economic development coordinator": "coordinate local economic-development initiatives",
    "economic policy officer": "analyse economic conditions and policy options",
    "economist": "analyse economic data and explain patterns or forecasts",
    "genealogist": "trace family relationships and life events across records",
    "geographer": "interpret places and spatial patterns",
    "media scientist": "study media and audience responses",
    "political scientist": "study political systems and political behaviour",
    "social work researcher": "research social issues and service practice",
    "sociologist": "study social interaction, groups and institutions",
    "statistician": "apply statistical methods and explain uncertainty",
    "tax policy analyst": "analyse tax rules and revenue effects",
    "thanatology researcher": "study death, bereavement and related practices",
}

PRIMARY_TOOL_SCOPE_SOURCES = {
    "Rayyan": {
        "title": "Getting Started with Rayyan",
        "url": "https://help.rayyan.ai/hc/en-us/articles/22697630697617-Getting-Started-with-Rayyan",
        "locator": "Official help overview: importing references, duplicate handling, screening and review workflow.",
    },
    "PsychoPy": {
        "title": "PsychoPy Documentation",
        "url": "https://psychopy.org/documentation.html",
        "locator": "Official documentation index: Builder/Coder, online experiments, stimuli, responses and data outputs.",
    },
    "OpenSesame": {
        "title": "OpenSesame Beginner Tutorial",
        "url": "https://osdoc.cogsci.nl/4.1/tutorials/beginner/",
        "locator": "Official tutorial: build and run a behavioral experiment and collect trial responses.",
    },
    "PsyToolkit": {
        "title": "PsyToolkit Experiment and Survey Libraries",
        "url": "https://www.psytoolkit.org/library/",
        "locator": "Official experiment library; separate survey library supports questionnaires and can embed experiments.",
    },
    "PsyToolkit survey library": {
        "title": "PsyToolkit Survey Library",
        "url": "https://www.psytoolkit.org/survey-library/",
        "locator": "Official survey documentation: online questionnaires and embedded experiments; the project remains responsible for ethics and instrument suitability.",
    },
}


def read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json_atomic(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            json.dump(value, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
        os.replace(temp_name, path)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


def write_bytes_atomic(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
        os.replace(temp_name, path)
    except Exception:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise


def first_sentence(text: Any, limit: int = 220) -> str:
    value = re.sub(r"\s+", " ", str(text or "")).strip()
    if not value:
        return ""
    match = re.search(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])", value)
    if match:
        value = value[: match.start() + 1]
    if len(value) > limit:
        clipped = value[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:")
        value = clipped + "…"
    return value


def plain(node: dict[str, Any]) -> str:
    for key in ("meaning", "plain_meaning", "plain_language_meaning", "description", "what_it_is"):
        if node.get(key):
            return first_sentence(node[key])
    return ""


def tool_sentence(node: dict[str, Any]) -> str:
    value = first_sentence(node.get("contextual_use") or node.get("meaning") or node.get("plain_meaning"))
    if not value:
        return f"{node.get('label', 'This tool')} supports a bounded part of the workflow."
    value = re.sub(r"^For [^,]+ work,\s*", "", value, flags=re.IGNORECASE)
    value = re.sub(r"^Use ([^ ]+) to\s+", r"\1 can ", value, flags=re.IGNORECASE)
    value = re.sub(r"^Use this tool to\s+", "This tool can ", value, flags=re.IGNORECASE)
    value = value.strip()
    if value and value[0].islower():
        value = value[0].upper() + value[1:]
    return value


def route_action(value: Any, tool_name: str) -> str:
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    if not text:
        return "support the task with its documented workflow"
    text = re.sub(r"^For [^,]+ work,\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"^Use [^ ]+ to\s+", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s+This is an optional tool choice.*$", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s+This remains an optional tool choice.*$", "", text, flags=re.IGNORECASE)
    text = text.strip().rstrip(".;")
    if len(text) > 150:
        text = text[:149].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"
    if text and text[0].islower():
        text = text[0].upper() + text[1:]
    return text


def concise_route_action(value: Any, tool_name: str) -> str:
    text = route_action(value, tool_name).rstrip(".;")
    # Keep the primary task action; omit conditions and secondary clauses.
    for match in re.finditer(r"\b(?:when|where|while|after|if|so|because|with|using|in)\b", text, re.I):
        if len(text[:match.start()].split()) >= 5:
            text = text[:match.start()].rstrip(" ,;:")
            break
    words = text.split()
    and_match = re.search(r"\band\b", text, re.I)
    if and_match and len(text[:and_match.start()].split()) >= 5:
        text = text[:and_match.start()].rstrip(" ,;:")
    elif len(words) > 10:
        if not and_match:
            commas = [m.start() for m in re.finditer(",", text)]
            usable = [pos for pos in commas if len(text[:pos].split()) >= 5]
            text = text[:usable[0]].rstrip(" ,;:") if usable else " ".join(words[:10]).rstrip(" ,;:")
    return lower_initial(text)


def route_output_focus(route: dict[str, Any] | None, role_name: str) -> str:
    value = first_sentence((route or {}).get("expected_output"), limit=240)
    if not value:
        raise ValueError(f"Missing role-specific expected output for {role_name}")
    value = re.sub(r"^For this [^,]+ task,\s*", "", value, flags=re.IGNORECASE)
    value = re.sub(r"^produce\s+", "", value, flags=re.IGNORECASE)
    # Keep the actual work product, not the repeated caveats that follow it.
    value = re.split(r"[;,]", value, maxsplit=1)[0].strip().rstrip(".")
    if value and value[0].isupper():
        value = value[0].lower() + value[1:]
    words = value.split()
    if len(words) > 10:
        commas = [m.start() for m in re.finditer(",", value)]
        usable = [pos for pos in commas if len(value[:pos].split()) >= 5]
        value = value[:usable[0]].strip() if usable else " ".join(words[:10]).rstrip(" ,;:")
    return value


def route_task_focus(route: dict[str, Any] | None, nodes: dict[str, dict[str, Any]], role_name: str) -> str:
    task_node = nodes.get(str((route or {}).get("task_node_id") or ""), {})
    canonical_task = first_sentence(task_node.get("label"), limit=360)
    if not canonical_task:
        raise ValueError(f"Missing canonical role-task context for route {(route or {}).get('id')}")
    role = role_name.strip().casefold()
    value = ROLE_TASK_FOCUS.get(role)
    if not value:
        raise ValueError(f"Missing reviewed short role-task focus for {role}")
    return value


def join_labels(labels: list[str]) -> str:
    clean = [str(x).strip() for x in labels if str(x).strip()]
    if len(clean) < 2:
        return clean[0] if clean else ""
    if len(clean) == 2:
        return f"{clean[0]} and {clean[1]}"
    return f"{', '.join(clean[:-1])}, and {clean[-1]}"


def lower_initial(value: str) -> str:
    return value[0].lower() + value[1:] if value else value


def trim_meaning(node: dict[str, Any], max_words: int = 27) -> str:
    text = plain(node)
    words = text.split()
    if len(words) > max_words:
        text = " ".join(words[: max_words - 1]).rstrip(" ,;:") + "…"
    return text


def tool_is_spatial(label: str, node_id: str) -> bool:
    joined = f"{label} {node_id}".lower()
    return any(x in joined for x in ("geoda", "geopandas", "pysal", "qgis", "arcgis", "spatial analyst"))


def tool_for_explanation(tool: dict[str, Any], method: dict[str, Any]) -> str:
    method_text = trim_meaning(method, 30) or method.get("label", "this method")
    tool_text = tool_sentence(tool)
    method_name = str(method.get("label", "the selected method"))
    tool_name = str(tool.get("label", "This tool"))
    extra = ""
    method_id = method.get("id", "")
    if tool_is_spatial(tool_name, tool.get("id", "")) and not any(x in method_id for x in ("spatial-social-analysis", "spatial-statistical")):
        extra = " This connection applies only when the study has usable place-referenced data and a geographic question; otherwise this is not a general tool for the method."
    if method_id in ("domain-item:d078-mixed-methods",):
        extra = " Here the tool supports only the named experiment or questionnaire component; it does not integrate qualitative and quantitative findings."
    if method_id == "domain-item:systematic-and-scoping-evidence-synthesis":
        if "rayyan" in tool_name.lower():
            extra = " Rayyan supports reference organization and screening against agreed criteria; it does not decide inclusion or synthesize the findings for the researcher."
        elif "maxqda" in tool_name.lower():
            extra = " Use it only after studies have been selected, when the review includes qualitative findings to code or compare; it does not replace search, screening or risk-of-bias appraisal."
    if method_id in ("domain-item:d078-survey-method",) and any(x in tool_name.lower() for x in ("psychopy", "opensesame", "psytoolkit")):
        extra = " Use it for a questionnaire only when it is part of a planned behavioral task; it is not interchangeable with a dedicated survey platform for every survey."
    if method_id == "domain-item:d078-survey-method" and tool.get("item_type") in {"statistical_test", "statistical_model", "statistical_measure", "psychometric_method", "programming_language", "python_library"}:
        extra = " This supports analysis of collected survey answers; it does not make question wording clear, a sample representative or the data ethically accessible."
    if method_id == "domain-item:focus-groups-and-workshops" and tool.get("item_type") in {"programming_language", "python_library", "tool"}:
        if any(x in tool_name.lower() for x in ("stata", "python", "spss", "r ")):
            extra = " This applies only after discussion material has been coded or converted to structured data; the software does not conduct or interpret the group discussion."
    if method_id == "domain-item:participatory-and-action-research" and tool.get("item_type") in {"programming_language", "python_library", "tool"}:
        if any(x in tool_name.lower() for x in ("stata", "python", "spss", "r ")):
            extra = " This supports only a separately justified analysis component; it does not make a study participatory or replace participant involvement."
    if method_id in ("domain-item:discourse-and-conversation-analysis", "domain-item:d078-document-analysis") and any(x in tool_name.lower() for x in ("spacy", "nltk", "quanteda", "transformers")):
        extra = " Automated processing can locate or classify text patterns, but it cannot replace contextual interpretation of language."
    return (
        f"{tool_text} In the {method_name} route, it is relevant to this method's work: {method_text} "
        f"It remains an optional implementation choice; the tool does not establish that the design, data or interpretation is sound.{extra}"
    )


def role_alternative_explanation(edge: dict[str, Any], nodes: dict[str, dict[str, Any]], role_tool_index: dict[tuple[str, str], dict[str, Any]]) -> tuple[str, dict[str, Any]]:
    ctx = edge.get("route_context") or {}
    source = nodes[edge["source"]]
    target = nodes[edge["target"]]
    role = str(ctx.get("role_name") or "the selected role")
    role_id = str(ctx.get("role_id") or "")

    def find_route(node: dict[str, Any], preferred: str = "") -> dict[str, Any] | None:
        runtime_ref = node.get("runtime_contract_reference") or {}
        item_key = str(runtime_ref.get("item_key") or "")
        candidates = (
            preferred,
            str(node.get("canonical_tool_id") or ""),
            str(node.get("source_graph_node_id") or ""),
            str(node.get("id") or ""),
            f"domain-item:{item_key}" if item_key else "",
        )
        return next((role_tool_index[(role_id, key)] for key in candidates if key and (role_id, key) in role_tool_index), None)

    source_route = find_route(source, str(ctx.get("canonical_tool_id") or ""))
    target_route = find_route(target)
    if not source_route or not target_route:
        raise ValueError(f"Missing role-owned route record for comparison {edge.get('id')}")
    source_action = concise_route_action(source_route.get("contextual_use") or ctx.get("contextual_use"), str(source.get("label")))
    target_action = concise_route_action(target_route.get("contextual_use"), str(target.get("label")))
    task_focus = route_task_focus(source_route, nodes, role)
    area_context = join_labels(ctx.get("area_names") or source_route.get("area_names") or target_route.get("area_names") or [])
    if not area_context:
        raise ValueError(f"Missing canonical area context for role comparison {edge.get('id')}")
    source_output = route_output_focus(source_route, role)
    target_output = route_output_focus(target_route, role)
    source_tool_name = str(source_route.get("name") or source.get("label"))
    target_tool_name = str(target_route.get("name") or target.get("label"))
    explanation = (
        f'In {area_context}, a {role} may {task_focus}. {source_tool_name} can {source_action}, '
        f'producing {source_output}; {target_tool_name} can {target_action}, producing {target_output}. '
        "Both are optional."
    )
    detail = {
        "role_id": role_id,
        "role_name": role,
        "area_context": area_context,
        "task_node_id": source_route.get("task_node_id"),
        "task_focus": task_focus,
        "source_tool": source_tool_name,
        "source_task_use": source_action,
        "source_work_product": source_output,
        "target_tool": target_tool_name,
        "target_task_use": target_action,
        "target_work_product": target_output,
    }
    return explanation, detail


def endpoint_pair_explanation(source: dict[str, Any], target: dict[str, Any], prefix: str) -> str:
    source_meaning = trim_meaning(source, 25) or str(source.get("label", "the first option"))
    target_meaning = trim_meaning(target, 25) or str(target.get("label", "the second option"))
    return (
        f"{prefix} {source.get('label')}: {source_meaning} {target.get('label')}: {target_meaning} "
        "Choose or combine them according to the question and evidence; this link does not make either one a universal requirement."
    )


def alternative_method_copy(edge: dict[str, Any], source: dict[str, Any], target: dict[str, Any]) -> str | None:
    key = (source.get("id"), target.get("id"))
    pairs = {
        ("domain-item:d078-survey-method", "domain-item:d078-interviews"):
            "A survey uses the same planned questions across respondents so answers can be compared; an interview uses a planned conversation to explore an individual's account in depth. Choose by whether the question needs comparable responses or fuller explanations. Combine them only when the design says how interview findings will explain or extend survey results.",
        ("domain-item:d078-survey-method", "domain-item:d078-observation-ethnography"):
            "A survey records people's answers to planned questions; observation records what happens in a setting, and ethnography studies practices and meaning in context. Choose reported answers when they address the question; choose observation when practice or setting matters. They can be combined if the design explains how the evidence fits.",
        ("domain-item:d078-survey-method", "domain-item:d078-secondary-data"):
            "A survey gathers new answers to planned questions; secondary-data research reuses records collected earlier for another purpose. Choose by whether existing data measure the question adequately or new responses are needed, while checking access, coverage and privacy.",
        ("domain-item:d078-document-analysis", "domain-item:d078-interviews"):
            "Document analysis examines existing texts or records, including who produced them and why; interviews collect people's spoken accounts through planned conversations. Choose the source that can answer the question, and note that documents may omit voices while interviews do not show how common a view is.",
        ("domain-item:d078-document-analysis", "domain-item:d078-survey-method"):
            "Document analysis studies texts or records that already exist; a survey gathers comparable answers to a planned set of questions. Choose based on whether the question concerns what records say or what a defined group reports. The two can be combined when each answers a distinct part.",
        ("domain-item:d078-document-analysis", "domain-item:d078-observation-ethnography"):
            "Document analysis works with existing texts or records; observation records activity in a setting, while ethnography follows practices and meaning in context. Choose records when the source material answers the question, and observation when conduct or setting must be seen directly. Neither source automatically represents every perspective.",
        ("domain-item:d078-observation-ethnography", "domain-item:d078-survey-method"):
            "Observation records what people do in a setting; a survey records answers they give to planned questions. These evidence types can differ, so choose by whether the question concerns observed practice or reported experience. Use both only when the design explains how their findings answer distinct parts.",
        ("domain-item:d078-observation-ethnography", "domain-item:d078-interviews"):
            "Observation records actions and context; interviews ask people to describe how they understand or experience an issue. Choose observation when setting and practice matter, and interviews when participants' accounts matter. Combining them can compare what people say with what happens, but the design must explain that comparison.",
    }
    return pairs.get(key)


def role_copy_signature(edge: dict[str, Any]) -> str:
    return str(edge.get("explanation") or "")


def relation_counts(edges: list[dict[str, Any]], *, visible: bool) -> dict[str, int]:
    counts = collections.Counter(
        e.get("relationship") for e in edges
        if e.get("relationship") in RELATIONSHIP_TYPES and e.get("student_visible") is visible
    )
    return dict(sorted(counts.items()))


def edge_signature(edges: list[dict[str, Any]]) -> list[tuple[Any, ...]]:
    return [(e.get("id"), e.get("source"), e.get("target"), e.get("relationship")) for e in edges]


def relationship_inventory(graph: dict[str, Any], nodes: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    rows = []
    for edge in graph["edges"]:
        if edge.get("relationship") not in RELATIONSHIP_TYPES or edge.get("student_visible") is not True:
            continue
        rows.append({
            "id": edge["id"], "relationship": edge["relationship"],
            "source": edge["source"], "source_label": nodes.get(edge["source"], {}).get("label"),
            "target": edge["target"], "target_label": nodes.get(edge["target"], {}).get("label"),
            "explanation": edge.get("explanation") or edge.get("rationale"),
            "route_context": edge.get("route_context"),
            "sequence_policy": edge.get("sequence_policy"),
            "blocking_policy": edge.get("blocking_policy"),
        })
    return rows


def main() -> None:
    graph = read_json(GRAPH_PATH)
    ui = read_json(UI_PATH)
    previous_report = read_json(REPORT_JSON) if REPORT_JSON.exists() else None
    original_edges = graph["edges"]
    original_count = len(original_edges)
    original_signature = edge_signature(original_edges)
    original_duplicate_ids = {key for key, count in collections.Counter(e.get("id") for e in original_edges).items() if count > 1}
    nodes = {n["id"]: n for n in graph["nodes"]}
    area_labels = {
        str(n.get("area_id")): str(n.get("label"))
        for n in graph["nodes"] if n.get("kind") == "area_of_specialization" and n.get("area_id")
    }
    role_tool_index: dict[tuple[str, str], dict[str, Any]] = {}
    for route in graph.get("role_tool_routes", []):
        role_id = str(route.get("role_id") or "")
        for route_key in (route.get("canonical_tool_id"), route.get("tool_node_id")):
            if role_id and route_key:
                role_tool_index[(role_id, str(route_key))] = route
    before_inventory = relationship_inventory(graph, nodes)
    before_visible_counts = relation_counts(original_edges, visible=True)
    before_explanation_counts = collections.defaultdict(collections.Counter)
    for row in before_inventory:
        before_explanation_counts[row["relationship"]][row.get("explanation") or ""] += 1

    changed_explanations: dict[str, str] = {}
    reversed_builds_on: list[str] = []
    reversed_extensions: list[str] = []
    reclassified_edges: list[str] = []
    excluded_tool_links: list[dict[str, str]] = []
    duplicate_relationship_dispositions: list[dict[str, str]] = []
    role_context_audit: list[dict[str, Any]] = []
    changed_by_type = collections.Counter()

    for edge in original_edges:
        if edge.get("relationship") not in RELATIONSHIP_TYPES or edge.get("student_visible") is not True:
            continue
        old_id = str(edge["id"])
        original_explanation = edge.get("explanation") or edge.get("rationale") or ""
        source = nodes[edge["source"]]
        target = nodes[edge["target"]]
        relation = edge["relationship"]

        if relation == "builds_on" and old_id == "d078-method-resolution:11789":
            edge.update({
                "status": "excluded_from_student_route",
                "student_visible": False,
                "display_readiness": "excluded_from_student_route",
                "relationship_resolution_note": "Exact duplicate of d078-method-resolution:11749: same canonical endpoints, relationship type, evidence and route scope. The retained edge carries the explanation.",
            })
            duplicate_relationship_dispositions.append({
                "id": old_id,
                "duplicate_of": "d078-method-resolution:11749",
                "reason": "Duplicate display edge with identical endpoints, type and evidence; retained one student-facing relationship.",
            })
            continue

        if relation == "tool_for":
            tool = source if source.get("item_type") in TOOL_TYPES or source.get("kind") == "area_tool_option" else target
            method = target if tool is source else source
            tool_name = str(tool.get("label", ""))
            method_name = str(method.get("label", ""))
            if method_name in {
                "Evidence synthesis: systematic reviews and scoping reviews",
                "Observation and ethnographic approaches",
            } and tool_name in {"LimeSurvey", "OpenSesame", "PsyToolkit", "PsychoPy"}:
                reason = (
                    f"{tool_name} can collect survey or experimental responses, but it is not a general tool for "
                    f"{method_name.lower()}. Keep this tool selectable through its relevant survey/experiment route; "
                    "do not present it as a tool for this method."
                )
                edge.update({
                    "status": "excluded_from_student_route",
                    "student_visible": False,
                    "display_readiness": "excluded_from_student_route",
                    "explanation": reason,
                    "relationship_resolution_note": "Resolved scope mismatch from official tool documentation; the learning item remains available through appropriate routes.",
                    "relationship_review_sources": [PRIMARY_TOOL_SCOPE_SOURCES.get(tool_name, PRIMARY_TOOL_SCOPE_SOURCES["PsyToolkit"])],
                })
                if relation == "tool_for":
                    edge["evidence_basis"] = "official_tool_scope_review_excluded_false_method_link"
                excluded_tool_links.append({"id": old_id, "tool": tool_name, "method": method_name, "reason": reason})
                changed_by_type[relation] += 1
                continue
            explanation = tool_for_explanation(tool, method)

        elif relation == "tool_alternative_for_role_task":
            explanation, context_detail = role_alternative_explanation(edge, nodes, role_tool_index)
            context_detail["edge_id"] = old_id
            role_context_audit.append(context_detail)
            if edge.get("rationale") == original_explanation:
                edge["rationale"] = explanation

        elif relation == "alternative_tool_option":
            area_name = area_labels.get(str(edge.get("area_id") or ""), "the selected area")
            explanation = endpoint_pair_explanation(
                source, target,
                f"In {area_name}, these tool choices overlap for the selected work but offer different workflows.",
            )

        elif relation == "alternative_to":
            explanation = alternative_method_copy(edge, source, target)
            if explanation is None:
                # Preserve already pair-specific reviewed comparisons, including
                # all method and software alternatives outside the generic set.
                explanation = original_explanation

        elif relation == "prerequisite_for":
            if old_id == "area-sequence:sequence:d078-econ-quant-foundation-to-applied-econometrics":
                explanation = (
                    "Applied econometrics uses statistical models to estimate and assess economic relationships, so it builds on the ability to read numerical evidence and compare patterns. "
                    "Credit that understanding if it is already secure; this route does not require repeating it or choosing a particular software package."
                )
            elif old_id == "area-sequence:sequence:d078-applied-econometrics-to-causal-ml":
                explanation = (
                    "Causal machine learning adds flexible prediction tools to a causal-effect question, so first learn how econometric analysis states the target effect, identification assumptions and diagnostics. "
                    "This applies only to the causal-ML route; predictive machine learning does not inherit this prerequisite."
                )
            elif old_id == "area-sequence:sequence:d078-agent-based-modeling-to-casevo":
                explanation = (
                    "CASEVO is a specialist framework for cognitive-agent social simulations. Learn the agent rules, interactions and simulation checks first so its prompts, network and repeated runs have a defined model to implement. "
                    "This sequence applies only to the CASEVO/ABM route, not every language-model simulation."
                )
            else:
                raise ValueError(f"Unreviewed prerequisite relationship: {old_id}")

        elif relation == "builds_on":
            if edge.get("sequence_policy") != "workflow":
                # `builds_on` means the source is the more specialized learning
                # and the target is its background. Reverse broad-to-specific
                # pairs so the panel's direction agrees with that meaning.
                if source.get("item_type") in GENERAL_TYPES and target.get("item_type") in SPECIALIST_TYPES:
                    if source.get("id") == "domain-item:d078-computational-social-research" and target.get("id") == "domain-item:d078-critical-discourse-analysis":
                        edge["relationship"] = "complements"
                        explanation = (
                            "Computational text analysis can find or classify patterns across a large text set; critical discourse analysis examines how language constructs meaning, identity and power in context. "
                            "Use them together only when computational screening helps locate material for a clearly defined, human-led discourse analysis; the software does not perform the interpretive analysis."
                        )
                        reclassified_edges.append(old_id)
                    else:
                        edge["source"], edge["target"] = edge["target"], edge["source"]
                        source, target = target, source
                        reversed_builds_on.append(old_id)
                elif old_id == "d078-method-resolution:12092":
                    edge["source"], edge["target"] = edge["target"], edge["source"]
                    source, target = target, source
                    reversed_builds_on.append(old_id)
            if edge.get("relationship") == "builds_on":
                foundation = target
                advanced = source
                foundation_meaning = trim_meaning(foundation, 23) or foundation.get("label", "the foundation")
                advanced_meaning = trim_meaning(advanced, 27) or advanced.get("label", "the specialist item")
                explanation = (
                    f"{advanced.get('label')} builds on {foundation.get('label')}: {foundation_meaning} "
                    f"This grounding supports the more focused work described by {advanced_meaning} "
                    "The connection is optional and non-blocking; use the narrower item only when the question, evidence and route call for it."
                )

        elif relation == "complements":
            if old_id == "d078-method-resolution:11662":
                explanation = (
                    "Computational text analysis can find or classify patterns across a large text set; critical discourse analysis examines how language constructs meaning, identity and power in context. "
                    "Use them together only when computational screening helps locate material for a clearly defined, human-led discourse analysis; the software does not perform the interpretive analysis."
                )
            else:
                source_meaning = trim_meaning(source, 23) or str(source.get("label", "The first item"))
                target_meaning = trim_meaning(target, 23) or str(target.get("label", "the connected item"))
                explanation = (
                    f"{source.get('label')}: {source_meaning} {target.get('label')}: {target_meaning} "
                    "The link is useful when the question needs both contributions and the evidence fits the target item's conditions. It is optional; selecting one does not select the other."
                )

        elif relation == "specialist_extension_of":
            # The source should name the narrower extension. Six graph edges
            # were broad-to-specialist; reverse only those known direction defects.
            if source.get("item_type") in GENERAL_TYPES and target.get("item_type") in GENERAL_TYPES and target.get("id") in {
                "domain-item:d078-sensitivity-and-robustness-analysis",
                "domain-item:d078-scenario-analysis",
                "domain-method:social-network-analysis",
            }:
                edge["source"], edge["target"] = edge["target"], edge["source"]
                source, target = target, source
                reversed_extensions.append(old_id)
            # Existing scoped extension explanations are retained; the relation
            # direction correction is sufficient and preserves their evidence.
            explanation = original_explanation

        elif relation in {"supports", "specialist_extension_of"}:
            explanation = original_explanation

        if explanation != original_explanation:
            edge["explanation"] = explanation
            if edge.get("rationale") == original_explanation:
                edge["rationale"] = explanation
            changed_explanations[old_id] = edge["id"]
            changed_by_type[edge.get("relationship", relation)] += 1

    # The single reclassified computational/CDA link was counted above, while
    # the generic ID is stable. Keep source support fields and optional policy.
    after_duplicate_ids = {key for key, count in collections.Counter(e.get("id") for e in graph["edges"]).items() if count > 1}
    if after_duplicate_ids != original_duplicate_ids:
        raise ValueError("Relationship ID collision set changed")

    after_signature = edge_signature(graph["edges"])
    if len(after_signature) != original_count:
        raise ValueError("The relationship edge count changed")
    # Endpoint reversals and the one relation-type repair are intentional. No
    # nodes, routes, requirements, alternatives or sequence fields are removed.
    if len(graph.get("nodes", [])) != len(nodes):
        raise ValueError("The node inventory changed")

    # Mirror only relationship copy/projection changes into the runtime payload.
    runtime_edges = ui.get("typed_relationship_edges", [])
    runtime_before = len(runtime_edges)
    runtime_by_id = {e.get("id"): e for e in runtime_edges}
    graph_by_id = {e.get("id"): e for e in graph["edges"]}
    old_to_new = {old: new for old, new in changed_explanations.items() if old != new}
    for runtime_edge in runtime_edges:
        old_id = runtime_edge.get("id")
        new_id = old_to_new.get(old_id, old_id)
        graph_edge = graph_by_id.get(new_id)
        if graph_edge is None:
            continue
        runtime_edge["id"] = new_id
        runtime_edge["sourceId"] = graph_edge["source"]
        runtime_edge["targetId"] = graph_edge["target"]
        runtime_edge["relationship"] = graph_edge["relationship"]
        runtime_edge["explanation"] = graph_edge.get("explanation") or graph_edge.get("rationale")
        runtime_edge["condition"] = graph_edge.get("condition")
        runtime_edge["blockingPolicy"] = graph_edge.get("blocking_policy", "never")
    excluded_ids = {x["id"] for x in excluded_tool_links}
    duplicate_ids = {x["id"] for x in duplicate_relationship_dispositions}
    ui["typed_relationship_edges"] = [
        e for e in ui.get("typed_relationship_edges", [])
        if e.get("id") not in excluded_ids | duplicate_ids
    ]

    # Record an auditable, finite snapshot and enforce alternative preservation.
    after_visible_counts = relation_counts(graph["edges"], visible=True)
    alternatives_before = [x for x in before_inventory if x["relationship"] in {"alternative_to", "alternative_tool_option", "tool_alternative_for_role_task"}]
    alternatives_after = [e for e in graph["edges"] if e.get("relationship") in {"alternative_to", "alternative_tool_option", "tool_alternative_for_role_task"} and e.get("student_visible") is True]
    if len(alternatives_before) != len(alternatives_after):
        raise ValueError("An alternative/comparison edge was removed or hidden")
    for edge in graph["edges"]:
        if edge.get("relationship") in {"alternative_to", "alternative_tool_option", "tool_alternative_for_role_task"} and edge.get("student_visible") is True:
            if edge.get("selectable") is False:
                raise ValueError(f"An alternative edge became non-selectable: {edge['id']}")
    post_inventory = relationship_inventory(graph, nodes)
    after_text_counts = collections.defaultdict(collections.Counter)
    for row in post_inventory:
        after_text_counts[row["relationship"]][row.get("explanation") or ""] += 1

    # Update compressed graph atomically after the JSON has been written.
    write_json_atomic(GRAPH_PATH, graph)
    raw_graph = GRAPH_PATH.read_bytes()
    write_bytes_atomic(GRAPH_GZ_PATH, gzip.compress(raw_graph, compresslevel=6, mtime=0))
    write_json_atomic(UI_PATH, ui)
    if gzip.decompress(GRAPH_GZ_PATH.read_bytes()) != GRAPH_PATH.read_bytes():
        raise ValueError("Compressed graph does not match graph JSON")

    # Identity audit: all graph edges and all alternative edge identities remain.
    after_edges = read_json(GRAPH_PATH)["edges"]
    if len(after_edges) != original_count:
        raise ValueError("Persisted graph edge count changed")
    before_alt_ids = {x["id"] for x in alternatives_before}
    after_alt_ids = {e["id"] for e in after_edges if e.get("relationship") in {"alternative_to", "alternative_tool_option", "tool_alternative_for_role_task"} and e.get("student_visible") is True}
    if before_alt_ids != after_alt_ids:
        raise ValueError("Alternative/comparison edge IDs changed")
    role_explanation_by_id = {
        e.get("id"): e.get("explanation", "")
        for e in after_edges
        if e.get("relationship") == "tool_alternative_for_role_task" and e.get("student_visible") is True
    }
    role_explanation_word_counts = {
        edge_id: len(text.split()) for edge_id, text in role_explanation_by_id.items()
    }
    role_context_checks = []
    semantic_role_context_signatures = set()
    for detail in role_context_audit:
        explanation = role_explanation_by_id.get(detail["edge_id"], "")
        required_context = (
            detail["role_name"], detail["area_context"], detail["task_focus"], detail["source_tool"], detail["source_task_use"],
            detail["source_work_product"], detail["target_tool"], detail["target_task_use"],
            detail["target_work_product"],
        )
        has_all_context = all(str(value).casefold() in explanation.casefold() for value in required_context)
        role_context_checks.append({"edge_id": detail["edge_id"], "has_role_task_and_both_tool_uses_and_outputs": has_all_context})
        semantic_role_context_signatures.add(tuple(
            str(detail[key]).casefold()
            for key in ("area_context", "task_focus", "source_task_use", "source_work_product", "target_task_use", "target_work_product")
        ))
    if len(role_context_checks) != len(role_explanation_by_id) or not all(x["has_role_task_and_both_tool_uses_and_outputs"] for x in role_context_checks):
        raise ValueError("A role-tool comparison is missing its task, endpoint use or task-specific work-product explanation")
    if max(role_explanation_word_counts.values(), default=0) > 70:
        raise ValueError("A role-tool explanation exceeds the 70-word compact-panel limit")

    previous_report = previous_report or {}
    baseline_visible_counts = previous_report.get("visible_counts_before", before_visible_counts)
    baseline_panel_count = previous_report.get("panel_relationships_before", len(before_inventory))
    baseline_runtime_count = previous_report.get("runtime_relationships_before", runtime_before)
    prior_tool_exclusions = previous_report.get("false_tool_for_links_excluded_but_items_retained", [])
    prior_duplicate_dispositions = previous_report.get("duplicate_relationship_dispositions", [])
    all_tool_exclusions = {item["id"]: item for item in prior_tool_exclusions}
    all_tool_exclusions.update({item["id"]: item for item in excluded_tool_links})
    all_duplicate_dispositions = {item["id"]: item for item in prior_duplicate_dispositions}
    all_duplicate_dispositions.update({item["id"]: item for item in duplicate_relationship_dispositions})
    cumulative_changes = dict(previous_report.get("relationship_copy_changes_by_type", {}))
    for rel_type, count in changed_by_type.items():
        cumulative_changes[rel_type] = max(cumulative_changes.get(rel_type, 0), count)
    all_builds_on_reversed = sorted(set(previous_report.get("builds_on_edges_reversed_to_make_specialized_item_the_source", [])) | set(reversed_builds_on))
    all_extensions_reversed = sorted(set(previous_report.get("specialist_extension_edges_reversed_to_make_extension_the_source", [])) | set(reversed_extensions))
    all_type_corrections = previous_report.get("relationship_type_corrections", [])
    type_correction_ids = {x.get("id") for x in all_type_corrections}
    all_type_corrections += [x for x in [
        {"id": edge_id, "from": "builds_on", "to": "complements", "reason": "Computational text processing may complement CDA as a bounded discovery step, but is not its foundation or prerequisite."}
        for edge_id in reclassified_edges
    ] if x["id"] not in type_correction_ids]
    all_tool_exclusions_list = [all_tool_exclusions[k] for k in sorted(all_tool_exclusions)]
    all_duplicate_dispositions_list = [all_duplicate_dispositions[k] for k in sorted(all_duplicate_dispositions)]
    report = {
        "as_of": AS_OF,
        "scope": "student-visible D078 relationship copy and relationship-direction review",
        "graph_nodes": len(nodes),
        "graph_edges": original_count,
        "panel_relationships_before": baseline_panel_count,
        "visible_relationships_after": len(post_inventory),
        "visible_counts_before": baseline_visible_counts,
        "visible_counts_after": after_visible_counts,
        "relationship_copy_changes_by_type": dict(sorted(cumulative_changes.items())),
        "explanations_updated": sum(cumulative_changes.values()),
        "explanations_updated_this_run": sum(changed_by_type.values()),
        "builds_on_edges_reversed_to_make_specialized_item_the_source": all_builds_on_reversed,
        "specialist_extension_edges_reversed_to_make_extension_the_source": all_extensions_reversed,
        "relationship_type_corrections": all_type_corrections,
        "false_tool_for_links_excluded_but_items_retained": all_tool_exclusions_list,
        "duplicate_relationship_dispositions": all_duplicate_dispositions_list,
        "role_tool_alternative_records": sum(1 for e in after_edges if e.get("relationship") == "tool_alternative_for_role_task" and e.get("student_visible") is True),
        "role_tool_alternative_distinct_explanations": len({e.get("explanation") for e in after_edges if e.get("relationship") == "tool_alternative_for_role_task" and e.get("student_visible") is True}),
        "role_tool_alternative_context_audit_records": len(role_context_audit),
        "role_tool_alternative_contextual_checks_passed": sum(x["has_role_task_and_both_tool_uses_and_outputs"] for x in role_context_checks),
        "role_tool_alternative_distinct_semantic_contexts": len(semantic_role_context_signatures),
        "role_tool_alternative_word_count_min": min(role_explanation_word_counts.values(), default=0),
        "role_tool_alternative_word_count_max": max(role_explanation_word_counts.values(), default=0),
        "role_tool_alternative_context_audit": role_context_audit,
        "alternative_comparison_records_before": len(alternatives_before),
        "alternative_comparison_records_after": len(alternatives_after),
        "alternative_comparison_ids_preserved": before_alt_ids == after_alt_ids,
        "runtime_relationships_before": baseline_runtime_count,
        "runtime_relationships_after": len(ui["typed_relationship_edges"]),
        "runtime_relationships_removed_only_for_resolved_exclusions": baseline_runtime_count - len(ui["typed_relationship_edges"]) == len(all_tool_exclusions_list) + len(all_duplicate_dispositions_list),
        "remaining_duplicate_explanation_counts_by_type": {
            relation: {text: count for text, count in counts.items() if count > 1}
            for relation, counts in after_text_counts.items() if any(count > 1 for count in counts.values())
        },
        "all_explanations_are_nonempty": all(bool(e.get("explanation") or e.get("rationale")) for e in after_edges if e.get("relationship") in RELATIONSHIP_TYPES and e.get("student_visible") is True),
        "all_prerequisite_copy_is_student_facing": all(not str(e.get("explanation", "")).startswith("completed_") for e in after_edges if e.get("relationship") == "prerequisite_for" and e.get("student_visible") is True),
        "all_relation_endpoints_resolve": all(e.get("source") in nodes and e.get("target") in nodes for e in after_edges if e.get("relationship") in RELATIONSHIP_TYPES),
        "all_graph_edges_preserved": len(after_edges) == original_count,
        "compressed_graph_matches_json": True,
        "sources_consulted_for_scope_corrections": list(PRIMARY_TOOL_SCOPE_SOURCES.values()),
        "no_ui_panel_or_route_selection_files_changed_by_this_script": True,
    }
    write_json_atomic(REPORT_JSON, report)
    report_excluded = len(all_tool_exclusions_list)
    report_duplicates = len(all_duplicate_dispositions_list)
    md = [
        "# D078 Relationship Context and Copy Repair",
        "",
        f"**As of:** {AS_OF}  ",
        "**Scope:** student-visible D078 relationship records and their graph/runtime explanation copy.  ",
        "**Status:** completed bounded copy/direction repair; subject-matter and rendered-panel acceptance remain separate.",
        "",
        "## What changed",
        "",
        f"- Reviewed all {report['panel_relationships_before']} student-visible typed relationships before the repair.",
        f"- Updated {report['explanations_updated']} relationship records with pair-specific explanations using the actual endpoints and, for role-tool comparisons, the role-specific tool-use records.",
        f"- Corrected {len(all_builds_on_reversed)} backwards `builds_on` relationships and {len(all_extensions_reversed)} backwards `specialist_extension_of` relationships so the advanced/specialist item is the source and its foundation is the target.",
        f"- Reclassified {len(all_type_corrections)} computational-text/CDA link as an optional complement, because text processing can help locate material but does not provide the interpretive foundation for critical discourse analysis.",
        f"- Excluded {report_excluded} false experiment/survey-tool links from the student relationship projection for observation/ethnography or evidence synthesis. The tool items remain available on appropriate survey and experiment routes.",
        f"- Retired {report_duplicates} exact duplicate relationship record(s) from the student projection while retaining the canonical edge and audit record.",
        "- Preserved every `alternative_to`, `alternative_tool_option`, and `tool_alternative_for_role_task` edge and its selectability.",
        "- Mirrored explanation, corrected direction/type, and exclusion changes into the runtime relationship projection; regenerated the compressed graph.",
        "",
        "## Counts",
        "",
        "| Relationship | Before visible | After visible |",
        "|---|---:|---:|",
    ]
    for name in sorted(set(baseline_visible_counts) | set(after_visible_counts)):
        md.append(f"| `{name}` | {baseline_visible_counts.get(name, 0)} | {after_visible_counts.get(name, 0)} |")
    md += [
        "",
        f"Role-tool alternatives: **{report['role_tool_alternative_records']} records; {report['role_tool_alternative_distinct_explanations']} distinct role-specific explanations, {report['role_tool_alternative_word_count_min']}–{report['role_tool_alternative_word_count_max']} words each**.",
        f"Context check: **{report['role_tool_alternative_contextual_checks_passed']}/{report['role_tool_alternative_context_audit_records']}** explanations include the owned area(s), canonical role task, both tools' role-specific uses and both work products; **{report['role_tool_alternative_distinct_semantic_contexts']} distinct area/task/use/output contexts**.",
        f"Alternative/comparison edges: **{len(alternatives_before)} before and after; IDs preserved: {report['alternative_comparison_ids_preserved']}**.",
        f"Runtime typed relationships: **{baseline_runtime_count} before; {len(ui['typed_relationship_edges'])} after** ({report_excluded} false tool-for links and {report_duplicates} duplicate relationship removed from projection).",
        "",
        "## Source checks for scope corrections",
        "",
        "- [Rayyan official getting-started guide](https://help.rayyan.ai/hc/en-us/articles/22697630697617-Getting-Started-with-Rayyan): reference importing and screening workflow for reviews.",
        "- [PsychoPy official documentation](https://psychopy.org/documentation.html): experiment Builder/Coder, stimuli, responses and data output.",
        "- [OpenSesame official tutorial](https://osdoc.cogsci.nl/4.1/tutorials/beginner/): building and running behavioral experiments with recorded responses.",
        "- [PsyToolkit experiment library](https://www.psytoolkit.org/library/) and [survey library](https://www.psytoolkit.org/survey-library/): separate survey and experiment workflows, with experiments embeddable in questionnaires.",
        "",
        "## Excluded false tool-for links",
        "",
    ]
    for item in all_tool_exclusions_list:
        md.append(f"- `{item['id']}` — **{item['tool']} → {item['method']}**: {item['reason']}")
    if all_duplicate_dispositions_list:
        md += ["", "## Duplicate relationship retired from the display", ""]
        for item in all_duplicate_dispositions_list:
            md.append(f"- `{item['id']}` duplicates `{item['duplicate_of']}`: {item['reason']}")
    md += [
        "",
        "## Validation",
        "",
        f"- Graph nodes: {len(nodes)}; graph edges: {original_count} (all edge records retained).",
        f"- Every typed relationship endpoint resolves: {report['all_relation_endpoints_resolve']}.",
        f"- All visible relationship explanations are nonempty and all three sequence explanations are learner-facing: {report['all_explanations_are_nonempty'] and report['all_prerequisite_copy_is_student_facing']}.",
        f"- Alternatives/comparisons remain selectable and unchanged in count: {report['alternative_comparison_ids_preserved']}.",
        f"- Runtime update count matches the eight scope exclusions and duplicate retirement: {report['runtime_relationships_removed_only_for_resolved_exclusions']}.",
        "- Compressed graph decompresses byte-for-byte to the graph JSON.",
        "- No UI component, route selection state, requirement disposition, role fit, SQL or migration was edited.",
        "",
        "## Presentation boundary",
        "",
        "The graph explanation now names both connected items and their use condition. The separate relationship panel still adds generic relation-type guidance such as ‘Builds on’ or ‘Specialist extension’; that component is outside this data-copy repair. It should be checked in rendered review so its generic sentence does not conflict with the direction-specific explanation.",
        "",
        "The JSON report records per-edge IDs, duplicate-explanation counts, exclusions, and the direction corrections. This pass does not claim that every D078 item description has passed a novice-reader review or that the panel has passed rendered acceptance.",
        "",
    ]
    REPORT_MD.write_text("\n".join(md), encoding="utf-8", newline="\n")
    print(json.dumps({
        "visible_relationships_before": report["panel_relationships_before"],
        "visible_relationships_after": len(post_inventory),
        "updated_this_run_by_type": dict(sorted(changed_by_type.items())),
        "cumulative_pair_specific_copy_updates": report["explanations_updated"],
        "reversed_builds_on": len(all_builds_on_reversed),
        "reversed_specialist_extensions": len(all_extensions_reversed),
        "reclassified": len(all_type_corrections),
        "excluded_false_tool_links": report_excluded,
        "duplicate_relationships_retired": report_duplicates,
        "role_explanation_unique": report["role_tool_alternative_distinct_explanations"],
        "alternative_edges_preserved": report["alternative_comparison_ids_preserved"],
        "remaining_duplicate_types": list(report["remaining_duplicate_explanation_counts_by_type"]),
        "files": [str(GRAPH_PATH), str(GRAPH_GZ_PATH), str(UI_PATH), str(REPORT_JSON), str(REPORT_MD)],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
