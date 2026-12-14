"""Apply a bounded, source-backed D078 student-copy repair pass.

This overlay changes explanatory copy and source references only. It preserves
node identity, routes, ownership, requirement lanes, visibility and selection.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_STUDENT_FACING_COPY_REPAIRS_2026_12_03.json"


SOURCE_RECORDS: dict[str, dict[str, str]] = {
    "src:d078-openlearn-qualitative-interview-guide": {
        "title": "Conducting qualitative interviews: an introduction, 2.2 Creating interview materials",
        "publisher": "The Open University, OpenLearn",
        "url": "https://www.open.edu/openlearn/education-development/conducting-qualitative-interviews-introduction/content-section-4.2",
        "locator": "Topic guide section: a topic guide lists areas to cover; semi-structured interviews may follow a different order while the guide helps cover important areas.",
        "supports": "A learner-facing explanation of an interview guide as a written aid that organizes topics for a flexible conversation.",
        "limits": "The page is an introductory teaching resource, not a universal protocol or a substitute for study-specific ethics approval.",
        "accessed_on": "2026-12-03",
    },
    "src:d078-ufl-qualitative-interview-guide": {
        "title": "Preparing for One-on-One Qualitative Interviews: Designing and Conducting the Interview",
        "publisher": "University of Florida IFAS Extension",
        "url": "https://ask.ifas.ufl.edu/publication/WC338",
        "locator": "Sections on semi-structured interviews and interview guides: guides may set questions, include follow-up prompts, and allow adjustments to participant responses.",
        "supports": "Examples of topics, planned questions and follow-up prompts that may appear in a qualitative interview guide.",
        "limits": "Instructional guidance, not a universal protocol or evidence that a specific interview design fits every study.",
        "accessed_on": "2026-12-03",
    },
    "src:d078-microsoft-pivottable-overview": {
        "title": "Overview of PivotTables and PivotCharts",
        "publisher": "Microsoft Support",
        "url": "https://support.microsoft.com/en-us/excel/overview-of-pivottables-and-pivotcharts",
        "locator": "About PivotTables: an interactive way to summarize and analyze data; fields can be moved, filtered and grouped to compare summaries.",
        "supports": "A learner-facing explanation of PivotTable as an Excel feature for organizing and summarizing source data.",
        "limits": "Software documentation does not establish that a PivotTable is an appropriate research method or that the data are valid.",
        "accessed_on": "2026-12-03",
    },
}


SOURCE_REFS_BY_NODE: dict[str, list[dict[str, str]]] = {
    "area-task:d078-sociology-social-anthropology-qualitative-interview": [
        {
            "source_id": "src:d078-openlearn-qualitative-interview-guide",
            **SOURCE_RECORDS["src:d078-openlearn-qualitative-interview-guide"],
        },
        {
            "source_id": "src:d078-ufl-qualitative-interview-guide",
            **SOURCE_RECORDS["src:d078-ufl-qualitative-interview-guide"],
        },
    ],
    "domain-item:d078-excel-data-tool": [
        {
            "source_id": "src:d078-microsoft-pivottable-overview",
            **SOURCE_RECORDS["src:d078-microsoft-pivottable-overview"],
        },
    ],
}


COPY_UPDATES: dict[str, dict[str, Any]] = {
    "domain-item:d078-computational-social-research": {
        "meaning": (
            "Computational social research uses programmed steps to examine information about people and society. "
            "An algorithm (a set of step-by-step instructions) can sort, count, match or classify records. "
            "A statistical model (mathematical rules applied to recorded information) estimates patterns or compares groups or conditions. "
            "A simulation (a computer-run simplified version of a situation) applies stated rules to interactions among people or organizations so researchers can examine what those rules produce. "
            "These are research methods carried out with computer programs or apps, not software names themselves. "
            "The research question and available information determine which method fits and what a result can support. "
            "A pattern or simulated outcome does not by itself explain why something happened or prove that it applies to everyone."
        ),
    },
    "domain-item:d078-mesa-tool": {
        "meaning": (
            "Mesa is free, open-source software for building computer-run models in which represented people or groups follow stated rules and interact. "
            "A researcher sets the rules, runs the model and examines the broader patterns it produces. "
            "Those patterns show what the chosen rules produce; they do not reliably predict what real people will do. "
            "Mesa is the tool used to run a model, not the research method or evidence that the model is sound."
        ),
    },
    "domain-item:d078-jasp-tool": {
        "meaning": (
            "JASP is statistical software with a graphical interface for common analyses, including t-tests, ANOVA, regression and contingency tables (tables showing how many records fall in each combination of categories). "
            "It also supports frequentist and Bayesian analysis options. "
            "Use a procedure only when it fits the research question, data and study design; software output does not choose a valid method or interpretation for you."
        ),
    },
    "domain-item:d078-excel-data-tool": {
        "learner_output": (
            "A clearly labelled practice table with checked entries, one Excel PivotTable (an interactive summary that groups and totals records by selected categories), "
            "and a chart or note explaining what the summary shows and does not show."
        ),
    },
    "area-task:d078-sociology-social-anthropology-qualitative-interview": {
        "learner_output": (
            "An interview guide listing topics, planned questions and possible follow-up prompts; a record of what participants agreed to and how their information will be handled; "
            "notes about the setting and what the researcher observed; and selected interview passages linked to the analysis."
        ),
    },
    "area_enrichment_item:d078-econ-nigeria-microdata": {
        "meaning": (
            "A workflow for finding and using data in Nigerian official catalogues and reports, from individual survey responses to economy-wide measures such as prices, output and employment. "
            "Before using a measure, check its definition, the dates it covers, how it was collected and the rules for accessing it."
        ),
        "plain_language_meaning": (
            "A workflow for finding and using data in Nigerian official catalogues and reports, from individual survey responses to economy-wide measures such as prices, output and employment. "
            "Before using a measure, check its definition, the dates it covers, how it was collected and the rules for accessing it."
        ),
        "why_it_matters": (
            "Official surveys and economic data can help answer questions about work, prices, income or living conditions. "
            "Before comparing figures, check that the releases describe the same people or economy, dates and definitions; changed definitions can look like real change."
        ),
        "learner_output": (
            "A repeatable summary that names the survey or data release and its reference code, dates covered, fields used, how information was gathered, "
            "any adjustment for how respondents were selected, access rules and limits on the comparison."
        ),
    },
    "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting": {
        "why_it_matters": (
            "Forecasting estimates a future value; nowcasting estimates the current value before all reports are available. "
            "Compare the estimate with a simple reference, such as the most recent value, and describe how uncertain it is. "
            "A forecast does not show what caused a change."
        ),
    },
    "area_enrichment_item:econ-a1": {
        "why_it_matters": (
            "This approach can help when existing economic tables do not include a measure a study needs. "
            "A researcher might group reports by topic, then check a sample of those groupings against examples reviewed by people. "
            "The resulting measure needs checking and does not by itself show that a policy caused an outcome."
        ),
    },
    "area_enrichment_item:econ-c2": {
        "why_it_matters": (
            "Before a text-based or computer-generated measure is used in an economic analysis, compare it with examples reviewed by people. "
            "Report where it is wrong and how those mistakes could affect later comparisons. "
            "This item supports quality checks; it does not make computer-generated measures compulsory."
        ),
    },
    "role-item:146:international-business-essential": {
        "learner_output": (
            "When a question concerns a company or industry doing business across countries, compare evidence about trade, sourcing or market conditions. "
            "Keep conclusions about one company, an industry and a whole country separate; a finding at one level does not automatically apply to another."
        ),
        "task_output": (
            "When a question concerns a company or industry doing business across countries, compare evidence about trade, sourcing or market conditions. "
            "Keep conclusions about one company, an industry and a whole country separate; a finding at one level does not automatically apply to another."
        ),
        "why_it_matters": (
            "Business research can involve companies or industries that trade or source goods across countries. "
            "This topic is useful when the specific question involves those conditions; it is not part of every business-economics study."
        ),
    },
    "role-item:147:international-commercial-transactions-rules-optional": {
        "meaning": (
            "Certain trade terms set out which party handles specified delivery tasks and costs, and when delivery risk passes from seller to buyer. "
            "They do not set payment terms, transfer ownership, set tariffs or replace the sales contract."
        ),
        "plain_language_meaning": (
            "Certain trade terms set out which party handles specified delivery tasks and costs, and when delivery risk passes from seller to buyer. "
            "They do not set payment terms, transfer ownership, set tariffs or replace the sales contract."
        ),
        "what_it_is": (
            "Certain trade terms set out which party handles specified delivery tasks and costs, and when delivery risk passes from seller to buyer. "
            "They do not set payment terms, transfer ownership, set tariffs or replace the sales contract."
        ),
        "learner_output": (
            "For a study about international sales, prepare a table naming the trade term and edition and showing who handles each delivery task and cost, "
            "and when delivery risk passes. This does not qualify you to draft or interpret a contract."
        ),
        "task_output": (
            "For a study about international sales, prepare a table naming the trade term and edition and showing who handles each delivery task and cost, "
            "and when delivery risk passes. This does not qualify you to draft or interpret a contract."
        ),
        "why_it_matters": (
            "Trade terms can help explain how delivery responsibilities, costs and risks are assigned in an international sale. "
            "They are relevant only when the question involves those arrangements."
        ),
        "limitations": [
            "These terms do not set tariffs or payment terms, transfer ownership or replace a complete sales contract.",
            "Details differ by edition; name the edition and delivery place when comparing terms.",
            "This option applies only when the research question involves delivery terms or costs in trade.",
            "Studying these terms does not authorize someone to draft or interpret a contract.",
        ],
    },
    "role-item:150:international-trade-optional": {
        "learner_output": (
            "When a policy question involves trade, write a brief that names the trade measure, the information used, who may be affected and what the information cannot show. "
            "This topic is not part of every economic-policy question."
        ),
        "task_output": (
            "When a policy question involves trade, write a brief that names the trade measure, the information used, who may be affected and what the information cannot show. "
            "This topic is not part of every economic-policy question."
        ),
        "why_it_matters": (
            "Trade can matter to an economic-policy question when a policy changes imports, exports or prices between countries. "
            "Its relevance depends on the policy being studied."
        ),
    },
    "role-item:152:interpret-pedigree-charts-essential": {
        "meaning": (
            "A genetic pedigree chart is a diagram used in biology to follow how a trait passes through generations. "
            "It differs from a family tree built from historical records or family accounts."
        ),
        "plain_language_meaning": (
            "A genetic pedigree chart is a diagram used in biology to follow how a trait passes through generations. "
            "It differs from a family tree built from historical records or family accounts."
        ),
        "what_it_is": (
            "A genetic pedigree chart is a diagram used in biology to follow how a trait passes through generations. "
            "It differs from a family tree built from historical records or family accounts."
        ),
        "learner_output": (
            "For a question about inherited traits, prepare a chart showing which relatives share the trait and explain what the pattern can and cannot establish. "
            "This chart does not establish family links from documents or oral accounts."
        ),
        "task_output": (
            "For a question about inherited traits, prepare a chart showing which relatives share the trait and explain what the pattern can and cannot establish. "
            "This chart does not establish family links from documents or oral accounts."
        ),
        "why_it_matters": (
            "A genetic pedigree chart helps trace how a biological trait appears across generations. "
            "That is a different question from documenting family relationships through records or interviews."
        ),
        "limitations": [
            "A genetic pedigree chart is not the same as a documentary family tree.",
            "It does not diagnose a medical condition or establish a person's genetic status without appropriate evidence and qualified review.",
            "This option is relevant only to a question about inherited traits.",
        ],
    },
    "role-item:154:legal-requirements-in-the-social-sector-essential": {
        "learner_output": (
            "Create a dated table for a supervisor or qualified legal reviewer. List the relevant law or regulation, the part related to the study, "
            "where it applies, when it took effect and any question that needs interpretation. This is a research aid, not legal advice."
        ),
        "task_output": (
            "Create a dated table for a supervisor or qualified legal reviewer. List the relevant law or regulation, the part related to the study, "
            "where it applies, when it took effect and any question that needs interpretation. This is a research aid, not legal advice."
        ),
        "why_it_matters": (
            "Current legal rules can affect research involving regulated services, participant safeguards or personal information. "
            "Which rule applies depends on the place, date and subject; this learning is not legal advice."
        ),
        "limitations": [
            "A checklist does not establish compliance or grant professional authority.",
            "Federal and state rules can differ and change; check current sources for the study's location and date.",
            "Studying legal requirements does not qualify someone to practise law or give legal advice.",
        ],
    },
    "role-item:155:legal-research-optional": {
        "learner_output": (
            "If a study asks how a legal rule may affect an offence, procedure or justice outcome, list the relevant law or regulation, "
            "the part that matters, where it applies, when it took effect and the question for a qualified reviewer. "
            "This is a study aid, not legal advice or legal practice."
        ),
        "task_output": (
            "If a study asks how a legal rule may affect an offence, procedure or justice outcome, list the relevant law or regulation, "
            "the part that matters, where it applies, when it took effect and the question for a qualified reviewer. "
            "This is a study aid, not legal advice or legal practice."
        ),
        "why_it_matters": (
            "Legal sources can provide context for a study of justice, offences or procedures. "
            "Use them to identify the rule and question for qualified review; this does not qualify someone to interpret a person's legal case."
        ),
        "limitations": [
            "This is a research aid, not legal advice or a legal opinion.",
            "The cited guide is from the United States and explains a method; it does not describe Nigerian law.",
            "This option applies only when the study question requires legal sources.",
            "Studying it does not authorize anyone to practise law or advise on a person's case.",
        ],
    },
    "role-item:62:applied-zoology-optional": {
        "meaning": (
            "Applied zoology uses knowledge about animals to answer practical questions about their behaviour, health or welfare. "
            "In this social-behaviour route, it is relevant only when a study concerns animals or relationships between people and animals."
        ),
        "plain_language_meaning": (
            "Applied zoology uses knowledge about animals to answer practical questions about their behaviour, health or welfare. "
            "In this social-behaviour route, it is relevant only when a study concerns animals or relationships between people and animals."
        ),
        "what_it_is": (
            "Applied zoology uses knowledge about animals to answer practical questions about their behaviour, health or welfare. "
            "In this social-behaviour route, it is relevant only when a study concerns animals or relationships between people and animals."
        ),
        "contextual_use": (
            "Use this option only when the question concerns animal behaviour or welfare, or how people and animals interact. "
            "It does not apply to a study focused only on people, groups or institutions."
        ),
        "learner_output": (
            "For a supervised learning exercise, prepare a plan naming the animal-related question, what will be observed or recorded, "
            "safeguards for the animals, any required approval and the limits on what can be concluded. "
            "Do not carry out animal research without suitable training and approval."
        ),
        "task_output": (
            "For a supervised learning exercise, prepare a plan naming the animal-related question, what will be observed or recorded, "
            "safeguards for the animals, any required approval and the limits on what can be concluded. "
            "Do not carry out animal research without suitable training and approval."
        ),
        "why_it_matters": (
            "This optional topic fits only when a study is about animals or interactions between people and animals. "
            "It does not apply to a question focused only on people, groups or institutions."
        ),
        "condition": (
            "Use this only when the research question explicitly concerns animals, their welfare or interactions between people and animals. "
            "It does not apply to a human-only question about groups, institutions or communities."
        ),
    },
}


PROTECTED_FIELDS = (
    "kind", "domain_id", "area_id", "role_id", "owner_role_ids", "role_owner_ids",
    "requirement_lane", "requirement_level", "requirement_scope", "skippable",
    "blocking_policy", "student_visible", "student_selectable", "selectable",
    "student_display_disposition", "display_readiness", "student_display_approved",
    "area_ids", "method_id", "role_ids",
)
ROUTES = (
    "method_area_routes", "method_area_role_routes", "combination_designs",
    "role_tool_routes", "combination_area_routes", "combination_area_role_routes",
)


def digest(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def structural_signature(graph: dict[str, Any]) -> tuple[Any, ...]:
    route_data = {key: graph.get(key) for key in ROUTES}
    return (
        tuple(node.get("id") for node in graph["nodes"]),
        tuple(edge.get("id") for edge in graph.get("edges", [])),
        digest(json.dumps(graph.get("edges", []), ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")),
        digest(json.dumps(route_data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")),
    )


def protected_signature(nodes: dict[str, dict[str, Any]]) -> dict[str, str]:
    result: dict[str, str] = {}
    for node_id in COPY_UPDATES:
        if node_id not in nodes:
            raise SystemExit(f"Missing expected D078 node: {node_id}")
        record = {field: nodes[node_id].get(field) for field in PROTECTED_FIELDS if field in nodes[node_id]}
        result[node_id] = json.dumps(record, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return result


def registry_record(source: dict[str, str]) -> dict[str, str]:
    return {
        "title": source["title"], "publisher": source["publisher"], "url": source["url"],
        "locator": source["locator"], "supports": source["supports"], "limits": source["limits"],
        "accessed_on": source["accessed_on"],
    }


def add_sources(data: dict[str, Any], node_lookup: dict[str, dict[str, Any]]) -> list[str]:
    registry = data.setdefault("external_source_registry", {})
    added: list[str] = []
    for source_id, source in SOURCE_RECORDS.items():
        existing = registry.get(source_id)
        if existing:
            if existing.get("url") != source["url"]:
                raise SystemExit(f"Source ID already has a different URL: {source_id}")
        else:
            registry[source_id] = registry_record(source)
            added.append(source_id)
    for node_id, references in SOURCE_REFS_BY_NODE.items():
        node = node_lookup[node_id]
        existing = node.setdefault("source_references", [])
        known = {ref.get("source_id") for ref in existing if isinstance(ref, dict)}
        for reference in references:
            if reference["source_id"] not in known:
                existing.append(copy.deepcopy(reference))
                known.add(reference["source_id"])
    return added


def apply_updates(node_lookup: dict[str, dict[str, Any]]) -> None:
    for node_id, fields in COPY_UPDATES.items():
        node_lookup[node_id].update(copy.deepcopy(fields))


def atomic_write_many(payloads: dict[Path, bytes], originals: dict[Path, bytes]) -> None:
    temps: dict[Path, Path] = {}
    try:
        for path, raw in payloads.items():
            with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as handle:
                temp_path = Path(handle.name)
                handle.write(raw)
                temps[path] = temp_path
        for path, original in originals.items():
            if digest(path.read_bytes()) != digest(original):
                raise SystemExit(f"Concurrent edit detected at {path}; refusing to overwrite it")
        for path, temp_path in temps.items():
            os.replace(temp_path, path)
    except Exception:
        for path, original in originals.items():
            if path.exists() and digest(path.read_bytes()) != digest(original):
                path.write_bytes(original)
        raise
    finally:
        for temp_path in temps.values():
            temp_path.unlink(missing_ok=True)


def main() -> None:
    original_graph = GRAPH.read_bytes()
    original_gzip = GRAPH_GZ.read_bytes()
    original_ui = UI.read_bytes()
    if gzip.decompress(original_gzip) != original_graph:
        raise SystemExit("Compressed graph does not match the graph JSON; stop and reconcile before editing.")

    graph = json.loads(original_graph)
    ui = json.loads(original_ui)
    before_structure = structural_signature(graph)
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    ui_nodes = ui["nodes_by_id"]
    before_protected = protected_signature(graph_nodes)
    added_sources_graph = add_sources(graph, graph_nodes)
    added_sources_ui = add_sources(ui, ui_nodes)
    if added_sources_graph != added_sources_ui:
        raise SystemExit("Graph and runtime source registries did not accept the same source IDs.")
    apply_updates(graph_nodes)
    apply_updates(ui_nodes)

    if structural_signature(graph) != before_structure:
        raise SystemExit("A node, edge or route structure changed; refusing to write.")
    if protected_signature(graph_nodes) != before_protected:
        raise SystemExit("A protected ownership, route, lane or selection field changed; refusing to write.")
    for node_id, fields in COPY_UPDATES.items():
        for field, value in fields.items():
            if graph_nodes[node_id].get(field) != ui_nodes[node_id].get(field) or graph_nodes[node_id].get(field) != value:
                raise SystemExit(f"Graph/runtime copy mismatch at {node_id}.{field}")
    for node_id, refs in SOURCE_REFS_BY_NODE.items():
        if graph_nodes[node_id].get("source_references") != ui_nodes[node_id].get("source_references"):
            raise SystemExit(f"Graph/runtime source-reference mismatch at {node_id}")

    graph_bytes = json.dumps(graph, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    ui_bytes = json.dumps(ui, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gzip_bytes = gzip.compress(graph_bytes, compresslevel=9, mtime=0)
    atomic_write_many({GRAPH: graph_bytes, GRAPH_GZ: gzip_bytes, UI: ui_bytes}, {GRAPH: original_graph, GRAPH_GZ: original_gzip, UI: original_ui})
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise SystemExit("Compressed graph failed its post-write byte check.")

    report = {
        "as_of": "2026-12-03",
        "copy_only": True,
        "changed_nodes_and_fields": {node_id: sorted(fields) for node_id, fields in COPY_UPDATES.items()},
        "source_references_added_to_nodes": {node_id: [ref["source_id"] for ref in refs] for node_id, refs in SOURCE_REFS_BY_NODE.items()},
        "source_registry_ids_added": added_sources_graph,
        "graph_nodes": len(graph["nodes"]),
        "graph_edges": len(graph.get("edges", [])),
        "routes_and_selection_structure_unchanged": True,
        "requirement_and_ownership_fields_unchanged": True,
        "graph_runtime_copy_matches": True,
        "compressed_graph_matches_json": True,
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
