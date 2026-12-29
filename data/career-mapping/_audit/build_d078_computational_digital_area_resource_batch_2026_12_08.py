from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from d078_area_resource_enrichment import (
    AREA_INVENTORY_PATH,
    AUDIT_DIR,
    DOMAIN_INVENTORY_PATH,
    _domain_resource_catalog,
    _read_json,
)


OUTPUT_PATH = AUDIT_DIR / "d078_area_resource_enrichment_2026_12_08_computational_digital.json"
AREA_ID = "D078:computational-digital-social-science"
REVIEW_DATE = "2026-12-29"


NEW_RESOURCES = [{
    "id": "d078-area-css-datacarpentry-r-socialsci-course",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "Data Carpentry: R for Social Scientists",
    "provider": "The Carpentries / Data Carpentry",
    "region": "global",
    "accessType": "free",
    "mediaType": "course",
    "learningLevel": "beginner",
    "sequenceOrder": 5,
    "url": "https://datacarpentry.github.io/r-socialsci/",
    "sourceUrl": "https://datacarpentry.github.io/r-socialsci/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "datacarpentry-r-socialsci-learner-course",
        "source_type": "open social-science data-literacy course",
        "locator": "Beginner lesson for social-science researchers with no prior programming: install R/RStudio, import CSV data, understand data frames and factors, add/remove rows and columns, calculate summaries and make introductory plots; optional R Markdown supports rerunnable reports.",
        "access_terms": "Learner materials are free and licensed CC BY 4.0. Requires R and RStudio, plus tidyverse and here packages. The included SAFI sample dataset is not a Nigerian dataset or Nigerian evidence.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "official_learner_view_rechecked_2026_12_29_for_beginner_scope_direct_episodes_prerequisites_and_license",
    },
}, {
    "id": "d078-area-sna-glasgow-intermediate-r-tutorial",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "Introduction to Social Network Analysis: R tutorial",
    "provider": "Cristina Chueca Del Cerro; University of Glasgow MSc course context",
    "region": "global",
    "accessType": "free",
    "mediaType": "tutorial",
    "learningLevel": "intermediate",
    "sequenceOrder": 37,
    "url": "https://chuecadelc.github.io/IntroSNA/",
    "sourceUrl": "https://chuecadelc.github.io/IntroSNA/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "glasgow-intro-sna-r-tutorial-chueca-del-cerro",
        "source_type": "university MSc social-network-analysis hands-on tutorial",
        "locator": "Follow the R walkthrough from node/edge tables and graph creation through degree, density, path-length, closeness and betweenness measures to visualisation and a small constructed network. It assumes basic R use; the course-linked sample files may require Moodle access, but the page includes code for making a small example. Synthetic/course examples are not Nigerian evidence.",
        "access_terms": "Tutorial page is publicly readable without a fee. No reuse licence is stated; link to the page and do not copy or rehost its text, code or figures. R packages and sample-data availability may vary.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "author_tutorial_page_checked_for_university_MSc_context_R_workflow_network_measures_visualisation_and_small_network_exercise",
    },
}, {
    "id": "d078-area-abm-tudelft-experimental-design",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "TU Delft ABM experimentation: parameter sweeps and model runs",
    "provider": "TU Delft OpenCourseWare",
    "region": "global",
    "accessType": "free",
    "mediaType": "document",
    "learningLevel": "advanced",
    "sequenceOrder": 80,
    "url": "https://ocw.tudelft.nl/wp-content/uploads/LectureExperimentalDesign_2012.pdf",
    "sourceUrl": "https://ocw.tudelft.nl/course-lectures/6-experimentation/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "tudelft-ocw-abm-experimentation-lecture-slides",
        "source_type": "advanced university open-course lecture slides",
        "locator": "For Agent-based modelling: explore how stated social rules could produce group patterns. Advanced ABM experimentation lecture: model-run design and repeatability, scenario space, parameter sweeps, full-factorial and Latin-hypercube designs, Monte Carlo analysis, and computational requirements. It assumes prior ABM concepts; this is a methods document rather than a beginner coding tutorial or Nigerian case study.",
        "access_terms": "Free direct PDF. The TU Delft course page identifies the course as advanced and the materials as CC BY-NC-SA 4.0. Link to the original PDF; retain attribution and the non-commercial/share-alike terms if adapting it.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "official_course_page_and_direct_14_page_slides_checked_for_advanced_abm_experiment_design_parameter_sweeps_and_license",
    },
}, {
    "id": "d078-area-css-ukds-rdm-foundations",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "UK Data Service: Foundations of research data management",
    "provider": "UK Data Service",
    "region": "global",
    "accessType": "free",
    "mediaType": "webpage",
    "learningLevel": "beginner",
    "sequenceOrder": 5,
    "url": "https://ukdataservice.ac.uk/learning-hub/data-producer-support/foundations-of-research-data-management/",
    "sourceUrl": "https://ukdataservice.ac.uk/learning-hub/data-producer-support/foundations-of-research-data-management/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "ukds-foundations-research-data-management",
        "source_type": "social-science data-management learning hub",
        "locator": "For Record where digital data came from and how they were handled. Beginner orientation to organizing, documenting, preserving, sharing and reusing research data, with linked sections on data lifecycle and legal/ethical responsibilities. Apply it to provenance and responsible handling of digital social data; it does not replace Nigerian law or platform-specific ethics review.",
        "access_terms": "The learning page is free to read. No blanket reuse licence for page text is stated; link to the original and do not copy or rehost its content. UK guidance is not Nigerian legal advice.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "official_learning_page_checked_for_data_documentation_fair_lifecycle_and_legal_ethical_responsibility_links",
    },
}, {
    "id": "d078-area-css-sicss-digital-trace-intro-video",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "SICSS: What is Digital Trace Data?",
    "provider": "Summer Institute in Computational Social Science; Chris Bail, Duke University",
    "region": "global",
    "accessType": "free",
    "mediaType": "video",
    "learningLevel": "beginner",
    "sequenceOrder": 5,
    "url": "https://www.youtube.com/watch?v=uuSWQN7uYhk",
    "sourceUrl": "https://sicss.io/overview/digital-trace-data-intro",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "sicss-what-is-digital-trace-data-chris-bail-video",
        "source_type": "computational social science introductory lecture video",
        "locator": "For Digital-trace sampling: define what a platform records and who is represented. Beginner video defining digital trace data and introducing its use for studying human behaviour. Use as the construct-and-question starting point; it is not a probability-sampling lesson, so continue with the linked methods resources on selection, representativeness and bias. The examples are not Nigerian evidence.",
        "access_terms": "Free to watch on YouTube. No reuse licence is stated; link to the original video and do not download, rehost or imply Nigerian coverage.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "SICSS_video_listing_checked_for_author_introductory_scope_and_direct_player_url",
    },
}, {
    "id": "d078-area-css-jupyterbook-execution-guide",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "Jupyter Book: Execute and compute reproducible notebooks",
    "provider": "Jupyter Book / MyST documentation",
    "region": "global",
    "accessType": "free",
    "mediaType": "document",
    "learningLevel": "advanced",
    "sequenceOrder": 80,
    "url": "https://jupyterbook.org/stable/execution/",
    "sourceUrl": "https://jupyterbook.org/stable/execution/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "jupyterbook-execute-compute-user-guide",
        "source_type": "official computational publishing documentation",
        "locator": "For Jupyter notebooks: record analysis steps with code, notes and results. Advanced notebook-publishing workflow: execute code at build time, select kernels and timeouts, cache outputs, reuse results, author executable MyST pages and offer browser-based remote execution. It assumes basic Jupyter/Python familiarity and complements, rather than replaces, the notebook interface manual.",
        "access_terms": "Free official online documentation. Link to the guide; check the current linked MyST and Binder services before relying on hosted execution. No Nigerian dataset is supplied.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "official_user_guide_checked_for_execution_kernels_timeouts_caching_reused_outputs_and_browser_execution",
    },
}, {
    "id": "d078-area-css-pandas-large-data-guide",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "pandas: Scaling to large datasets",
    "provider": "pandas project documentation",
    "region": "global",
    "accessType": "free",
    "mediaType": "document",
    "learningLevel": "advanced",
    "sequenceOrder": 80,
    "url": "https://pandas.pydata.org/docs/user_guide/scale.html",
    "sourceUrl": "https://pandas.pydata.org/docs/user_guide/scale.html",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "pandas-official-scaling-large-datasets-guide",
        "source_type": "official advanced tabular-data documentation",
        "locator": "For pandas: work with survey and administrative-data tables in Python. Advanced applied guide to large tabular research data: load fewer columns, choose efficient dtypes, inspect memory use and process suitable workloads in chunks; it also explains when chunking is not appropriate. Examples are synthetic, not Nigerian survey evidence.",
        "access_terms": "Free official online documentation. Link to the current guide; do not treat its synthetic examples as Nigerian data or generalize chunking beyond the documented workload limits.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "official_pandas_user_guide_checked_for_memory_reduction_dtype_selection_and_chunking_caveats",
    },
}, {
    "id": "d078-area-css-ibm-text-classification-video",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "IBM Technology: Text Classification — AI Techniques and Real-World Applications",
    "provider": "IBM Technology",
    "region": "global",
    "accessType": "free",
    "mediaType": "video",
    "learningLevel": "beginner",
    "sequenceOrder": 5,
    "url": "https://www.youtube.com/watch?v=hHiPs_wICsE",
    "sourceUrl": "https://www.youtube.com/watch?v=hHiPs_wICsE",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "ibm-technology-intro-text-classification-video",
        "source_type": "introductory text-classification video",
        "locator": "For Predict a defined text category with a model, then check its errors. Beginner conceptual video covering binary, multiclass and multilabel text classification, common training challenges and examples such as sentiment analysis. It is not a social-science coding lab or Nigerian corpus; use the later NaijaSenti, scikit-learn and spaCy resources for applied practice and local-language limitations.",
        "access_terms": "Free to watch on YouTube. No reuse licence is stated; link to the original video and do not download or rehost it.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "IBM_Technology_video_listing_checked_for_classification_types_examples_and_training_challenges",
    },
}, {
    "id": "d078-area-css-python-data-analysis-book",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "Python for Data Analysis, 3rd edition: applied data workflow",
    "provider": "Wes McKinney / O'Reilly open edition",
    "region": "global",
    "accessType": "free",
    "mediaType": "book",
    "learningLevel": "advanced",
    "sequenceOrder": 80,
    "url": "https://wesmckinney.com/book/",
    "sourceUrl": "https://wesmckinney.com/book/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "wes-mckinney-python-for-data-analysis-3e-open-edition",
        "source_type": "open-access applied Python data-analysis book",
        "locator": "For Python for a repeatable social-science data workflow. Advanced continuation for learners with Python basics: use the book's pandas data-wrangling, grouping, time-series, modelling-library and end-to-end analysis chapters to build auditable social-data workflows. Its examples are general data-analysis examples, not sociology or Nigerian evidence; pair with the area's NaijaSenti corpus for domain application.",
        "access_terms": "The complete HTML edition is free to read. The book text is not licensed for copying or rehosting; code examples are MIT-licensed. Link to the author's edition and preserve this distinction.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "author_open_edition_checked_for_current_contents_free_reading_and_separate_text_and_code_licences",
    },
}, {
    "id": "d078-area-css-advanced-r-book",
    "domainId": "D078",
    "ownershipScope": "domain",
    "reviewStatus": "approved_guidance_v1",
    "resourceType": "skill_learning",
    "targetName": "Advanced R: programming depth for social-data workflows",
    "provider": "Hadley Wickham / Advanced R",
    "region": "global",
    "accessType": "free",
    "mediaType": "book",
    "learningLevel": "advanced",
    "sequenceOrder": 80,
    "url": "https://adv-r.hadley.nz/",
    "sourceUrl": "https://adv-r.hadley.nz/",
    "sourceConfidence": "high",
    "dataState": "source_backed",
    "sourceProvenance": {
        "source_id": "hadley-wickham-advanced-r-open-book",
        "source_type": "open advanced R programming book",
        "locator": "For R for social-science data analysis. Expert-level continuation after introductory R and social-science data work: deepen functions, environments, functional and object-oriented programming, metaprogramming, performance and profiling. The author requires substantial prior coding and says this is not a data-analysis textbook; use it to strengthen the R workflow, not as a substitute for substantive methods.",
        "access_terms": "Free online book under CC BY-NC-SA 4.0; the code is MIT-licensed. Preserve attribution and the applicable share-alike/non-commercial terms when adapting book text.",
        "accessed_on": REVIEW_DATE,
        "verification_status": "author_book_checked_for_advanced_prerequisites_scope_and_text_and_code_licences",
    },
}]


TARGET_GROUPS = {
    "area:d078-computational-digital-social-science": "AREA_OVERVIEW",
    "area_enrichment_item:d078-computational-digital-social-science-agent-based-social-simulation": "AGENT_BASED",
    "area_enrichment_item:d078-computational-digital-social-science-computational-question-formulation": "QUESTION_FORMULATION",
    "area_enrichment_item:d078-computational-digital-social-science-content-analysis-and-text-classification": "TEXT_ANALYSIS",
    "area_enrichment_item:d078-computational-digital-social-science-data-provenance-and-digital-ethics": "DIGITAL_ETHICS",
    "area_enrichment_item:d078-computational-digital-social-science-digital-trace-construct-and-sampling": "DIGITAL_TRACE",
    "area_enrichment_item:d078-computational-digital-social-science-interpretable-statistical-modeling": "STATISTICAL_MODELING",
    "area_enrichment_item:d078-computational-digital-social-science-jupyter-reproducible-environment": "JUPYTER",
    "area_enrichment_item:d078-computational-digital-social-science-network-analysis-method": "NETWORK_ANALYSIS",
    "area_enrichment_item:d078-computational-digital-social-science-networkx-or-gephi": "NETWORK_TOOL",
    "area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data": "PANDAS",
    "area_enrichment_item:d078-computational-digital-social-science-predictive-text-modeling": "PREDICTIVE_TEXT",
    "area_enrichment_item:d078-computational-digital-social-science-python-social-data-workflow": "PYTHON_WORKFLOW",
    "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow": "R_WORKFLOW",
    "area_enrichment_item:d078-computational-digital-social-science-reproducible-data-cleaning": "REPRODUCIBLE",
    "area-task:d078-computational-digital-social-science-core-task-family": "AREA_OVERVIEW",
    "area-task:d078-computational-digital-social-science-digital-trace-content-analysis": "DIGITAL_TRACE_ANALYSIS",
    "area-task:d078-computational-digital-social-science-reproducible-social-data": "REPRODUCIBLE",
}


GROUP_RESOURCES = {
    "AREA_OVERVIEW": ["d078-method4-css-textbook", "d078-method4-css-ukds-video", "d078-method4-css-edinburgh-open-course", "d078-b26-naijasenti-paper"],
    "AGENT_BASED": ["d078-b9-mesa-first-model", "d078-b9-mesa-complexity-course", "d078-b9-mesa-session1-video", "d078-b27-lagos-abm-paper", "d078-area-abm-tudelft-experimental-design"],
    "QUESTION_FORMULATION": ["d078-method4-css-edinburgh-open-course", "d078-method4-css-textbook", "d078-method4-css-ukds-video", "d078-b26-naijasenti-paper"],
    "TEXT_ANALYSIS": ["d078-b26-naijasenti-paper", "d078-b26-naijasenti-data", "d078-b26-quanteda-video", "d078-b26-quanteda-quickstart", "d078-b19-spacy-training"],
    "DIGITAL_ETHICS": ["d078-method4-digital-aoir-guidelines", "d078-method4-digital-course", "d078-method4-digital-nigeria-law", "d078-method4-digital-webscraping-ethics", "d078-method4-data-nbs-privacy-policy", "d078-area-css-ukds-rdm-foundations"],
    "DIGITAL_TRACE": ["d078-method4-digital-course", "d078-method4-css-textbook", "d078-method4-digital-aoir-guidelines", "d078-method4-digital-nigeria-law", "d078-method4-digital-webscraping-ethics", "d078-area-css-sicss-digital-trace-intro-video"],
    "STATISTICAL_MODELING": ["d078-method4-css-edinburgh-open-course", "d078-b20-openstax-regression-equation", "d078-b20-simple-regression-r-video", "d078-b20-r-lm", "d078-b27-nbs-ghs-panel"],
    "JUPYTER": ["d078-b9-jupyter-notebook-basics", "d078-b9-jupyter-notebook-manual", "d078-b9-jupyter-microsoft-video", "d078-b27-nbs-ghs-panel", "d078-area-css-jupyterbook-execution-guide"],
    "NETWORK_ANALYSIS": ["d078-network-hanneman-data", "d078-b23-ukds-sna-slides", "d078-network-networkx-tutorial", "d078-network-turing-structural-video", "d078-area-sna-glasgow-intermediate-r-tutorial", "d078-network-oyo-sna-case"],
    "NETWORK_TOOL": ["d078-network-networkx-tutorial", "d078-network-networkx-pydata-video", "d078-network-gephi-lite-app", "d078-network-gephi-lite-docs", "d078-network-oyo-sna-case"],
    "PANDAS": ["d078-b9-pandas-datacarpentry-socialsci", "d078-b9-pandas-intro-tutorials", "d078-b9-pandas-sicss-video", "d078-b27-nbs-ghs-panel", "d078-area-css-pandas-large-data-guide"],
    "PREDICTIVE_TEXT": ["d078-b26-naijasenti-paper", "d078-b26-naijasenti-data", "d078-b9-sklearn-text-data", "d078-b19-spacy-training", "d078-b19-spacy-video", "d078-area-css-ibm-text-classification-video"],
    "PYTHON_WORKFLOW": ["d078-b9-pandas-datacarpentry-socialsci", "d078-b13-python-py4e-book", "d078-b13-python-video", "d078-b26-naijasenti-data", "d078-b9-pandas-intro-tutorials", "d078-area-css-python-data-analysis-book"],
    "R_WORKFLOW": ["d078-area-css-datacarpentry-r-socialsci-course", "d078-b35-r-introduction-manual", "d078-b26-quanteda-quickstart", "d078-b26-quanteda-video", "d078-b26-quanteda-cran", "d078-b26-naijasenti-data", "d078-b26-quanteda-joss-paper", "d078-area-css-advanced-r-book"],
    "REPRODUCIBLE": ["d078-area-css-datacarpentry-r-socialsci-course", "d078-method4-data-ukds-guide", "d078-method4-data-ukds-documenting-module", "d078-method4-data-ukds-workshop-video", "d078-b27-nbs-ghs-panel", "d078-method4-data-nbs-privacy-policy"],
    "DIGITAL_TRACE_ANALYSIS": ["d078-method4-digital-course", "d078-method4-digital-webscraping-ethics", "d078-b26-naijasenti-data", "d078-b26-quanteda-video", "d078-method4-digital-nigeria-law", "d078-method4-digital-aoir-guidelines"],
}

TARGET_REVIEW_DATES = {
    "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow": "2026-12-19",
    "area-task:d078-computational-digital-social-science-reproducible-social-data": REVIEW_DATE,
}

TARGET_RESOURCE_LOCATORS = {
    "area_enrichment_item:d078-computational-digital-social-science-network-analysis-method": {
        "d078-area-sna-glasgow-intermediate-r-tutorial": "Intermediate hands-on R tutorial: move from graph creation to degree, density, path length, closeness, betweenness and network visualisation, then construct a small example. Basic R is assumed; course-linked sample data may need Moodle access. This is a methods exercise, not Nigerian evidence. Target: Network analysis: study recorded ties among people, groups or organizations."
    },
    "area-task:d078-computational-digital-social-science-reproducible-social-data": {
        "d078-area-css-datacarpentry-r-socialsci-course": "Build a reproducible workflow for a bounded social-science dataset: preserve provenance, clean and document variables, analyse a stated question, visualise results and report limits. Begin here: this no-prior-programming course teaches CSV import, data-frame and factor basics, variable editing, summary statistics and introductory plotting; its optional R Markdown episode supports executable, rerunnable analysis reports. Continue with the UK Data Service documentation guidance and webinar for provenance and recording decisions. The teaching dataset is not Nigerian evidence.",
    },
    "area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow": {
        "d078-b35-r-introduction-manual": "Official R manual: sections 1.5-1.6 for first use and a sample session, section 6.3 for data frames, and section 7.1 for file import. Pair these general R foundations with the Data Carpentry social-science course and the NaijaSenti corpus; Chapter 11 model syntax assumes prior statistical knowledge. Target: R for social-science data analysis.",
        "d078-area-css-advanced-r-book": "Advanced R programming continuation after the beginner Data Carpentry course and R manual: functions, environments, functional and object-oriented programming, metaprogramming, profiling and performance. The author explicitly distinguishes this programming book from a data-analysis text; keep substantive methods practice in the linked social-science materials. Target: R for social-science data analysis."
    },
    "area_enrichment_item:d078-computational-digital-social-science-agent-based-social-simulation": {
        "d078-area-abm-tudelft-experimental-design": "For Agent-based modelling: explore how stated social rules could produce group patterns. Advanced methods document, not a beginner coding tutorial: design repeatable ABM runs, parameter sweeps, scenario spaces, full-factorial and Latin-hypercube experiments, and Monte Carlo sensitivity checks. Read after the Mesa first-model resources. It is general methods material, not a Nigerian case study."
    },
    "area_enrichment_item:d078-computational-digital-social-science-data-provenance-and-digital-ethics": {
        "d078-area-css-ukds-rdm-foundations": "Start with this beginner overview of research-data organization, documentation, lifecycle and responsible sharing, then open its linked legal/ethical-responsibility section. Combine with the Nigerian legal and platform-specific resources already in this sequence; UK guidance is not Nigerian law. Target: data provenance and digital ethics."
    },
    "area_enrichment_item:d078-computational-digital-social-science-digital-trace-construct-and-sampling": {
        "d078-area-css-sicss-digital-trace-intro-video": "Beginner video to establish what counts as digital trace data and how such records can motivate social-science questions. It does not teach probability sampling; continue with the existing resources on data selection, representativeness and bias. The examples are not Nigerian evidence. Target: digital-trace construct and sampling."
    },
    "area_enrichment_item:d078-computational-digital-social-science-jupyter-reproducible-environment": {
        "d078-area-css-jupyterbook-execution-guide": "Advanced continuation after basic notebooks: learn build-time execution, kernel and timeout configuration, caching, output reuse, executable MyST pages and remote browser kernels. It addresses reproducible notebook publishing rather than basic Jupyter setup. Target: Jupyter reproducible environment."
    },
    "area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data": {
        "d078-area-css-pandas-large-data-guide": "Advanced applied pandas guide for scaling tabular social research: reduce loaded columns, select efficient dtypes, profile memory and use chunking only where operations permit it. Examples are synthetic and do not replace Nigerian survey documentation. Target: pandas tabular research data."
    },
    "area_enrichment_item:d078-computational-digital-social-science-predictive-text-modeling": {
        "d078-area-css-ibm-text-classification-video": "Begin with this short conceptual video on binary, multiclass and multilabel text classification and common training challenges; it is not a social-science coding exercise. Continue with the linked scikit-learn and spaCy tutorials and test assumptions against NaijaSenti rather than treating the video examples as Nigerian evidence. Target: predictive text modelling."
    },
    "area_enrichment_item:d078-computational-digital-social-science-python-social-data-workflow": {
        "d078-area-css-python-data-analysis-book": "Advanced continuation after Python basics: use the author's free-to-read book for pandas data wrangling, grouping, time series, modelling libraries and end-to-end analysis. Its text is not licensed for copying; code has a separate MIT licence. Pair its general examples with the NaijaSenti data already linked here. Target: Python social-data workflow."
    },
}


def build_batch() -> dict[str, Any]:
    area_inventory = _read_json(AREA_INVENTORY_PATH)
    domain_inventory = _read_json(DOMAIN_INVENTORY_PATH)
    expected_targets = {
        target["target_id"]: target
        for target in area_inventory.get("targets") or []
        if target.get("area_id") == AREA_ID
    }
    if len(expected_targets) != 18:
        raise ValueError(f"Computational/Digital Social Science denominator changed; expected 18, found {len(expected_targets)}")
    if set(TARGET_GROUPS) != set(expected_targets):
        raise ValueError("Computational/Digital Social Science target map does not exactly match the frozen inventory")

    resource_catalog = _domain_resource_catalog(domain_inventory)
    resource_catalog.update({resource["id"]: resource for resource in NEW_RESOURCES})
    used_resource_ids: set[str] = set()
    targets = []
    for target_id, inventory_target in sorted(expected_targets.items()):
        target_name = inventory_target["target_name"]
        links = []
        for resource_id in GROUP_RESOURCES[TARGET_GROUPS[target_id]]:
            resource = resource_catalog.get(resource_id)
            if resource is None:
                raise ValueError(f"Resource ID is missing from the closed catalog or new source list: {resource_id}")
            source_locator = (resource.get("sourceProvenance") or {}).get("locator")
            if not source_locator:
                raise ValueError(f"Resource has no inspected source locator: {resource_id}")
            locator = TARGET_RESOURCE_LOCATORS.get(target_id, {}).get(resource_id)
            if not locator:
                locator = f"{source_locator} Target: {target_name}."
            elif target_name not in locator:
                locator = f"{locator.rstrip()} Target: {target_name}."
            links.append({"resource_id": resource_id, "locator": locator})
            used_resource_ids.add(resource_id)
        targets.append({
            "target_id": target_id,
            "target_name": target_name,
            "area_id": AREA_ID,
            "quality_review_status": "closed",
            "quality_reviewed_on": TARGET_REVIEW_DATES.get(target_id, REVIEW_DATE),
            "nigeria_context_required": True,
            "resource_links": links,
        })

    unused_new = {resource["id"] for resource in NEW_RESOURCES} - used_resource_ids
    if unused_new:
        raise ValueError(f"Newly verified source records are unused: {sorted(unused_new)}")

    return {
        "schema_version": 1,
        "batch_id": "d078_computational_digital_area_resources_2026_12_08",
        "content_scope": "resource_links_only",
        "area_id": AREA_ID,
        "target_count": len(targets),
        "status": "locally_prepared_not_live",
        "quality_review_status": "closed_for_this_bounded_batch",
        "merge_existing_resources": True,
        "sources_reused_from": "D078_DOMAIN_LEARNING_RESOURCE_INVENTORY_2026_11_24.json",
        "targets": targets,
        "resources": NEW_RESOURCES,
    }


def main() -> None:
    OUTPUT_PATH.write_text(json.dumps(build_batch(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT_PATH.relative_to(OUTPUT_PATH.parents[3])}")


if __name__ == "__main__":
    main()
