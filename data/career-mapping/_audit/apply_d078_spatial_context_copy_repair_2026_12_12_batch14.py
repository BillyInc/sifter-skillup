"""Make Human Geography spatial-item and tool copy distinct and task-specific.

Only existing copy fields, source references, and existing edge explanations
are changed. Node membership, ownership, lanes, route links, alternatives,
sequence topology, and selection behavior are guarded and preserved.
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
REPORT = ROOT / "data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH14.json"
REPORT_MD = ROOT / "docs/manual-review/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH14.md"
AS_OF = "2026-12-12"
AREA = "D078:human-geography-population"

CONCEPTS = "area_enrichment_item:d078-human-geography-population-spatial-concepts-and-place"
PROVENANCE = "area_enrichment_item:d078-human-geography-population-spatial-data-provenance-scale"
ANALYSIS = "area_enrichment_item:d078-human-geography-population-spatial-analysis-method"
COMMUNICATION = "area_enrichment_item:d078-human-geography-population-spatial-pattern-communication"
GEODA = "area_tool_option:d078-hg-tool-geoda"
GEOPANDAS = "area_tool_option:d078-hg-tool-geopandas"
ESDA = "area_tool_option:d078-hg-tool-pysal-esda"

SOURCES: dict[str, dict[str, str]] = {
    "src:d078-ons-choropleth-guidance-2026-12-12": {
        "title": "Choropleth maps",
        "publisher": "Office for National Statistics, UK",
        "url": "https://service-manual.ons.gov.uk/data-visualisation/chart-types/choropleth-maps",
        "locator": "Sections on standardised rates (lines 127-132), geographic level (143-147), and alternatives (170-174): compare like-for-like rates, consider suitable geographic detail, and use another chart where a map does not communicate the comparison clearly.",
        "supports": "Practical guidance for describing mapped comparisons: use appropriate rates for area shading, consider geographic units and data quality, and choose a clearer chart when geography is not the point.",
        "limits": "UK official-statistics visualisation guidance, not a universal rule for every spatial method or a substitute for research-design decisions; geographic detail also depends on disclosure risk and data quality.",
        "accessed": AS_OF,
    },
    "src:d078-geoda-exploring-spatial-data-2026-12-12": {
        "title": "GeoDa: An Introduction to Spatial Data Science",
        "publisher": "GeoDa Center for Spatial Data Science, University of Chicago",
        "url": "https://geodacenter.github.io/docs/Geoda_tour.pdf",
        "locator": "Tour, printed pp. 87-92 and 98-100: global Moran's I and Moran scatterplot, spatial weights, permutation-based reference distributions, and local spatial autocorrelation/LISA.",
        "supports": "GeoDa provides an interactive environment for mapping and exploring selected spatial-association statistics, including global and local Moran analyses, with a specified spatial-weights file.",
        "limits": "The guide describes a particular exploratory software workflow. Results depend on the selected variable, geographic units, weights and data; spatial association does not establish a cause.",
        "accessed": AS_OF,
    },
    "src:d078-geopandas-geodataframe-reference-2026-12-12": {
        "title": "GeoDataFrame reference",
        "publisher": "GeoPandas project documentation",
        "url": "https://geopandas.org/en/stable/docs/reference/geodataframe.html",
        "locator": "GeoDataFrame definition and API sections on coordinate-reference-system handling, spatial joins, overlay, clipping and plotting.",
        "supports": "GeoPandas adds geometry-aware data structures and operations to Python tables, including spatial joins and vector-geometry operations useful for a scripted data-preparation workflow.",
        "limits": "It is a Python library, not a point-and-click GIS or a complete spatial-statistics method; users must handle coordinate systems and choose operations appropriate to their data.",
        "accessed": AS_OF,
    },
    "src:d078-pysal-esda-guide-2026-12-12": {
        "title": "esda user guide",
        "publisher": "PySAL project documentation",
        "url": "https://pysal.org/esda/stable/user-guide/index.html",
        "locator": "Guiding questions and linked sections for global spatial autocorrelation, local clusters/outliers, spatial-pattern diagnostics, spatial weights and permutation inference.",
        "supports": "The Python esda library calculates exploratory spatial-association and clustering statistics, with global and local methods selected according to the question.",
        "limits": "The library does not prepare every dataset or establish causal mechanisms. Results depend on the statistic, weights, data and inferential choices; local exploratory results need careful interpretation.",
        "accessed": AS_OF,
    },
    "src:d078-anselin-lisa-1995": {
        "title": "Local Indicators of Spatial Association—LISA",
        "publisher": "Luc Anselin, Geographical Analysis",
        "url": "https://onlinelibrary.wiley.com/doi/10.1111/j.1538-4632.1995.tb00338.x/full",
        "locator": "Abstract and definition: local indicators describe spatial association around individual observations, can identify local clusters or outliers, and relate local contributions to a global statistic; the paper illustrates the local Moran statistic.",
        "supports": "LISA expands to Local Indicators of Spatial Association; local Moran is one local statistic used to examine possible clusters and spatial outliers.",
        "limits": "Foundational method paper; local-statistic interpretation still depends on data, spatial weights, inference choices and study design.",
        "accessed": AS_OF,
    },
    "src:d078-geoda-glossary-2026-12-12": {
        "title": "GeoDa glossary",
        "publisher": "GeoDa Center for Spatial Data Science, University of Chicago",
        "url": "https://geodacenter.github.io/glossary/",
        "locator": "Entries for Local Indicators of Spatial Association, Local Moran, permutation/randomization, spatial weights and projection.",
        "supports": "Plain explanations for GeoDa-specific spatial weights and permutation checks; permutations reshuffle values across locations to compare an observed statistic with a spatially random reference distribution.",
        "limits": "A software glossary that explains concepts in GeoDa's implementation; the analyst still chooses appropriate weights, statistics and interpretation.",
        "accessed": AS_OF,
    },
    "src:d078-usgs-geographic-information-system": {
        "title": "Geographic information system (GIS) definition",
        "publisher": "U.S. Geological Survey",
        "url": "https://www.usgs.gov/faqs/what-a-geographic-information-system-gis",
        "locator": "Definition and examples: a computer system analyzes and displays information linked to locations.",
        "supports": "GIS means geographic information system: a computer system for analyzing and displaying information attached to locations.",
        "limits": "A concise general definition; does not establish that a GIS tool is needed or suitable for every spatial question.",
        "accessed": AS_OF,
    },
    "src:d078-geopandas-projections-2026-12-12": {
        "title": "Projections",
        "publisher": "GeoPandas project documentation",
        "url": "https://geopandas.org/en/stable/projections.html",
        "locator": "Coordinate reference system overview and guidance on representing coordinates, setting or transforming projections, and area of use.",
        "supports": "A coordinate reference system explains how stored coordinates correspond to real locations; projections place Earth's curved surface on a flat map and involve trade-offs among area, distance, shape and direction.",
        "limits": "Documentation for GeoPandas workflows; users must still choose a projection appropriate to their geographic extent and measurement.",
        "accessed": AS_OF,
    },
}

COPY: dict[str, dict[str, Any]] = {
    CONCEPTS: {
        "meaning": "Spatial thinking asks how location, distance, boundaries and geographic scale shape a social question. Geographic scale means the level being compared—for example, neighbourhoods, local government areas or states.",
        "plain_language_meaning": "Spatial thinking asks how location, distance, boundaries and geographic scale shape a social question. Geographic scale means the level being compared—for example, neighbourhoods, local government areas or states.",
        "why_it_matters": "Before measuring a pattern, decide which people, places and time period you mean. The same records can look different when grouped by different boundaries or levels.",
        "field_context": "In Human Geography and Population Studies, this frames questions about where people live or move, how services are distributed, and how social conditions vary between places.",
        "contextual_use": "Use this skippable grounding item when location is part of the question. Name the population, place unit and period you want to compare, and explain why that unit fits. If location does not change the question, continue without spatial analysis.",
        "learner_output": "A short question note naming the population, geographic unit, time period and reason that this place-based comparison is useful.",
        "limitations": [
            "Administrative boundaries are measurement choices; changing them can change an area-level pattern.",
            "An area average does not describe every person living there, and a difference between places does not explain its cause.",
            "A spatial framing helps choose a question; it does not by itself provide reliable data or a valid analysis.",
        ],
        "prerequisites": [
            "A bounded question about people, services, settlement or social conditions.",
            "A basic understanding that an area-level record describes a place or group, not necessarily each individual in it.",
        ],
        "valid_alternatives": [
            "If location does not affect the question, compare people or groups in a non-spatial table or statistical analysis.",
            "If lived meaning and local experience matter more than measuring places, use well-documented interviews or fieldwork about place.",
        ],
        "complements": [
            "Population measures help define who or what is counted in each place.",
            "Spatial data provenance and scale checks show whether the chosen places and periods can be compared.",
            "Human-geography and population theory help interpret how migration, institutions and local conditions shape place.",
        ],
    },
    PROVENANCE: {
        "meaning": "Before comparing places, check where each map dataset came from, when and where it was collected, which geographic unit each record represents-for example, a neighbourhood or local government area-and how area boundaries were defined. Metadata means information about a dataset, such as its source, date, coverage and limits.",
        "plain_language_meaning": "Before comparing places, check where each map dataset came from, when and where it was collected, which geographic unit each record represents-for example, a neighbourhood or local government area-and how area boundaries were defined. Metadata means information about a dataset, such as its source, date, coverage and limits.",
        "why_it_matters": "A map can look precise while comparing different years, populations or boundary versions. A boundary version is the dated set of lines used to divide places; two datasets may use different boundaries even when area names look the same.",
        "field_context": "For population or social-condition maps, this means checking census or survey dates, area codes, boundary versions, missing locations and whether each layer covers the same places.",
        "contextual_use": "Use this optional check when the route uses mapped or area-level data. Record each source, date, area unit and boundary version-the edition of the map boundaries-and confirm that datasets cover matching places before joining or comparing them. You may learn these checks alongside the spatial method.",
        "learner_output": "A compact source note listing each publisher, date, area unit, boundary edition, coverage, missing places and any reason datasets should not be combined.",
        "limitations": [
            "Metadata can reveal missing or mismatched coverage but cannot repair a biased, incomplete or poorly measured dataset.",
            "Changing geographic boundaries can alter area comparisons, even when the underlying people or events have not changed.",
            "Combining area-level records can hide differences between people within the same area.",
        ],
        "prerequisites": [
            "A defined place-based question and the dataset description or metadata note that lists its source, date and coverage.",
            "Know whether each record describes a person or is summarized for an area.",
        ],
        "valid_alternatives": [
            "If comparable geographic information is unavailable, report the supported non-spatial result instead of assigning records to guessed places.",
            "When place is relevant but precise boundaries are unavailable, describe the limits and use carefully sourced qualitative place evidence.",
        ],
        "complements": [
            "Spatial patterns, place and scale help choose a meaningful unit for the question.",
            "Research-data stewardship helps record source, date, access and permitted use.",
            "A geographic information system (GIS) organizes and displays location-linked data; GeoPandas is Python software for matching social records with map areas. Official census or survey notes can explain area codes and coverage.",
        ],
    },
    ANALYSIS: {
        "meaning": "Spatial analysis uses maps and calculations to examine whether and how a social measure changes by location, distance, area boundaries or neighbouring places. For example, it can compare unemployment rates across local government areas, measure distance to clinics, or test whether nearby areas have similar values. A spatial statistic is a number calculated from location data to summarize a pattern; it does not explain its cause.",
        "plain_language_meaning": "Spatial analysis uses maps and calculations to examine whether and how a social measure changes by location, distance, area boundaries or neighbouring places. For example, it can compare unemployment rates across local government areas, measure distance to clinics, or test whether nearby areas have similar values. A spatial statistic is a number calculated from location data to summarize a pattern; it does not explain its cause.",
        "why_it_matters": "It can show whether access to services, population measures or another social condition varies across places, and whether nearby areas have similar or different values.",
        "field_context": "In Human Geography and Population Studies, the spatial question determines the operation: compare area rates, measure distance to a service, or test whether a value clusters among neighbouring areas. The selected unit and data quality shape the result.",
        "contextual_use": "Choose this optional method when location, distance, boundaries or neighbours are central to the question. Check the data and geographic units first, then choose a map or calculation that answers it. For a shaded-area map, use a rate-such as unemployed people per working-age population-when area populations differ; use a table or bar chart when that compares the places more clearly.",
        "learner_output": "A map or table stating the question, area unit, period, source and calculation. If using a rate, show the count and population it is divided by; note missing areas and uncertain comparisons.",
        "limitations": [
            "A map or spatial statistic can describe an association; it does not show that location caused the outcome.",
            "Results can change when boundaries, time periods, rate definitions or rules for neighbouring areas change.",
            "A clear map cannot correct missing or mismatched data, and an area result should not be treated as an individual result.",
        ],
        "prerequisites": [
            "A question where location, distance, area or neighbouring places matter.",
            "A check of data source, date, coverage and geographic units before interpreting mapped comparisons.",
            "Basic understanding of counts and rates when comparing areas of different sizes or populations.",
        ],
        "valid_alternatives": [
            "Use a table or bar chart when the goal is to compare a small number of places and a map adds no useful geographic information.",
            "Use interviews, fieldwork or service-record analysis when the question concerns experience or processes rather than a spatial pattern.",
            "A geographic information system (GIS), software for analyzing and displaying location-linked data, can prepare and show a map. GIS is optional; the method should fit the question.",
        ],
        "complements": [
            "GeoDa supports interactive maps and selected clustering checks; GeoPandas supports repeatable Python joins and map-shape operations; PySAL esda calculates selected spatial-association statistics in Python. They do different jobs and can be combined.",
            "Descriptive statistics help check the values being mapped; population and social theory help interpret why a pattern might matter.",
            "Map communication makes the measure, areas, missing places and limits clear to readers.",
        ],
    },
    COMMUNICATION: {
        "meaning": "Explain what a spatial map or table shows: which places differ, by how much, for which period and measure, and what the result cannot tell us. Name the geographic unit, any missing places and relevant uncertainty so readers can judge the comparison.",
        "plain_language_meaning": "Explain what a spatial map or table shows: which places differ, by how much, for which period and measure, and what the result cannot tell us. Name the geographic unit, any missing places and relevant uncertainty so readers can judge the comparison.",
        "why_it_matters": "A colourful map can make a weak comparison look certain. Naming the measure, place unit and limits helps readers avoid treating a visible pattern as its cause or as the experience of every person there.",
        "field_context": "For a Human Geography or Population Studies report, connect the map to the population and place-based question. Explain whether values are counts or rates, what areas are missing, and which other explanations remain possible.",
        "contextual_use": "Use this optional skill after a map, table or spatial statistic-a number calculated from location data to describe a pattern. Describe the result first, then state the period, geographic unit, measure and which places or records are missing. Separate observed differences from possible explanations; use a table or chart if it makes the comparison clearer.",
        "learner_output": "A short map caption or report paragraph stating the question, measure, geographic unit, period, main pattern, missing places or uncertainty, and at least one explanation the analysis cannot distinguish.",
        "limitations": [
            "Clear writing cannot make an invalid measure or incomparable data valid.",
            "A cluster or map pattern does not identify its cause without a design and evidence that support that claim.",
            "Area-level results do not automatically represent each resident, and a map may omit places with unavailable data.",
        ],
        "prerequisites": [
            "A map, calculated location measure or table with its source and geographic unit recorded.",
            "Be able to check how well the evidence supports a conclusion and separate an observed result from an explanation.",
        ],
        "valid_alternatives": [
            "Use a labelled table or bar chart when it gives a more direct comparison than a map.",
            "Use a text-only account of the available evidence when map coverage or data quality is too weak to support a spatial claim.",
        ],
        "complements": [
            "Spatial analysis supplies the result to explain; evidence checking helps separate observation from interpretation.",
            "A geographic information system (GIS), a computer system for analyzing and displaying location-linked information, can prepare or show a map. The author still explains the measure, geographic unit and limits.",
            "Audience-focused writing makes the conclusion readable without removing uncertainty or other possible explanations.",
        ],
    },
    GEODA: {
        "meaning": "GeoDa is a free desktop program for interactive maps and spatial-data exploration. Its global Moran's I summarizes whether similar values occur in neighbouring areas across the whole study area. Local Indicators of Spatial Association (LISA) check individual areas for groups of nearby places with similar values or a place unlike nearby areas; Local Moran's I is one such measure. Both require a stated neighbour rule.",
        "plain_language_meaning": "GeoDa is a free desktop program for interactive maps and spatial-data exploration. Its global Moran's I summarizes whether similar values occur in neighbouring areas across the whole study area. Local Indicators of Spatial Association (LISA) check individual areas for groups of nearby places with similar values or a place unlike nearby areas; Local Moran's I is one such measure. Both require a stated neighbour rule.",
        "why_it_matters": "Menus and linked maps let you explore these patterns without writing a program. The result still depends on the measure and neighbour rule you choose, so record both.",
        "field_context": "For population or social measures summarized by area, GeoDa can map the values and check whether similar values cluster across the study area or around particular areas.",
        "contextual_use": "Use GeoDa when the question asks whether values for population, services or social conditions cluster by area. Select the measure and neighbour rule, inspect the map and statistic, and compare the result with the data and study plan. A cluster is a pattern to investigate, not an explanation of why it occurred.",
        "learner_output": "A saved GeoDa project or analysis note listing the measure, areas compared, neighbour rule, map, chosen statistic and a cautious interpretation that does not claim cause.",
        "limitations": [
            "A cluster or association does not explain why it exists or prove that one condition caused another.",
            "Results depend on the measure, area boundaries and rule for deciding which places are neighbours.",
            "GeoDa is not a general program for cleaning or joining every data table; source files may need preparation in another tool first.",
        ],
        "prerequisites": [
            "A place-based question and a measure linked to location points, such as clinic sites, or to areas, such as population by local government area.",
            "Know that the neighbour rule defines which areas the analysis compares with each other.",
        ],
        "valid_alternatives": [
            "PySAL esda calculates selected global and local spatial statistics in Python, a programming language; it suits a code-based analysis that can be saved and repeated.",
            "QGIS or ArcGIS are geographic information systems for preparing and displaying map data. They can complement GeoDa; their general mapping tools do not provide exactly the same focused clustering workflow.",
            "A table or non-spatial analysis is better when the question does not depend on place or neighbouring areas.",
        ],
        "complements": [
            "A neighbour rule explains which areas contribute to each Moran statistic; report the rule because a different choice can change the result.",
            "GeoPandas can match social records with map areas before an analysis; it does not replace GeoDa's interactive clustering checks.",
            "A map-communication skill helps report the measure, geographic unit and limits without overclaiming.",
        ],
    },
    GEOPANDAS: {
        "meaning": "GeoPandas is a set of tools for Python, a programming language, that lets data tables carry map shapes alongside social data. It can read and save map files, match a record to the area it falls inside, combine or trim map shapes, and save the steps as computer instructions that can be checked and repeated.",
        "plain_language_meaning": "GeoPandas is a set of tools for Python, a programming language, that lets data tables carry map shapes alongside social data. It can read and save map files, match a record to the area it falls inside, combine or trim map shapes, and save the steps as computer instructions that can be checked and repeated.",
        "why_it_matters": "Matching a survey, population or service record to the area it falls inside connects social information with the right boundaries. A saved set of instructions makes these preparation steps easier to repeat and review.",
        "field_context": "In Human Geography and Population Studies, GeoPandas can match population, service or social-condition records with local boundary files before mapping or comparing places.",
        "contextual_use": "Use GeoPandas when map-data preparation needs to be repeated in Python-for example, matching a population table to local government boundaries. A coordinate is a number that marks a location; check the map's coordinate system, the rules linking those numbers to Earth, before combining data or measuring distance and area.",
        "learner_output": "A saved Python analysis showing its data sources, coordinate system, record-to-area matches, unmatched places, map-shape operations and resulting map-data file or comparison table.",
        "limitations": [
            "GeoPandas requires Python coding and does not provide the same menu-based workflow as QGIS, ArcGIS or GeoDa.",
            "It prepares and changes map data; to test whether neighboring places have similar values, use a method such as PySAL esda.",
            "Distance or area calculations need a projection-a way to show part of Earth's curved surface on a flat map-chosen for the study area. A poor choice can distort measurements.",
        ],
        "prerequisites": [
            "Basic Python data handling and map files with area definitions that match the social records.",
            "Know what a coordinate system is and check that the source boundaries and records refer to comparable places.",
        ],
        "valid_alternatives": [
            "QGIS or ArcGIS provide menu-based geographic information systems (GIS) for loading, matching and mapping spatial data.",
            "GeoDa can explore selected area patterns after data are prepared; it does not replace GeoPandas for every table or map-shape operation.",
            "Use a non-spatial table or chart when geography is not needed to answer the question.",
        ],
        "complements": [
            "PySAL esda calculates selected spatial-association statistics from prepared map data; GeoPandas prepares and matches the data but does not provide those tests.",
            "GeoDa provides interactive maps and selected clustering checks using prepared area values.",
            "Coordinate-system and source checks help prevent incorrect record-to-area matches or distance and area measurements.",
        ],
    },
    ESDA: {
        "meaning": "PySAL esda provides spatial-analysis methods for Python, a programming language. Global Moran's I summarizes whether similar values occur among neighbours across the study area. Local Indicators of Spatial Association (LISA) check patterns around individual areas; Local Moran's I is one LISA measure. Each calculation requires a rule defining which places count as neighbours.",
        "plain_language_meaning": "PySAL esda provides spatial-analysis methods for Python, a programming language. Global Moran's I summarizes whether similar values occur among neighbours across the study area. Local Indicators of Spatial Association (LISA) check patterns around individual areas; Local Moran's I is one LISA measure. Each calculation requires a rule defining which places count as neighbours.",
        "why_it_matters": "The overall measure summarizes a pattern across the study area; the local measure points to particular areas for closer inspection. They answer different questions.",
        "field_context": "For social or population measures attached to areas, esda can test whether area values cluster or differ from nearby values in saved Python code whose steps can be checked and repeated.",
        "contextual_use": "Use esda after preparing comparable area data and deciding which places count as neighbours. Choose a global measure for the overall pattern or a local one to inspect specific areas. If using permutations-repeatedly reshuffling values to compare the observed pattern with random arrangements-record the settings and how you handle chance findings from testing many areas.",
        "learner_output": "A saved Python analysis recording the measure, areas compared, neighbour rule, statistic, any reshuffling settings, results and a cautious interpretation of local findings.",
        "limitations": [
            "Exploratory clusters identify patterns to investigate; they do not explain causes or establish that a place is exceptional in every context.",
            "Results can change with the neighbour rule, area boundaries, data quality and checking choices.",
            "Testing many areas can produce chance findings; report how you checked or accounted for them.",
            "esda does not itself clean or match every map dataset, and it requires Python coding.",
        ],
        "prerequisites": [
            "Python basics and a social or population measure attached to comparable map areas.",
            "A justified neighbour rule and an understanding that overall and local measures answer different questions.",
        ],
        "valid_alternatives": [
            "GeoDa offers interactive maps and overlapping global or local Moran checks; choose it for menu-based exploration, while esda suits a saved Python-code workflow.",
            "Use GeoPandas to match records with areas or prepare map shapes; it does not replace esda's spatial-association statistics.",
            "A descriptive table or non-spatial model is preferable if neighbouring places are not part of the question.",
        ],
        "complements": [
            "GeoPandas can match records to areas and prepare map data for esda.",
            "Source and scale checks help ensure the area values are comparable.",
            "GeoDa can provide interactive maps for selected clustering checks; using both tools does not guarantee identical settings or results.",
        ],
    },
}

TASK_EXPLANATIONS = {
    f"area-task:d078-human-geography-population-spatial-patterns|{CONCEPTS}": "When the question depends on where people, services or social conditions are located, this optional starting item helps you decide which places and scale to compare. Name the population and geographic unit; if location is irrelevant to the question, skip spatial analysis.",
    f"area-task:d078-human-geography-population-spatial-patterns|{PROVENANCE}": "Use this optional check when the task uses mapped or area-level data: confirm that the sources cover compatible places, boundary versions and dates before interpreting a pattern. Metadata helps reveal mismatches; it cannot repair missing or biased data.",
    f"area-task:d078-human-geography-population-spatial-patterns|{ANALYSIS}": "Choose this conditional method when location, distance, boundaries or neighbouring areas are part of the question. Match the map or calculation to that question, use suitable rates when comparing differently sized populations, and do not treat a spatial pattern as proof of cause.",
    f"area-task:d078-human-geography-population-spatial-patterns|{COMMUNICATION}": "After a spatial comparison, use this optional skill to state what differs, by which measure, unit and period, and which places or data are missing. Separate the observed pattern from possible explanations; use a table or chart if it communicates the comparison more clearly.",
}

OTHER_EDGE_EXPLANATIONS = {
    "area-sequence:direct-area-order:13-workflow": "First learn what spatial analysis can answer; then use this focused check to judge whether the data and geographic units support that analysis. Record the source, date, coverage, boundary version and area unit before interpreting a mapped result. You may learn the two together, and this is an optional workflow link rather than a progression gate.",
    "role-tool-alternative:role-d078-22-geographer:d078-tool-geoda:d078-tool-geopandas": "For a geographer comparing population or social conditions across places, GeoDa offers an interactive workspace for maps and exploratory spatial statistics, while GeoPandas provides scripted Python joins and geometry operations. They can support different steps of the same study; choose by the task and workflow, not as interchangeable software.",
    "role-tool-alternative:role-d078-22-geographer:d078-tool-geoda:d078-tool-pysal-esda": "For exploratory spatial clustering, GeoDa and PySAL esda overlap on selected global and local spatial-association statistics. GeoDa is an interactive desktop workflow; esda runs in Python and records the analysis in code. Both require a justified neighbour rule, and neither establishes a cause.",
    "role-tool-alternative:role-d078-22-geographer:d078-tool-pysal-esda:d078-tool-geoda": "For a geographer checking area-level clusters, PySAL esda calculates selected global or local spatial statistics in Python; GeoDa offers a graphical workspace for overlapping Moran analyses and maps. Choose code-based reproducibility or interactive exploration for the immediate task; results still depend on the same data and neighbour choices.",
}

SOURCE_IDS_BY_ITEM = {
    CONCEPTS: ["src:d078-ons-choropleth-guidance-2026-12-12"],
    PROVENANCE: ["src:d078-ons-choropleth-guidance-2026-12-12", "src:d078-geopandas-geodataframe-reference-2026-12-12", "src:d078-geopandas-projections-2026-12-12"],
    ANALYSIS: ["src:d078-ons-choropleth-guidance-2026-12-12", "src:d078-geoda-exploring-spatial-data-2026-12-12", "src:d078-geopandas-geodataframe-reference-2026-12-12", "src:d078-pysal-esda-guide-2026-12-12", "src:d078-usgs-geographic-information-system"],
    COMMUNICATION: ["src:d078-ons-choropleth-guidance-2026-12-12", "src:d078-geoda-exploring-spatial-data-2026-12-12"],
    GEODA: ["src:d078-geoda-exploring-spatial-data-2026-12-12", "src:d078-anselin-lisa-1995", "src:d078-geoda-glossary-2026-12-12"],
    GEOPANDAS: ["src:d078-geopandas-geodataframe-reference-2026-12-12", "src:d078-geopandas-projections-2026-12-12", "src:d078-usgs-geographic-information-system"],
    ESDA: ["src:d078-pysal-esda-guide-2026-12-12", "src:d078-anselin-lisa-1995", "src:d078-geoda-glossary-2026-12-12"],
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
        if edge.get("id") in OTHER_EDGE_EXPLANATIONS or f"{edge.get('source')}|{edge.get('target')}" in TASK_EXPLANATIONS:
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
        raise AssertionError("Protected graph fields changed since the first Batch 14 application")
    original_item_fields = {row["node_id"]: row["fields_before"] for row in (previous_report or {}).get("items", [])}
    original_edge_explanations = {row["edge_id"]: row["old_explanation"] for row in (previous_report or {}).get("edges", [])}
    original_context_explanations = {
        f"{row['task_family_id']}|{row['node_id']}": row["old_explanation"]
        for row in (previous_report or {}).get("embedded_task_contexts", [])
    }
    nodes = {node["id"]: node for node in graph["nodes"]}
    if set(COPY) - set(nodes):
        raise ValueError(f"Missing copy nodes: {sorted(set(COPY) - set(nodes))}")
    registry = graph.setdefault("external_source_registry", {})
    for source_id, source in SOURCES.items():
        existing = registry.get(source_id)
        if existing and {k: v for k, v in existing.items() if k != "accessed"} != {k: v for k, v in source.items() if k != "accessed"}:
            old_without_title = {k: v for k, v in existing.items() if k not in {"accessed", "title"}}
            new_without_title = {k: v for k, v in source.items() if k not in {"accessed", "title"}}
            if source_id != "src:d078-usgs-geographic-information-system" or old_without_title != new_without_title:
                raise ValueError(f"Conflicting source record: {source_id}")
        registry[source_id] = source

    expected_lanes = {
        CONCEPTS: "useful_optional",
        PROVENANCE: "conditional",
        ANALYSIS: "conditional",
        COMMUNICATION: "conditional",
        GEODA: "optional",
        GEOPANDAS: "optional",
        ESDA: "optional",
    }
    item_rows = []
    for node_id, fields in COPY.items():
        node = nodes[node_id]
        if node.get("area_id") != AREA:
            raise AssertionError(f"Unexpected ownership on {node_id}: {node.get('area_id')}")
        if node.get("requirement_lane") != expected_lanes[node_id] or node.get("blocking_policy") != "never" or node.get("skippable") is not True:
            raise AssertionError(f"Unexpected lane/blocking state on {node_id}")
        if node.get("student_visible") is not True:
            raise AssertionError(f"Expected student-visible item: {node_id}")
        if node_id in {CONCEPTS, PROVENANCE, ANALYSIS, COMMUNICATION} and node.get("student_selectable") is not True:
            raise AssertionError(f"Expected selectable area item: {node_id}")
        if node_id in {GEODA, GEOPANDAS, ESDA} and node.get("display_readiness") != "clickable_when_projected":
            raise AssertionError(f"Expected previously resolved tool option: {node_id}")
        old_fields = copy.deepcopy(original_item_fields.get(node_id, {field: node.get(field) for field in fields}))
        for field, value in fields.items():
            node[field] = copy.deepcopy(value)
        refs = [{"id": sid, "title": registry[sid]["title"], "url": registry[sid]["url"], "locator": registry[sid]["locator"], "source_role": "area_item_evidence"} for sid in SOURCE_IDS_BY_ITEM[node_id]]
        for collection_name in ("evidence", "source_references"):
            collection = node.setdefault(collection_name, [])
            for ref in refs:
                key = (ref["id"], ref["url"], ref["locator"])
                matches = [cur for cur in collection if isinstance(cur, dict) and (cur.get("id"), cur.get("url"), cur.get("locator")) == key]
                if matches:
                    for current in matches:
                        current["title"] = ref["title"]
                        current["source_role"] = ref["source_role"]
                else:
                    collection.append(copy.deepcopy(ref))
        item_rows.append({"node_id": node_id, "item_type": node.get("item_type"), "area_id": node["area_id"], "requirement_lane": node["requirement_lane"], "fields_before": old_fields, "fields_after": copy.deepcopy(fields), "added_source_ids": SOURCE_IDS_BY_ITEM[node_id]})

    edge_rows = []
    seen_task_pairs = set()
    seen_edge_ids = set()
    for edge in graph["edges"]:
        pair = f"{edge.get('source')}|{edge.get('target')}"
        if pair in TASK_EXPLANATIONS:
            if edge.get("relationship") != "task_has_area_learning_item":
                raise AssertionError(f"Unexpected task relationship: {edge.get('id')} / {edge.get('relationship')}")
            explanation = TASK_EXPLANATIONS[pair]
            edge_rows.append({"edge_id": edge["id"], "source": edge["source"], "target": edge["target"], "relationship": edge["relationship"], "edge_scope": "task_context", "old_explanation": original_edge_explanations.get(edge["id"], edge.get("explanation")), "new_explanation": explanation})
            edge["explanation"] = explanation
            seen_task_pairs.add(pair)
            seen_edge_ids.add(edge["id"])
        if edge.get("id") in OTHER_EDGE_EXPLANATIONS:
            expected = "builds_on" if edge["id"].startswith("area-sequence:") else "tool_alternative_for_role_task"
            if edge.get("relationship") != expected:
                raise AssertionError(f"Unexpected preserved relationship type: {edge['id']} / {edge.get('relationship')}")
            edge_rows.append({"edge_id": edge["id"], "source": edge.get("source"), "target": edge.get("target"), "relationship": edge["relationship"], "edge_scope": "sequence_or_tool_comparison", "old_explanation": original_edge_explanations.get(edge["id"], edge.get("explanation")), "new_explanation": OTHER_EDGE_EXPLANATIONS[edge["id"]]})
            edge["explanation"] = OTHER_EDGE_EXPLANATIONS[edge["id"]]
            seen_edge_ids.add(edge["id"])
    if seen_task_pairs != set(TASK_EXPLANATIONS):
        raise AssertionError(f"Missing or duplicate task links: {sorted(set(TASK_EXPLANATIONS) - seen_task_pairs)}")
    if {row["edge_id"] for row in edge_rows} != seen_edge_ids or seen_edge_ids != set(OTHER_EDGE_EXPLANATIONS) | {e["id"] for e in graph["edges"] if f"{e.get('source')}|{e.get('target')}" in TASK_EXPLANATIONS}:
        raise AssertionError("Not all expected task, sequence or tool-comparison edges were updated")
    if len(edge_rows) != 8:
        raise AssertionError(f"Expected eight edge explanations, found {len(edge_rows)}")

    embedded_rows = []
    for node_id in (CONCEPTS, PROVENANCE, ANALYSIS, COMMUNICATION):
        found = 0
        for context in nodes[node_id].get("area_task_contexts", []) or []:
            pair = f"{context.get('task_family_id')}|{node_id}"
            if pair in TASK_EXPLANATIONS:
                embedded_rows.append({"node_id": node_id, "task_family_id": context["task_family_id"], "old_explanation": original_context_explanations.get(pair, context.get("explanation")), "new_explanation": TASK_EXPLANATIONS[pair]})
                context["explanation"] = TASK_EXPLANATIONS[pair]
                found += 1
        if found != 1:
            raise AssertionError(f"Expected one embedded task context for {node_id}, found {found}")

    after = protected_snapshot(graph)
    if before != after:
        raise AssertionError("A field outside item copy/source/task/sequence/comparison explanation scope changed")
    graph_bytes = (json.dumps(graph, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    write_atomic(GRAPH, graph_bytes)
    write_atomic(GRAPH_GZ, gzip.compress(graph_bytes, mtime=0))
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise AssertionError("Compressed graph differs from canonical JSON")

    report = {
        "as_of": AS_OF,
        "status": "applied_copy_and_existing_relationship_explanation_repair",
        "scope": "Four existing selectable Human Geography and Population Studies spatial learning items, three existing optional spatial tool choices, four task-link explanations and embedded contexts, one approved workflow explanation, and three reviewed tool-comparison explanations. Item lanes, ownership, edges, routes and sequence topology remain unchanged.",
        "source_search": {
            "queries": [
                "Office for National Statistics choropleth maps rates geographic level and alternatives official guidance",
                "GeoDa Center official tour spatial weights global Moran local Moran exploratory spatial data analysis",
                "GeoPandas official GeoDataFrame reference CRS spatial joins overlay clipping",
                "PySAL esda official guide global local spatial autocorrelation weights permutation inference",
                "Anselin 1995 Local Indicators of Spatial Association LISA original definition",
                "GeoDa Center glossary neighbor weights permutations and projection",
                "U.S. Geological Survey geographic information system GIS definition",
                "GeoPandas official projections coordinate reference systems and map measurement",
            ],
            "source_ids": list(SOURCES),
            "limits": "The ONS page is UK official-statistics mapping guidance and supports general display considerations, not every method rule. GeoDa, GeoPandas and esda have distinct capabilities; they are not interchangeable. Spatial association is not causal evidence, and results depend on data, units, boundaries, weights and statistical choices.",
        },
        "counts": {"item_nodes_rewritten": len(item_rows), "task_edge_explanations_rewritten": len(TASK_EXPLANATIONS), "embedded_task_contexts_rewritten": len(embedded_rows), "sequence_and_tool_comparison_explanations_rewritten": len(OTHER_EDGE_EXPLANATIONS), "total_edge_explanations_rewritten": len(edge_rows), "source_records_added": len(SOURCES)},
        "items": item_rows,
        "edges": edge_rows,
        "embedded_task_contexts": embedded_rows,
        "protected_graph_hash_before": before,
        "protected_graph_hash_after": after,
        "artifacts": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT))],
        "rendered_review": "Not performed; data projection and structural checks do not prove rendered acceptance or learner comprehension.",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lines = [
        "# D078 Area Context Copy Repair - Batch 14",
        "",
        f"**As of:** {AS_OF}  ",
        "**Status:** Applied copy and existing-relationship explanation repair; rendered and learner review remain open.",
        "",
        "## Scope and changes",
        "",
        "Rewrote four Human Geography and Population Studies learning items about spatial thinking, source/unit/scale checks, spatial analysis, and explaining mapped patterns. Added distinct student-facing explanations for three existing optional tools: GeoDa for interactive exploratory spatial statistics, GeoPandas for scripted joins and geometry operations, and PySAL esda for Python-based exploratory spatial statistics. The items define technical words at first use and tie examples and outputs to population, services, area boundaries and social conditions.",
        "",
        "Rewrote the four existing task links and embedded task contexts to show where each option fits in the work. Clarified the existing method-to-data-check workflow and the three existing GeoDa/GeoPandas/esda comparison links. The comparison copy explains their overlap and different jobs. No node, item type, ownership, requirement lane, selectability, edge, relationship type, route, alternative topology or sequence order changed. Every affected learning item and tool remains skippable and non-blocking.",
        "",
        "## Sources checked",
        "",
        "- [Office for National Statistics, Choropleth maps](https://service-manual.ons.gov.uk/data-visualisation/chart-types/choropleth-maps) — rate mapping, geographic level, and alternative chart choice; treated as practical official-statistics guidance rather than a universal method rule.",
        "- [GeoDa Center, GeoDa: An Introduction to Spatial Data Science](https://geodacenter.github.io/docs/Geoda_tour.pdf) — spatial weights, global and local Moran analysis, and exploratory maps.",
        "- [GeoPandas, GeoDataFrame reference](https://geopandas.org/en/stable/docs/reference/geodataframe.html) — geometry-aware Python tables, coordinate reference systems, spatial joins and overlay operations.",
        "- [PySAL, esda user guide](https://pysal.org/esda/stable/user-guide/index.html) — global and local spatial statistics, weights and permutation inference.",
        "- [Anselin (1995), Local Indicators of Spatial Association - LISA](https://onlinelibrary.wiley.com/doi/10.1111/j.1538-4632.1995.tb00338.x/full) - defines the LISA family and explains local statistics such as Local Moran.",
        "- [GeoDa glossary](https://geodacenter.github.io/glossary/) - spatial weights, random reshuffling/permutations, LISA and map projections.",
        "- [U.S. Geological Survey, Geographic information system definition](https://www.usgs.gov/faqs/what-a-geographic-information-system-gis) - defines GIS as a computer system for analyzing and displaying location-linked information.",
        "- [GeoPandas, Projections](https://geopandas.org/en/stable/projections.html) - coordinate reference systems and how map projections represent Earth's curved surface.",
        "",
        "## What was already correct",
        "",
        "- The four learning items were already assigned to the right Human Geography and Population Studies area and were individually selectable, skippable and non-blocking.",
        "- Existing tool-item links already distinguished GeoDa's clustering exploration, GeoPandas joins/layer combinations, and esda's reproducible statistics. Those explanations and comparison topology were retained.",
        "- The sequence edge already represented the method concept followed by a focused data-check workflow; its explanation was clarified without changing direction or order.",
        "",
        "## Validation and limits",
        "",
        f"- {len(item_rows)} item/tool records, {len(TASK_EXPLANATIONS)} task-edge explanations, {len(embedded_rows)} embedded contexts, {len(OTHER_EDGE_EXPLANATIONS)} workflow/comparison explanations and {len(SOURCES)} source records were updated or added.",
        "- Protected-field hash matched; canonical graph JSON and gzip round-trip matched.",
        "- The runtime projection and rendered desktop/mobile acceptance remain separate checks; no browser rendering or learner-comprehension claim is made.",
        "",
        f"Before/after copy and relationship text are recorded in `{REPORT.relative_to(ROOT)}`.",
    ]
    REPORT_MD.parent.mkdir(parents=True, exist_ok=True)
    REPORT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"items": len(item_rows), "task_edges": len(TASK_EXPLANATIONS), "embedded_contexts": len(embedded_rows), "other_edges": len(OTHER_EDGE_EXPLANATIONS), "sources": len(SOURCES), "protected_hash_match": before == after, "gzip_round_trip": True, "report": str(REPORT.relative_to(ROOT))}, ensure_ascii=False))


if __name__ == "__main__":
    main()
