"""Repair Human Geography and Population Studies explanations for Batch 15.

This is a guarded copy/source update. It preserves node membership, ownership,
requirements, selectability, route links, edge endpoints, relationship types,
and sequence topology. Existing student-facing task and relationship text is
made specific to the learning item and its use condition.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH15.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH15.md"
AS_OF = "2026-12-12"
POPULATION_TASK = "area-task:d078-human-geography-population-population-change"
POPULATION_TASK_COPY = {
    "label": "Explain how the number and makeup of people in a place change over time",
    "learner_output": "Give a short summary of how the number or mix of people changed, naming the place, period, and source. If you show future numbers, state what you assumed about births, deaths, and movement, and how a different assumption would change the result.",
}
SPATIAL_TASK = "area-task:d078-human-geography-population-spatial-patterns"

GRF = "area_enrichment_item:d078-human-geography-geographical-random-forest"
APPRAISAL = "area_enrichment_item:d078-human-geography-population-census-survey-admin-appraisal"
PROJECTION = "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection"
MIGRATION = "area_enrichment_item:d078-human-geography-population-migration-urbanisation-interpretation"
MEASURES = "area_enrichment_item:d078-human-geography-population-population-measures"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-unsd-census-principles-rev4-2025": {
        "title": "Principles and Recommendations for Population and Housing Censuses, Revision 4",
        "url": "https://unstats.un.org/unsd/demographic/sources/census/wphc/default.htm",
        "supports": "The United Nations Statistics Division's current census standards and resources for census scope, coverage, quality, geographic detail, and dissemination.",
        "limits": "The linked page is the census programme and document index; consult the specific national census metadata before judging coverage or comparability.",
        "accessed": AS_OF,
    },
    "src:d078-nbs-general-household-survey-panel-2023-2024": {
        "title": "Nigeria General Household Survey, Panel 2023-2024",
        "url": "https://microdata.nigerianstat.gov.ng/index.php/catalog/82",
        "supports": "An official Nigerian survey catalogue showing its population topics, geographic identifiers, metadata, and access conditions; a local example of inspecting survey scope before use.",
        "limits": "This catalogue describes one survey and does not establish that it covers every population, location, variable, or reference period needed for another question.",
        "accessed": AS_OF,
    },
    "src:d078-undesa-wpp2024-methodology": {
        "title": "World Population Prospects 2024: Methodology of the United Nations Population Estimates and Projections",
        "url": "https://population.un.org/wpp/assets/Files/WPP2024_Methodology.pdf",
        "supports": "UN DESA's use of censuses, surveys, civil registration, administrative records, benchmark adjustments, and fertility, mortality, and migration assumptions in population estimates and projections; it documents uncertainty and alternative scenarios.",
        "limits": "This describes the UN's global production system, not a universal recipe or a guarantee that national or small-area inputs have the same quality.",
        "accessed": AS_OF,
    },
    "src:d078-undesa-estimate-methods-paper": {
        "title": "Data and methods for the production of national population estimates",
        "url": "https://www.un.org/development/desa/pd/news/technical-paper-data-and-methods-production-population-estimates",
        "supports": "The UN DESA Population Division's overview of initial population counts, time adjustment, data availability, and quality in official annual population estimates.",
        "limits": "The overview concerns national estimates and does not validate a particular local dataset or projection.",
        "accessed": AS_OF,
    },
    "src:d078-unsd-migration-recommendations-2025": {
        "title": "Recommendations on Statistics of International Migration and Temporary Mobility",
        "url": "https://unstats.un.org/unsd/demographic-social/sconcerns/migration/docs/Recommendations-on-Statistics-of-International-Migration-and-Temporary-Mobility_rev2.pdf",
        "supports": "UN recommendations distinguish migration flows measured over a period from migrant population stocks measured at a point in time, and address definitions, comparability, and use of multiple data sources.",
        "limits": "These recommendations focus on international migration and temporary mobility; internal migration and national residence rules require the relevant national definitions.",
        "accessed": AS_OF,
    },
    "src:d078-undesa-wup2025-methodology": {
        "title": "World Urbanization Prospects 2025: Methodology of the United Nations Urbanization Estimates and Projections",
        "url": "https://population.un.org/wup/assets/Publications/undesa_pd_2025_wup2025_methodological_report.pdf",
        "supports": "UN DESA documents that national urban classifications use differing criteria and may change over time; settlement growth can reflect migration, births and deaths, or administrative reclassification.",
        "limits": "The report's global comparisons do not replace Nigeria's official urban definitions or local boundary history.",
        "accessed": AS_OF,
    },
    "src:d078-geographical-random-forests-2019": {
        "title": "Geographical random forests: a spatial extension of the random forest algorithm",
        "url": "https://doi.org/10.1080/10106049.2019.1595177",
        "supports": "The original peer-reviewed GRF paper describes geographically local random-forest submodels for prediction and exploration of spatially varying patterns, including an application to population estimation in Dakar, Senegal.",
        "limits": "The study is a method paper and a specific application, not proof that GRF fits every spatial question; performance depends on scale, data, model settings, and validation.",
        "accessed": AS_OF,
    },
    "src:d078-pygrf-method-paper-2024": {
        "title": "PyGRF: An improved Python Geographical Random Forest model and case studies",
        "url": "https://arxiv.org/abs/2409.13947",
        "supports": "The authors describe local sample-size, bandwidth, and prediction-error limitations in GRF and a Python implementation that proposes changes to those choices.",
        "limits": "This is a preprint and software-method contribution; it does not establish a universal best setting or substitute for spatially appropriate validation.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    GRF: {
        "label": "Geographical random forest: compare predictions across places",
        "meaning": "A geographical random forest (GRF) predicts values separately for different places. A regular random forest combines many decision trees - simple if-then rules learned from data - to predict across a whole study area. GRF fits similar prediction systems using records from nearby places, so its rules can vary by location. For example, it can estimate how many people live in a neighbourhood from building or satellite information. The results show where predictions differ, not why; check them using enough local records and places left out when the systems were fitted.",
        "plain_language_meaning": "A geographical random forest (GRF) predicts values separately for different places. A regular random forest combines many decision trees - simple if-then rules learned from data - to predict across a whole study area. GRF fits similar prediction systems using records from nearby places, so its rules can vary by location. For example, it can estimate how many people live in a neighbourhood from building or satellite information. The results show where predictions differ, not why; check them using enough local records and places left out when the systems were fitted.",
        "why_it_matters": "Use it only when a location-based question asks whether a prediction changes by place, such as whether building features predict how many people live in different neighbourhoods. Compare its local results with one prediction system fitted to the whole study area, then check both using places left out when the systems were fitted.",
        "contextual_use": "This is an optional advanced extension after basic location-data checks and prediction. Choose it when the task needs estimates for places or asks whether the predictive pattern differs across locations. Skip it for ordinary mapping, description, or questions about causes.",
        "task_context": "This optional extension fits work comparing place-based patterns only when the learner needs to predict values and compare how the prediction changes across locations. It is not needed to describe where a population or service is located.",
        "learner_output": "A short comparison of local and whole-area predictions, naming what is being predicted, the input information, map area (for example, a neighbourhood or local government area), how many nearby records each local system uses, which places were left out for checking, and what the result cannot establish.",
        "limitations": [
            "A prediction system fitted around one place can be unreliable when too few records from nearby places are available or when the chosen area around it is a poor fit.",
            "Nearby places may resemble each other, so randomly splitting records can make prediction accuracy look better for new places than it is; check on separate locations when that matches the intended use.",
            "A prediction or mapped feature importance does not show that an input caused the outcome.",
        ],
        "prerequisites": [
            "A clear prediction question, prepared location-linked data, and basic understanding of how a random forest predicts values or categories.",
            "Ability to check predictions on records or locations that were not used to fit the prediction system.",
        ],
    },
    APPRAISAL: {
        "label": "Compare census counts, survey results, and service records",
        "meaning": "Population means the defined group of people being studied. Before using information about that group, check who it includes, what it counts, when and how it was collected, and what may be missing. A census aims to count everyone in a defined group at a stated time. A survey asks selected people or households to estimate a larger group. Administrative records arise when organizations deliver services or keep registers, such as birth, school-enrolment, or residence-permit records. Each source can cover different people, places, and periods.",
        "plain_language_meaning": "Population means the defined group of people being studied. Before using information about that group, check who it includes, what it counts, when and how it was collected, and what may be missing. A census aims to count everyone in a defined group at a stated time. A survey asks selected people or households to estimate a larger group. Administrative records arise when organizations deliver services or keep registers, such as birth, school-enrolment, or residence-permit records. Each source can cover different people, places, and periods.",
        "why_it_matters": "Information can be accurate for its original purpose and still miss people or places in the question you want to answer. Checking who is covered, definitions, dates, collection methods, and missing records helps you choose a suitable source and avoid treating unlike counts as directly comparable.",
        "field_context": "For population-change work, compare who a source covers, which places and dates it describes, and how it defines key terms with the people and change you want to study. The Nigeria General Household Survey catalogue is one example of checking a survey's topics, map-area codes, description, and access conditions before use.",
        "contextual_use": "Use this optional area item before choosing or combining a census, a survey of selected people, or service records for a population measure. Check who is included, which places and dates are covered, how key terms are defined, how records were collected, what is missing, and whether access conditions permit the planned use. Skip the comparison when one suitable source already answers the question.",
        "learner_output": "A source-comparison table that names the research population and question, then records each source's people and places covered, dates, definitions, collection process, known gaps, access conditions, and why the chosen source fits.",
        "limitations": [
            "Appraising a source does not add people who were missed or remove every error in the data.",
            "A service list records people or events encountered by that service; it should not be treated as a complete population count unless its coverage has been shown to support that use.",
            "Do not combine sources silently when they define residents, locations, or time periods differently.",
        ],
        "prerequisites": [
            "A clear question about which people and places you want to describe.",
            "A basic check of each source's description, dates, coverage, and how it collected the information.",
        ],
        "valid_alternatives": [
            "Use one suitable official table and state what it does not cover.",
            "Use interviews or field observations to understand people's experiences or possible reasons behind a pattern; these do not replace a population count.",
        ],
        "complements": [
            "Nigeria's National Bureau of Statistics and National Population Commission catalogues help locate official sources; check each dataset's scope before use.",
            "Responsible data handling means documenting where records came from, how they were changed, who may access them, and how privacy is protected.",
            "Check that the map areas and comparison levels match the information being compared.",
        ],
    },
    PROJECTION: {
        "label": "Estimate current numbers and explore future scenarios",
        "meaning": "Here, population means the people in the place or group being counted. An estimate uses counts and records to calculate how many people lived there at a stated time. A projection calculates possible future numbers under stated expectations about births, deaths, and moves. A common method, called cohort-component projection, follows age groups over time, adds births and moves in, and subtracts deaths and moves out. Each scenario is a set of numbers under one set of expectations, showing what could happen under those conditions, not a promise about the future.",
        "plain_language_meaning": "Here, population means the people in the place or group being counted. An estimate uses counts and records to calculate how many people lived there at a stated time. A projection calculates possible future numbers under stated expectations about births, deaths, and moves. A common method, called cohort-component projection, follows age groups over time, adds births and moves in, and subtracts deaths and moves out. Each scenario is a set of numbers under one set of expectations, showing what could happen under those conditions, not a promise about the future.",
        "why_it_matters": "Estimates help when a complete count is not available for the date or place a decision concerns. Projections help compare possible future needs, such as school or clinic capacity. Name the starting count, sources, expectations, and what is uncertain so readers can see how those choices may change the numbers.",
        "field_context": "In population planning, use an estimate for a defined date when direct counts are incomplete or unavailable, and a projection when the question concerns possible future numbers. The United Nations Department of Economic and Social Affairs (UN DESA) uses cohort-component projection: it follows age groups over time while accounting for births, deaths, and movement. Its global estimates combine census and survey information with official birth and death records and other public-service records.",
        "contextual_use": "Choose this optional route when a task needs a population estimate for a date without a complete count, or future scenarios for a stated place. First define the population and period, appraise the available sources, and state the assumptions. For a historical description with adequate counts, report the observed data instead of adding a projection.",
        "learner_output": "A documented estimate or set of future scenarios stating the starting count and date, area, sources, expectations about births, deaths, and movement, method, and an uncertainty range or how the numbers change under different expectations. State that a scenario is a possible future under those conditions, not a guaranteed prediction.",
        "limitations": [
            "A projection is conditional on its starting data and assumptions; different reasonable assumptions can produce different future numbers.",
            "Weak or outdated counts and incomplete migration information can make results less certain, especially for small areas.",
            "A projected population does not by itself explain why people will move, have children, or die at particular rates.",
        ],
        "prerequisites": [
            "Basic understanding of how births, deaths, and moves change the size of a group, and how to check who and what a source covers.",
            "Basic number skills and ability to state what patterns are assumed for the future.",
        ],
        "valid_alternatives": [
            "Describe the historical counts without projecting beyond them.",
            "Describe possible future conditions in words when the data would not support a defensible numerical estimate.",
        ],
        "complements": [
            "United Nations guidance on population estimates and projections.",
            "Population measures that define the people, dates, and rates used.",
            "A calculation tool only when the chosen method needs more computation than a transparent table or spreadsheet.",
        ],
    },
    MIGRATION: {
        "label": "Migration and settlement change across places",
        "meaning": "Migration means changing where a person usually lives; a trip or border crossing is not always a change of home. Internal migration changes residence within a country; international migration changes the country of usual residence. A flow counts moves during a period; a stock counts people in a defined migrant group living in a place on a date. Urbanisation is change in how many people live in places called urban. Countries may use different urban rules, and those rules can change over time.",
        "plain_language_meaning": "Migration means changing where a person usually lives; a trip or border crossing is not always a change of home. Internal migration changes residence within a country; international migration changes the country of usual residence. A flow counts moves during a period; a stock counts people in a defined migrant group living in a place on a date. Urbanisation is change in how many people live in places called urban. Countries may use different urban rules, and those rules can change over time.",
        "why_it_matters": "These distinctions help researchers separate people moving during a period from the number of migrants living in a place at one date. They also prevent a changed boundary or an official change to which places count as urban from being mistaken for people moving into a settlement.",
        "field_context": "In Human Geography and Population Studies, compare movement and settlement patterns by place and period, then check how the data define usual residence and urban areas. A settlement can grow because of migration, more births than deaths, or an official change to its boundary or urban label; the observed change alone does not show which explanation applies.",
        "contextual_use": "Use this optional item when a population-change question asks where people moved, where migrant populations live, or how settlement patterns changed. Record whether the evidence measures moves over time or people counted at a date, define the time and area, and check whether urban boundaries or labels changed before comparing places.",
        "learner_output": "A bounded comparison of migration flows, migrant populations, or urban settlement change, with the definition, source, time period, place units, observed pattern, possible explanations, and evidence limits stated separately.",
        "limitations": [
            "A recorded move does not by itself reveal why the person moved or whether a policy or event caused the move.",
            "Migration flow and migrant population counts answer different questions and should not be read as interchangeable numbers.",
            "Rules for which places count as urban and the boundaries used can vary; state any changes before comparing places or years.",
        ],
        "prerequisites": [
            "A defined population, place, and reference period, with the source's residence and migration definitions checked.",
            "Basic population measures and evidence appraisal so counts, flows, and rates are not confused.",
        ],
        "valid_alternatives": [
            "Use a local account or interviews to describe people's experience, alongside counts when the question needs totals.",
            "Describe official statistics without claiming that one factor caused the change.",
        ],
        "complements": [
            "United Nations recommendations on measuring cross-border moves and migrant populations.",
            "Compare places using a clear map unit and a stated time period.",
            "Interviews or public-service records can add context when their scope and limits fit the question.",
        ],
    },
    MEASURES: {
        "label": "How many people, who they are, and how numbers change",
        "meaning": "Population means the defined group of people being studied. Population measures describe how many people are in that group, who they are, and how it changes. Size is a count; composition is its mix by age or residence. Fertility tracks births, mortality tracks deaths, and migration tracks moves. A rate relates events to a base group over time; the base is the people included in the calculation. For example, a fertility rate may compare yearly births with the number of women in a stated age group.",
        "plain_language_meaning": "Population means the defined group of people being studied. Population measures describe how many people are in that group, who they are, and how it changes. Size is a count; composition is its mix by age or residence. Fertility tracks births, mortality tracks deaths, and migration tracks moves. A rate relates events to a base group over time; the base is the people included in the calculation. For example, a fertility rate may compare yearly births with the number of women in a stated age group.",
        "why_it_matters": "A count or rate is meaningful only when readers know which people, area, and period it describes. Population definitions also help researchers compare sources and distinguish observed change from possible explanations such as births, deaths, migration, or boundary changes.",
        "field_context": "For a population-change question, begin by defining the people and places to count, the date or period, and whether the comparison needs a count, a group breakdown, or a rate. This makes later source checks, migration interpretation, and estimates easier to judge.",
        "contextual_use": "Use this as the starting population lens for tasks about population size or change. Define the group, place, and time first; choose a count, composition breakdown, or rate that answers the question; and state the base population for any rate. Skip it when the task is not about people, population groups, or demographic change.",
        "learner_output": "A short population profile or change summary stating the group, place, date or period, measure, source, and base population for each rate, with observed numbers kept separate from explanations.",
        "limitations": [
            "A rate is not a count of every person, and a comparison can change when the population definition or time period changes.",
            "Population data may be delayed, incomplete, or affected by changes in residence definitions and geographic boundaries.",
            "A measured change can be consistent with several explanations; the measure alone does not establish its cause.",
        ],
        "prerequisites": [
            "Basic arithmetic and a clear group of people, place, and date or period to describe.",
            "For a rate, know which people form its base - the group included in the calculation.",
        ],
        "valid_alternatives": [
            "Use interviews or local accounts to understand people's experience of change; they do not replace a population count.",
            "Describe one well-documented local example instead of making a claim about a whole population.",
        ],
        "complements": [
            "Check whether a data source counts the right people, places, and dates.",
            "Use clear definitions for people changing where they usually live and for moves between places.",
            "Explain how missing records or assumptions could change the numbers.",
        ],
    },
}

TASK_EXPLANATIONS: dict[tuple[str, str], tuple[str, str]] = {
    (POPULATION_TASK, MEASURES): (
        "Start by defining the population, place, period, and measure. This gives comparisons of births (fertility), deaths (mortality), and moves between places (migration) a clear base; use it for population-change questions, not as a requirement for every Human Geography task.",
        "Choose this when the task measures population size or change. State who is counted, where, when, and the base for any rate; skip it when population is not part of the question.",
    ),
    (POPULATION_TASK, APPRAISAL): (
        "Use this when a population-change answer depends on choosing or comparing a census, sample survey, or service-record source. Check who and which places each source covers, its dates and definitions, and what it may miss before using or combining its numbers.",
        "Choose it when source coverage or definitions could change the answer. A suitable single source may be enough; do not combine sources with different populations or periods without explaining the difference.",
    ),
    (POPULATION_TASK, MIGRATION): (
        "Use this when the question concerns people changing their usual residence or settlement patterns changing across places. Separate moves recorded over a period from migrant residents counted at a date, and check whether the urban classification changed.",
        "Choose it when migration or settlement change is part of the question. State the move, residence, place, and period definitions; skip it when no movement or settlement claim is needed.",
    ),
    (POPULATION_TASK, PROJECTION): (
        "Use this when a task needs an estimate for a date without a complete count, or future scenarios - sets of numbers under stated assumptions. It depends on a defined population, usable starting data, and assumptions about births, deaths, and movement; historical counts may be enough for descriptive work.",
        "Choose it for estimates where counts are missing or for forward-looking scenarios. Skip projection when the question only asks what observed counts show, or when the data cannot support stated assumptions.",
    ),
    (SPATIAL_TASK, GRF): (
        "Choose this optional extension only when a task needs predictions and asks whether they change by location. It fits separate prediction systems using nearby records; a map or description of observed values does not need it.",
        "Optional specialist choice for local prediction questions. Skip it for ordinary mapping, description, or causal claims.",
    ),
}

EDGE_EXPLANATIONS = {
    "d078-method-resolution:12098": "This area-owned extension adds prediction to analysis of social patterns across places when the question needs estimates for locations or compares how predicted patterns vary by place. It remains optional and does not show that location caused an outcome.",
    "d078-method-resolution:12099": "A tree ensemble combines decision trees - simple rules learned from data - to predict a value or category. Geographical random forest fits related prediction systems around locations so results can vary by place; compare it with one system for the whole area and check both on separate locations.",
    "area-sequence:direct-area-order:16": "For population-change questions, first define the group, place, period, and measures. Use those definitions when interpreting migration and settlement patterns; the observed pattern still needs separate evidence before it can support an explanation.",
}


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def write_atomic(path: Path, raw: bytes) -> None:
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


def protected_snapshot(graph: dict[str, Any]) -> str:
    view = copy.deepcopy(graph)
    node_ids = set(COPY)
    copy_fields = {node_id: set(values) for node_id, values in COPY.items()}
    for node_id in node_ids:
        node = next(n for n in view["nodes"] if n.get("id") == node_id)
        for field in copy_fields[node_id] | {"evidence", "source_references"}:
            node.pop(field, None)
        for field in ("evidence", "source_references"):
            refs = next(n for n in graph["nodes"] if n.get("id") == node_id).get(field, []) or []
            view_node = next(n for n in view["nodes"] if n.get("id") == node_id)
            view_node[field] = [r for r in refs if not (isinstance(r, dict) and r.get("id") in SOURCES)]
        for context in node.get("area_task_contexts", []) or []:
            context.pop("explanation", None)
            context.pop("condition", None)
        if node_id == MIGRATION:
            for relationship in node.get("relationships", []) or []:
                if relationship.get("type") == "builds_on" and relationship.get("target_key") == "population-measures":
                    relationship.pop("explanation", None)
    for source_id in SOURCES:
        view.get("external_source_registry", {}).pop(source_id, None)
    task_node = next(n for n in view["nodes"] if n.get("id") == POPULATION_TASK)
    for field in POPULATION_TASK_COPY:
        task_node.pop(field, None)
    changed_pairs = set(TASK_EXPLANATIONS)
    changed_edge_ids = set(EDGE_EXPLANATIONS)
    for edge in view["edges"]:
        pair = (edge.get("source"), edge.get("target"))
        if pair in changed_pairs or edge.get("id") in changed_edge_ids:
            edge.pop("explanation", None)
            edge.pop("condition", None)
    return digest(view)


def main() -> None:
    graph = json.loads(GRAPH.read_text(encoding="utf-8"))
    previous_report = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.exists() else None
    before = protected_snapshot(graph)
    nodes = {node["id"]: node for node in graph["nodes"]}
    missing = set(COPY) - set(nodes)
    if missing:
        raise KeyError(f"Expected nodes are missing: {sorted(missing)}")

    for source_id, source in SOURCES.items():
        registry = graph.setdefault("external_source_registry", {})
        existing = registry.get(source_id)
        if existing is not None and existing != source:
            raise ValueError(f"Source registry conflict for {source_id}")
        registry[source_id] = copy.deepcopy(source)

    task_node = nodes.get(POPULATION_TASK)
    if task_node is None:
        raise KeyError(f"Expected population task family is missing: {POPULATION_TASK}")
    old_task_copy = {field: copy.deepcopy(task_node.get(field)) for field in POPULATION_TASK_COPY}
    prior_task_copy = (previous_report or {}).get("task_family_label_update")
    if prior_task_copy:
        if "fields_after" in prior_task_copy:
            prior_after = prior_task_copy["fields_after"]
            prior_before = prior_task_copy.get("fields_before", {})
            for field in POPULATION_TASK_COPY:
                if field in prior_after and old_task_copy[field] not in (prior_after[field], POPULATION_TASK_COPY[field]):
                    raise AssertionError(f"Unexpected intervening task-family copy change for {field}")
                if field in prior_before:
                    old_task_copy[field] = copy.deepcopy(prior_before[field])
        elif "old_label" in prior_task_copy and "new_label" in prior_task_copy:
            if old_task_copy["label"] not in (prior_task_copy["new_label"], POPULATION_TASK_COPY["label"]):
                raise AssertionError("Unexpected intervening task-family label change")
            old_task_copy["label"] = prior_task_copy["old_label"]
    for field, value in POPULATION_TASK_COPY.items():
        task_node[field] = value

    item_rows = []
    prior_item_rows = {row["node_id"]: row for row in (previous_report or {}).get("items", [])}
    for node_id, fields_after in COPY.items():
        node = nodes[node_id]
        current = {field: copy.deepcopy(node.get(field)) for field in fields_after}
        prior = prior_item_rows.get(node_id)
        if prior:
            old = {}
            for field in fields_after:
                if field in prior.get("fields_after", {}):
                    prior_after = prior["fields_after"][field]
                    if current[field] not in (prior_after, fields_after[field]):
                        raise AssertionError(f"Unexpected intervening copy change for {node_id}.{field}")
                if field in prior.get("fields_before", {}):
                    old[field] = copy.deepcopy(prior["fields_before"][field])
                else:
                    old[field] = copy.deepcopy(current[field])
            label_before = prior.get("label_before", old.get("label"))
        else:
            old = current
            label_before = old.get("label")
        for field, value in fields_after.items():
            node[field] = copy.deepcopy(value)
        source_ids_by_node = {
            GRF: ["src:d078-geographical-random-forests-2019", "src:d078-pygrf-method-paper-2024"],
            APPRAISAL: ["src:d078-unsd-census-principles-rev4-2025", "src:d078-nbs-general-household-survey-panel-2023-2024"],
            PROJECTION: ["src:d078-undesa-wpp2024-methodology", "src:d078-undesa-estimate-methods-paper"],
            MIGRATION: ["src:d078-unsd-migration-recommendations-2025", "src:d078-undesa-wup2025-methodology"],
            MEASURES: ["src:d078-undesa-wpp2024-methodology", "src:d078-unsd-migration-recommendations-2025", "src:d078-unsd-census-principles-rev4-2025"],
        }[node_id]
        refs = []
        for source_id in source_ids_by_node:
            src = SOURCES[source_id]
            refs.append({
                "id": source_id,
                "title": src["title"],
                "url": src["url"],
                "locator": src["supports"],
                "source_role": "area_item_evidence",
                "accessed_on": AS_OF,
            })
        for field in ("evidence", "source_references"):
            existing_refs = node.setdefault(field, [])
            if not isinstance(existing_refs, list):
                raise TypeError(f"{node_id}.{field} is not a list")
            keys = {(r.get("id"), r.get("url"), r.get("locator")) for r in existing_refs if isinstance(r, dict)}
            for ref in refs:
                key = (ref["id"], ref["url"], ref["locator"])
                if key not in keys:
                    existing_refs.append(copy.deepcopy(ref))
                    keys.add(key)
        item_rows.append({
            "node_id": node_id,
            "label_before": label_before,
            "label_after": fields_after.get("label", node.get("label")),
            "fields_before": old,
            "fields_after": copy.deepcopy(fields_after),
            "added_source_ids": source_ids_by_node,
        })

    edge_rows = []
    seen_task_pairs: set[tuple[str, str]] = set()
    prior_edge_rows = {row["edge_id"]: row for row in (previous_report or {}).get("edges", [])}
    for edge in graph["edges"]:
        pair = (edge.get("source"), edge.get("target"))
        if pair in TASK_EXPLANATIONS:
            if edge.get("relationship") != "task_has_area_learning_item":
                raise AssertionError(f"Unexpected task relationship for {edge.get('id')}")
            explanation, condition = TASK_EXPLANATIONS[pair]
            edge_rows.append({
                "edge_id": edge["id"], "source": edge["source"], "target": edge["target"],
                "relationship": edge["relationship"], "edge_scope": "task_context",
                "old_explanation": prior_edge_rows.get(edge["id"], {}).get("old_explanation", edge.get("explanation")),
                "new_explanation": explanation,
                "old_condition": prior_edge_rows.get(edge["id"], {}).get("old_condition", edge.get("condition")),
                "new_condition": condition,
            })
            edge["explanation"] = explanation
            edge["condition"] = condition
            seen_task_pairs.add(pair)
        if edge.get("id") in EDGE_EXPLANATIONS:
            expected_type = "builds_on" if edge["id"] == "area-sequence:direct-area-order:16" else "specialist_extension_of"
            if edge.get("relationship") != expected_type:
                raise AssertionError(f"Unexpected preserved relationship for {edge['id']}: {edge.get('relationship')}")
            edge_rows.append({
                "edge_id": edge["id"], "source": edge.get("source"), "target": edge.get("target"),
                "relationship": edge["relationship"], "edge_scope": "existing_relationship_copy",
                "old_explanation": prior_edge_rows.get(edge["id"], {}).get("old_explanation", edge.get("explanation")),
                "new_explanation": EDGE_EXPLANATIONS[edge["id"]],
            })
            edge["explanation"] = EDGE_EXPLANATIONS[edge["id"]]
    if seen_task_pairs != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Missing task relationships: {sorted(set(TASK_EXPLANATIONS) - seen_task_pairs)}")
    if len(edge_rows) != len(TASK_EXPLANATIONS) + len(EDGE_EXPLANATIONS):
        raise AssertionError(f"Expected {len(TASK_EXPLANATIONS) + len(EDGE_EXPLANATIONS)} explanation updates; got {len(edge_rows)}")

    embedded_rows = []
    prior_context_rows = {(row["node_id"], row["task_family_id"]): row for row in (previous_report or {}).get("embedded_task_contexts", [])}
    for (task_id, node_id), (explanation, condition) in TASK_EXPLANATIONS.items():
        contexts = [ctx for ctx in nodes[node_id].get("area_task_contexts", []) or [] if ctx.get("task_family_id") == task_id]
        if len(contexts) > 1:
            raise AssertionError(f"Expected one embedded task context for {node_id}; got {len(contexts)}")
        if not contexts:
            # GRF has its task context on the existing task edge and task_context
            # field, but no nested area_task_contexts record in this graph.
            continue
        context = contexts[0]
        embedded_rows.append({
            "node_id": node_id, "task_family_id": task_id,
            "old_explanation": prior_context_rows.get((node_id, task_id), {}).get("old_explanation", context.get("explanation")),
            "new_explanation": explanation,
            "old_condition": prior_context_rows.get((node_id, task_id), {}).get("old_condition", context.get("condition")),
            "new_condition": condition,
        })
        context["explanation"] = explanation
        context["condition"] = condition

    # The migration node already records that it builds on population measures.
    # Keep that node relationship and topology, but make its existing explanation
    # explicit about the actual population, place, and period passed forward.
    rels = nodes[MIGRATION].get("relationships", []) or []
    matched = [r for r in rels if r.get("type") == "builds_on" and r.get("target_key") == "population-measures"]
    if len(matched) != 1:
        raise AssertionError("Expected the existing migration -> population-measures relationship")
    old_node_relationship_explanation = (previous_report or {}).get("node_relationship_update", {}).get("old_explanation", matched[0].get("explanation"))
    matched[0]["explanation"] = "First define which people, places, and period the population measures cover. Then compare the number of people moving during a period with the number of migrant residents counted on a date. The observed pattern alone does not explain why people moved."

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside copy, source, task-condition, and existing explanation scope changed")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Canonical graph JSON and gzip do not match")

    report = {
        "as_of": AS_OF,
        "status": "applied_population_and_spatial_prediction_copy_repair",
        "scope": "Five existing Human Geography and Population Studies area items; five item-specific task-link explanations and conditions; two existing GRF comparison/extension explanations; one existing population sequence explanation; and one embedded item-relationship explanation. No node membership, ownership, lane, selectability, route link, edge endpoint, relationship type, alternative, or sequence topology changed.",
        "source_search": {
            "queries": [
                "UN Statistics Division population and housing census principles and recommendations revision 4 official",
                "Nigeria National Bureau of Statistics General Household Survey Panel 2023-2024 catalogue",
                "UN DESA World Population Prospects 2024 methodology population estimates projections fertility mortality migration",
                "UN DESA national population estimates data methods time adjustment official",
                "UN Statistics Division 2025 recommendations international migration stocks flows",
                "UN DESA World Urbanization Prospects 2025 methodology national urban definitions migration natural increase reclassification",
                "Geographical random forests 2019 spatially local random forest population modelling original paper",
                "PyGRF 2024 local training sample bandwidth prediction error paper",
            ],
            "source_ids": list(SOURCES),
            "limits": "Official demographic standards and methods describe definitions and production practices, not the quality of every local dataset. UN migration recommendations are for international statistics. The GRF sources support a predictive/exploratory use and method limits, not causal claims or universal suitability.",
        },
        "counts": {
            "item_nodes_rewritten": len(item_rows),
            "item_copy_fields_rewritten": sum(len(row["fields_after"]) for row in item_rows),
        "task_family_copy_fields_rewritten": len(POPULATION_TASK_COPY),
            "task_link_explanations_and_conditions_rewritten": len(TASK_EXPLANATIONS),
            "embedded_task_contexts_rewritten": len(embedded_rows),
            "existing_relationship_explanations_rewritten": len(EDGE_EXPLANATIONS) + 1,
            "source_records_added": len(SOURCES),
        },
        "items": item_rows,
        "task_family_label_update": {
            "node_id": POPULATION_TASK,
            "fields_before": old_task_copy,
            "fields_after": copy.deepcopy(POPULATION_TASK_COPY),
        },
        "edges": edge_rows,
        "embedded_task_contexts": embedded_rows,
        "node_relationship_update": {
            "node_id": MIGRATION,
            "target_key": "population-measures",
            "old_explanation": old_node_relationship_explanation,
            "new_explanation": matched[0]["explanation"],
        },
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; graph data checks do not prove browser rendering or learner comprehension.",
        "follow_up": [
            "A separate sequence audit should reconcile the existing area-sequence edge area-sequence:direct-area-order:16 with the migration node's builds_on target population-measures. This copy repair preserves the edge endpoints and relationship type.",
            "The full D078 copy inventory remains open; this bounded batch is not whole-domain clearance.",
        ],
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair - Batch 15",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied bounded copy and existing-relationship explanation repairs; the full D078 review remains open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote five existing Human Geography and Population Studies items: population measures; comparing census, survey and service-record sources; population estimates and projections; migration and settlement change; and geographical random forest. The copy explains the methods in ordinary language, defines technical terms where they first appear, gives area-specific examples and learner outputs, and keeps uncertainty, data coverage and causal limits visible.",
        "",
        "Replaced five generic task-link explanations and conditions with item-specific reasons to select or skip each option. Clarified the population-change task heading and expected output, two existing links from geographical random forest to spatial analysis and tree-ensemble prediction, plus the existing population-measures/migration sequence explanation and item-level relationship explanation. No routes, endpoints, relation types, lane assignments, ownership or sequence topology changed.",
        "",
        "## Sources checked",
        "",
        "- [UN Statistics Division, Principles and Recommendations for Population and Housing Censuses, Revision 4](https://unstats.un.org/unsd/demographic/sources/census/wphc/default.htm) - current census standards and metadata resources.",
        "- [Nigeria General Household Survey, Panel 2023-2024 catalogue](https://microdata.nigerianstat.gov.ng/index.php/catalog/82) - a Nigerian example of checking survey topics, geographic identifiers and access conditions.",
        "- [UN DESA, World Population Prospects 2024 methodology](https://population.un.org/wpp/assets/Files/WPP2024_Methodology.pdf) - sources, estimation, projection assumptions and uncertainty.",
        "- [UN DESA, data and methods for national population estimates](https://www.un.org/development/desa/pd/news/technical-paper-data-and-methods-production-population-estimates) - initial counts, time adjustment and data quality.",
        "- [UN Statistics Division, migration recommendations](https://unstats.un.org/unsd/demographic-social/sconcerns/migration/docs/Recommendations-on-Statistics-of-International-Migration-and-Temporary-Mobility_rev2.pdf) - migration flows over a period versus migrant stocks at a date.",
        "- [UN DESA, World Urbanization Prospects 2025 methodology](https://population.un.org/wup/assets/Publications/undesa_pd_2025_wup2025_methodological_report.pdf) - changing national urban definitions and sources of settlement growth.",
        "- [Geographical random forests (2019)](https://doi.org/10.1080/10106049.2019.1595177) - local random-forest models and population mapping application.",
        "- [PyGRF method paper (2024)](https://arxiv.org/abs/2409.13947) - local sample, bandwidth and prediction-error limitations.",
        "",
        "## What was already sound",
        "",
        "- The five items were already owned by Human Geography and Population Studies and had evidence, intended outputs and non-blocking task routes.",
        "- The GRF record already correctly described a predictive, optional spatial extension and warned against causal interpretation; this batch explains the model more fully and adds practical validation limits.",
        "- Existing source appraisal and demographic projection records already separated population measures from source quality and conditional future scenarios; the copy now makes those distinctions understandable at first use.",
        "",
        "## Validation and remaining work",
        "",
        f"- Updated {len(item_rows)} learning items ({sum(len(row['fields_after']) for row in item_rows)} item-copy fields), {len(POPULATION_TASK_COPY)} task-family copy fields, {len(TASK_EXPLANATIONS)} task explanations/conditions, {len(embedded_rows)} embedded task contexts, {len(EDGE_EXPLANATIONS) + 1} existing relationship explanations, and {len(SOURCES)} source records.",
        "- Protected graph fields matched before and after; compressed graph round-trip matched canonical JSON.",
        "- A sequence audit remains needed for the existing area-sequence edge `area-sequence:direct-area-order:16`, whose endpoint direction should be reconciled with the migration node's `builds_on` target. This batch did not change its topology.",
        "- No browser-rendered acceptance, desktop/mobile review, non-expert review or learner-comprehension check was performed.",
        "",
        f"Before/after copy and source records: `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({
        "items": len(item_rows), "item_copy_fields": sum(len(row["fields_after"]) for row in item_rows),
        "task_edges": len(TASK_EXPLANATIONS), "embedded_contexts": len(embedded_rows),
        "existing_relationship_explanations": len(EDGE_EXPLANATIONS) + 1,
        "source_records": len(SOURCES), "protected_hash_match": before == after,
        "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT)),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
