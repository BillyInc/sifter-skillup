"""Repair student-visible D078 role-task explanations and practice outputs.

The role tasks already exist and are source-backed in the graph. This batch
clarifies their student-facing copy, supplies bounded practice artifacts, and
adds a small set of official cross-checks. It does not change routes, role fit,
ownership, or requirement lanes.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_ROLE_TASK_COPY_REPAIR_2026_12_14_BATCH22.json"
REPORT_MD = ROOT / "docs/manual-review/D078_ROLE_TASK_COPY_REPAIR_2026_12_14_BATCH22.md"

FIELDS = ("label", "task_evidence_text", "learner_output", "task_conditions", "limitations", "source_references")
GENERIC_CONDITIONS = [
    "Task conditions: the appropriate subject knowledge, evidence access, permissions and method competence for the chosen project; no universal entry qualification inferred here."
]


def ref(source_id: str, title: str, url: str, locator: str, role: str = "explanatory_source") -> dict[str, str]:
    return {
        "id": source_id,
        "title": title,
        "url": url,
        "locator": locator,
        "source_role": role,
    }


ONET_ANTHRO = ref(
    "ONET_19-3091_00_2026",
    "O*NET OnLine: Anthropologists and Archeologists",
    "https://www.onetonline.org/link/summary/19-3091.00",
    "Occupational overview and task examples on observation, interviews, document review and research communication. O*NET combines anthropology and archaeology here; used only to cross-check broad research activity, not to merge their distinct practices. Checked 2026-12-14.",
    "authoritative_work_sources",
)
ONET_ECON = ref(
    "ONET_19-3011_00_2026",
    "O*NET OnLine: Economists",
    "https://www.onetonline.org/link/summary/19-3011.00",
    "Occupational overview and tasks on researching economic questions, examining economic/statistical information, reporting findings and studying policy effects. Used for the economist task only; not as a Nigerian qualification or labour-market claim. Checked 2026-12-14.",
    "authoritative_work_sources",
)
ONET_GEOGRAPHER = ref(
    "ONET_19-3092_00_2026",
    "O*NET OnLine: Geographers",
    "https://www.onetonline.org/link/summary/19-3092.00",
    "Occupational description and tasks on studying regional human activity, collecting geographic information, analyzing distributions across scales, mapping and reporting findings. Used to cross-check the geographer task, not to claim a specific tool is required. Checked 2026-12-14.",
    "authoritative_work_sources",
)
ONET_POLSCI = ref(
    "ONET_19-3094_00_2026",
    "O*NET OnLine: Political Scientists",
    "https://www.onetonline.org/link/summary/19-3094.00",
    "Occupational description and tasks on political systems, public opinion, policy documents, elections, research and communicating findings. Used to cross-check the political-scientist task; US occupational data are not treated as Nigerian entry rules. Checked 2026-12-14.",
    "authoritative_work_sources",
)
ONET_SOCIOLOGIST = ref(
    "ONET_19-3041_00_2026",
    "O*NET OnLine: Sociologists",
    "https://www.onetonline.org/link/summary/19-3041.00",
    "Occupational description and tasks on studying groups and social organizations, collecting information, interpreting social behaviour and reporting findings. Used to cross-check the sociologist task. Checked 2026-12-14.",
    "authoritative_work_sources",
)
ONET_STAT = ref(
    "ONET_15-2041_00_2026",
    "O*NET OnLine: Statisticians",
    "https://www.onetonline.org/link/summary/15-2041.00",
    "Occupational description and tasks on applying statistical methods, evaluating data collection and methods, and reporting results and uncertainty. Used to cross-check the statistician task; it does not make any named software compulsory. Checked 2026-12-14.",
    "authoritative_work_sources",
)
UN_WPP = ref(
    "UN_WPP2024_METHODS",
    "United Nations World Population Prospects 2024: Methodology",
    "https://population.un.org/wpp/assets/Files/WPP2024_Methodology.pdf",
    "Explains how estimates use available census, registration, survey and administrative information, while projections use explicit assumptions about births, deaths and migration and describe possible futures. Checked 2026-12-14.",
)
SAA_ETHICS = ref(
    "SAA_ARCHAEOLOGY_ETHICS_2024",
    "Society for American Archaeology: Principles of Archaeological Ethics",
    "https://www.saa.org/SAAMember/Career-and-Practice/Principles-of-Archaeological-Ethics.aspx",
    "Stewardship, preservation of archaeological records and collaboration with affected communities; supports cautious wording about permission, context and care of sites and records. Checked 2026-12-14.",
    "ethics_and_limitations_evidence",
)
BCG_GENEALOGY = ref(
    "BCG_GENEALOGICAL_PROOF_STANDARD",
    "Board for Certification of Genealogists: Ethics and Standards",
    "https://bcgcertification.org/ethics-standards",
    "Genealogical Proof Standard: research, source citations, analysis, resolving conflicting evidence and conclusions proportionate to evidence; ethics guidance on privacy and informed permission for personal information. Checked 2026-12-14.",
    "ethics_and_limitations_evidence",
)
MAGENTA = ref(
    "HM_TREASURY_MAGENTA_BOOK_2026",
    "HM Treasury: Magenta Book evaluation guidance",
    "https://www.gov.uk/government/publications/the-magenta-book/magenta-book-central-government-guidance-on-evaluation-html",
    "Distinguishes monitoring delivery from evaluating outcomes and impact; supports separating completed activities from changes attributed to a programme. UK government guidance is used for the general distinction, not as a Nigerian administrative rule. Checked 2026-12-14.",
    "explanatory_source",
)
SENSITIVE_RESEARCH = ref(
    "UK_GOV_SENSITIVE_SUBJECT_RESEARCH",
    "UK Government Service Manual: Researching emotionally sensitive subjects",
    "https://www.gov.uk/service-manual/user-research/researching-emotionally-sensitive-subjects",
    "Participant-centred planning for sensitive interviews, including explaining participation, allowing people to stop or skip questions and planning support. Used as a general research-care reference, not as local ethics approval. Checked 2026-12-14.",
    "ethics_and_limitations_evidence",
)


COPY: dict[str, dict[str, Any]] = {
    "role-task:d078:anthropologist": {
        "label": "Study how people organize daily life in a particular community",
        "task_evidence_text": "This work asks how people in a particular community understand and organize daily life, relationships or change. Depending on the question, researchers may compare conversations, observations, language, documents or other records. They explain whose experiences the evidence includes and avoid presenting one setting as true of every community.",
        "learner_output": ["For a practice project, write a short account of one community question using two suitable kinds of evidence. Say whose experiences are included and what this material cannot tell you about other communities."],
        "task_conditions": ["Define the community, time and question; obtain appropriate access and agreement before collecting people's accounts."],
        "limitations": ["A small number of accounts can explain a setting in depth but cannot automatically represent every community."],
        "sources": [ONET_ANTHRO],
    },
    "role-task:d078:archaeologist": {
        "label": "Use objects and sites to study past human activity",
        "task_evidence_text": "This work studies objects, buildings and other traces left by earlier human activity. Researchers record where an item was found and what was around it, then use that setting and other evidence to interpret the past. Careful digging is only one way to study the past; it requires permission and protection of the site and its records.",
        "learner_output": ["For a practice project, create a sample record for an object or site: what was found, where and with what nearby. Cite the records behind your interpretation, and separate what was directly recorded from what you think it may mean."],
        "task_conditions": ["Work at an archaeological site only with authorization and suitable supervision; record the find location and surrounding evidence and follow preservation rules."],
        "limitations": ["Objects and sites are evidence about the past, but their meaning depends on where and how they were found and recorded."],
        "sources": [ONET_ANTHRO, SAA_ETHICS],
    },
    "role-task:d078:behavioural-scientist": {
        "label": "Study behaviour in a defined social setting",
        "task_evidence_text": "This work studies a defined action in a social setting—what people do and which features of the situation may shape it. Researchers choose observation, questions or measurements that fit the question, then consider other explanations. A pattern across a group does not establish an individual's motives or diagnose a health condition.",
        "learner_output": ["For a practice project, prepare a one-page study brief naming the action and setting, what would be observed or measured, the pattern found and other possible explanations. State what group-level evidence cannot say about an individual."],
        "task_conditions": ["Define the behaviour and setting before choosing how to study it; do not treat a group pattern as an individual's motive or health condition."],
        "limitations": ["Observed behaviour does not automatically reveal why a person acted, and group findings are not a clinical assessment."],
        "sources": [],
    },
    "role-task:d078:business-economics-researcher": {
        "label": "Use economic evidence to explain a business or market question",
        "task_evidence_text": "This work uses economic information to answer a question about a business, market or industry. Depending on the question, evidence may include prices, costs, wages, customer activity or financial records. Researchers name the period and explain what they assumed; an analysis can inform choices but cannot guarantee a business result.",
        "learner_output": ["For a practice project, prepare a short business or market note comparing selected prices, costs, sales or other relevant information over a named period. Identify the source and conditions behind the comparison; do not promise an outcome."],
        "task_conditions": ["Name the business, market or industry, time period and information source; separate recorded figures from expectations about the future."],
        "limitations": ["A business analysis depends on the firm or sector and information studied; it does not promise financial performance."],
        "sources": [],
    },
    "role-task:d078:criminologist": {
        "label": "Compare evidence about crime, justice and social conditions",
        "task_evidence_text": "This work examines patterns in crime, justice and the social conditions around them. Researchers may compare records, studies or people's accounts to understand differences across places or groups and consider possible responses. A pattern about a group does not show whether a particular person committed an offence or explain every case.",
        "learner_output": ["For a practice project, compare one defined crime or justice pattern using named records and a stated place and period. Explain how the findings might inform a response and why they cannot establish any person's guilt."],
        "task_conditions": ["Define the issue, people or places and period; do not use patterns across groups to judge an individual."],
        "limitations": ["Group-level patterns do not establish individual guilt or prove that one social condition caused an offence."],
        "sources": [],
    },
    "role-task:d078:demographer": {
        "label": "Study the size and changing make-up of a population",
        "task_evidence_text": "A population is the people in a defined place or group. Demographers study its size and make-up and how these change through births, deaths and movement. They compare information for stated years. An estimate uses available evidence to fill gaps in a count; a projection explores what may happen if stated conditions continue.",
        "learner_output": ["For a practice project, create a population profile for a defined place and year. Show selected counts or shares (parts of the group), name the source and coverage, and explain whether each number is a count, an estimate or a possible future projection."],
        "task_conditions": ["Name the place, population, years and source; state what may be missing and which conditions shape any estimate or projection."],
        "limitations": ["A count, an estimate and a projection are different; a projection depends on the conditions used to describe a possible future."],
        "sources": [UN_WPP],
    },
    "role-task:d078:economic-adviser": {
        "label": "Compare economic evidence and options for a specific decision",
        "task_evidence_text": "This work explains economic evidence for a named organization or decision-maker. It may compare current information and outline what could happen under different conditions. A scenario is a possible set of conditions to explore, not a prediction; the decision-maker—not the analysis—chooses what to do.",
        "learner_output": ["For a practice project, draft a decision brief with the economic question, evidence, options and what could change under each. Mark what is known and uncertain, and keep possible scenarios separate from predictions."],
        "task_conditions": ["Name the decision and time period; label scenarios as possible outcomes under stated conditions, not as predictions."],
        "limitations": ["Scenarios do not predict the future, and advice does not make the decision for an organization."],
        "sources": [],
    },
    "role-task:d078:economic-development-coordinator": {
        "label": "Coordinate local economic-development work and track progress",
        "task_evidence_text": "This work helps organize local initiatives intended to improve economic opportunities, such as jobs, business activity or access to services. It can involve checking local information, coordinating partners and tracking whether agreed actions took place. Recording activities is not the same as showing that they caused a wider change.",
        "learner_output": ["For a practice project, prepare an initiative map that names the local issue, partners, agreed actions, people responsible and simple progress measures. Add a check that separates work completed from changes in local conditions."],
        "task_conditions": ["Agree actions and progress measures with partners; report what was delivered separately from any change attributed to the initiative."],
        "limitations": ["Completing activities or meeting targets does not by itself show that an initiative caused local change."],
        "sources": [MAGENTA],
    },
    "role-task:d078:economic-policy-officer": {
        "label": "Use economic evidence to support government policy work",
        "task_evidence_text": "This work studies economic evidence and government plans or actions, then supports policy design or delivery. It may track measures, compare options or summarize who could be affected. Evidence can inform a policy choice, but the analysis does not itself grant authority to make that choice.",
        "learner_output": ["For a practice project, write a policy note for one government issue: summarize the evidence and options, who may be affected, delivery questions and follow-up measures. Clearly separate analysis from an official decision."],
        "task_conditions": ["Name the government plan or action and its date; distinguish a proposal from an existing policy and state which groups the evidence covers."],
        "limitations": ["An analysis or recommendation is not an official government decision."],
        "sources": [],
    },
    "role-task:d078:economist": {
        "label": "Research an economic question and explain what the evidence supports",
        "task_evidence_text": "This work researches questions about production, trade, prices, jobs, income or public money. Economists may compare information, use a simplified model—a smaller description of an economic process—or do both, then explain what the evidence supports. Results depend on the information and conditions used; they do not automatically prove a cause or predict the future accurately.",
        "learner_output": ["For a practice project, write a short economic report linking a question and evidence to a finding. Name the method or model, explain the conditions it treats as true, and state what cannot be concluded about causes or the future."],
        "task_conditions": ["Name the economic question, period, information and method; explain which conditions are treated as true and what the result can support."],
        "limitations": ["Economic models simplify real processes; estimates and forecasts depend on the information and conditions used."],
        "sources": [ONET_ECON],
    },
    "role-task:d078:genealogist": {
        "label": "Trace family relationships through historical records",
        "task_evidence_text": "This work traces family relationships and life events through records such as certificates, registers, letters or archives. Researchers compare records that may disagree and show which family links are supported, uncertain or unresolved. A family tree is only as reliable as its sources; personal information needs careful handling.",
        "learner_output": ["For a practice project, produce a sourced family tree or life-history note, with a reference for each family link. Mark what is supported, uncertain or unresolved, explain how conflicting records were handled and protect private details."],
        "task_conditions": ["Use records relevant to the family and time; cite each link, note disagreements and protect personal information, especially about living people."],
        "limitations": ["Do not present a family link as fact more strongly than the records support; sensitive family information needs permission and care."],
        "sources": [BCG_GENEALOGY],
    },
    "role-task:d078:geographer": {
        "label": "Study how people, services and environments vary from place to place",
        "task_evidence_text": "This work examines how people, services, resources or environments vary across places. Researchers may combine information with maps and compare neighbourhoods, regions or larger areas. A map can show where a pattern appears, but it cannot by itself explain why or show that the pattern applies beyond the places and dates covered.",
        "learner_output": ["For a practice project, create a map and short explanation of one pattern across places. Name the source, date and area covered, say who or what may be missing, and explain that the map alone cannot show why the pattern occurred."],
        "task_conditions": ["State the map area, level of detail and data period; explain missing locations or differences in record quality."],
        "limitations": ["A map shows where recorded information falls; it does not by itself prove a cause or describe places missing from the data."],
        "sources": [ONET_GEOGRAPHER],
    },
    "role-task:d078:media-scientist": {
        "label": "Study media, its use and its place in society",
        "task_evidence_text": "This work examines media—such as news, television, radio, film or online platforms—and how people and organizations use or respond to it. Researchers define the type of media, audience and period, then study suitable records or accounts. Recorded use or reactions do not by themselves show that media caused a later change.",
        "learner_output": ["For a practice project, prepare a brief about one type of media and a defined audience over a stated period. Describe the evidence and method, then separate recorded use or responses from claims that media caused an outcome."],
        "task_conditions": ["Name the media source, audience and period; explain who or what the records include and do not include."],
        "limitations": ["Recorded attention or reactions do not by themselves show a lasting effect or prove that media caused a change."],
        "sources": [],
    },
    "role-task:d078:political-scientist": {
        "label": "Study political systems and how public decisions are made",
        "task_evidence_text": "This work studies how political systems operate, how public decisions are made and how people take part or form views. Depending on the question, researchers may use public records, interviews, surveys, election results or historical evidence. A survey or case describes only the people, place and period it covers.",
        "learner_output": ["For a practice project, write a study brief with the political question, place and period, evidence, findings and limits. For survey results, state who answered and who may be missing; for documents or election records, state the period they cover."],
        "task_conditions": ["Name the institution, place and period; state who answered a survey or which public records the analysis covers."],
        "limitations": ["One survey, election result or document set does not automatically represent all public views or explain an entire political system."],
        "sources": [ONET_POLSCI],
    },
    "role-task:d078:social-work-researcher": {
        "label": "Study social issues or how social services work",
        "task_evidence_text": "This work studies social issues or how social services are planned and delivered, using evidence to inform practice or public policy. A project may gather people's accounts, records or questionnaire responses, then explain what they show about a defined service or group. Research does not replace professional care or prove that a programme caused change unless the study can support that claim.",
        "learner_output": ["For a practice project, prepare a study or service-review brief describing the question, service or group, evidence gathered with permission and privacy protections, findings and limits. Show how the results may inform service learning without presenting research as direct care."],
        "task_conditions": ["Define the service, group and question; protect participants and follow the access and ethics rules for the setting."],
        "limitations": ["Research about a service does not replace social-work practice; measured change is not automatically caused by a programme."],
        "sources": [],
    },
    "role-task:d078:sociologist": {
        "label": "Study how relationships, groups and organizations shape social life",
        "task_evidence_text": "This work studies how relationships, groups and organizations shape life in society. Researchers examine a defined question using conversations, observations, documents or numerical records, and explain patterns within their setting. Findings from one group or time cannot automatically describe everyone.",
        "learner_output": ["For a practice project, present a study note about one group or organization. State the question, evidence and pattern, consider another possible explanation, and say who or when the finding may apply to."],
        "task_conditions": ["Define the group, organization, place and period; explain what the evidence includes and which other explanations remain possible."],
        "limitations": ["A study of one group or setting cannot stand for all of society without further evidence."],
        "sources": [ONET_SOCIOLOGIST],
    },
    "role-task:d078:statistician": {
        "label": "Plan numerical studies and explain their results and uncertainty",
        "task_evidence_text": "This work turns numerical information into answers that fit a question. A statistician may plan how information is collected, check its quality, choose calculations and explain the result and how uncertain it is. The right calculation depends on the information and study design; computer output alone does not show that a conclusion is sound.",
        "learner_output": ["For a practice project, prepare a short analysis plan and result summary: state the question, information used, calculation, result and how uncertain it is. Explain why the calculation fits and which people or records the result describes."],
        "task_conditions": ["Check how the figures were collected, which records may be missing and whether the chosen calculation fits the question."],
        "limitations": ["A calculation cannot repair poor information or a weak study design on its own; explain uncertainty and coverage."],
        "sources": [ONET_STAT],
    },
    "role-task:d078:tax-policy-analyst": {
        "label": "Analyze tax proposals and their possible effects on public money and people",
        "task_evidence_text": "This work examines tax rules and public money to estimate how a proposed change might affect government revenue, different groups or administration. The result depends on which rule is studied, available information and the conditions used. A policy analysis is not a legal ruling or a guarantee of future revenue.",
        "learner_output": ["For a practice project, write a note comparing an existing tax rule with a proposed change. State the source, period, groups affected, possible effect on government revenue and limits; make clear that the result depends on the information and conditions used."],
        "task_conditions": ["Name the proposed or current tax rule, period and affected groups; explain the information and conditions behind the estimate."],
        "limitations": ["Revenue and distribution estimates depend on information and stated conditions; legal meaning and official decisions belong to the relevant authorities."],
        "sources": [],
    },
    "role-task:d078:thanatology-researcher": {
        "label": "Study how people and communities experience death, dying and grief",
        "task_evidence_text": "This work studies how individuals or communities experience death, dying, grief and related social or cultural practices. Researchers may compare published studies or gather carefully protected accounts, depending on the question. It is research about experience and society, not diagnosis, counselling or medical treatment.",
        "learner_output": ["For a practice project, prepare a short review of published research or an outline for a carefully planned study about one question on death, dying or grief. State the scope and protections for anyone taking part; do not present the work as counselling or treatment."],
        "task_conditions": ["Choose a defined question and avoid burdening people who are grieving; if people take part, explain the topic, protect privacy and plan appropriate support."],
        "limitations": ["Research about death, dying or grief is not diagnosis, counselling or medical treatment."],
        "sources": [SENSITIVE_RESEARCH],
    },
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_hash(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    nodes = {node["id"]: node for node in view["nodes"]}
    for node_id in COPY:
        for field in FIELDS:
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
        raise KeyError(f"Role task nodes missing: {sorted(set(COPY) - set(nodes))}")
    before_hash = protected_hash(graph)
    items: list[dict[str, Any]] = []
    for node_id, copy_fields in COPY.items():
        node = nodes[node_id]
        if node.get("kind") != "role_task_family" or node.get("student_visible") is not True:
            raise ValueError(f"Unexpected node or visibility for {node_id}")
        if not node.get("source_references") or not any("esco/occupation/" in str(ref.get("url", "")) for ref in node["source_references"]):
            raise ValueError(f"The existing ESCO occupation source is missing for {node_id}")
        if node.get("learner_output") not in (None, "", []):
            raise ValueError(f"Refusing to overwrite a role task output at {node_id}")
        if node.get("task_conditions") != GENERIC_CONDITIONS:
            raise ValueError(f"Unexpected existing task conditions at {node_id}")
        if node.get("limitations") not in (None, "", []):
            raise ValueError(f"Refusing to overwrite task limitations at {node_id}")
        old = {field: copy.deepcopy(node.get(field)) for field in FIELDS}
        additions = copy_fields.get("sources", [])
        source_refs = copy.deepcopy(node["source_references"])
        existing_urls = {entry.get("url") for entry in source_refs if isinstance(entry, dict)}
        appended = [entry for entry in additions if entry.get("url") not in existing_urls]
        source_refs.extend(copy.deepcopy(appended))
        for field in ("label", "task_evidence_text", "learner_output", "task_conditions", "limitations"):
            node[field] = copy.deepcopy(copy_fields[field])
        node["source_references"] = source_refs
        items.append({
            "node_id": node_id,
            "areas": list(node.get("area_ids", [])),
            "fields_before": old,
            "fields_after": {field: copy.deepcopy(node[field]) for field in FIELDS},
            "new_source_urls": [entry["url"] for entry in appended],
            "output_provenance": "An illustrative practice artifact derived from the existing role task, its reviewed area links, and cited work/method sources; not a universal occupational deliverable or qualification requirement.",
        })
    after_hash = protected_hash(graph)
    if before_hash != after_hash:
        raise AssertionError("A field outside the 19 role-task copy records changed")
    raw = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    atomic_write(GRAPH, raw)
    atomic_write(GRAPH_GZ, gzip.compress(raw, mtime=0))
    round_trip = json.loads(gzip.decompress(GRAPH_GZ.read_bytes()).decode("utf-8"))
    if json.loads(GRAPH.read_text(encoding="utf-8")) != round_trip:
        raise AssertionError("Canonical JSON and gzip graph are not equivalent")
    report = {
        "as_of": "2026-12-14",
        "batch": 22,
        "status": "canonical_role_task_copy_applied_runtime_projection_pending",
        "scope": "All 19 existing student-visible Sociology-route role task families: shorter plain-language task labels, complete explanations, illustrative practice outputs, project-dependent checks, and task limits. Existing role and ESCO ownership remain intact.",
        "items": items,
        "counts": {
            "role_task_families": len(items),
            "copy_fields_updated_per_task": 5,
            "total_copy_fields_updated": len(items) * 5,
            "source_references_added": sum(len(row["new_source_urls"]) for row in items),
        },
        "protected_graph_hash_before": before_hash,
        "protected_graph_hash_after": after_hash,
        "protected_graph_hash_match": before_hash == after_hash,
        "routes_requirement_lanes_role_area_ownership_relationships_and_selection_rules_changed": False,
        "gzip_matches_canonical_json": True,
        "source_scope_note": "The existing ESCO role profiles remain attached as role-specific evidence. Official O*NET profiles cross-check broad tasks for the matching occupations but are US occupational data, not Nigerian entry rules. Archaeology ethics, genealogy standards, UN population methods, programme evaluation guidance, and sensitive-topic research guidance support only the specific explanatory limits named in the copy.",
        "external_sources_checked": [
            {"title": "O*NET OnLine: Anthropologists and Archeologists", "url": "https://www.onetonline.org/link/summary/19-3091.00", "scope": "Broad research activities including observation, interviews, document review and communication; combines two occupations, so used only as corroboration."},
            {"title": "O*NET OnLine: Economists", "url": "https://www.onetonline.org/link/summary/19-3011.00", "scope": "Economic research, data analysis, reporting, advice and policy effects; used for the economist task only."},
            {"title": "O*NET OnLine: Geographers", "url": "https://www.onetonline.org/link/summary/19-3092.00", "scope": "Regional human activity, geographic data, spatial distributions, maps and reporting."},
            {"title": "O*NET OnLine: Political Scientists", "url": "https://www.onetonline.org/link/summary/19-3094.00", "scope": "Political systems, public opinion, records, surveys, election data and research communication."},
            {"title": "O*NET OnLine: Sociologists", "url": "https://www.onetonline.org/link/summary/19-3041.00", "scope": "Groups, organizations, data collection and interpretation of social behaviour."},
            {"title": "O*NET OnLine: Statisticians", "url": "https://www.onetonline.org/link/summary/15-2041.00", "scope": "Statistical methods, method/data quality and reporting results."},
            {"title": "United Nations World Population Prospects 2024 methodology", "url": "https://population.un.org/wpp/assets/Files/WPP2024_Methodology.pdf", "scope": "Distinguishes estimates based on historical evidence from projections based on explicit future assumptions and uncertainty."},
            {"title": "Society for American Archaeology: Principles of Archaeological Ethics", "url": "https://www.saa.org/SAAMember/Career-and-Practice/Principles-of-Archaeological-Ethics.aspx", "scope": "Stewardship and preservation of sites, collections and documentation."},
            {"title": "Board for Certification of Genealogists: Ethics and Standards", "url": "https://bcgcertification.org/ethics-standards", "scope": "Citations, evidence comparison, conflicting records, conclusions proportionate to evidence and privacy."},
            {"title": "HM Treasury: Magenta Book evaluation guidance", "url": "https://www.gov.uk/government/publications/the-magenta-book/magenta-book-central-government-guidance-on-evaluation-html", "scope": "Separates delivery/process monitoring from outcome and impact evaluation; used to bound economic-development outputs."},
            {"title": "UK Government Service Manual: Researching emotionally sensitive subjects", "url": "https://www.gov.uk/service-manual/user-research/researching-emotionally-sensitive-subjects", "scope": "Participant-centred safeguards for sensitive research; not treated as local ethics approval."},
        ],
        "rendered_review": "Not performed. The role-task detail was added to the runtime projection path but requires browser/manual review for visual layout and learner comprehension.",
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Role Task Copy Repair — Batch 22",
        "",
        "**As of:** 2026-12-14  ",
        "**Status:** Canonical role-task copy saved; runtime projection and census pending.",
        "",
        "## Scope",
        "",
        "Rewrote the student-visible task labels and explanations for all 19 existing role-task families, added one illustrative practice output per task, replaced generic task conditions with project-specific checks, and added task limits. Outputs are examples for learning, not universal occupational deliverables or qualification requirements. The ESCO role records remain attached.",
        "",
        "No role, area ownership, route, relationship, requirement lane or selection rule changed.",
        "",
        "## Updated role task cards",
        "",
        "| Role task | Student-facing label |",
        "|---|---|",
    ]
    for row in items:
        lines.append(f"| `{row['node_id']}` | {row['fields_after']['label']} |")
    lines += [
        "",
        "## Source use",
        "",
        "Official O*NET occupation profiles were checked for the directly matching broad occupation families. Their US data are used as work-task cross-checks only, not as Nigerian qualification or labour-market claims. Existing ESCO profile references remain attached to all 19 role tasks. The additional SAA, genealogy, UN population, HM Treasury evaluation, and UK sensitive-topic sources support only the specific safeguards and distinctions stated in the copy.",
        "",
        "## Integrity and limits",
        "",
        f"- Role-task families updated: **{len(items)}**.",
        f"- Copy fields updated per role task: **5**; total **{len(items) * 5}**.",
        f"- New supporting source links attached: **{report['counts']['source_references_added']}**.",
        f"- Protected graph hash unchanged outside the copy fields: **{before_hash == after_hash}**.",
        "- Canonical JSON and gzip graph round-trip: **passed**.",
        "- Runtime sync, census refresh, browser rendering and learner comprehension review remain pending.",
        "",
    ]
    REPORT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(json.dumps({"batch": 22, "role_task_families": len(items), "copy_fields": len(items) * 5, "source_references_added": report["counts"]["source_references_added"], "protected_graph_hash_match": before_hash == after_hash, "gzip_matches_canonical_json": True}, ensure_ascii=False))


if __name__ == "__main__":
    main()
