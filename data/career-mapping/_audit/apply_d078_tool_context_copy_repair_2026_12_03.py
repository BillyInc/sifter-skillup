"""Add source-backed, tool-specific D078 explanations without changing routes.

The overlay updates tool meanings, use-in-context copy, learner outputs and
source references on domain, area and role records. It deliberately leaves all
alternative/comparison fields, relationships, ownership, requirement lanes,
selection behavior and route topology untouched.
"""
from __future__ import annotations

import copy
import gzip
import hashlib
import json
import os
import shutil
import tempfile
from collections import Counter
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[3]
GRAPH = ROOT / "data/career-mapping/_audit/D078_METHOD_AREA_ROLE_ROUTE_GRAPH_2026_10_19.json"
GRAPH_GZ = GRAPH.with_suffix(GRAPH.suffix + ".gz")
UI = ROOT / "src/data/d078MethodAwareUiData.json"
REPORT = ROOT / "data/career-mapping/_audit/D078_TOOL_CONTEXT_COPY_REPAIR_2026_12_03.json"
AS_OF = "2026-12-03"


def source(title: str, publisher: str, url: str, locator: str, supports: str, limits: str) -> dict[str, str]:
    return {
        "title": title,
        "publisher": publisher,
        "url": url,
        "locator": locator,
        "supports": supports,
        "limits": limits,
        "accessed_on": AS_OF,
    }


SOURCE_RECORDS: dict[str, dict[str, str]] = {
    "src:d078-tool-atlasti-2026-12-03": source("How to code your data in ATLAS.ti", "ATLAS.ti Help", "https://atlastihelp.helpscoutdocs.com/article/718-how-to-code-your-data-in-atlas-ti-a-beginners-guide", "Key takeaways and coding workflow: mark meaningful data segments as quotations and attach researcher-defined codes; optional AI suggestions still require human review.", "ATLAS.ti can organize, code, retrieve and review selected qualitative passages and related notes.", "Software features do not select a valid qualitative method, establish a code's meaning, or replace researcher interpretation."),
    "src:d078-tool-casevo-2026-12-03": source("Casevo project README and tutorial", "Casevo project", "https://github.com/rgCASS/casevo", "README overview and social-simulation tutorial; read with the framework paper at https://arxiv.org/abs/2412.19498.", "Casevo is a Python framework for networked social simulation with LLM-enabled agents; it can run specified interaction rules and collect model outputs.", "The repository/paper describe an experimental simulation framework, not a validated general forecasting method; do not infer real human behaviour from a simulation alone."),
    "src:d078-tool-dedoose-2026-12-03": source("Coding Media", "Dedoose Learning Center", "https://helpdesk.dedoose.com/hc/en-us/articles/14048874863885-Coding-Media", "Instructions for selecting excerpts from text, audio or video and applying codes; see also Create Codes at https://helpdesk.dedoose.com/hc/en-us/articles/13951779530381-Create-Codes.", "Dedoose can attach researcher-defined codes to selected material and organize excerpts with case descriptors for qualitative or mixed-method review.", "The software does not define the study's coding method or validate an interpretation; access and data-protection suitability depend on the project and licence."),
    "src:d078-tool-eviews-2026-12-03": source("Time Series Regression", "EViews Help", "https://www.eviews.com/help/content/timeser-Time_Series_Regression.html", "Sections on ARMA, ARIMA and ARFIMA specifications and associated diagnostics.", "EViews supports time-series regression, model diagnostics and forecasting workflows.", "A forecast depends on model specification, data frequency and validation; it does not establish a causal effect. EViews is commercial software."),
    "src:d078-tool-excel-2026-12-03": source("Overview of PivotTables and PivotCharts", "Microsoft Support", "https://support.microsoft.com/en-us/excel/overview-of-pivottables-and-pivotcharts", "PivotTables are described as an interactive way to summarize and analyze data by arranging, filtering and grouping fields.", "Excel can inspect, filter, summarize and chart tabular research data, including with PivotTables.", "A spreadsheet does not establish data quality, representativeness, measurement validity or the suitability of an inferential method."),
    "src:d078-tool-transformers-2026-12-03": source("Pipelines", "Hugging Face Transformers Documentation", "https://huggingface.co/docs/transformers/en/main_classes/pipelines", "Task pipelines include classification, named-entity recognition and other model inference tasks; outputs are task/model-specific labels, scores or structured predictions.", "Transformers can apply a selected pretrained or fine-tuned model to text for a defined prediction task.", "Model outputs are not validated social measurements by default; check language, domain, labels, licensing, privacy and performance against reviewed examples."),
    "src:d078-tool-igraph-2026-12-03": source("igraph: Network Analysis and Visualization", "R igraph project / CRAN", "https://cran.r-project.org/web/packages/igraph/", "Package overview and reference manual for constructing, analyzing, visualizing and generating graph data.", "R/igraph supports scripted creation and analysis of networks, including centrality and graph structure calculations.", "The package cannot determine whether recorded ties are complete or what a measure means in the social setting."),
    "src:d078-tool-jamovi-2026-12-03": source("Getting started", "jamovi Documentation", "https://docs.jamovi.org/", "Getting-started sections cover importing/updating data, analyses, the spreadsheet and combining jamovi with R.", "jamovi provides a free graphical workspace for managing variables and running selected statistical procedures.", "The interface does not choose the correct design or procedure; results still depend on measurement, assumptions and interpretation."),
    "src:d078-tool-jasp-2026-12-03": source("Features", "JASP", "https://jasp-stats.org/features/", "Official feature list includes t-tests, ANOVA, regression, frequencies, and other classical and Bayesian procedures.", "JASP provides a graphical interface for selected frequentist and Bayesian analyses and produces tables/plots for review.", "Availability of an analysis does not show that it fits a particular question, data type, design or assumptions."),
    "src:d078-tool-matplotlib-2026-12-03": source("Quick start guide", "Matplotlib Documentation", "https://matplotlib.org/stable/users/explain/quick_start.html", "Examples create figures and axes, plot data, label axes and add titles/legends.", "Matplotlib lets a researcher create labeled charts from data prepared in Python.", "A chart is only as sound as the data and visual choices behind it; avoid misleading scales and explain the comparison."),
    "src:d078-tool-maxqda-2026-12-03": source("About Codes and the Code System", "MAXQDA Help", "https://www.maxqda.com/help/codes-2/about-codes-and-the-code-system", "Explains assigning codes to selected document segments and organizing codes; mixed-method support is documented at https://www.maxqda.com/help/mixed-methods/general.", "MAXQDA can organize qualitative materials, code and retrieve passages, and support mixed-method displays.", "Software functions support analysis but do not choose or validate a research design or interpretation."),
    "src:d078-tool-mesa-2026-12-03": source("Getting started", "Mesa Documentation", "https://mesa.readthedocs.io/stable/getting_started.html", "First-model guidance introduces agents, model steps and data collection; overview at https://mesa.readthedocs.io/stable/overview.html.", "Mesa is a Python framework for specifying agents, interactions, repeated model runs and collected outputs.", "Simulation results describe what the chosen model rules produce; they do not predict real social outcomes without validation."),
    "src:d078-tool-netlogo-2026-12-03": source("What is NetLogo?", "NetLogo Documentation", "https://docs.netlogo.org/whatis.html", "Overview of an environment for programming agents and observing patterns generated by their interactions.", "NetLogo lets learners write or adapt agent rules, run simulations and inspect or record resulting patterns.", "A simulated pattern follows model rules and assumptions; it is not direct evidence of how real people behave."),
    "src:d078-tool-networkx-2026-12-03": source("Introduction", "NetworkX Documentation", "https://networkx.org/documentation/stable/reference/introduction.html", "Graph objects, import/export, graph algorithms and basic drawing; documentation states the package is not designed as a dedicated network drawing tool.", "NetworkX supports code-based graph construction, manipulation and network algorithms in Python.", "It requires basic programming and sound node/tie definitions; it is not a dedicated interactive network-visualization application."),
    "src:d078-tool-nltk-2026-12-03": source("Natural Language Toolkit", "NLTK Project", "https://www.nltk.org/", "Project overview lists corpora and libraries for tokenization, classification, stemming, tagging, parsing and related language-processing tasks.", "NLTK supports instructional and research text-processing workflows in Python.", "Choose appropriate language resources and validate outputs; processing choices change what is counted or classified."),
    "src:d078-tool-nvivo-2026-12-03": source("NVivo Desktop: Coding and codes", "Lumivero Help Center", "https://community.lumivero.com/s/article/NV15Win-Content-concepts-strategies-code-sources-manage-codes", "Describes manual/automatic coding, code structures, retrieving material, queries and codebooks, and says the software does not prescribe a methodology.", "NVivo organizes sources, attaches codes to selected passages, retrieves material and supports analytic memos and queries.", "Coding remains a methodological and interpretive decision; commercial access may depend on a licence or institution."),
    "src:d078-tool-odk-2026-12-03": source("Getting Started With ODK", "ODK Documentation", "https://docs.getodk.org/getting-started/", "Workflow covers form creation, offline mobile/web collection, synchronization, CSV export and use with analysis tools.", "ODK supports configurable digital forms and field collection, including offline capture and later synchronization.", "ODK implements a planned instrument; it does not determine the target population, sampling or question validity."),
    "src:d078-tool-pandas-2026-12-03": source("Getting started with pandas", "pandas Documentation", "https://pandas.pydata.org/pandas-docs/stable/getting_started/", "Introduces DataFrames, importing/exporting, filtering, summaries, joins, time series and text handling.", "pandas supports reproducible reading, cleaning, joining and summarizing of tabular research data in Python.", "It does not decide how missing values, definitions or records should be treated; document and validate each transformation."),
    "src:d078-tool-qualcoder-2026-12-03": source("Overview", "QualCoder Documentation", "https://qualcoder.org/doc/en/", "Project documentation describes a free/open-source desktop application for coding text, images, audio and video and writing memos.", "QualCoder supports researcher-led coding and retrieval across several qualitative media types.", "It is an analysis aid, not a substitute for a documented method; check collaboration and storage needs before using sensitive data."),
    "src:d078-tool-qualtrics-2026-12-03": source("Creating a Survey Project", "Qualtrics Support", "https://www.qualtrics.com/support/survey-platform/my-projects/creating-a-project/", "Describes survey project creation and survey builder; a survey project includes survey, distribution and response/report records.", "Qualtrics can build and distribute questionnaires and manage submitted responses.", "It is a collection platform, not a sampling design, validated instrument or analysis method; access and data terms vary."),
    "src:d078-tool-quanteda-2026-12-03": source("The Structure of quanteda", "quanteda Documentation", "https://quanteda.io/articles/design.html", "Describes a workflow from source files to a corpus, metadata, tokens and document-feature matrices.", "quanteda supports corpus management and quantitative text preparation/analysis in R.", "Tokenization, dictionaries, exclusions and feature choices affect results; test them against known examples and language context."),
    "src:d078-tool-mirt-2026-12-03": source("Multidimensional Item Response Theory", "CRAN package documentation", "https://cran.r-project.org/web/packages/mirt/", "Package description covers unidimensional/multidimensional IRT, item-factor models, multiple groups and differential item/test functioning.", "mirt fits item-response models to discrete assessment or questionnaire responses using R.", "Model fit, item design, sample adequacy and measurement invariance must be examined before interpreting latent scores or group differences."),
    "src:d078-tool-psych-2026-12-03": source("psych: Procedures for Psychological, Psychometric, and Personality Research", "CRAN package documentation", "https://cran.r-project.org/web/packages/psych/", "Package description lists scale construction, factor analysis, reliability, descriptive and related psychometric functions.", "R/psych supports selected scale, reliability and factor-analysis workflows.", "Reliability coefficients and factor solutions do not alone establish validity, dimensionality or fairness of a measure."),
    "src:d078-tool-sas-stat-2026-12-03": source("Overview of SAS/STAT Software", "SAS Help Center", "https://documentation.sas.com/doc/en/statug/latest/statug_intro_sect001.htm", "Official overview lists analysis of variance, categorical data, regression, psychometrics, survey and survival analysis, among other procedures.", "SAS/STAT implements a broad range of statistical procedures in a commercial statistical environment.", "Choose procedures to fit the data and study; software availability depends on licence and procedure access."),
    "src:d078-tool-gephi-2026-12-03": source("Gephi Quickstart", "Gephi Project", "https://gephi.org/quickstart/", "Quickstart imports a source/target edge table and guides visual exploration and analysis of a network.", "Gephi provides an interactive interface for exploring layouts and visual patterns in an imported network.", "A layout is not a statistical result; visual prominence does not establish influence or causation."),
    "src:d078-tool-spacy-2026-12-03": source("Linguistic Features", "spaCy Documentation", "https://spacy.io/usage/linguistic-features/", "Describes tokenization and model-produced part-of-speech, dependency and named-entity annotations.", "spaCy processes text into tokens and model annotations that can support a defined text-analysis workflow.", "Predicted labels depend on the selected language/model and are not direct evidence of social meaning; validate against reviewed examples."),
    "src:d078-tool-spss-2026-12-03": source("Crosstabs", "IBM Documentation", "https://www.ibm.com/docs/en/spss-statistics/31.0.0?topic=features-crosstabs", "Crosstabs forms two-way/multiway tables and provides tests/measures; the documentation notes data type and design conditions.", "SPSS supports selected descriptive, inferential and modelling procedures through menus and syntax.", "The user must choose a procedure that fits the design and check assumptions; features may require specific editions/options."),
    "src:d078-tool-ergm-2026-12-03": source("Introduction to Exponential-family Random Graph Models with ergm", "CRAN package documentation", "https://cran.r-project.org/web/packages/ergm/vignettes/ergm.html", "Vignette introduces ERGMs and the ergm package for statistical modeling of network data.", "Statnet ergm estimates and checks specified exponential-family random graph models.", "Model terms encode hypotheses about a defined network; convergence, fit and observed tie process need careful assessment."),
    "src:d078-tool-kobo-2026-12-03": source("Collecting data using web forms", "KoboToolbox Documentation", "https://support.kobotoolbox.org/data_through_webforms.html", "Official guide covers questionnaire deployment, browser/mobile collection, offline cached submissions and later synchronization.", "KoboToolbox supports digital forms and field responses through web forms or KoboCollect, including offline collection.", "It does not choose sampling, question wording or consent; test the form and collection mode before fieldwork."),
    "src:d078-tool-r-2026-12-03": source("An Introduction to R", "R Core Documentation", "https://www.stat.ethz.ch/R-manual/R-devel/doc/manual/R-intro.html", "Official introduction includes data handling, statistical models and graphics; stats package reference is at https://stat.ethz.ch/R-manual/R-devel/library/stats/html/00Index.html.", "R is a programming environment for data management, statistical analysis and graphics using scripts and packages.", "The learner must choose and justify methods, document package versions and check assumptions; R itself does not validate an analysis."),
    "src:d078-tool-stata-2026-12-03": source("Stata documentation", "StataCorp", "https://www.stata.com/features/documentation/", "Official documentation index links statistical, survey, panel, time-series, spatial and other reference manuals.", "Stata supports scripted and menu-driven statistical workflows with commands for data management, analysis and reporting.", "Procedure fit and assumptions remain the researcher's responsibility; software access is licensed."),
    "src:d078-tool-powerbi-2026-12-03": source("Overview of Power BI reports", "Microsoft Learn", "https://learn.microsoft.com/power-bi/create-reports/power-bi-reports-overview", "Describes interactive multi-page reports, visuals, filters, drill-through, workspaces and sharing options.", "Power BI connects data to a model and presents defined metrics in interactive reports or dashboards.", "Sharing and privacy depend on workspace, licence and data permissions; a dashboard does not establish why a pattern occurred."),
    "src:d078-tool-tableau-2026-12-03": source("Tableau Desktop and Web Authoring Help", "Tableau Help", "https://help.tableau.com/current/pro/desktop/en-us/default.htm", "Help topics cover connecting to data, building visualizations and creating dashboards.", "Tableau supports visual exploration and interactive dashboards for presenting data patterns.", "Tableau Public is public; do not upload identifiable or restricted research data there."),
    "src:d078-tool-geoda-2026-12-03": source("GeoDa: An Introduction to Spatial Data Science", "GeoDa Center", "https://geodacenter.github.io/", "Official overview describes a graphical interface for exploratory spatial data analysis, spatial autocorrelation and basic spatial regression on aggregate/point/polygon data, with stated scale limits.", "GeoDa is a point-and-click environment for mapping and exploring selected spatial patterns and spatial regression on suitable datasets.", "GeoDa is not a general-purpose geoprocessing code library; the center recommends aggregating very large data before analysis. Spatial association is not causal evidence."),
    "src:d078-tool-geopandas-2026-12-03": source("Merging data", "GeoPandas Documentation", "https://geopandas.org/en/stable/docs/user_guide/mergingdata.html", "Explains attribute joins and spatial joins; overlay/set operations are documented at https://geopandas.org/en/stable/docs/user_guide/set_operations.html.", "GeoPandas lets a Python user join tables to geographic features and overlay, clip or summarize vector layers in a scripted workflow.", "The user needs coding and correct coordinate reference systems; GeoPandas operations are planar and do not account for a third dimension."),
    "src:d078-tool-pysal-esda-2026-12-03": source("esda User Guide", "PySAL Documentation", "https://pysal.org/esda/stable/user-guide/index.html", "Guiding questions cover global spatial autocorrelation, local clusters/outliers, distance patterns, weights and permutation inference.", "PySAL esda is a Python library for calculating exploratory global/local spatial association and clustering statistics from spatial data.", "It does not prepare every spatial dataset or establish causal mechanisms; justify spatial weights and account for the exploratory/multiple-testing context."),
    "src:d078-tool-arcgis-spatial-analyst-2026-12-03": source("What is the ArcGIS Spatial Analyst extension?", "ArcGIS Pro Documentation", "https://pro.arcgis.com/en/pro-app/3.5/help/analysis/spatial-analyst/basics/what-is-the-arcgis-spatial-analyst-extension.htm", "Overview covers raster analysis, surface modeling, interpolation, suitability and hydrological workflows; it requires the Spatial Analyst licence.", "Spatial Analyst provides licensed raster-focused geoprocessing within ArcGIS Pro, including density and surface outputs.", "Do not imply all GIS work requires this extension; access is licensed and output depends on source resolution and parameter choices."),
    "src:d078-tool-limesurvey-2026-12-03": source("How to design a good survey", "LimeSurvey Manual", "https://www.limesurvey.org/manual/How_to_design_a_good_survey_%28guide%29/en", "Guidance addresses clear/non-leading wording, one idea per question, response formats and question order; question types are listed at https://www.limesurvey.org/manual/Question_types.", "LimeSurvey builds questionnaires from question types and can present them for online response collection.", "A platform cannot make a question unbiased or a sample representative; design and pilot the instrument separately."),
    "src:d078-tool-opensesame-2026-12-03": source("Logging and reading data files", "OpenSesame Documentation", "https://osdoc.cogsci.nl/4.1/manual/logging/", "A logger item must be inserted to save variables; the guide describes output files and reading/processing the resulting data.", "OpenSesame builds behavioral experiments from ordered trial components and can record selected response/condition variables when logging is configured.", "It does not log every variable automatically; test the logger and experiment on the intended device before data collection."),
    "src:d078-tool-psychopy-2026-12-03": source("Builder concepts", "PsychoPy Documentation", "https://psychopy.org/builder/concepts.html", "Routines/Flow sequence stimuli, timing and response components; timing documentation and output settings are linked from the manual.", "PsychoPy Builder/Coder constructs behavioral experiments, presents stimuli, records responses and can export trial-level data.", "Timing can vary by hardware, browser and configuration; pilot the actual deployment setup and inspect the recorded output."),
    "src:d078-tool-psytoolkit-2026-12-03": source("PsyToolkit", "PsyToolkit Project", "https://www.psytoolkit.org/", "Project provides tutorials, online experiments and questionnaire tools; survey library is at https://www.psytoolkit.org/survey-library/.", "PsyToolkit supports browser-based cognitive experiments and questionnaires with response capture.", "Check suitability, timing and data handling for the planned study; the platform does not validate an instrument or method."),
    "src:d078-tool-python-2026-12-03": source("The Python Tutorial", "Python Software Foundation", "https://docs.python.org/3/tutorial/", "Official tutorial covers core language constructs, data structures, files and modules.", "Python can be used to write custom data-processing or experimental workflows when the learner is ready to program.", "Python alone is not a survey platform or validated analysis; code, packages and outputs need review."),
    "src:d078-tool-taguette-2026-12-03": source("Getting started with Taguette", "Taguette Project", "https://www.taguette.org/getting-started.html", "Guide shows importing documents, creating tags/codes, highlighting passages and retrieving tagged excerpts.", "Taguette supports basic document-based qualitative coding through highlights and researcher-defined tags.", "It is a focused document-tagging tool, not a substitute for an analytic method or a general statistical/mixed-media platform."),
    "src:d078-tool-qgis-2026-12-03": source("QGIS Training Manual", "QGIS Project", "https://docs.qgis.org/3.40/en/docs/training_manual/", "Official training manual covers loading vector/raster data, coordinate reference systems, geoprocessing and map production.", "QGIS is a desktop GIS for preparing, analyzing and mapping geographic layers for place-based questions.", "Coordinate systems, boundary choice, scale and privacy affect maps; spatial association does not demonstrate causality."),
    "src:d078-tool-redcap-2026-12-03": source("REDCap technical overview", "REDCap Consortium", "https://projectredcap.org/wp-content/uploads/2025/01/REDCapTechnicalOverview.pdf", "Technical overview describes surveys/databases, permissions, authentication, logging/audit trails and local institutional hosting.", "REDCap supports institution-hosted research surveys and databases with access controls and audit features.", "Access is usually institution-dependent; approval, data governance and configuration must be confirmed with the host institution."),
    "src:d078-tool-jupyter-2026-12-03": source("Computational Notebook", "Jupyter Notebook Documentation", "https://github.com/jupyter/notebook/blob/main/docs/source/notebook.md", "Defines a shareable notebook as code, plain-language text, data and rich outputs such as tables and plots.", "A Jupyter notebook can keep analysis code, explanation, tables and charts together for review and reproduction.", "A notebook is only reproducible when dependencies, data access and execution state are documented; saved output can be stale relative to code."),
    "src:d078-tool-mediacloud-2026-12-03": source("Media Cloud Documentation", "Media Cloud", "https://www.mediacloud.org/documentation", "Documentation includes search/query guides, APIs, story records, source collections and language coverage.", "Media Cloud supports searches and counts over a defined collection of online news sources for media-coverage research.", "Coverage reflects the selected sources, languages, dates and platform archive; it is not a census of all news or public opinion."),
    "src:d078-tool-youtube-api-2026-12-03": source("Search: list", "Google for Developers", "https://developers.google.com/youtube/data/reference/rest/v3/search/list", "Search endpoint returns video, channel or playlist resources matched to query parameters; quotas and filters apply.", "YouTube Data API can retrieve defined public resource metadata for a bounded study of platform content or channels.", "Metadata availability, quota, terms, privacy and platform changes constrain the dataset; search results are not all platform content or audience opinion."),
    "src:d078-tool-opendronemap-2026-12-03": source("OpenDroneMap Tutorials", "OpenDroneMap Documentation", "https://docs.opendronemap.org/tutorials/", "Tutorials cover orthophotos and digital elevation products and explain that output quality depends on parameter settings.", "OpenDroneMap processes overlapping aerial images into georeferenced products such as orthophotos and elevation models.", "Accuracy depends on image overlap, camera/georeferencing and ground control; derived maps are not survey-grade without suitable control and checks."),
    "src:d078-tool-tropy-2026-12-03": source("Tropy Basics", "Tropy Documentation", "https://docs.tropy.org/", "Overview covers importing research-material photos, describing them with metadata templates, tagging, notes and export; explicitly distinguishes Tropy from a citation manager.", "Tropy organizes photographs of archival or field research materials with descriptions, tags and notes.", "It does not create bibliographic citations or replace an archive reference; preserve original identifiers and permissions."),
    "src:d078-tool-zotero-2026-12-03": source("The Basics", "Zotero Documentation", "https://www.zotero.org/support/quick_start_guide", "Quick-start covers capturing, organizing and citing bibliographic items; bibliography generation at https://www.zotero.org/support/creating_bibliographies.", "Zotero stores source metadata and attachments and helps create formatted citations and bibliographies.", "Check imported metadata and citation style; saving a reference does not establish that a source is credible or relevant."),
    "src:d078-tool-transkribus-2026-12-03": source("Recognise text", "Transkribus Developer Documentation", "https://docs.transkribus.org/processing/text-recognition", "Text-recognition output includes text and layout coordinates; model selection is based on script/language/material.", "Transkribus applies a selected handwriting/print recognition model to create a draft transcription linked to page regions.", "Recognition errors vary by script, language, condition and model; compare with the image and correct text before analysis."),
    "src:d078-tool-gramps-2026-12-03": source("Gramps 6.0 Wiki Manual", "Gramps Project", "https://gramps-project.org/wiki/index.php/Gramps_6.0_Wiki_Manual", "User manual describes a genealogy database; source/citation guidance at https://www.gramps-project.org/wiki/index.php/Sources.", "Gramps records people, families, events and citations in an evidence-linked family-history project.", "A family relationship should not be treated as established without cited supporting evidence; distinguish conflicting or uncertain records."),
    "src:d078-tool-familysearch-2026-12-03": source("Search the Catalog for records", "FamilySearch Help Center", "https://www.familysearch.org/en/help/helpcenter/article/how-do-i-search-the-catalog-for-records", "Catalog searches can use place, title, author, subject, surname and keywords; record access/indexing restrictions are shown.", "FamilySearch Catalog helps locate described genealogical records, books, images and collections by place or subject.", "A catalog entry is a finding aid, not proof of a family connection; some collections are restricted, offline or unindexed."),
}


# Copy edits for the 32 domain tools and two emerging visualization/report tools.
DOMAIN_COPY: dict[str, dict[str, Any]] = {
    "domain-item:d078-atlasti-tool": {"contextual_use": "Use ATLAS.ti when you need to mark selected passages in interviews, documents or media, attach researcher-defined codes, retrieve those passages later and keep analytic notes beside them.", "learner_output": "A small project with a documented codebook, coded public or fictional excerpts, retrieved passages and a memo explaining how they relate to the research question.", "limitations": ["The researcher defines and interprets codes; the software does not decide what a passage means or which qualitative method is valid."]},
    "domain-item:d078-casevo-tool": {"contextual_use": "Use Casevo only for a question about simulated interactions among language-model agents on a stated network; specify the agents, prompts, rules, model/provider and runs before interpreting outputs.", "learner_output": "A reproducible simulation record with the network, agent rules, prompts, model/version, provider settings, repeated runs, sensitivity checks and a comparison against human or other evidence.", "limitations": ["Casevo outputs are model-generated responses under chosen conditions, not observations of real people or validated forecasts.", "Repository documentation and paper describe an experimental framework; resolve inconsistent package licence metadata before reuse or redistribution."]},
    "domain-item:d078-dedoose-tool": {"contextual_use": "Use Dedoose when a project needs to code excerpts across text, audio or video and compare coded material with case descriptors; define the codebook and data-access rules first.", "learner_output": "A coded sample with a defined codebook, case descriptors, retrieved excerpts and an export or memo that shows how qualitative material relates to the study question.", "limitations": ["Code meaning and mixed-method design remain researcher decisions; confirm licensing and sensitive-data safeguards."]},
    "domain-item:d078-eviews-tool": {"contextual_use": "Use EViews for an economic time series when the research question calls for a documented regression, ARMA/ARIMA model, diagnostic check or forecast and the data frequency and time ordering fit.", "learner_output": "A saved equation/workfile, specification and diagnostics, a forecast evaluated against a simple benchmark or held-out period, and a note separating prediction from causal explanation.", "limitations": ["Forecast performance depends on the period, specification and evaluation design; in-sample fit alone is not evidence of future accuracy.", "EViews is commercial software and access may require a licence."]},
    "domain-item:d078-excel-data-tool": {"contextual_use": "Use Excel for a small or medium structured table when you need to inspect entries, check categories, make transparent summaries or communicate a simple chart; keep the source and formulas visible.", "learner_output": "A checked workbook with labelled variables, documented formulas or a PivotTable, a chart or summary table, and a short note on what the data cannot establish.", "limitations": ["A spreadsheet does not establish sample representativeness, data validity or the assumptions of an inferential method."]},
    "domain-item:d078-huggingface-transformers-tool": {"contextual_use": "Use a Transformers pipeline to apply a selected language model to a defined task such as classifying text or identifying names; record the model, version, labels and preprocessing.", "learner_output": "A reproducible model run on a permitted sample, a table of predictions and scores, and a human-checked error review by language or relevant subgroup.", "limitations": ["A model score is not a validated social-science measure; review model card, language coverage, privacy, licensing and errors before drawing conclusions."]},
    "domain-item:d078-igraph-tool": {"contextual_use": "Use R/igraph when network data need a scripted and repeatable workflow—for example, to build a graph from a documented edge list, calculate a justified network measure or compare graph structures.", "learner_output": "An R script and graph file documenting who or what each node represents, what counts as a tie, the chosen network measure and checks for missing or duplicate ties.", "limitations": ["Network measures describe the encoded graph; they do not show that the observed ties are complete or causal."]},
    "domain-item:d078-jamovi-tool": {"contextual_use": "Use jamovi when a graphical workflow helps you inspect variables, run a chosen statistical procedure and review the resulting table or plot; select the method before opening the analysis menu.", "learner_output": "A saved analysis file or exported results table with variable definitions, the procedure chosen, assumption checks, missing-data decisions and a plain-language interpretation.", "limitations": ["A friendly interface does not select a suitable design or repair poor measurement; check the procedure and assumptions yourself."]},
    "domain-item:d078-jasp-tool": {"contextual_use": "Use JASP to run a justified procedure such as a t-test, ANOVA, regression or contingency-table analysis and inspect its output; choose between frequentist and Bayesian options based on the question and training.", "learner_output": "A saved JASP analysis with the selected procedure, variable types, relevant assumption checks, output table or plot and a short interpretation tied to the research question.", "limitations": ["The presence of an analysis menu does not make a procedure appropriate; interpret results using the design, measurement and assumptions."]},
    "domain-item:d078-matplotlib-tool": {"contextual_use": "Use Matplotlib after preparing data in Python when you need a deliberately labelled chart to compare values, groups or time periods; encode units and denominators clearly.", "learner_output": "A chart saved as an image or included in a notebook, with a title, labelled axes, source note and short explanation of the comparison.", "limitations": ["Scale, grouping and chart type can change the impression; a visualization alone does not test a hypothesis or show causation."]},
    "domain-item:d078-maxqda-tool": {"contextual_use": "Use MAXQDA to organize and code qualitative sources, retrieve passages by code and, when a design warrants it, compare coded themes with case attributes or quantitative results.", "learner_output": "A project with a documented code system, coded excerpts, analytic memos and—when mixed methods are part of the design—a clearly labelled joint display linking the two evidence strands.", "limitations": ["The software does not choose the method, validate the codes or make a mixed-methods design coherent by itself; confirm commercial access."]},
    "domain-item:d078-mesa-tool": {"contextual_use": "Use Mesa when you want to write a Python agent-based model, run agents through specified interaction rules, collect results across repeated runs and inspect how the assumptions shape group-level patterns.", "learner_output": "A small, executable model with documented agents and rules, repeated-run output, a sensitivity check and a comparison with an alternative rule set or observed evidence.", "limitations": ["A simulation shows what its assumptions produce; it does not establish how real people will behave."]},
    "domain-item:d078-netlogo-tool": {"contextual_use": "Use NetLogo to build or adapt a rule-based agent model, run scenarios and observe how local actions combine into broader patterns; state the model boundary and assumptions.", "learner_output": "A runnable NetLogo model, a record of its rules and settings, and a comparison of repeated or alternative scenarios with a note about model limits.", "limitations": ["Scenario outcomes are conditional on the rules and starting conditions; they are not automatically forecasts or causal evidence."]},
    "domain-item:d078-networkx-tool": {"contextual_use": "Use NetworkX when you need to create or analyze a network in Python—for example, to calculate connectivity or centrality from a documented node-and-edge table; use a dedicated visual tool when interactive layout is the main need.", "learner_output": "A reproducible script, anonymized edge list, justified network calculation and note stating how nodes/ties were defined and what the data may miss.", "limitations": ["NetworkX is code-first and is not a dedicated interactive network-visualization application; measures do not establish influence or causation."]},
    "domain-item:d078-nltk-tool": {"contextual_use": "Use NLTK for a transparent, code-based text workflow such as tokenizing documents, applying a dictionary or classifier, or teaching a basic language-processing step; record the corpus and preprocessing.", "learner_output": "A short Python notebook showing the corpus, processing choices, output table or classification results, checks against reviewed examples and known limits.", "limitations": ["Language resources and processing choices are task-specific; counts or labels should not be treated as social meaning without validation."]},
    "domain-item:d078-nvivo-tool": {"contextual_use": "Use NVivo when you need to manage a larger set of interviews, observations, documents or open responses, code selected passages, retrieve them across cases and keep analytic notes.", "learner_output": "A documented codebook, coded passages linked to source material, a comparison or query result and an analytic memo explaining how the evidence supports the interpretation.", "limitations": ["NVivo supports the analysis but does not choose a method or discover valid themes on its own; access may be licence-dependent."]},
    "domain-item:d078-odk-tool": {"contextual_use": "Use ODK to implement a questionnaire or field form that has already been designed, validated for the task and approved for collection; configure skip logic, validation and offline syncing only as needed.", "learner_output": "A tested form, a small fictional-data export, a versioned field map and notes on validation, consent, collection mode and synchronization.", "limitations": ["ODK does not define the population, sampling method, consent process or question validity; test the exact field setup before collection."]},
    "domain-item:d078-pandas-tool": {"contextual_use": "Use pandas when a table is too repetitive or error-prone to clean by hand—for example, to import files, check values, join sources or produce repeatable summaries in Python.", "learner_output": "A notebook or script that reads a permitted dataset, records cleaning and join decisions, checks row counts and missing values, and exports a labelled summary table.", "limitations": ["Code can repeat an incorrect transformation consistently; verify keys, row counts, missingness and definitions at each step."]},
    "domain-item:d078-qualcoder-tool": {"contextual_use": "Use QualCoder to organize and code selected text, image, audio or video material when a desktop qualitative-analysis workflow fits; keep the codebook and analytic notes with the project.", "learner_output": "A project containing a documented code structure, sample coded material, memos and an exported report or excerpt list that can be checked against the original sources.", "limitations": ["The application supports organization and retrieval; the researcher still designs and interprets the analysis."]},
    "domain-item:d078-qualitative-coding-tool": {"contextual_use": "Use Taguette for a focused document set when you want to highlight passages, assign researcher-defined tags and retrieve tagged text without a larger commercial qualitative-analysis suite.", "learner_output": "A small project with imported public or fictional documents, a short codebook, tagged excerpts and a memo that links examples back to the research question.", "limitations": ["Taguette is focused on document tagging; it does not replace methodological training or provide a general statistical analysis workflow."]},
    "domain-item:d078-qualtrics-tool": {"contextual_use": "Use Qualtrics to build and distribute a questionnaire after its target population, item wording, response choices, consent and sampling plan have been decided.", "learner_output": "A tested survey project with documented question versions, a small pilot export and notes about distribution, response handling and access permissions.", "limitations": ["A survey platform does not make an instrument valid or a respondent sample representative; commercial access and data terms vary."]},
    "domain-item:d078-quanteda-tool": {"contextual_use": "Use quanteda when an R text-analysis workflow needs a reproducible corpus, tokens and document-feature matrix for comparisons, dictionary measures or selected statistical text models.", "learner_output": "An R script/notebook that preserves source metadata, records tokenization and exclusions, creates a document-feature matrix and checks a sample of outputs against the original text.", "limitations": ["Tokenization and feature choices affect findings; validate dictionaries or labels for the language, period and social construct being studied."]},
    "domain-item:d078-r-mirt-tool": {"contextual_use": "Use mirt for a defined measurement question involving item-response data—for example, fitting an IRT model, examining item functioning or comparing groups when the model and sample support it.", "learner_output": "A reproducible R analysis with item coding, model specification, convergence and fit checks, differential-item-functioning results where relevant and a cautious interpretation of scores.", "limitations": ["IRT estimates depend on item design, sample and model fit; latent scores are not automatically valid or comparable across groups."]},
    "domain-item:d078-r-psych-tool": {"contextual_use": "Use the R psych package to inspect questionnaire items, estimate selected reliability coefficients or explore factor structure as part of scale development and assessment.", "learner_output": "An R script with item summaries, chosen reliability or factor results, scoring decisions and a note on dimensionality, validity evidence and limits.", "limitations": ["Alpha, omega or a factor solution alone does not prove that a scale measures the intended construct or works fairly across groups."]},
    "domain-item:d078-sas-stat-tool": {"contextual_use": "Use SAS/STAT when the project requires a documented procedure such as survey analysis, categorical-data analysis, regression, psychometrics or survival analysis and the needed edition is available.", "learner_output": "A SAS program or saved analysis record with input definitions, procedure/options, diagnostic output, results and a plain-language statement of limits.", "limitations": ["The procedure must match the study design and assumptions; software options and licensing vary by institution and edition."]},
    "domain-item:d078-social-network-tool": {"contextual_use": "Use Gephi when a network's structure needs interactive visual exploration—for example, to inspect clusters or layout patterns after node and tie meanings have been defined and the graph data prepared.", "learner_output": "An annotated network view plus the source edge list, layout/filter settings, node and tie definitions, and a note distinguishing visual pattern from statistical or causal evidence.", "limitations": ["A graph layout can change with settings; visual prominence does not establish influence, representativeness or causation."]},
    "domain-item:d078-spacy-tool": {"contextual_use": "Use spaCy when a text workflow needs tokenization or model annotations such as part of speech, dependency structure or named entities; select a model suited to the language and task.", "learner_output": "A Python notebook with the selected language model, annotated sample, reviewed error examples and a note about which outputs are safe to use for the research question.", "limitations": ["Model annotations are predictions, not verified meanings; performance may differ across languages, dialects and subject matter."]},
    "domain-item:d078-spss-tool": {"contextual_use": "Use SPSS to prepare and analyze structured survey or administrative data with a selected procedure—such as a cross-tabulation or regression—when its variable types and design fit.", "learner_output": "A syntax file or reproducible analysis record with variable labels, selected procedure, assumptions/checks, output table or chart and a short interpretation.", "limitations": ["A menu result is not automatically valid; check design, data type, missingness and procedure assumptions. Some features require paid options."]},
    "domain-item:d078-statnet-ergm-tool": {"contextual_use": "Use statnet ergm when the question concerns how a specified network's ties are patterned and you can justify model terms such as reciprocity, clustering or node attributes.", "learner_output": "An R analysis with the network boundary and tie definition, model terms, estimation/convergence checks, simulated goodness-of-fit comparison and limits on interpretation.", "limitations": ["ERGM results depend strongly on network definition and model specification; a fitted association is not proof of a social mechanism or causal effect."]},
    "domain-item:d078-survey-data-collection-tool": {"contextual_use": "Use KoboToolbox when an approved survey or structured field form needs browser/mobile collection, offline capture or a controlled export for later analysis.", "learner_output": "A tested form using fictional data, documented validation and skip rules, consent and permissions, and a labelled export checked against the original form.", "limitations": ["The platform does not design the sample, validate question wording or interpret responses; confirm access and safeguarding requirements before fieldwork."]},
    "domain-item:r-statistical-computing": {"contextual_use": "Use R when you want a reproducible, code-based workflow to clean data, fit a selected statistical model, create graphics or document an analysis; choose packages for the exact method.", "learner_output": "A rerunnable script or notebook with data provenance, transformations, model specification, diagnostics, tables/plots, package versions and a clear interpretation of limits.", "limitations": ["R is a computing environment, not a research method; code can implement a misspecified model or biased analysis."]},
    "domain-item:stata-quantitative-social-science-workflow": {"contextual_use": "Use Stata for documented data management and statistical workflows such as survey, panel, time-series or regression analysis when the data structure and research design fit.", "learner_output": "A do-file and labelled analysis record showing data preparation, the chosen commands/specification, diagnostics, output and interpretation limits.", "limitations": ["The user must justify the estimator, assumptions and data treatment; Stata is licensed software."]},
    "domain-emerging:d078-power-bi-research-reporting-tool": {"contextual_use": "Use Power BI when a defined audience needs to filter or explore a checked set of social or economic indicators; document each measure's source, denominator and time period before sharing.", "learner_output": "An interactive report or dashboard with metric definitions, source notes, filters that preserve fair comparisons and a short explanation distinguishing patterns from causes.", "limitations": ["Sharing permissions and licences vary; do not publish restricted or identifiable data through a public link."]},
    "domain-emerging:d078-tableau-research-visualisation-tool": {"contextual_use": "Use Tableau when visual exploration or an interactive dashboard helps compare a defined dataset; choose chart types and filters that make the comparison understandable to the intended audience.", "learner_output": "An annotated visualization or dashboard with source, units, definitions, filters and a note explaining what the display does and does not show.", "limitations": ["Tableau Public publishes work openly; never upload restricted or identifiable data there. Visualization alone does not establish cause."]},
}


# Area-owned tool choices. Grouped records explain the distinction between
# alternatives in prose but their stored alternative/comparison fields remain intact.
AREA_COPY: dict[str, dict[str, Any]] = {
    "area_enrichment_item:d078-a03-tool-kobotoolbox-survey": {"contextual_use": "After the survey design, target population and consent process are settled, use KoboToolbox or its Android collector to pilot and field a structured questionnaire, including where connectivity is limited.", "learner_output": "A versioned test form, fictional pilot export, validation/skip-logic notes and a data dictionary that identifies missing responses and collection mode."},
    "area_enrichment_item:d078-a03-tool-rayyan-screening": {"contextual_use": "Use Rayyan after writing the review question and screening criteria to import citations, identify duplicates and record title/abstract and full-text decisions; treat ranking or AI assistance as prioritization support.", "learner_output": "A review workspace with a saved search/import log, screening decisions and reasons, conflict-resolution notes, and a final export or flow count.", "limitations": ["Rayyan organizes review decisions; it does not decide eligibility or replace a systematic search protocol. Verify every decision against the criteria."]},
    "area_enrichment_item:d078-a04-tool-nvivo-tagging": {"contextual_use": "Choose one coding workspace after deciding how the interviews, observations or documents will be analyzed: NVivo offers a broader commercial project/query environment; Taguette is a focused document-tagging option.", "learner_output": "A project in the selected tool with a defined codebook, a small set of coded passages, source links and a memo showing how the material answers the interaction question.", "limitations": ["Neither software determines the analytic approach or meaning of a passage; access, media support and collaboration needs differ between products."]},
    "area_enrichment_item:d078-a34-a03-tool-budget-imonitor": {"contextual_use": "Use Nigeria's Budget Office I-Monitor only when a project question concerns the implementation of a listed public project and the portal accepts the relevant tracking or discrepancy report; retain your own dated evidence notes.", "learner_output": "A dated record of the project identifier, portal status or submitted feedback, the evidence checked and any response received, without treating a portal entry as independently verified impact.", "limitations": ["I-Monitor is a government project-feedback channel, not a general survey or analysis platform; portal coverage and response do not establish project outcomes."]},
    "area_enrichment_item:d078-computational-digital-social-science-networkx-or-gephi": {"contextual_use": "This record offers two different ways to work with the same documented relationship data: NetworkX is for scripted graph construction and analysis; Gephi is for interactive visual exploration. Choose according to the task; learning both is not a prerequisite.", "learner_output": "A documented edge list and either a reproducible network-analysis script or an annotated Gephi view, with the meaning of nodes and ties and the limits of the data stated."},
    "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow": {"contextual_use": "Use R for a reproducible social-data workflow when code, statistical analysis or graphics are central; record the source, transformations and package versions so another learner can rerun it.", "learner_output": "An R script or notebook that imports, checks, transforms and summarizes a permitted social dataset, with a labelled output and a short account of uncertainty and limits."},
    "area_enrichment_item:d078-econ-casevo-llm-sim": {"contextual_use": "Use Casevo only for an exploratory question about language-model agents interacting under explicit economic/social rules; record prompts, model/provider, network and repeated runs, and compare output with a simpler rule-based model or evidence.", "learner_output": "A small simulation protocol and run record with agent rules, prompt/model settings, costs, sensitivity checks and a discussion separating generated behavior from observed human behavior.", "limitations": ["Casevo is an experimental research option, not a validated economic forecasting tool; resolve repository/package licence metadata before redistributing it."]},
    "area_enrichment_item:d078-econ-llm-evidence-synthesis": {"contextual_use": "Use AI-assisted search or summarization only to organize a bounded search; open and verify each original study or policy source before recording its design, population, estimate or limitation.", "learner_output": "A search log and evidence matrix with verified citations, study design, population, result, caveats and page/section locators, plus a human-reviewed note for every summarized claim.", "limitations": ["Generated summaries can omit or invent details; the original sources remain the evidence and must be checked directly."]},
    "area_enrichment_item:d078-econ-nigeria-microdata": {"contextual_use": "Use Nigerian official survey and macroeconomic releases when the economic question concerns the populations, time periods or measures they actually cover; check definitions, survey design, access conditions and revisions before comparing releases.", "learner_output": "A source table naming each release, reference period, unit/population, variables, sampling or compilation method, access rule and any break in definition or coverage."},
    "area_enrichment_item:d078-econ-r-python-analysis": {"contextual_use": "This is a choice of programming workflow, not a requirement to learn both languages: R or Python can each make analysis reproducible, while available packages, existing code and team skills can guide the choice.", "learner_output": "A rerunnable R script or Python notebook with source files, transformations, chosen economic method, checks, results and package/environment versions."},
    "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool": {"contextual_use": "Use QGIS to inspect and prepare geographic layers, join them to social or population tables, run a suitable spatial operation and map the result; document projection, boundaries and scale.", "learner_output": "A saved QGIS project with source layers, coordinate reference system, processing steps, map and a note about spatial units, privacy and interpretation limits."},
    "area_enrichment_item:d078-soc-caqdas-taguette-nvivo": {"contextual_use": "Select one computer-assisted qualitative-analysis option for the project: Taguette focuses on document highlights and tags; NVivo supports a broader commercial source, coding and query workflow. The method and codebook remain yours.", "learner_output": "A codebook and coded project in the selected tool, with retrieved excerpts and an analytic memo linked to the original material; state why the tool fits the dataset and access conditions."},
    "area_enrichment_item:d078-soc-kobo-survey-field": {"contextual_use": "Use KoboToolbox/KoboCollect to implement and pilot a questionnaire whose wording, sample and consent have already been justified; choose browser or Android collection based on field conditions and test offline syncing if needed.", "learner_output": "A tested, versioned form and labelled pilot export with validation rules, collection mode, consent text and data-handling notes."},
    "area_enrichment_item:d078-soc-quant-text-r": {"contextual_use": "Choose a text-processing route after defining the corpus and research question: quanteda supports an R corpus/token/document-feature workflow; Python NLTK or spaCy supports code-based language processing with different models and functions. These are alternatives, not one interchangeable tool.", "learner_output": "A documented corpus and reproducible R or Python workflow with source metadata, preprocessing choices, a tested sample of tokens/features or labels and a checked summary."},
    "area_enrichment_item:d078-social-research-evaluation-kobo-electronic-collection": {"contextual_use": "Use KoboToolbox to deploy the evaluation form and collect structured monitoring responses after indicators, sampling, permissions and consent are defined; choose offline or online capture to fit the field.", "learner_output": "A tested and versioned form, sample export, field/data dictionary, validation and skip-logic record, and a note on consent and nonresponse."},
    "area_enrichment_item:d078-social-research-evaluation-qualitative-coding-options": {"contextual_use": "For interviews, observations or documents, choose a single workflow—manual coding, Taguette or NVivo—after selecting the qualitative method and creating a codebook; software choice depends on dataset size, media, collaboration and access.", "learner_output": "A documented codebook, selected coded excerpts, analytic memos and an evidence-linked interpretation; retain enough context to check each excerpt against its source."},
    "area_enrichment_item:d078-social-research-evaluation-spss-quantitative-tool": {"contextual_use": "Use SPSS for a selected quantitative evaluation procedure when the outcome, comparison, measurement level and study design fit; check the procedure's assumptions before interpreting output.", "learner_output": "A reproducible syntax or analysis record with variable definitions, procedure, data checks, output and an interpretation that distinguishes association from causal evidence."},
}


AREA_OPTION_COPY: dict[str, dict[str, Any]] = {
    "area_tool_option:d078-a04-tool-limesurvey": {"meaning": "LimeSurvey is a questionnaire-building and online response-collection platform with different question formats, such as single choice, multiple choice, text and rating grids.", "contextual_use": "Use it to implement and pilot a questionnaire after you have decided what to measure, who should answer and how responses will be protected; test wording and skip logic before launch.", "why_it_matters": "In behavioural research, question wording and response options shape the measure, so the form should follow the design rather than define it.", "learner_output": "A short pilot survey with a question map, response options, test submissions and a record of revisions.", "limitations": ["LimeSurvey collects answers; it does not create a representative sample or validate a measure."]},
    "area_tool_option:d078-a04-tool-nvivo": {"meaning": "NVivo is commercial qualitative-analysis software for organizing sources, coding selected passages, retrieving coded material and keeping analytic notes.", "contextual_use": "Use it when an interview, observation or document study needs a structured codebook and cross-source retrieval; code a small sample first and review it against the research question.", "why_it_matters": "It can help compare how participants describe an interaction or experience while keeping excerpts connected to their source.", "learner_output": "A project with a documented codebook, sample coded passages, a query or comparison and an analytic memo.", "limitations": ["The researcher defines codes and interpretations; NVivo does not decide the method. Licensing and sensitive-data rules need checking."]},
    "area_tool_option:d078-a04-tool-opensesame": {"meaning": "OpenSesame is an experiment-building environment for arranging instructions, stimuli, trials and response capture in a behavioral task.", "contextual_use": "Use it to implement a designed experiment, define the trial sequence and explicitly configure logging for the variables and responses needed; pilot the task and inspect its data file.", "why_it_matters": "A controlled sequence can help researchers present the same task conditions consistently and record participant responses.", "learner_output": "A small experiment file, trial sequence, configured logger and checked sample output from a pilot run.", "limitations": ["OpenSesame does not automatically log every variable; test timing and logging on the target computer/browser."]},
    "area_tool_option:d078-a04-tool-psychopy": {"meaning": "PsychoPy is research software for building behavioral experiments with timed stimuli, instructions and response components through a visual Builder or Python code.", "contextual_use": "Use it when a psychology question needs controlled stimulus presentation or trial-level response recording; specify the task, counterbalancing and measures before building, then pilot on the intended hardware or browser.", "why_it_matters": "The experiment file can standardize when prompts appear and what response information is recorded.", "learner_output": "A runnable experiment with documented routines, stimulus and response timing, trial data fields and a pilot log.", "limitations": ["Timing depends on hardware and deployment conditions; verify actual timing and output rather than assuming the design ran as intended."]},
    "area_tool_option:d078-a04-tool-psytoolkit": {"meaning": "PsyToolkit is a web-based resource for building or using cognitive experiments and questionnaires and recording responses.", "contextual_use": "Use it for a defined online task or questionnaire when its experiment templates, scripting and data capture fit; pilot comprehension, browser behavior and response recording.", "why_it_matters": "It can provide an accessible route for practicing or deploying structured behavioral tasks and questionnaires.", "learner_output": "A small pilot experiment/questionnaire with its task sequence, response fields and a checked sample export.", "limitations": ["A hosted task does not establish measurement validity; assess browser, timing, consent and data-handling suitability for the study."]},
    "area_tool_option:d078-a04-tool-python": {"meaning": "Python is a programming language that researchers can use to write custom data-processing, analysis or experimental workflows by giving the computer explicit instructions.", "contextual_use": "Use Python when a behavioral workflow needs custom code or repeatable processing; learn basic variables, tables and functions first, and use a purpose-built experiment platform when stimulus timing or response capture is central.", "why_it_matters": "Code can automate repeated cleaning or scoring steps and make them visible for review.", "learner_output": "A short notebook or script that processes a fictional behavioral dataset and shows each step and resulting table.", "limitations": ["Python is not, by itself, an experiment platform, statistical method or proof that an analysis is correct."]},
    "area_tool_option:d078-a04-tool-r": {"meaning": "R is a programming environment used to clean, analyze and visualize data through statistical functions and packages.", "contextual_use": "Use R after collecting behavioral data when a reproducible statistical or psychometric analysis is needed; specify the measure, scoring rule and analysis before selecting packages.", "why_it_matters": "A script makes data transformations and analysis choices visible and repeatable.", "learner_output": "An R script or notebook with a labelled sample dataset, scoring/cleaning steps, chosen analysis and checked output.", "limitations": ["R implements the chosen analysis but cannot establish that the measure, sample or model is valid."]},
    "area_tool_option:d078-a04-tool-spss": {"meaning": "SPSS is statistical software for organizing structured data and running selected analyses through menus or syntax.", "contextual_use": "Use it for a chosen survey or experimental analysis when the variables and design fit the procedure; check assumptions, missing data and labels before interpreting output.", "why_it_matters": "It can summarize responses and estimate selected comparisons without requiring every step to be coded from scratch.", "learner_output": "A saved analysis or syntax file with labelled variables, selected test/model, checks, output table and a plain-language interpretation.", "limitations": ["SPSS output does not choose the method; licensing and access to specialist procedures vary."]},
    "area_tool_option:d078-a04-tool-stata": {"meaning": "Stata is statistical software with a command language and menus for data management and analyses such as survey, panel and regression workflows.", "contextual_use": "Use it when a behavioral or social dataset and research design call for a reproducible statistical procedure; save commands in a do-file and record sample restrictions and diagnostics.", "why_it_matters": "A do-file makes the data steps and analysis easier to rerun and audit.", "learner_output": "A do-file with labelled variables, documented transformations, a justified procedure, diagnostics and saved output.", "limitations": ["A command can still implement an unsuitable method; access requires a licence and methods knowledge."]},
    "area_tool_option:d078-a04-tool-taguette": {"meaning": "Taguette is a focused document-coding tool: it lets a learner highlight passages in text documents, attach tags (codes) and retrieve the selected passages.", "contextual_use": "Use it for a manageable set of interview transcripts or documents when a simple code-and-retrieve workflow is enough; write the codebook and analytic method before coding.", "why_it_matters": "It can make it easier to compare how different participants or documents address a topic while keeping the text available for context.", "learner_output": "A small project with a defined codebook, tagged excerpts and a memo linking selected passages to the question.", "limitations": ["Taguette is not a statistical-analysis tool and does not decide what a passage means."]},
    "area_tool_option:d078-hg-tool-arcgis-spatial-analyst": {"meaning": "ArcGIS Pro Spatial Analyst is a licensed extension for raster-focused spatial modeling, including density, interpolation, surface and suitability outputs.", "contextual_use": "Use it when a human-geography question needs raster operations such as population density surfaces, terrain or suitability analysis and the extension is available; document cell size and input resolution.", "why_it_matters": "It can derive continuous surfaces or combine spatial layers where a table or ordinary vector map cannot answer the question.", "learner_output": "A geoprocessing model or documented tool run with source rasters, cell size, parameters, output layer and interpretation limits.", "limitations": ["This extension is optional and licensed; output precision cannot exceed the quality and scale of the input data."]},
    "area_tool_option:d078-hg-tool-geoda": {"meaning": "GeoDa is a free graphical application for exploring spatial patterns in place-based data, including maps, global/local spatial autocorrelation and selected basic spatial regression.", "contextual_use": "Use GeoDa when you want a point-and-click exploration of aggregate area data—for example, to ask whether nearby areas have similar values or where local clusters/outliers appear.", "why_it_matters": "It helps connect maps with exploratory spatial statistics without requiring a programming workflow.", "learner_output": "A GeoDa project with the area units, chosen spatial weights, map/statistic output and a short interpretation of any cluster or outlier.", "limitations": ["GeoDa is geared to aggregate spatial datasets and has documented scale limits; clusters show spatial association, not why it occurs."]},
    "area_tool_option:d078-hg-tool-geopandas": {"meaning": "GeoPandas is a Python library for working with geographic vector tables; it can join features by location, clip or overlay boundaries and preserve attributes in a scripted workflow.", "contextual_use": "Use GeoPandas when you can code in Python and need repeatable data preparation, a spatial join or an overlay—for example, attaching area characteristics to geocoded service locations.", "why_it_matters": "It makes spatial data preparation and joins reproducible before mapping or statistical analysis.", "learner_output": "A notebook with input layers, coordinate reference systems, spatial join/overlay steps, row-count checks and an exported result layer.", "limitations": ["Operations are planar; choose an appropriate projected coordinate system for distance/area work and inspect duplicates or unmatched features."]},
    "area_tool_option:d078-hg-tool-pysal-esda": {"meaning": "PySAL esda is a Python library for exploratory spatial statistics, including Moran's I, local indicators of spatial association and spatial hot-spot or clustering measures.", "contextual_use": "Use PySAL esda after preparing spatial units and a justified weights matrix when you want to test or map global/local spatial association patterns.", "why_it_matters": "It can quantify whether place-based values cluster and flag locations for further investigation.", "learner_output": "A notebook stating the spatial units and weights, the chosen global or local statistic, permutation settings, results and a map of exploratory clusters/outliers.", "limitations": ["Results depend on spatial weights and multiple exploratory tests; spatial clustering does not establish a mechanism or causal effect."]},
}


ROLE_OUTPUT_BY_TOOL: dict[str, str] = {
    "domain-item:d078-excel-data-tool": "a checked workbook with labelled variables, transparent formulas or a PivotTable, a chart or summary table, and a note about the data and comparison limits.",
    "domain-item:r-statistical-computing": "a rerunnable R script/notebook with source data notes, transformations, model or summary choices, diagnostics, results and package versions.",
    "domain-item:stata-quantitative-social-science-workflow": "a Stata do-file and saved results showing the data steps, selected commands/specification, diagnostic checks and interpretation limits.",
    "domain-item:d078-spss-tool": "an SPSS syntax file or reproducible analysis record with labelled variables, the selected procedure, checks, output table and a short interpretation.",
    "role-tool:d078-tool-qgis": "a saved GIS project and map with source layers, coordinate reference system, spatial operation, legend choices and location/privacy caveats.",
    "domain-item:d078-nvivo-tool": "a documented NVivo project with the codebook, coded passages linked to source material, a retrieval/comparison result and an analytic memo.",
    "domain-item:d078-social-network-tool": "an annotated Gephi network view with its source edge list, node/tie definitions, layout/filter settings and a note separating visual pattern from evidence of influence.",
    "domain-item:d078-survey-data-collection-tool": "a tested KoboToolbox form and checked sample export with question version, validation/skip logic, consent and data dictionary recorded.",
    "domain-item:d078-qualitative-coding-tool": "a Taguette project with a concise codebook, tagged source passages and a memo linking the excerpts to the role task.",
    "domain-item:d078-pandas-tool": "a reproducible Python notebook/script showing the import, cleaning or join steps, row-count and missing-value checks, and a labelled output table.",
    "role-tool:d078-tool-power-bi": "an interactive Power BI report/dashboard with metric definitions, source and time-period notes, denominator checks and appropriate sharing permissions.",
    "role-tool:d078-tool-media-cloud": "a Media Cloud query record with the selected source collection, query terms, language/date filters and a coverage-limited story-count or comparison summary.",
    "role-tool:d078-tool-youtube-api": "a reproducible API query log and permitted metadata table with search filters, fields, dates, quota notes and the limits of returned results.",
    "role-tool:d078-tool-opendronemap": "a georeferenced orthophoto or elevation product with image/source notes, processing parameters, ground-control information and accuracy checks.",
    "role-tool:d078-tool-tropy": "a Tropy project with archival photographs grouped into items and described with archive identifiers, dates, tags and source notes.",
    "role-tool:d078-tool-zotero": "a checked Zotero collection with complete source metadata and a formatted bibliography or citation export for the role's research question.",
    "role-tool:d078-tool-transkribus": "a draft transcript linked to page images and the selected recognition model, with human corrections and a note on script/language accuracy.",
    "role-tool:d078-tool-redcap": "a tested REDCap instrument/database outline with field definitions, permissions and audit settings confirmed with the host institution.",
    "area_tool_option:d078-a04-tool-psychopy": "a pilot PsychoPy experiment with documented routines, stimulus/response timing, trial fields and an inspected data/log file.",
    "area_tool_option:d078-a04-tool-opensesame": "a pilot OpenSesame experiment with its trial sequence, explicit logger settings and a checked sample data file.",
    "area_tool_option:d078-a04-tool-psytoolkit": "a pilot PsyToolkit questionnaire or experiment with its sequence, response fields, browser check and checked sample export.",
    "role-tool:d078-tool-gramps": "a Gramps project linking people, families and events to citations, with conflicting or uncertain records marked rather than silently resolved.",
    "role-tool:d078-tool-familysearch-catalog": "a search log with catalog collections, places, dates, access/indexing status and record identifiers to follow up against original evidence.",
    "role-tool:d078-tool-jupyter": "a Jupyter notebook that combines runnable code, plain-language notes, data checks, tables/charts and dependency/source information.",
    "area_tool_option:d078-hg-tool-geoda": "a GeoDa project with area units, selected spatial weights, maps/statistics and a note on the exploratory nature of clusters.",
    "area_tool_option:d078-hg-tool-geopandas": "a GeoPandas notebook with layers and coordinate systems, spatial join/overlay steps, row-count checks and a saved result layer.",
    "area_tool_option:d078-hg-tool-pysal-esda": "a PySAL esda notebook with the spatial weights, statistic and permutation settings, output and a map of exploratory clusters/outliers.",
    "area_tool_option:d078-hg-tool-arcgis-spatial-analyst": "an ArcGIS geoprocessing model or documented raster run with source data, cell size, parameters, output surface and license/access notes.",
}


SOURCE_BY_NODE: dict[str, tuple[str, ...]] = {
    "domain-item:d078-atlasti-tool": ("src:d078-tool-atlasti-2026-12-03",),
    "domain-item:d078-casevo-tool": ("src:d078-tool-casevo-2026-12-03",),
    "domain-item:d078-dedoose-tool": ("src:d078-tool-dedoose-2026-12-03",),
    "domain-item:d078-eviews-tool": ("src:d078-tool-eviews-2026-12-03",),
    "domain-item:d078-excel-data-tool": ("src:d078-tool-excel-2026-12-03",),
    "domain-item:d078-huggingface-transformers-tool": ("src:d078-tool-transformers-2026-12-03",),
    "domain-item:d078-igraph-tool": ("src:d078-tool-igraph-2026-12-03",),
    "domain-item:d078-jamovi-tool": ("src:d078-tool-jamovi-2026-12-03",),
    "domain-item:d078-jasp-tool": ("src:d078-tool-jasp-2026-12-03",),
    "domain-item:d078-matplotlib-tool": ("src:d078-tool-matplotlib-2026-12-03",),
    "domain-item:d078-maxqda-tool": ("src:d078-tool-maxqda-2026-12-03",),
    "domain-item:d078-mesa-tool": ("src:d078-tool-mesa-2026-12-03",),
    "domain-item:d078-netlogo-tool": ("src:d078-tool-netlogo-2026-12-03",),
    "domain-item:d078-networkx-tool": ("src:d078-tool-networkx-2026-12-03",),
    "domain-item:d078-nltk-tool": ("src:d078-tool-nltk-2026-12-03",),
    "domain-item:d078-nvivo-tool": ("src:d078-tool-nvivo-2026-12-03",),
    "domain-item:d078-odk-tool": ("src:d078-tool-odk-2026-12-03",),
    "domain-item:d078-pandas-tool": ("src:d078-tool-pandas-2026-12-03",),
    "domain-item:d078-qualcoder-tool": ("src:d078-tool-qualcoder-2026-12-03",),
    "domain-item:d078-qualtrics-tool": ("src:d078-tool-qualtrics-2026-12-03",),
    "domain-item:d078-quanteda-tool": ("src:d078-tool-quanteda-2026-12-03",),
    "domain-item:d078-r-mirt-tool": ("src:d078-tool-mirt-2026-12-03",),
    "domain-item:d078-r-psych-tool": ("src:d078-tool-psych-2026-12-03",),
    "domain-item:d078-sas-stat-tool": ("src:d078-tool-sas-stat-2026-12-03",),
    "domain-item:d078-social-network-tool": ("src:d078-tool-gephi-2026-12-03",),
    "domain-item:d078-spacy-tool": ("src:d078-tool-spacy-2026-12-03",),
    "domain-item:d078-spss-tool": ("src:d078-tool-spss-2026-12-03",),
    "domain-item:d078-statnet-ergm-tool": ("src:d078-tool-ergm-2026-12-03",),
    "domain-item:d078-survey-data-collection-tool": ("src:d078-tool-kobo-2026-12-03",),
    "domain-item:r-statistical-computing": ("src:d078-tool-r-2026-12-03",),
    "domain-item:stata-quantitative-social-science-workflow": ("src:d078-tool-stata-2026-12-03",),
    "domain-emerging:d078-power-bi-research-reporting-tool": ("src:d078-tool-powerbi-2026-12-03",),
    "domain-emerging:d078-tableau-research-visualisation-tool": ("src:d078-tool-tableau-2026-12-03",),
    "domain-item:d078-qualitative-coding-tool": ("src:d078-tool-taguette-2026-12-03",),
    "area_tool_option:d078-a04-tool-limesurvey": ("src:d078-tool-limesurvey-2026-12-03",),
    "area_tool_option:d078-a04-tool-nvivo": ("src:d078-tool-nvivo-2026-12-03",),
    "area_tool_option:d078-a04-tool-opensesame": ("src:d078-tool-opensesame-2026-12-03",),
    "area_tool_option:d078-a04-tool-psychopy": ("src:d078-tool-psychopy-2026-12-03",),
    "area_tool_option:d078-a04-tool-psytoolkit": ("src:d078-tool-psytoolkit-2026-12-03",),
    "area_tool_option:d078-a04-tool-python": ("src:d078-tool-python-2026-12-03",),
    "area_tool_option:d078-a04-tool-r": ("src:d078-tool-r-2026-12-03",),
    "area_tool_option:d078-a04-tool-spss": ("src:d078-tool-spss-2026-12-03",),
    "area_tool_option:d078-a04-tool-stata": ("src:d078-tool-stata-2026-12-03",),
    "area_tool_option:d078-a04-tool-taguette": ("src:d078-tool-taguette-2026-12-03",),
    "area_tool_option:d078-hg-tool-arcgis-spatial-analyst": ("src:d078-tool-arcgis-spatial-analyst-2026-12-03",),
    "area_tool_option:d078-hg-tool-geoda": ("src:d078-tool-geoda-2026-12-03",),
    "area_tool_option:d078-hg-tool-geopandas": ("src:d078-tool-geopandas-2026-12-03",),
    "area_tool_option:d078-hg-tool-pysal-esda": ("src:d078-tool-pysal-esda-2026-12-03",),
    "role-tool:d078-tool-familysearch-catalog": ("src:d078-tool-familysearch-2026-12-03",),
    "role-tool:d078-tool-gramps": ("src:d078-tool-gramps-2026-12-03",),
    "role-tool:d078-tool-jupyter": ("src:d078-tool-jupyter-2026-12-03",),
    "role-tool:d078-tool-media-cloud": ("src:d078-tool-mediacloud-2026-12-03",),
    "role-tool:d078-tool-opendronemap": ("src:d078-tool-opendronemap-2026-12-03",),
    "role-tool:d078-tool-power-bi": ("src:d078-tool-powerbi-2026-12-03",),
    "role-tool:d078-tool-qgis": ("src:d078-tool-qgis-2026-12-03",),
    "role-tool:d078-tool-redcap": ("src:d078-tool-redcap-2026-12-03",),
    "role-tool:d078-tool-transkribus": ("src:d078-tool-transkribus-2026-12-03",),
    "role-tool:d078-tool-tropy": ("src:d078-tool-tropy-2026-12-03",),
    "role-tool:d078-tool-youtube-api": ("src:d078-tool-youtube-api-2026-12-03",),
    "role-tool:d078-tool-zotero": ("src:d078-tool-zotero-2026-12-03",),
    "area_enrichment_item:d078-a03-tool-kobotoolbox-survey": ("src:d078-tool-kobo-2026-12-03",),
    "area_enrichment_item:d078-a03-tool-rayyan-screening": ("src:d078-tool-rayyan-2026-12-03",),
    "area_enrichment_item:d078-a04-tool-nvivo-tagging": ("src:d078-tool-nvivo-2026-12-03", "src:d078-tool-taguette-2026-12-03"),
    "area_enrichment_item:d078-a34-a03-tool-budget-imonitor": ("src:d078-tool-imonitor-2026-12-03",),
    "area_enrichment_item:d078-computational-digital-social-science-networkx-or-gephi": ("src:d078-tool-networkx-2026-12-03", "src:d078-tool-gephi-2026-12-03"),
    "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow": ("src:d078-tool-r-2026-12-03",),
    "area_enrichment_item:d078-econ-casevo-llm-sim": ("src:d078-tool-casevo-2026-12-03", "src:d078-tool-mesa-2026-12-03"),
    "area_enrichment_item:d078-econ-nigeria-microdata": (),
    "area_enrichment_item:d078-econ-r-python-analysis": ("src:d078-tool-r-2026-12-03", "src:d078-tool-python-2026-12-03"),
    "area_enrichment_item:d078-human-geography-population-qgis-spatial-tool": ("src:d078-tool-qgis-2026-12-03",),
    "area_enrichment_item:d078-soc-caqdas-taguette-nvivo": ("src:d078-tool-taguette-2026-12-03", "src:d078-tool-nvivo-2026-12-03"),
    "area_enrichment_item:d078-soc-kobo-survey-field": ("src:d078-tool-kobo-2026-12-03", "src:d078-tool-odk-2026-12-03"),
    "area_enrichment_item:d078-soc-quant-text-r": ("src:d078-tool-quanteda-2026-12-03", "src:d078-tool-nltk-2026-12-03", "src:d078-tool-spacy-2026-12-03"),
    "area_enrichment_item:d078-social-research-evaluation-kobo-electronic-collection": ("src:d078-tool-kobo-2026-12-03",),
    "area_enrichment_item:d078-social-research-evaluation-qualitative-coding-options": ("src:d078-tool-taguette-2026-12-03", "src:d078-tool-nvivo-2026-12-03"),
    "area_enrichment_item:d078-social-research-evaluation-spss-quantitative-tool": ("src:d078-tool-spss-2026-12-03",),
}


AREA_SOURCE_RECORDS: dict[str, dict[str, str]] = {
    "src:d078-tool-rayyan-2026-12-03": source("Getting Started with Rayyan", "Rayyan Help Center", "https://help.rayyan.ai/hc/en-us/articles/22697630697617-Getting-Started-with-Rayyan", "Workflow includes importing references, removing duplicates, screening against criteria, resolving decisions and exporting results.", "Rayyan manages references and screening decisions for systematic or other structured reviews.", "AI ranking is prioritization support and screening decisions still need to follow the review criteria; plan availability varies."),
    "src:d078-tool-imonitor-2026-12-03": source("Nigeria Budget Info - I-Monitor Portal", "Nigeria Budget Office", "https://budgetoffice.gov.ng/imonitor/", "Portal states that users can track project implementation and report discrepancies.", "I-Monitor is a public project-feedback channel for tracking implementation and reporting discrepancies.", "A portal listing or submission does not independently verify project delivery or outcome."),
    "src:d078-tool-qgis-2026-12-03": source("QGIS Training Manual", "QGIS Project", "https://docs.qgis.org/3.40/en/docs/training_manual/", "Official training manual covers loading vector/raster data, coordinate reference systems, geoprocessing and map production.", "QGIS is a desktop GIS for preparing, analyzing and mapping geographic layers for place-based questions.", "Coordinate systems, boundary choice, scale and privacy affect maps; spatial association does not demonstrate causality."),
}

SOURCE_RECORDS.update(AREA_SOURCE_RECORDS)


PROTECTED_NODE_FIELDS = (
    "id", "kind", "domain_id", "area_id", "role_id", "owner_role_ids", "role_owner_ids",
    "requirement_lane", "requirement_level", "requirement_scope", "skippable", "blocking_policy",
    "student_visible", "student_selectable", "selectable", "student_display_disposition",
    "display_readiness", "student_display_approved", "area_ids", "method_id", "role_ids",
)
ROLE_ROUTE_MUTABLE_FIELDS = {"expected_output", "source_references", "source_locators"}
# This candidate exists in the canonical graph but is deliberately absent from
# the reduced runtime projection. Preserve that projection decision; enrich the
# canonical record without silently making it a runtime/student destination.
GRAPH_ONLY_COPY_NODE_IDS = {"area_enrichment_item:d078-econ-casevo-llm-sim"}
ROUTE_ARRAYS = (
    "method_area_routes", "method_area_role_routes", "combination_designs",
    "role_tool_routes", "combination_area_routes", "combination_area_role_routes",
)


def digest(value: Any) -> str:
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def protected_nodes(nodes: dict[str, dict[str, Any]]) -> str:
    values = []
    for node_id in sorted(nodes):
        node = nodes[node_id]
        values.append((node_id, {field: node.get(field) for field in PROTECTED_NODE_FIELDS if field in node}))
    return digest(values)


def alternative_comparison_fields(value: Any, path: str = "root") -> list[tuple[str, Any]]:
    found: list[tuple[str, Any]] = []
    if isinstance(value, dict):
        for key, child in value.items():
            lower = key.lower()
            if "alternative" in lower or "comparison" in lower:
                found.append((f"{path}.{key}", child))
            found.extend(alternative_comparison_fields(child, f"{path}.{key}"))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            found.extend(alternative_comparison_fields(child, f"{path}[{index}]"))
    return found


def route_identity(routes: list[dict[str, Any]]) -> str:
    return digest([
        {key: value for key, value in route.items() if key not in ROLE_ROUTE_MUTABLE_FIELDS}
        for route in routes
    ])


def structural_signature(graph: dict[str, Any]) -> tuple[Any, ...]:
    return (
        tuple(node.get("id") for node in graph["nodes"]),
        digest(graph.get("edges", [])),
        digest({key: graph.get(key) for key in ROUTE_ARRAYS if key != "role_tool_routes"}),
        route_identity(graph.get("role_tool_routes", [])),
    )


def source_registry_record(record: dict[str, str]) -> dict[str, str]:
    return {key: record[key] for key in ("title", "publisher", "url", "locator", "supports", "limits", "accessed_on")}


def add_node_sources(
    data: dict[str, Any],
    lookup: dict[str, dict[str, Any]],
    allowed_missing_node_ids: set[str] | None = None,
) -> dict[str, int]:
    allowed_missing_node_ids = allowed_missing_node_ids or set()
    registry = data.setdefault("external_source_registry", {})
    added = 0
    added_refs = 0
    skipped_refs = 0
    for source_id, record in SOURCE_RECORDS.items():
        existing_record = registry.get(source_id)
        if existing_record:
            if existing_record.get("url") != record["url"]:
                raise SystemExit(f"Source ID already maps to a different URL: {source_id}")
        else:
            registry[source_id] = source_registry_record(record)
            added += 1
    for node_id, source_ids in SOURCE_BY_NODE.items():
        if node_id not in lookup:
            if node_id in allowed_missing_node_ids:
                skipped_refs += len(source_ids)
                continue
            raise SystemExit(f"Missing D078 tool node for source attachment: {node_id}")
        node = lookup[node_id]
        refs = node.setdefault("source_references", [])
        known = {ref.get("source_id") or ref.get("id") for ref in refs if isinstance(ref, dict)}
        for source_id in source_ids:
            if source_id not in SOURCE_RECORDS:
                raise SystemExit(f"Missing source record: {source_id}")
            if source_id in known:
                continue
            refs.append({"source_id": source_id, **copy.deepcopy(SOURCE_RECORDS[source_id])})
            known.add(source_id)
            added_refs += 1
    return {"registry_added": added, "node_refs_added": added_refs, "graph_only_refs_skipped": skipped_refs}


def apply_node_copy(lookup: dict[str, dict[str, Any]], allowed_missing_node_ids: set[str] | None = None) -> None:
    allowed_missing_node_ids = allowed_missing_node_ids or set()
    for node_id, fields in DOMAIN_COPY.items():
        if node_id not in lookup:
            if node_id in allowed_missing_node_ids:
                continue
            raise SystemExit(f"Missing domain tool node: {node_id}")
        lookup[node_id].update(copy.deepcopy(fields))
    for node_id, fields in AREA_COPY.items():
        if node_id not in lookup:
            if node_id in allowed_missing_node_ids:
                continue
            raise SystemExit(f"Missing area tool node: {node_id}")
        lookup[node_id].update(copy.deepcopy(fields))
    for node_id, fields in AREA_OPTION_COPY.items():
        if node_id not in lookup:
            if node_id in allowed_missing_node_ids:
                continue
            raise SystemExit(f"Missing area tool option: {node_id}")
        lookup[node_id].update(copy.deepcopy(fields))


def source_reference_for_route(source_id: str) -> dict[str, str]:
    record = SOURCE_RECORDS[source_id]
    return {
        "id": source_id,
        "title": record["title"],
        "url": record["url"],
        "evidenceType": "official_tool_capability",
    }


def route_updates(data: dict[str, Any]) -> int:
    routes = data.get("role_tool_routes")
    if not isinstance(routes, list):
        raise SystemExit("Missing role_tool_routes in graph/runtime projection")
    nodes = {node["id"]: node for node in data["nodes"]} if "nodes" in data else data.get("nodes_by_id", {})
    roles = {node_id: node for node_id, node in nodes.items() if node.get("kind") == "role"}
    count = 0
    for route in routes:
        tool_node_id = route.get("tool_node_id")
        if tool_node_id not in ROLE_OUTPUT_BY_TOOL:
            raise SystemExit(f"No role-specific output template for {tool_node_id} ({route.get('id')})")
        role = roles.get(route.get("role_id"), {})
        role_label = role.get("label") or role.get("title") or route.get("role_id", "this role").split(":")[-1].replace("-", " ")
        route["expected_output"] = f"For this {role_label} task, produce {ROLE_OUTPUT_BY_TOOL[tool_node_id]}"
        source_ids = SOURCE_BY_NODE.get(tool_node_id, ())
        if not source_ids:
            raise SystemExit(f"No source reference available for role tool route target {tool_node_id}")
        refs = route.setdefault("source_references", [])
        known_ids = {ref.get("id") or ref.get("source_id") for ref in refs if isinstance(ref, dict)}
        locators = route.setdefault("source_locators", [])
        known_locator_ids = {loc.get("sourceId") or loc.get("source_id") or loc.get("id") for loc in locators if isinstance(loc, dict)}
        for source_id in source_ids:
            record = SOURCE_RECORDS[source_id]
            if source_id not in known_ids:
                refs.append(source_reference_for_route(source_id))
                known_ids.add(source_id)
            if source_id not in known_locator_ids:
                locators.append({"sourceId": source_id, "url": record["url"], "locator": record["locator"]})
                known_locator_ids.add(source_id)
        count += 1
    return count


def atomic_write_many(payloads: dict[Path, bytes], originals: dict[Path, bytes]) -> None:
    graph_backup = originals[GRAPH_GZ]
    if gzip.decompress(graph_backup) != originals[GRAPH]:
        raise SystemExit("The compressed graph is not a valid rollback copy.")
    ui_backup = gzip.compress(originals[UI], compresslevel=9, mtime=0)
    growth = sum(max(0, len(payloads[path]) - len(originals[path])) for path in payloads)
    required_bytes = len(graph_backup) + len(ui_backup) + growth + 1024 * 1024
    available_bytes = min(shutil.disk_usage(path.parent).free for path in payloads)
    if available_bytes < required_bytes:
        raise SystemExit(
            f"Insufficient disk space; no files changed. Need {required_bytes:,} bytes "
            f"for rollback copies and in-place updates, have {available_bytes:,}."
        )

    backups: dict[str, Path] = {}
    mutation_started = False
    rollback_succeeded = True
    committed = False

    def write_file(path: Path, raw: bytes) -> None:
        with path.open("wb") as handle:
            handle.write(raw)
            handle.flush()
            os.fsync(handle.fileno())

    try:
        for key, raw in (("graph_gzip", graph_backup), ("runtime_gzip", ui_backup)):
            with tempfile.NamedTemporaryFile(dir=GRAPH.parent, delete=False) as handle:
                backups[key] = Path(handle.name)
                handle.write(raw)
                handle.flush()
                os.fsync(handle.fileno())
        if gzip.decompress(backups["graph_gzip"].read_bytes()) != originals[GRAPH]:
            raise SystemExit("Graph rollback copy verification failed.")
        if gzip.decompress(backups["runtime_gzip"].read_bytes()) != originals[UI]:
            raise SystemExit("Runtime rollback copy verification failed.")
        for path, original in originals.items():
            if path.read_bytes() != original:
                raise SystemExit(f"Concurrent edit detected at {path}; refusing to overwrite it")
        mutation_started = True
        for path, raw in payloads.items():
            write_file(path, raw)
        if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
            raise SystemExit("Compressed graph post-write check failed.")
        committed = True
    finally:
        if mutation_started and not committed:
            try:
                write_file(GRAPH, gzip.decompress(backups["graph_gzip"].read_bytes()))
                write_file(GRAPH_GZ, backups["graph_gzip"].read_bytes())
                write_file(UI, gzip.decompress(backups["runtime_gzip"].read_bytes()))
            except Exception:
                rollback_succeeded = False
        if committed or rollback_succeeded:
            for backup_path in backups.values():
                backup_path.unlink(missing_ok=True)
        elif backups:
            raise RuntimeError("Rollback failed; preserve these recovery files: " + ", ".join(map(str, backups.values())))


def main() -> None:
    original_graph = GRAPH.read_bytes()
    original_gzip = GRAPH_GZ.read_bytes()
    original_ui = UI.read_bytes()
    if gzip.decompress(original_gzip) != original_graph:
        raise SystemExit("Compressed graph does not match JSON; reconcile first.")
    graph = json.loads(original_graph)
    ui = json.loads(original_ui)
    graph_nodes = {node["id"]: node for node in graph["nodes"]}
    ui_nodes = ui["nodes_by_id"]
    before_structure = structural_signature(graph)
    before_protected = protected_nodes(graph_nodes)
    before_alt_compare = digest(alternative_comparison_fields(graph))
    before_route_alt_compare = digest(alternative_comparison_fields(graph.get("role_tool_routes", [])))
    before_ui_protected = protected_nodes(ui_nodes)
    before_ui_alt_compare = digest(alternative_comparison_fields(ui))

    source_counts_graph = add_node_sources(graph, graph_nodes)
    source_counts_ui = add_node_sources(ui, ui_nodes, GRAPH_ONLY_COPY_NODE_IDS)
    if source_counts_graph["registry_added"] != source_counts_ui["registry_added"]:
        raise SystemExit("Graph and runtime source registries differ")
    apply_node_copy(graph_nodes)
    apply_node_copy(ui_nodes, GRAPH_ONLY_COPY_NODE_IDS)
    role_routes_updated = route_updates(graph)
    role_routes_updated_ui = route_updates(ui)
    if role_routes_updated != role_routes_updated_ui:
        raise SystemExit("Graph/runtime role route counts differ")

    if structural_signature(graph) != before_structure:
        raise SystemExit("Graph topology or route identity changed; refusing to write")
    if protected_nodes(graph_nodes) != before_protected or protected_nodes(ui_nodes) != before_ui_protected:
        raise SystemExit("A protected owner, lane, visibility or selection field changed")
    if digest(alternative_comparison_fields(graph)) != before_alt_compare:
        raise SystemExit("An alternative/comparison field changed; refusing to write")
    if digest(alternative_comparison_fields(graph.get("role_tool_routes", []))) != before_route_alt_compare:
        raise SystemExit("A role-route alternative/comparison changed; refusing to write")
    if digest(alternative_comparison_fields(ui)) != before_ui_alt_compare:
        raise SystemExit("An alternative/comparison field changed in runtime UI data")
    for node_id, fields in {**DOMAIN_COPY, **AREA_COPY, **AREA_OPTION_COPY}.items():
        for field, value in fields.items():
            if graph_nodes[node_id].get(field) != value:
                raise SystemExit(f"Canonical graph copy mismatch at {node_id}.{field}")
            if node_id in ui_nodes and ui_nodes[node_id].get(field) != value:
                raise SystemExit(f"Graph/runtime copy mismatch at {node_id}.{field}")
    for node_id, source_ids in SOURCE_BY_NODE.items():
        if node_id in ui_nodes and graph_nodes[node_id].get("source_references") != ui_nodes[node_id].get("source_references"):
            raise SystemExit(f"Graph/runtime source refs differ at {node_id}")

    graph_bytes = json.dumps(graph, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    ui_bytes = json.dumps(ui, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    gzip_bytes = gzip.compress(graph_bytes, compresslevel=9, mtime=0)
    atomic_write_many({GRAPH: graph_bytes, GRAPH_GZ: gzip_bytes, UI: ui_bytes}, {GRAPH: original_graph, GRAPH_GZ: original_gzip, UI: original_ui})
    if gzip.decompress(GRAPH_GZ.read_bytes()) != GRAPH.read_bytes():
        raise SystemExit("Compressed graph post-write check failed")

    kind_counts = Counter(node.get("kind") for node_id, node in graph_nodes.items() if node_id in set(DOMAIN_COPY) | set(AREA_COPY) | set(AREA_OPTION_COPY))
    report = {
        "as_of": AS_OF,
        "copy_only": True,
        "domain_tool_nodes_updated": len(DOMAIN_COPY),
        "area_tool_records_updated": len(AREA_COPY),
        "area_tool_options_updated": len(AREA_OPTION_COPY),
        "role_tool_routes_updated": role_routes_updated,
        "tool_nodes_by_kind": dict(kind_counts),
        "source_registry_records_added": source_counts_graph["registry_added"],
        "source_references_added_to_nodes": source_counts_graph["node_refs_added"],
        "runtime_source_references_added_to_nodes": source_counts_ui["node_refs_added"],
        "graph_only_source_references_not_projected": source_counts_ui["graph_only_refs_skipped"],
        "source_records": len(SOURCE_RECORDS),
        "alternatives_and_comparisons_unchanged": True,
        "role_route_context_prerequisites_alternatives_official_refs_and_resources_unchanged": True,
        "node_ids_edges_route_identity_ownership_lanes_visibility_and_selection_unchanged": True,
        "graph_runtime_copy_matches_for_projected_nodes": True,
        "graph_only_copy_nodes_preserved_outside_runtime_projection": sorted(GRAPH_ONLY_COPY_NODE_IDS),
        "compressed_graph_matches_json": True,
        "files": [str(GRAPH.relative_to(ROOT)), str(GRAPH_GZ.relative_to(ROOT)), str(UI.relative_to(ROOT))],
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
