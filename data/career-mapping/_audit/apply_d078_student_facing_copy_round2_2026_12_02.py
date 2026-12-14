"""Apply a source-backed D078 student-language pass to overview copy only.

This script changes explanatory strings and their supporting source references.
It deliberately leaves node IDs, relationships, item ownership, dispositions,
route contracts, and sequence data untouched.
"""
from __future__ import annotations

import gzip
import json
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
GRAPH_PATH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ_PATH = GRAPH_PATH.with_suffix(GRAPH_PATH.suffix + ".gz")
UI_PATH = ROOT / "src/data/d078MethodAwareUiData.json"


DOMAIN_OVERVIEW = (
    "The social sciences are fields that study how people live together and how relationships, shared rules and organizations shape everyday life. "
    "Researchers use evidence—the information they gather or examine to answer a question—such as people's answers, counts and existing records, then compare what they find with possible explanations. "
    "A study might ask whether a community service reaches the people it was meant to help. "
    "A careful report says who or what was included, what the evidence supports and what remains uncertain."
)

DOMAIN_ORIENTATION = {
    "whatItStudies": (
        "Sociology studies relationships, groups and institutions—lasting arrangements and organizations that shape shared life, such as families, schools and governments. "
        "Economics asks how people make choices when time, money and other resources are limited. "
        "Political science studies public decisions: who makes them, how they are made and what follows. "
        "Behavioural research studies how people think and act, and how other people and situations influence those actions. "
        "These subjects overlap; the question helps decide which perspective to use."
    ),
    "whatPeopleDo": (
        "Researchers may ask people questions, watch and record what happens, or examine documents and records. "
        "Administrative records—information an organization creates while registering people, providing a service or keeping its own records—were created to run that service, so they may not contain what a later study needs. "
        "Digital traces—records of activity created when people use a digital service, such as posts, searches or purchases—show only what that service records, not a person's full life or views. "
        "Researchers check which people or activities may be missing, whether they have permission to use the information and how well it fits the question, while protecting private information."
    ),
    "outputs": [
        "A study plan that names the question, the people, places or records to examine, how information will be gathered, and what the study cannot show.",
        "Collected material, such as people's answers, interview accounts, observations, documents or service records, handled with appropriate care.",
        "Tables, summaries or comparisons showing patterns and differences in the information that was collected.",
        "A report explaining what the information supports, where it is uncertain and what a reader can reasonably conclude."
    ],
    "howWorkHappens": [
        "Start with a focused question about people, groups, shared arrangements or social change.",
        "Choose a way to gather or examine information that fits the question: a survey (planned questions used to gather comparable answers); an interview (a guided conversation); observation (watching and recording what happens); or document research (examining existing texts and records, including who made them, why and whose views may be missing).",
        "If people take part, explain what they will be asked to do and how their information will be used. Informed consent (a person's voluntary agreement after receiving clear information) respects each person's choice. An ethics review (a check of possible harm, participants' rights, privacy and protections) can recommend safeguards, but cannot guarantee that no harm will occur.",
        "Compare what was found with the question and possible explanations. State what the information supports, what remains uncertain and what further information may be needed."
    ],
    "whereProgrammeFits": (
        "Your Sociology programme is one starting point in the wider social sciences. Its recorded course themes include relationships, culture—the shared ways people live and make meaning—family life, unequal access to resources or influence, crime, social change and ways to investigate social questions. "
        "Each course's stated learning goals describe what it intends to teach; they do not prove what an individual student has mastered. "
        "These themes provide context, while the required shared foundations and chosen methods add the wider learning for this route."
    ),
}

AREA_COPY = {
    "area:d078-computational-digital-social-science": (
        "This area uses computer-run steps to answer questions about people, groups and society, including how life is shaped by websites, apps and other digital services. "
        "Researchers can count words in public posts, represent documented relationships among people or organizations as a network—a map of those connections—or use a simulation—a computer version of a process that follows stated rules to explore possible outcomes. "
        "Digital traces—records of activity a service creates when people use it—show only what that service records, so researchers check who or what may be missing and whether they have permission to use the information. "
        "Code—written instructions a computer can follow—helps with some tasks, but not every task requires writing code."
    ),
    "area:d078-economics-applied-analysis": (
        "In this area, learners study how people, businesses and governments make choices when money, time and other resources are limited, and how those choices affect what is produced, what things cost, work and how income is shared. "
        "Researchers compare information such as prices, wages, budgets or people's answers to explain how choices may differ. "
        "An incentive—a reward, cost or rule that can affect a choice—can help explain a decision. "
        "An economic model is a simplified description used to explore how a change may affect a result. An estimate—a calculated result based on selected information—depends on what was measured and the conditions treated as true; by itself, it does not prove that a government decision caused the change."
    ),
    "area:d078-human-geography-population": (
        "This area examines where people live and move, how the number and makeup of people in a place change, and how place affects access to services, work and resources. "
        "Researchers compare counts, rates—counts relative to a defined group—and information linked to locations, often using maps to show where patterns occur. "
        "These patterns describe the places and times covered by the records; a map does not explain why a pattern occurred or give the researcher power to approve an official plan for how land is used."
    ),
    "area:d078-politics-governance-public-policy": (
        "This area studies who can make decisions for the public, how those decisions are made, and how governments put public plans into practice. "
        "A public policy is a government decision or action about an issue affecting the public, such as a service rule or programme. "
        "Learners can compare laws, budgets, meeting records and people's accounts to understand who is affected and what follows; they can also study relationships between governments. "
        "This learning can support analysis or advice, but it does not make a learner a government official or give them legal power to decide for an organization."
    ),
    "area:d078-psychology-social-behaviour": (
        "This area studies how people act with, respond to and influence one another in groups and everyday settings. "
        "It asks how a situation—such as a classroom rule, a family expectation or a group discussion—can affect what people say or do. "
        "Researchers may use planned questions, guided conversations, observation or an experiment—a study in which they deliberately change or assign a condition and record what follows—to compare behaviour. "
        "This area is about social behaviour; it does not train someone to assess or treat a mental-health condition or practise as a psychologist or counsellor. Those activities require separate professional education and any required licence—a formal permission to practise under local rules."
    ),
    "area:d078-social-research-evaluation": (
        "This area plans and carries out studies that answer questions about people and society or examine a programme or government action. "
        "A qualitative study uses people's words or observations to understand experiences; a quantitative study uses counts, scores or measurements to compare amounts; mixed methods combine both and explain how the findings fit together. "
        "Evaluation—a planned assessment—examines how a programme was designed and delivered, whom it reached and what changed. "
        "To judge whether a programme caused a change, researchers compare its results with an estimate of what might have happened without it. That estimate may come from a comparison group—a separate set of people or places used as a reference for what would have happened without the programme—or another suitable approach. Researchers explain their assumptions—the conditions they treat as true—and whether the comparison group might otherwise have changed in a similar way."
    ),
    "area:d078-sociology-social-anthropology": (
        "In this area, learners study how people live together in relationships, groups and communities. Sociology examines patterns across groups and institutions; social anthropology studies how people understand their world and organize everyday life in particular communities, often by spending time in the settings being studied. The fields overlap. "
        "They examine culture—the shared ways people make meaning and organize daily life—and institutions—lasting rules and organizations such as families, schools or governments—as well as differences in access to resources and influence. "
        "Researchers use explanations about how social patterns arise and examine information from conversations, observations, documents or other records in context. "
        "The result can be a detailed account of one group or setting, but one study cannot describe every community or show that the same pattern occurs everywhere."
    ),
}

COMPUTATIONAL_METHOD_COPY = {
    "meaning": (
        "Computational social research uses computers to carry out defined steps on information about people and society. An algorithm gives step-by-step instructions to sort, count, match or classify records. A statistical model uses recorded information and mathematical rules to estimate patterns or compare groups or conditions. A simulation runs a simplified social process under stated rules so researchers can explore the outcomes those rules produce. "
        "These are research methods, not computer programs: the program or app is the tool that carries them out. The research question and available information determine which method fits and what a result can support. A pattern or simulated outcome does not by itself explain why something happened or prove that it applies to everyone."
    ),
    "contextual_use": (
        "Digital traces are records of activity created when people use a digital service, such as posts, searches or transactions; they show only what that service records. "
        "For example, researchers might count topics in public posts, use network analysis—a way of mapping documented connections among people or organizations—to see how those groups are connected, or simulate how an idea could spread if people interacted according to stated rules. "
        "Counts and maps describe the recorded information; a simulation shows what its rules produce, not what will happen in real life. Researchers check who or what may be missing and whether they have permission to use the information."
    ),
}


def ref(source_id: str, title: str, publisher: str, url: str, locator: str, supports: str, scope_limit: str) -> dict[str, str]:
    return {
        "source_id": source_id,
        "title": title,
        "publisher": publisher,
        "url": url,
        "locator": locator,
        "supports": supports,
        "scope_limit": scope_limit,
        "accessed_on": "2026-12-02",
    }


SOURCE_REFS = {
    "domain:D078": [
        ref(
            "src:d078-ons-administrative-data-2026",
            "What are admin data and linked data?",
            "Office for National Statistics",
            "https://www.ons.gov.uk/aboutus/usingpublicdatatoproducestatistics/learningaboutdata/learnmoreaboutwhoweareandwhatwedo/whatareadmindataandlinkeddata",
            "Sections 'What does administrative data mean?' and 'What does linked data mean?': organizations collect records for administrative or operational purposes, including public services; linked use requires protection of personal information.",
            "Plain explanation of why administrative records exist and why using or combining them for another question requires care.",
            "UK statistical-agency examples; local data-access rules and record systems differ by jurisdiction.",
        ),
        ref(
            "src:d078-digital-trace-data-collection-2023",
            "Digital Trace Data Collection for Social Media Effects Research: APIs, Data Donation, and (Screen) Tracking",
            "Communication Methods and Measures; peer-reviewed research article",
            "https://doi.org/10.1080/19312458.2023.2181319",
            "Abstract and opening definition: records of activity undertaken through an online information system; distinguishes collection methods and discusses measurement quality.",
            "Definition and examples of digital traces, plus the need to distinguish the record from the social activity a researcher wants to understand.",
            "Focused on social-media effects research; it does not establish that every trace is accessible, representative or ethically reusable.",
        ),
    ],
    "area:d078-computational-digital-social-science": [
        ref(
            "src:d078-computational-social-science-annual-review-2020",
            "Computational Social Science and Sociology",
            "Annual Review of Sociology",
            "https://www.annualreviews.org/content/journals/10.1146/annurev-soc-121919-054621",
            "Abstract: computational methods applied to digital sources such as social media, administrative records and historical archives to develop theories of human behaviour.",
            "Defines the area as the application of computational methods to social questions and digital sources, while retaining social theory as a goal.",
            "A field review, not a claim that all social-science research is computational or requires large datasets, programming or machine learning.",
        ),
        ref(
            "src:d078-digital-trace-data-collection-2023",
            "Digital Trace Data Collection for Social Media Effects Research: APIs, Data Donation, and (Screen) Tracking",
            "Communication Methods and Measures; peer-reviewed research article",
            "https://doi.org/10.1080/19312458.2023.2181319",
            "Abstract and opening definition of digital trace data; discussion of APIs, data donation and tracking as distinct collection approaches.",
            "Supports the definition of digital traces as recorded online activity and the need to examine how the records were produced.",
            "Focused on social-media effects research; access, coverage and ethical permissions vary by service and study.",
        ),
        ref(
            "external:columbia-social-network-analysis-method",
            "Social Network Analysis",
            "Columbia University Mailman School of Public Health",
            "https://www.publichealth.columbia.edu/research/population-health-methods/social-network-analysis",
            "Overview and 'Analysis of Social Network Data': network analysis studies relationship structure, works with relational data such as contacts and ties, and represents actors and ties as nodes and lines in a graph.",
            "Supports explaining network analysis as mapping and examining documented connections among people, groups or organizations.",
            "The page gives public-health examples; it does not establish that any one network measure or design fits every social-science question.",
        ),
    ],
    "area:d078-economics-applied-analysis": [
        ref(
            "src:d078-openstax-economics-choice-resources",
            "How Business and Economics Work",
            "OpenStax, Introduction to Business 2e",
            "https://openstax.org/books/introduction-business-2e/pages/1-3-how-business-and-economics-work",
            "Section 1.3: economics studies choices among limited resources and what is produced, how it is produced and for whom.",
            "Supports the overview's account of choices, limited resources, production and distribution.",
            "An introductory teaching text with examples centered on the United States; the definition is general, but its country examples are not Nigerian context evidence.",
        ),
    ],
    "area:d078-human-geography-population": [
        ref(
            "src:d078-national-geographic-geography-standard-3",
            "Geography Standard 3",
            "National Geographic Education",
            "https://education.nationalgeographic.org/resource/geography-standard-3/",
            "Background Information: analyzing the spatial organization of people, places and environments; patterns, maps, scale and the distinction between describing patterns and explaining processes.",
            "Supports explaining place-based patterns and maps as ways to describe and investigate where things occur.",
            "An educational geography standard, not evidence for a specific local planning power or population dataset.",
        ),
        ref(
            "src:d078-undata-population-change",
            "UNData Technical Notes",
            "United Nations Statistics Division",
            "https://data.un.org/legacy/en/more/technicalnotes.html",
            "Population and demographic indicators: population definitions depend on the reference date and population change components include births, deaths and migration.",
            "Supports the use of defined populations, time periods and comparable counts when describing population change.",
            "Statistical definitions and international data notes; local census coverage and administrative boundaries must still be checked.",
        ),
    ],
    "area:d078-politics-governance-public-policy": [
        ref(
            "src:d078-apsa-what-is-political-science",
            "What is Political Science?",
            "American Political Science Association",
            "https://apsanet.org/resources/for-the-public/what-is-political-science/",
            "Overview: governments, public policies, political processes, systems and behaviour; notes multiple methods and subfields.",
            "Supports the field boundary and the connection among government, public decisions and political behaviour.",
            "A U.S.-based professional association's public introduction; it does not describe Nigerian authority or local administrative procedure.",
        ),
    ],
    "area:d078-psychology-social-behaviour": [
        ref(
            "src:d078-openstax-social-psychology",
            "What Is Social Psychology?",
            "OpenStax Psychology",
            "https://openstax.org/books/psychology/pages/12-1-what-is-social-psychology",
            "Section 12.1: how social situations and interactions influence thoughts, feelings and behaviour, including group and interpersonal processes.",
            "Supports the positive definition of studying behaviour in social settings and relationships.",
            "An introductory psychology teaching text, not a clinical-practice or professional-licensing rule.",
        ),
    ],
    "area:d078-social-research-evaluation": [
        ref(
            "src:d078-govuk-magenta-book-2026",
            "Magenta Book: Central Government Guidance on Evaluation",
            "UK Government",
            "https://www.gov.uk/government/publications/the-magenta-book/magenta-book-central-government-guidance-on-evaluation-html",
            "Executive summary, 'What is evaluation?' and 'What does evaluation mean in practice?': design, implementation and outcomes; process and impact questions; comparison and limits of attribution.",
            "Supports explaining evaluation as examining how an intervention is designed and delivered, whom it reaches and what changes, while matching conclusions to the comparison design.",
            "Official UK government guidance; it is a methodological source, not Nigerian policy or law.",
        ),
    ],
    "area:d078-sociology-social-anthropology": [
        ref(
            "src:d078-openstax-sociology-3e-what-is-sociology",
            "What Is Sociology?",
            "OpenStax, Introduction to Sociology 3e",
            "https://openstax.org/books/introduction-sociology-3e/pages/1-1-what-is-sociology",
            "Section 1.1: groups, group interactions, societies and social interaction across small and large settings.",
            "Supports the area overview's focus on people living together in groups, communities and broader society.",
            "An introductory teaching text; it does not by itself define every approach within social anthropology or every local community.",
        ),
        ref(
            "src:d078-berkeley-anthropology-about-major",
            "A Holistic Overview of What Anthropology Is",
            "University of California, Berkeley, Department of Anthropology",
            "https://anthropology.berkeley.edu/undergraduate-program/about-major",
            "The undergraduate overview describes sociocultural anthropologists talking to and observing living people, often over time and through close participation in the communities they study.",
            "Supports explaining social anthropology through study of everyday life in particular communities and attention to practices in context.",
            "A U.S. university department's description of its field; it is illustrative, not a universal method prescription or local professional rule.",
        ),
    ],
}

# These citations were already embedded on the edited overview nodes, but the
# November copy sweep also expects target-node references to resolve through
# the top-level registry. Keep their existing IDs and URLs so the references
# remain stable, and describe only what each source actually supports.
EXISTING_SOURCE_REGISTRY_COMPLETIONS = [
    {
        "source_id": "ISA_DIGITAL_SOCIOLOGY",
        "title": "Working Group 10 — Digital Sociology",
        "publisher": "International Sociological Association",
        "url": "https://www.isa-sociology.org/research-networks/working-groups/wg10-digital-sociology",
        "locator": "Working group purpose: research at the intersection of digital technologies and society, advancing theoretical, empirical, methodological and socioethical knowledge.",
        "supports": "Supports describing digital sociology as research at the intersection of digital technologies and society, including theoretical, empirical, methodological and socioethical questions.",
        "scope_limit": "A professional working-group description, not a complete definition or prescribed curriculum for computational social science.",
        "accessed_on": "2026-12-02",
    },
    {
        "source_id": "UNESCO_SOCIAL_SCIENCE_DEFINITION",
        "title": "Social Sciences (for R&D Data)",
        "publisher": "UNESCO Institute for Statistics",
        "url": "https://uis.unesco.org/node/3080050",
        "locator": "Definition for social-science research and development statistics; lists psychology/cognitive sciences, economics/business, education, sociology, law, political science, social/economic geography, media/communications and other social sciences.",
        "supports": "Supports the stated breadth of disciplines included in UNESCO social-science R&D statistics.",
        "scope_limit": "This is a statistical classification definition; it does not establish a research method, curriculum requirement or complete account of every social-science field.",
        "accessed_on": "2026-12-02",
    },
    {
        "source_id": "UNESCO_ISCED_FIELD_DESCRIPTIONS",
        "title": "International Standard Classification of Education: Fields of Education and Training 2013 — Detailed Field Descriptions",
        "publisher": "UNESCO Institute for Statistics",
        "url": "https://uis.unesco.org/sites/default/files/documents/international-standard-classification-of-education-fields-of-education-and-training-2013-detailed-field-descriptions-2015-en.pdf",
        "locator": "Detailed descriptions and inclusions/exclusions for social and behavioural science fields, including economics, political science, psychology, sociology/cultural studies and social geography.",
        "supports": "Supports the named disciplinary boundaries and the distinction between neighbouring education fields.",
        "scope_limit": "ISCED-F classifies education programmes and qualifications by subject matter; it is not a taxonomy of work tasks, occupations or research methods.",
        "accessed_on": "2026-12-02",
    },
    {
        "source_id": "UNESCO_ISCED_SOCIAL_SCIENCES",
        "title": "International Standard Classification of Education: Fields of Education and Training 2013 — Detailed Field Descriptions",
        "publisher": "UNESCO Institute for Statistics",
        "url": "https://unesdoc.unesco.org/in/documentViewer.xhtml?+v=2.1.196&ark=%2Fark%3A%2F48223%2Fpf0000235049%2FPDF%2F235049eng.pdf&file=%2Fin%2Frest%2FannotationSVC%2FDownloadWatermarkedAttachment%2Fattach_import_63478a00-96f0-4fee-aea7-1533d340d96f%3F_%3D235049eng.pdf&id=p%3A%3Ausmarcdef_0000235049&locale=en&multi=true",
        "locator": "Field 03 and detailed fields 031/0311–0314: social and behavioural sciences, economics, political science, psychology, sociology/cultural studies, demography and social geography, with exclusions distinguishing physical geography and adjacent fields.",
        "supports": "Supports the named disciplinary boundaries and the distinction between neighbouring education fields.",
        "scope_limit": "ISCED-F classifies education programmes and qualifications by subject matter; it is not a taxonomy of work tasks, occupations or research methods.",
        "accessed_on": "2026-12-02",
    },
]

SOURCE_REFERENCE_SUPPORT_OVERRIDES = {
    "ISA_DIGITAL_SOCIOLOGY": "Supports describing digital sociology as research at the intersection of digital technologies and society, including theoretical, empirical, methodological and socioethical questions.",
    "UNESCO_SOCIAL_SCIENCE_DEFINITION": "Supports the stated breadth of disciplines included in UNESCO social-science R&D statistics.",
}


def add_refs(node: dict[str, Any], refs: list[dict[str, str]]) -> None:
    current = node.setdefault("source_references", [])
    known = {item.get("source_id") for item in current if isinstance(item, dict)}
    current.extend(item for item in refs if item["source_id"] not in known)


def unique_source_records() -> dict[str, dict[str, str]]:
    sources = {
        item["source_id"]: item
        for ref_list in SOURCE_REFS.values()
        for item in ref_list
    }
    sources.update({item["source_id"]: item for item in EXISTING_SOURCE_REGISTRY_COMPLETIONS})
    return sources


def apply_source_reference_support_updates(node: dict[str, Any]) -> None:
    for item in node.get("source_references", []):
        source_id = item.get("source_id") or item.get("id")
        if source_id in SOURCE_REFERENCE_SUPPORT_OVERRIDES:
            item["supports"] = SOURCE_REFERENCE_SUPPORT_OVERRIDES[source_id]


def add_registry_sources(graph_or_ui: dict[str, Any]) -> int:
    registry = graph_or_ui.setdefault("external_source_registry", {})
    sources = unique_source_records()
    added = 0
    for source_id, item in sources.items():
        existing = registry.get(source_id)
        if existing:
            if existing.get("url") != item["url"]:
                raise SystemExit(f"Source ID already points to another URL: {source_id}")
            continue
        registry[source_id] = {
            "title": item["title"],
            "publisher": item["publisher"],
            "url": item["url"],
            "locator": item["locator"],
            "supports": item["supports"],
            "limits": item["scope_limit"],
            "accessed_on": item["accessed_on"],
        }
        added += 1
    return added


def graph_signature(graph: dict[str, Any]) -> tuple[Any, ...]:
    node_ids = tuple(node.get("id") for node in graph["nodes"])
    routing_nodes = tuple(
        (node.get("id"), node.get("kind"), node.get("domain_id"), node.get("area_id"), node.get("requirement_lane"), node.get("ownership_scope"))
        for node in graph["nodes"]
    )
    edge_signature = json.dumps(graph.get("edges", []), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    route_data = {
        key: graph.get(key)
        for key in (
            "method_area_routes",
            "method_area_role_routes",
            "combination_designs",
            "role_tool_routes",
            "method_combination_selection_contract",
            "area_task_family_selection_contract",
            "area_sequence_reconciliation",
            "role_learning_sequence_contract",
            "routing_policy",
        )
    }
    route_signature = json.dumps(route_data, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    route_counts = (
        ("method_area_routes", len(graph.get("method_area_routes", []))),
        ("method_area_role_routes", len(graph.get("method_area_role_routes", []))),
        ("combination_designs", len(graph.get("combination_designs", []))),
        ("combination_route_count", graph.get("combination_route_count")),
        ("role_tool_routes", len(graph.get("role_tool_routes", []))),
    )
    return node_ids, routing_nodes, edge_signature, route_signature, route_counts


def apply_graph_copy(graph: dict[str, Any]) -> None:
    nodes = {node["id"]: node for node in graph["nodes"]}
    domain = nodes["domain:D078"]
    domain["overview"] = DOMAIN_OVERVIEW
    orientation = domain.setdefault("student_orientation", {})
    for key, value in DOMAIN_ORIENTATION.items():
        orientation[key] = value
    add_refs(domain, SOURCE_REFS["domain:D078"])
    apply_source_reference_support_updates(domain)

    for node_id, copy in AREA_COPY.items():
        node = nodes[node_id]
        node["overview"] = copy
        node["description"] = copy
        add_refs(node, SOURCE_REFS[node_id])
        apply_source_reference_support_updates(node)

    computational = nodes["domain-item:d078-computational-social-research"]
    computational.update(COMPUTATIONAL_METHOD_COPY)
    add_refs(computational, SOURCE_REFS["area:d078-computational-digital-social-science"])
    apply_source_reference_support_updates(computational)

    graph["programme_transition"]["domain_overview"] = DOMAIN_OVERVIEW
    add_registry_sources(graph)


def apply_ui_copy(ui: dict[str, Any]) -> None:
    nodes = ui["nodes_by_id"]
    domain = nodes["domain:D078"]
    domain["overview"] = DOMAIN_OVERVIEW
    orientation = domain.setdefault("student_orientation", {})
    for key, value in DOMAIN_ORIENTATION.items():
        orientation[key] = value
    add_refs(domain, SOURCE_REFS["domain:D078"])
    apply_source_reference_support_updates(domain)

    for node_id, copy in AREA_COPY.items():
        node = nodes[node_id]
        node["overview"] = copy
        node["description"] = copy
        add_refs(node, SOURCE_REFS[node_id])
        apply_source_reference_support_updates(node)

    computational = nodes["domain-item:d078-computational-social-research"]
    computational.update(COMPUTATIONAL_METHOD_COPY)
    add_refs(computational, SOURCE_REFS["area:d078-computational-digital-social-science"])
    apply_source_reference_support_updates(computational)
    ui["programme_transition"]["domain_overview"] = DOMAIN_OVERVIEW
    add_registry_sources(ui)


def main() -> None:
    if not GRAPH_PATH.exists() or not GRAPH_GZ_PATH.exists() or not UI_PATH.exists():
        raise SystemExit("Required D078 graph/runtime files are missing.")
    original_graph_bytes = GRAPH_PATH.read_bytes()
    if gzip.decompress(GRAPH_GZ_PATH.read_bytes()) != original_graph_bytes:
        raise SystemExit("Compressed graph differs from the current JSON; stop to reconcile concurrent graph changes first.")

    graph = json.loads(original_graph_bytes)
    ui = json.loads(UI_PATH.read_text(encoding="utf-8"))
    before_signature = graph_signature(graph)
    before_counts = (len(graph["nodes"]), len(graph.get("edges", [])))
    before_source_registry_count = len(graph.get("external_source_registry", {}))

    apply_graph_copy(graph)
    apply_ui_copy(ui)

    if graph_signature(graph) != before_signature:
        raise SystemExit("Unexpected node, edge or route change detected; refusing to write.")
    if (len(graph["nodes"]), len(graph.get("edges", []))) != before_counts:
        raise SystemExit("Unexpected graph count change detected; refusing to write.")
    for node_id in ["domain:D078", *AREA_COPY, "domain-item:d078-computational-social-research"]:
        graph_node = next(node for node in graph["nodes"] if node["id"] == node_id)
        ui_node = ui["nodes_by_id"][node_id]
        for field in ("overview", "description", "meaning", "contextual_use", "student_orientation", "source_references"):
            if field in graph_node and graph_node[field] != ui_node.get(field):
                raise SystemExit(f"Runtime copy mismatch for {node_id}.{field}")
    if graph["programme_transition"]["domain_overview"] != ui["programme_transition"]["domain_overview"]:
        raise SystemExit("Runtime programme-transition copy mismatch.")

    graph_bytes = json.dumps(graph, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    ui_bytes = json.dumps(ui, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    GRAPH_PATH.write_bytes(graph_bytes)
    GRAPH_GZ_PATH.write_bytes(gzip.compress(graph_bytes, compresslevel=9, mtime=0))
    UI_PATH.write_bytes(ui_bytes)

    if gzip.decompress(GRAPH_GZ_PATH.read_bytes()) != GRAPH_PATH.read_bytes():
        raise SystemExit("Compressed graph failed its post-write byte check.")
    print(json.dumps({
        "changed_area_overviews": len(AREA_COPY),
        "changed_domain_overview_fields": ["programme_transition.domain_overview", "domain:D078.overview", "domain:D078.student_orientation"],
        "changed_computational_method_fields": sorted(COMPUTATIONAL_METHOD_COPY),
        "unique_source_records_linked": len(unique_source_records()),
        "new_source_registry_entries": len(graph.get("external_source_registry", {})) - before_source_registry_count,
        "nodes": len(graph["nodes"]),
        "edges": len(graph.get("edges", [])),
        "route_counts": dict(graph_signature(graph)[4]),
        "runtime_copy_matches_graph": True,
        "compressed_graph_matches_json": True,
        "student_ui_release_gate": ui.get("student_ui_gate", {}).get("state"),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
