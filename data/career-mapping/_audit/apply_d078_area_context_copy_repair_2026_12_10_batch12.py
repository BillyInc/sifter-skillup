"""Clarify four Sociology qualitative-evidence items and their existing task links."""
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH12.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH12.md"
AS_OF = "2026-12-12"

DOCUMENTS = "area_enrichment_item:d078-soc-document-analysis"
FIELDWORK = "area_enrichment_item:d078-soc-ethnographic-fieldwork"
INTERVIEWS = "area_enrichment_item:d078-soc-interview-focusgroup"
THEMATIC = "area_enrichment_item:d078-soc-thematic-analysis"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-openstax-anthropology-fieldwork": {
        "title": "Introduction to Anthropology, section 2.4: Participant Observation and Interviewing",
        "publisher": "OpenStax",
        "url": "https://openstax.org/books/introduction-anthropology/pages/2-4-participant-observation-and-interviewing",
        "locator": "Defines participant observation through participation and recorded observation; discusses field records, permissions for photographs/recordings, interviews and their social setting.",
        "supports": "Plain explanation of ethnographic fieldwork and participant observation, field notes, interaction records, respectful recording, and interviews as evidence.",
        "limits": "An introductory anthropology teaching source; it does not replace local ethics review, community agreements, safety planning or specialist training for a particular setting.",
        "accessed": AS_OF,
    },
    "src:d078-magenta-qualitative-interviews-focusgroups-2026": {
        "title": "Magenta Book Annex A: Interviews and focus groups",
        "publisher": "HM Treasury, UK Government",
        "url": "https://assets.publishing.service.gov.uk/media/6a049bf75f39105e0848a21e/CCS0126982978-004_PN10640792_Magenta_Book_Annex_A_WEB_ACCESSIBLE__4_.pdf",
        "locator": "Section A5.1 explains interviews as in-depth individual exploration and focus groups as group discussion for collective and differing views; notes participation bias, time burden and the need for careful moderation.",
        "supports": "Distinguishing one-to-one qualitative interviews from focus groups and explaining when individual accounts or participant interaction fit an evaluation question.",
        "limits": "UK government evaluation guidance; examples are not a universal research protocol, and local context, ethics and participant safety must guide implementation.",
        "accessed": AS_OF,
    },
    "src:d078-magenta-quality-qualitative-evaluation": {
        "title": "Quality in qualitative evaluation",
        "publisher": "HM Treasury, UK Government",
        "url": "https://www.gov.uk/government/publications/the-magenta-book/quality-in-qualitative-evaluation-qqe-html",
        "locator": "Sections on defensible design, sample/document selection, checking document origin and authorship, field-note conventions, data context, analytic categories, exceptions and limitations.",
        "supports": "Document analysis and fieldwork explanations about source selection, source authorship/purpose, record keeping, context retention and evidence-linked interpretation.",
        "limits": "A quality framework for evaluation evidence, not a claim that every qualitative tradition follows one coding or validation procedure.",
        "accessed": AS_OF,
    },
    "src:d078-braun-clarke-thematic-analysis-2006": {
        "title": "Using thematic analysis in psychology",
        "publisher": "Virginia Braun and Victoria Clarke, Qualitative Research in Psychology",
        "url": "https://doi.org/10.1191/1478088706qp063oa",
        "locator": "2006 article, volume 3, issue 2, pages 77–101; describes thematic analysis as a flexible approach to identifying and interpreting patterns in qualitative material and relates it to other approaches.",
        "supports": "Defining thematic analysis as a deliberate way to identify and interpret patterns relevant to a question, without reducing it to counting words.",
        "limits": "This is one influential approach and foundational article; later work distinguishes reflexive, codebook and coding-reliability approaches, which should not be treated as having identical procedures.",
        "accessed": AS_OF,
    },
    "src:d078-braun-clarke-ta-approach-distinctions-2022": {
        "title": "Thematic Analysis",
        "publisher": "Virginia Braun and Victoria Clarke, Encyclopedia of Quality of Life and Well-Being Research (Springer Nature)",
        "url": "https://uwe-repository.worktribe.com/OutputFile/10477617",
        "locator": "2022 chapter, definition and section ‘Distinguishing coding reliability, reflexive and codebook thematic analysis’.",
        "supports": "Thematic analysis is a family of approaches; reflexive, codebook and coding-reliability approaches differ in assumptions and procedures. Reflexive analysis treats the researcher’s role as part of interpretation rather than requiring agreement scores.",
        "limits": "This is a concise overview by the originators of reflexive thematic analysis, not a universal protocol for every qualitative analysis method.",
        "accessed": AS_OF,
    },
    "src:d078-gale-framework-method-2013": {
        "title": "Using the Framework Method for the analysis of qualitative data in multidisciplinary health research",
        "publisher": "Gale et al., BMC Medical Research Methodology",
        "url": "https://doi.org/10.1186/1471-2288-13-117",
        "locator": "Open-access 2013 article; describes organizing cases as rows and codes as columns in a matrix, summarizing source material, comparing within and across cases, and preserving interpretation and reflexive judgment.",
        "supports": "Explaining framework analysis as a structured case-by-category comparison and distinguishing its matrix use from thematic analysis in general.",
        "limits": "The article is situated in multidisciplinary health research; its examples do not prescribe one philosophical position or a universal standard for qualitative work.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    DOCUMENTS: {
        "label": "Use documents and media to study social life",
        "meaning": "Document analysis uses selected written, visual or recorded material to answer a question about society. The researcher decides which sources belong in the study, checks who created each one, when, for whom and why, then compares what they show with the study question. A document records a viewpoint or activity; it is not a neutral picture of everyone’s experience.",
        "plain_language_meaning": "Document analysis uses selected written, visual or recorded material to answer a question about society. The researcher decides which sources belong in the study, checks who created each one, when, for whom and why, then compares what they show with the study question. A document records a viewpoint or activity; it is not a neutral picture of everyone’s experience.",
        "why_it_matters": "This approach can reveal how an institution describes a rule, how public messages change over time, or which groups appear in meeting records. Keep a source list and selection notes so a reader can see which materials were examined and how each interpretation connects to them.",
        "field_context": "For sociology and social anthropology, sources may include policies, meeting minutes, letters, news, images or online material. Ask who made them, what they were for, whose views they record and whose may be absent. Scanned collections can leave out material, and software can misread words in a scan, so check important passages against the original where possible.",
        "contextual_use": "Use document analysis when the question can be answered with material that already exists, such as interviews, observations, written records, images or stored historical records. Set the source types and dates, compare each source with its original setting, and keep a table linking each interpretation to the material. Use new interviews or observation when the question asks about present-day experiences or practices that the existing records do not show.",
        "learner_output": "A dated source list with selection rules, notes on who created each source and why, selected passages or images, and a short analysis linking each claim to its source and identifying views that may be missing.",
        "limitations": [
            "A record may describe an institution’s official view rather than what every person experienced or did.",
            "A collection of stored records, website or search may leave out some people, periods or types of material.",
            "Old, translated, scanned or edited material can lose context or contain errors; check important passages against a reliable original when possible.",
        ],
        "prerequisites": [
            "A focused question, a defined set of sources and a time period.",
            "Permission to access and use the material, including checks for private or identifiable information.",
            "A way to record each source’s creator, date, purpose and connection to the claim being made.",
        ],
        "valid_alternatives": [
            "Qualitative content analysis sorts selected material into defined categories to compare what appears. It answers questions about recorded content, but categories can miss context or implied meaning.",
            "Discourse analysis asks how language presents people, problems, identities or relationships; it needs close attention to wording and context, not just a count of terms.",
            "Historical source analysis asks how records were created and what they can show about a past setting; it weighs source origin, purpose and what has not survived.",
            "Computational text analysis uses software to sort or summarize a large collection of text. Review examples against the original material because computer labels can miss meaning, context or groups absent from the collection.",
        ],
        "complements": [
            "Interviews can help explain how people experienced a rule described in documents; keep personal accounts distinct from the institution’s written record.",
            "Observation can show how a written procedure is used in practice; a difference between the rule and observed activity needs context before it is interpreted.",
        ],
    },
    FIELDWORK: {
        "label": "Study social life by spending time in a setting",
        "meaning": "Ethnography is an approach to studying social life in depth within a particular setting; the resulting account explains practices and relationships in context. Ethnographic fieldwork means spending time in that setting, observing routines, and often speaking with people or reviewing local records. In participant observation, the researcher joins activities when appropriate and records what happens. These records, called field notes, separate what the researcher saw or heard from their interpretation.",
        "plain_language_meaning": "Ethnography is an approach to studying social life in depth within a particular setting; the resulting account explains practices and relationships in context. Ethnographic fieldwork means spending time in that setting, observing routines, and often speaking with people or reviewing local records. In participant observation, the researcher joins activities when appropriate and records what happens. These records, called field notes, separate what the researcher saw or heard from their interpretation.",
        "why_it_matters": "Use fieldwork when the question is about how people act together in everyday settings, and when place, timing or interaction may change what happens. Dated field notes can record the setting, activity, words or actions, and the researcher’s own role, so the later account does not present an interpretation as a direct observation.",
        "field_context": "In social anthropology, ethnographic work often follows practices and meanings over time. The study setting can be a workplace, neighbourhood, service, online community or another place; it does not have to be far from home. Participant observation is one way to gather evidence during fieldwork, not a requirement for every sociology study.",
        "contextual_use": "Choose fieldwork when the question depends on what people do, how they interact or how a setting shapes a routine. Plan access, safety, privacy and permission before observing or recording. Compare field notes with conversations or documents when useful, while keeping observed actions separate from what people said and what you infer.",
        "learner_output": "A fieldwork plan and a small set of dated notes describing the setting, selected interactions, what the researcher did, what people said or did, and which interpretations need more evidence.",
        "limitations": [
            "People may act differently when a researcher is present, and the researcher’s experience and relationship with participants can shape access and interpretation.",
            "A study of one setting can explain that case in depth; it does not by itself show how common the pattern is elsewhere.",
            "Access, privacy, community expectations and safety may limit where or what a researcher can observe or record.",
        ],
        "prerequisites": [
            "A focused question and a reason why observing a setting can answer it.",
            "A plan for access, personal safety, privacy, permission and what to do if someone objects or is distressed.",
            "A field-note format that separates description of events, people’s own words and the researcher’s reflections.",
        ],
        "valid_alternatives": [
            "Use interviews when the question is mainly about how people describe an experience and observation is not needed or appropriate.",
            "Use published studies based on fieldwork or records already created when new access is unsafe, impractical or not permitted; check the original question, setting and limits.",
            "Use document analysis when the question concerns written or visual records rather than present-day activity in a setting.",
        ],
        "complements": [
            "Interviews can explain how participants understand an observed routine; an interview account and an observed event are different kinds of evidence.",
            "Document analysis can show the formal rule or history of a setting alongside the practices recorded during fieldwork.",
        ],
    },
    INTERVIEWS: {
        "label": "Learn from individual and group conversations",
        "meaning": "A one-to-one qualitative interview—a conversation used to understand what a person experienced and what it meant to them—is planned around open questions rather than fixed answer choices. Open questions invite people to explain in their own words. A focus group is a guided discussion with several people; how they agree, disagree or respond to one another is part of what the researcher studies. A transcript is a word-for-word written record of recorded speech; when recording is unsuitable or not permitted, the researcher can make detailed notes instead.",
        "plain_language_meaning": "A one-to-one qualitative interview—a conversation used to understand what a person experienced and what it meant to them—is planned around open questions rather than fixed answer choices. Open questions invite people to explain in their own words. A focus group is a guided discussion with several people; how they agree, disagree or respond to one another is part of what the researcher studies. A transcript is a word-for-word written record of recorded speech; when recording is unsuitable or not permitted, the researcher can make detailed notes instead.",
        "why_it_matters": "Individual interviews give room to follow one person’s account and ask for more detail. Focus groups can show shared views and disagreement, but some people may speak more than others or hold back in front of the group. Choose the format based on the question, topic sensitivity, participants and setting.",
        "field_context": "In sociology and social anthropology, conversations can help explain how people understand a relationship, institution or change. Prepare a topic guide (a short list of subjects and open questions), explain the study, ask for informed consent (agreement after a person understands what taking part involves), and protect private details. The people who take part may not represent the wider group.",
        "contextual_use": "For the fieldwork task, use interviews to learn how participants explain a practice or setting that you are also studying. Use a focus group when the discussion between participants is relevant and it is safe for them to speak together. Note who took part, when and where the conversation happened, and which views may not have been heard; do not treat group agreement as proof that everyone agrees.",
        "learner_output": "A topic guide, a record of consent and the conversation setting, and a privacy-protected transcript or notes that keep participants’ words separate from the researcher’s interpretation.",
        "limitations": [
            "What people remember or choose to say may differ from what they did; the conversation gives an account, not direct proof of every event.",
            "In a group, status, relationships or fear of being identified can affect who speaks and what is shared.",
            "A small group chosen for relevant experience can provide detailed views, but does not show how common an answer is across everyone.",
        ],
        "prerequisites": [
            "A clear question, a reason for selecting each participant and a plan for privacy and voluntary participation.",
            "Open questions that invite an account without suggesting the expected answer.",
            "Listening and follow-up questions that clarify meaning without pressuring someone to disclose more than they choose.",
        ],
        "valid_alternatives": [
            "Choose a one-to-one interview for a personal, sensitive or detailed individual account.",
            "Choose a focus group when participants’ discussion and differing views are part of the question, and people can speak safely together.",
            "Use diaries or open-ended written questions when people need time to record repeated experiences or cannot meet for a conversation.",
            "Analyze existing interview records when new conversations are unnecessary or not permitted; check why the original records were made and what they leave out.",
        ],
        "complements": [
            "Observation can show how a practice unfolds, while an interview can explain how a participant understands it; report both evidence types separately before comparing them.",
            "A survey can show how common a defined answer is across a suitable sample; interviews help explain meanings or reasons that fixed response choices may miss.",
        ],
    },
    THEMATIC: {
        "label": "Find and compare patterns in accounts and records",
        "meaning": "Thematic analysis is a family of approaches for finding and interpreting patterns of meaning in interviews, observations or documents. The Framework Method is a related structured approach: a table compares people or organizations (rows) across topic groups (columns), with a summary in each cell. A code is a short label for a relevant passage. A codebook explains each label and when to use it. Some approaches use a fixed codebook. In reflexive thematic analysis, researchers examine how their own perspective shapes interpretation; it does not require several researchers to assign matching labels or calculate scores comparing their labels.",
        "plain_language_meaning": "Thematic analysis is a family of approaches for finding and interpreting patterns of meaning in interviews, observations or documents. The Framework Method is a related structured approach: a table compares people or organizations (rows) across topic groups (columns), with a summary in each cell. A code is a short label for a relevant passage. A codebook explains each label and when to use it. Some approaches use a fixed codebook. In reflexive thematic analysis, researchers examine how their own perspective shapes interpretation; it does not require several researchers to assign matching labels or calculate scores comparing their labels.",
        "why_it_matters": "Read the material in context, mark passages that matter to the question, compare people or sources, and look for shared ideas, differences and examples that challenge an early idea. Explain how you developed each pattern and support it with short passages from the material; a theme is an interpretation, not simply a frequently repeated word.",
        "field_context": "In sociology, these approaches can help interpret interview accounts, dated field notes (records of what a researcher saw and thought) or documents. In reflexive thematic analysis, the researcher examines how their own perspective shapes interpretation; it does not require a fixed codebook or scores comparing researchers’ labels. The Framework Method compares a summary for each person or organization by topic, while keeping each account connected to its setting. Choose one approach and describe it clearly; do not mix procedures from different approaches without explanation.",
        "contextual_use": "Use this item to compare meaning across interviews, observations or documents, either on their own or alongside numerical results. State how you will identify patterns and exceptions, keep short passages linked to the interpretation, and name the approach used. Bring descriptive and numerical findings together only when the study plan asks them to answer related parts of the question.",
        "learner_output": "A short analysis note naming the approach and question; the material compared; the main patterns, differences and exceptions; short passages that support the interpretation; and how the researcher’s decisions shaped the account.",
        "limitations": [
            "Researchers interpret what a passage means; labels and tables organize material but do not remove judgment or context.",
            "A pattern in a selected set of accounts does not show how common it is in a wider population.",
            "Different thematic approaches have different assumptions and ways to check the work; do not require matching labels from several researchers or a fixed codebook for every approach.",
        ],
        "prerequisites": [
            "A focused question and material that can be read or reviewed in its original context.",
            "A clear distinction between participants’ words, the researcher’s labels and the interpretation being developed.",
            "A privacy-safe way to store, review and quote the material.",
        ],
        "valid_alternatives": [
            "Reflexive thematic analysis develops patterns of shared meaning by returning to the material and interpretations several times; it does not require multiple researchers to agree on a fixed codebook.",
            "The Framework Method uses a structured set of categories and a case-by-category table to compare accounts within and across cases; it is useful when the project needs a clear comparison structure.",
            "Content analysis sorts selected material into defined categories to describe what appears; it may focus more on the recorded material than on patterns of shared meaning.",
            "Narrative analysis studies how people shape events into stories over time; choose it when the structure and sequence of a story matter to the question.",
        ],
        "complements": [
            "Interviewing provides people’s accounts for analysis; the analysis approach should fit the question and should not treat a label produced by software as an interpretation.",
            "Document analysis supplies written or visual records; compare who created them and why before interpreting recurring patterns across them.",
        ],
    },
}

SOURCE_IDS_BY_ITEM = {
    DOCUMENTS: ["src:d078-magenta-quality-qualitative-evaluation"],
    FIELDWORK: ["src:d078-openstax-anthropology-fieldwork", "src:d078-magenta-quality-qualitative-evaluation"],
    INTERVIEWS: ["src:d078-openstax-anthropology-fieldwork", "src:d078-magenta-qualitative-interviews-focusgroups-2026"],
    THEMATIC: ["src:d078-braun-clarke-thematic-analysis-2006", "src:d078-braun-clarke-ta-approach-distinctions-2022", "src:d078-gale-framework-method-2013"],
}

TASK_EXPLANATIONS = {
    f"area-task:d078-social-anthro-secondary-and-documentary-research|{DOCUMENTS}": "Use document analysis when the relevant evidence already exists in policies, records, images or other media. Set the source and date boundaries, check who created each record and why, then connect each interpretation to the material. Use interviews or observation for experiences or practices the records do not capture.",
    f"area-task:d078-social-anthro-fieldwork-and-community-evidence|{FIELDWORK}": "Use ethnographic fieldwork when understanding a practice depends on its setting, routines and relationships. Spend time where it occurs, record what happened and your role, and compare those notes with participants’ accounts when useful. Plan access, permission, privacy and safety before observing or recording.",
    f"area-task:d078-social-anthro-fieldwork-and-community-evidence|{INTERVIEWS}": "In a fieldwork study, interviews add participants’ explanations to what the researcher observes in a setting. Keep spoken accounts distinct from observed actions; use a group discussion only when the interaction among participants helps answer the question and they can speak safely together.",
    f"area-task:d078-sociology-social-anthropology-qualitative-interview|{INTERVIEWS}": "For this individual-interview task, prepare open questions about the person’s experience, explain participation and privacy, and invite detail without suggesting an answer. Keep a consent record and a protected transcript or notes. Use a focus group only if group discussion itself is relevant to the question.",
    f"area-task:d078-social-anthro-qualitative-and-mixed-analysis|{THEMATIC}": "Use thematic analysis or the Framework Method to compare meaning across interviews, field notes or documents and report patterns and exceptions. Keep each interpretation linked to short passages from the sources. If the study also has numerical findings, explain how they answer another part of the question; combine both kinds of results only when the study plan calls for it.",
    f"area-task:d078-sociology-social-anthropology-interpret-social-evidence|{THEMATIC}": "For this task, compare accounts from interviews, observation or documents to describe a social pattern and how context shapes it. Show short passages that support the interpretation and evidence that complicates it. A recurring theme describes meaning in these sources; it is not a population-wide count or a proven cause.",
}

TASK_RELATIONSHIP_TYPES = {
    f"area-task:d078-social-anthro-secondary-and-documentary-research|{DOCUMENTS}": "task_has_area_learning_item",
    f"area-task:d078-social-anthro-fieldwork-and-community-evidence|{FIELDWORK}": "task_has_area_learning_item",
    f"area-task:d078-social-anthro-fieldwork-and-community-evidence|{INTERVIEWS}": "task_has_area_learning_item",
    f"area-task:d078-social-anthro-qualitative-and-mixed-analysis|{THEMATIC}": "task_has_area_learning_item",
    f"area-task:d078-sociology-social-anthropology-qualitative-interview|{INTERVIEWS}": "task_has_area_learning_item",
    f"area-task:d078-sociology-social-anthropology-interpret-social-evidence|{THEMATIC}": "task_has_area_learning_item",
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
        for name in ("evidence", "source_references"):
            if isinstance(node.get(name), list):
                node[name] = [ref for ref in node[name] if not (isinstance(ref, dict) and ref.get("id") in source_ids)]
        for context in node.get("area_task_contexts", []) or []:
            if f"{context.get('task_family_id')}|{node_id}" in TASK_EXPLANATIONS:
                context.pop("explanation", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    for edge in view["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if pair in TASK_EXPLANATIONS:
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
    previous_report = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.exists() else None
    if previous_report and previous_report.get("protected_graph_hash_before") != before:
        raise AssertionError("Protected graph fields changed since the first Batch 12 application")
    original_item_fields = {row["node_id"]: row["fields_before"] for row in (previous_report or {}).get("items", [])}
    original_edge_explanations = {row["pair"]: row["old_explanation"] for row in (previous_report or {}).get("task_edges", [])}
    original_context_explanations = {
        f"{row['task_family_id']}|{row['node_id']}": row["old_explanation"]
        for row in (previous_report or {}).get("embedded_task_contexts", [])
    }
    nodes = {node["id"]: node for node in graph["nodes"]}
    missing = set(COPY) - set(nodes)
    if missing:
        raise ValueError(f"Missing nodes: {sorted(missing)}")
    registry = graph.setdefault("external_source_registry", {})
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing and {key: value for key, value in existing.items() if key != "accessed"} != {key: value for key, value in source.items() if key != "accessed"}:
            raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source

    item_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("student_visible") is not True or node.get("student_selectable") is not True:
            raise AssertionError(f"Expected visible/selectable item: {node_id}")
        if node.get("area_id") != "D078:sociology-social-anthropology":
            raise AssertionError(f"Unexpected area ownership: {node_id} -> {node.get('area_id')}")
        old_fields = copy.deepcopy(original_item_fields.get(node_id, {field: node.get(field) for field in fields}))
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        refs = [{"id": sid, "title": registry[sid]["title"], "url": registry[sid]["url"], "locator": registry[sid]["locator"], "source_role": "area_item_evidence"} for sid in SOURCE_IDS_BY_ITEM[node_id]]
        for collection_name in ("evidence", "source_references"):
            collection = node.setdefault(collection_name, [])
            for ref in refs:
                key = (ref["id"], ref["url"], ref["locator"])
                if not any((current.get("id"), current.get("url"), current.get("locator")) == key for current in collection if isinstance(current, dict)):
                    collection.append(copy.deepcopy(ref))
        item_rows.append({"node_id": node_id, "area_id": node["area_id"], "fields_before": old_fields, "fields_after": copy.deepcopy(fields), "added_source_ids": SOURCE_IDS_BY_ITEM[node_id]})

    edge_rows = []
    seen = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if pair not in TASK_EXPLANATIONS:
            continue
        if edge.get("relationship") != TASK_RELATIONSHIP_TYPES[pair]:
            raise AssertionError(f"Unexpected relationship type for {pair}: {edge.get('relationship')}; expected {TASK_RELATIONSHIP_TYPES[pair]}")
        edge_rows.append({"edge_id": edge["id"], "pair": pair, "relationship": edge["relationship"], "old_explanation": original_edge_explanations.get(pair, edge.get("explanation")), "new_explanation": TASK_EXPLANATIONS[pair]})
        edge["explanation"] = TASK_EXPLANATIONS[pair]
        seen.add(pair)
    if seen != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Expected task links missing or duplicated: {sorted(set(TASK_EXPLANATIONS) - seen)}")

    embedded_rows = []
    for node_id in COPY:
        for context in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{context.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                embedded_rows.append({"node_id": node_id, "task_family_id": context["task_family_id"], "old_explanation": original_context_explanations.get(pair, context.get("explanation")), "new_explanation": TASK_EXPLANATIONS[pair]})
                context["explanation"] = TASK_EXPLANATIONS[pair]
    if len(edge_rows) != 6 or len(embedded_rows) != 6:
        raise AssertionError(f"Expected six task edges and contexts, got {len(edge_rows)} and {len(embedded_rows)}")

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside item copy/source/task explanation scope changed")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_and_explanation_only_batch",
        "scope": "Four existing selectable Sociology and Social Anthropology area items, their six existing task links and six embedded contexts. No graph membership, ownership, requirement lane, alternatives topology, route or sequence changed.",
        "source_search": {
            "queries": [
                "OpenStax Introduction to Anthropology participant observation, field records and interviewing",
                "HM Treasury Magenta Book qualitative interview/focus-group fit, facilitation and limits",
                "HM Treasury quality in qualitative evaluation document authorship, field notes, context, analytic categories and exceptions",
                "Braun and Clarke thematic analysis definition and approach distinctions",
                "Braun and Clarke 2022 overview of reflexive, codebook and coding-reliability thematic analysis",
                "Gale et al. Framework Method case-by-category matrix and interpretation limits",
            ],
            "source_ids": list(SOURCES),
            "limits": "Sources support explanations, not universal protocols. Fieldwork access, consent, safety and privacy require context-specific review. Thematic analysis and the Framework Method are related but distinct; coding procedures must fit the chosen approach, and no single codebook or coder-agreement procedure applies to every form of thematic analysis.",
        },
        "counts": {"item_nodes_rewritten": len(item_rows), "task_edge_explanations_rewritten": len(edge_rows), "embedded_task_contexts_rewritten": len(embedded_rows), "source_records_added": len(SOURCES)},
        "items": item_rows,
        "task_edges": edge_rows,
        "embedded_task_contexts": embedded_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; runtime projection, rendered first-use checks and learner comprehension remain open.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair - Batch 12",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy/explanation-only repair; rendered acceptance remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four selectable Sociology and Social Anthropology area items: document/media analysis, ethnographic fieldwork, qualitative interviews/focus groups, and thematic/framework analysis. The copy defines specialist terms in place, shows the evidence each approach uses and the work it produces, and explains when the item fits its recorded task.",
        "",
        "The thematic-analysis item now distinguishes patterns of meaning from simple word counts and explains the Framework Method as a case-by-category comparison. It distinguishes reflexive analysis from codebook-based approaches and explains that a fixed codebook or coder-agreement scores are not required by every form of thematic analysis. The item title is plain language; the technical names are introduced and defined in the body.",
        "",
        "Six task-link explanations and six embedded contexts now distinguish document analysis from field observation, individual interview from group interaction, and analysis of qualitative/mixed evidence from a specific Sociology task comparing accounts and exceptions. Existing item IDs, ownership, requirement lanes, task links, routes and sequences were preserved.",
        "",
        "## Sources checked",
        "",
        "- [OpenStax Anthropology 2.4](https://openstax.org/books/introduction-anthropology/pages/2-4-participant-observation-and-interviewing) — participant observation, field records, permissions and interview setting.",
        "- [HM Treasury Magenta Book Annex A](https://assets.publishing.service.gov.uk/media/6a049bf75f39105e0848a21e/CCS0126982978-004_PN10640792_Magenta_Book_Annex_A_WEB_ACCESSIBLE__4_.pdf) — individual interviews versus focus groups, facilitation and limits.",
        "- [HM Treasury quality in qualitative evaluation](https://www.gov.uk/government/publications/the-magenta-book/quality-in-qualitative-evaluation-qqe-html) — document selection/authorship, field notes, context, analytic categories and exceptions.",
        "- [Braun and Clarke (2006)](https://doi.org/10.1191/1478088706qp063oa) — thematic analysis as a flexible approach to identifying and interpreting patterns.",
        "- [Braun and Clarke (2022)](https://uwe-repository.worktribe.com/OutputFile/10477617) — distinguishes reflexive, codebook and coding-reliability approaches and their different assumptions and procedures.",
        "- [Gale et al. (2013)](https://doi.org/10.1186/1471-2288-13-117) — Framework Method matrix for comparing cases and categories; interpretation remains researcher work.",
        "",
        "## Validation",
        "",
        f"- Four item nodes, {len(edge_rows)} task links, {len(embedded_rows)} embedded contexts and {len(SOURCES)} source records updated or added.",
        "- Protected-field hash matched; graph JSON and gzip round-trip matched.",
        "- Runtime projection, rendered desktop/mobile review and learner comprehension remain open.",
        "",
        f"Before/after copy and relationship values are recorded in `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(edge_rows), "contexts": len(embedded_rows), "sources": len(SOURCES), "protected_hash_match": before == after, "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
