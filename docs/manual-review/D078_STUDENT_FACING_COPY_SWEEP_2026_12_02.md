# D078 Student-Facing Copy Sweep

**Date:** 2026-11-07  
**Status:** Inventory and candidate issue report; not editorial approval.  
**Source:** Canonical D078 route graph and exported journey data.

> Heuristic flags create a human-review worklist. No flag is a pass, and this report does not claim novice comprehension or subject-matter approval.

## Inventory counts

- Graph: 1,899 nodes and 12,655 edges.
- Exported journey data: 1,537 nodes and 7,828 typed relationship records.
- Student-visible graph records with copy: 785; text units: 5,469; words: 135,014.
- Total audited units across graph records, static screen text, top-level journey copy and relationship explanations: 7,133.
- Method-combination explanations: 9 designs and 9 text units.
- Literal static UI text, quoted labels and programme-preview copy: 1,060 units; 81 contain candidate technical terms.
- Top-level D078 overview/transfer/method-context copy: 11 units; 8 contain candidate technical terms.
- Candidate terminology ledger: 267 distinct terms and 5,600 occurrences; every occurrence remains unreviewed until checked on its route.
- Excluded acronym context: tv — In the audited media-role descriptions, TV means television in a list of media formats; it is not a statistical or methodological term..
- Candidate terminology coverage: 262 of 267 candidate terms have a matched glossary rule; 7 are already expanded in source copy; 5 have neither. Each text unit is also simulated through the runtime helper; see the automated gate below. This does not certify definition accuracy or learner comprehension.
- Term evidence: 262 of 267 candidate terms have a source on a student-copy occurrence; 252 have a source linked to the glossary definition; 1 have neither. See per-term source IDs in the JSON. A glossary-definition source supports the explanation, not a particular route or claim.
- Source-checked glossary batch: 252 definitions were checked against their cited references; 15 candidate terms remain outside that batch. Subject-matter accuracy, context fit, screen first-use and learner review remain open for every candidate term.
- Export check: 49/63 checked domain, method, area, role and programme-transition fields match the student journey export; 14 mismatches; 7 areas and 19 roles; 0 target source IDs unresolved.
- Fields referenced by the journey but excluded by the data exporter: none.
- Relationship panel inventory: 593 resolved, ready edge records; 593 have stored explanations, 0 have none, 0 contain the generic internal note. Relationship copy itself is outside this edit lane.
- Isolated glossary-length simulation: 1,669 copy units exceed 70 words when glossary rules are applied independently. This is a per-field review cue, not a count of rendered paragraphs: the domain and area overviews and some item cards share first-use state, while other reusable components expand fields independently. The audit does not model screen grouping or actual rendering.
- Long units across graph copy, static screen text, top-level journey copy and relationship explanations: 1,111 exceed 32 words, 382 exceed 50, and 146 exceed 70 words.
- Exact stored-field aliases: 318 identical `description`/`overview` or `meaning`/`plain_language_meaning` pairs; the journey chooses one field in each pair, so this is not a count of repeated on-screen paragraphs.
- Encoding check: 0 replacement characters and 12 malformed UTF-8-as-text sequences across audited copy; valid curly quotes and dashes are not counted. Source-code-like snippets excluded from the static UI scan: 122.
- Automated copy gate: **fail** — 7 mechanical failure(s). It checks candidate-term definition coverage, definition chains, duplicate rules, source linkage, encoding, projection parity and glossary-render simulation only. Human factual, direct-route first-use, learner and rendered-screen review remain separate.

## Visible copy by record type

| Record type | Visible records | Copy units |
|---|---:|---:|
| programme_outcome | 236 | 472 |
| role_item_candidate | 164 | 1751 |
| area_enrichment_item | 115 | 1703 |
| domain_learning_item | 111 | 1092 |
| area_task_family | 43 | 56 |
| role_task_family | 19 | 57 |
| role | 19 | 57 |
| area_tool_option | 14 | 14 |
| programme_theme | 14 | 42 |
| tool | 12 | 24 |
| runtime_learning_item | 10 | 10 |
| method_combination_design | 9 | 63 |
| domain_emerging_learning_item | 8 | 80 |
| area_of_specialization | 7 | 21 |
| area_foundation | 2 | 8 |
| domain_route | 1 | 18 |
| programme_context | 1 | 1 |

## Surface-by-surface review

| Surface | Render path | Finding / remaining boundary |
|---|---|---|
| Sociology programme overview | `programmePreviewSections in ProgrammeDetailRefinedScreen` | four headed sections define Sociology and social institutions, explain a research question, evidence, surveys, interviews, observation and document research, work through a campus-service example, and explain informed consent, ethics review and their limits. Curriculum themes and recorded learning goals remain separate |
| Generic programme preview and unavailable states | `programmePreviewExplanation and programmePreviewUnavailableMessage` | course-title fallback and unavailable messages use student-facing wording without implying mastery or inventing curriculum content |
| Programme themes, outcomes and theme guidance | `DegreeSkills and D078MethodAwareJourney` | dynamic student copy now uses the term helper; themes stay distinct from recorded learning goals |
| Social Sciences domain overview and transfer | `D078MethodAwareJourney displayText` | the overview defines the field, evidence and methods; the orientation explains disciplinary viewpoints, administrative records, digital traces, consent and ethics review, questions, outputs and work steps. The bridge names what the three shared foundations prepare the learner to do, explains method or named-design choice, and states how supported domain learning, areas and roles follow. A scoped first-use set carries across visible overview, programme context and transfer copy |
| Domain overview before area/role entry | `D078AreaRoute and D078RoleRoute route initialization` | implemented_source_checked_rendered_review_open: direct and saved destinations show the domain overview step before area or role content; internal field-to-area and area-to-role actions carry the route marker. Rendered acceptance remains open |
| Programme-to-area transition | `ProgrammeDetailRefinedScreen ProgrammeDomainTransition` | connection text states that recorded course outcomes connect the programme and area |
| Generic domain-detail fallback | `DomainDetailScreen` | D078 bypasses this screen and uses D078MethodAwareJourney; generic domain copy is not counted as D078 rendered content |
| Methods and combined designs | `MethodChoicePanel learnerCopy` | method labels, explanations and programme notes now use the student copy helper |
| Technical terms and first-use explanations | `studentFacingCopy / explainTechnicalTerms and D078 displayText` | the D078 domain overview and each area overview now carry one scoped first-use set across their visible sections; item and role-task cards also share a set within the card. Other reusable components that call studentFacingCopy without a shared set expand each text field independently. The audit simulates fields independently and cannot establish which copy renders together, whether every specialist phrase was identified, definition accuracy or learner comprehension |
| Technical terms in item and method headings | `D078ItemCard and MethodCard label/meaning render order` | item and method headings remain concise; item meaning is visible beside the choice, and method meaning is visible before selection. Glossary tracking starts in the explanation rather than the title, so a clipped title cannot consume the first-use definition |
| Seven D078 area overviews | `D078AreaRoute from area student_orientation` | all seven canonical areas have source-linked introductions and separate explanations for scope, approaches, questions, outputs, workflow, limits and ethical care. Each area visit has its own first-use set, so it can explain terms when opened directly. The Psychology and Social Behaviour summary no longer exposes the internal D064 code or implies clinical training; area names, ownership and routes are unchanged |
| Area and role learning cards | `D078ItemCard displayText` | definitions, examples/approaches, context, outputs, limits and valid alternative notes are rendered as labeled sections |
| D078 role overviews | `D078RoleRoute role node description and linked task context` | 19 role summaries explain their documented work in plain language and preserve current area ownership and task links; no qualification or task-output claim was added |
| Relationship panel explanations | `D078RelationshipPanel` | owned by the relationship-panel workstream; this sweep inventories available explanations but does not edit or approve their wording or route context |
| Text prerequisite and complement annotations | `graph fields not projected as destinations` | not student destinations; show only after canonical edge/sequence review confirms a supported link |
| Role task outputs | `role_task_family records` | 19 task families have no separate output field; outputs remain an evidence-enrichment gap, not an inferred claim |

## Candidate issue counts

| Candidate flag | Records |
|---|---:|
| possible_internal_or_audit_language | 107 |
| missing_contextual_use | 98 |
| long_copy_unit_over_70_words | 69 |
| missing_task_output | 49 |
| missing_tool_definition | 14 |
| missing_tool_output_or_result | 14 |
| missing_tool_use_in_area | 14 |
| short_task_label_needs_explanation | 4 |

## Glossary definition chain candidates

These flags look for technical terms introduced by glossary definitions. Acronym name expansions and component terms explicitly defined in the same entry are filtered. Any remaining chain must be resolved before the automated copy gate can pass.

| Glossary entry | Candidate term(s) | Definition |
|---|---|---|
| `\bthematic analysis\b` | research question | thematic analysis (a way to develop and explain patterns of meaning across interviews, observations or documents in relation to a research question; a theme is more than a topic or a word that appears often) |
| `\bagent-based modeling\b` | model assumptions | agent-based modeling (a computer simulation in which represented people, groups or organizations follow stated rules and interact, so researchers can examine what larger patterns those interactions could produce; the result depends on the model assumptions) |
| `\bOpenLearn\b` | prior | OpenLearn (The Open University's free learning platform; a course level describes the prior study experience expected, not a qualification earned) |

## Remaining review targets

- Complete human subject-matter and first-use review for every candidate term and explanation; the automated gate verifies matched explanations, not their accuracy or a learner's understanding.
- Inspect independently enterable routes and rendered screens to confirm first-use explanations appear beside each item before selection; the domain-overview gate has source checks but still needs rendered acceptance.
- The route-entry gate is implemented: direct and saved area/role paths first show the D078 domain overview step. Confirm the handoff visually and check return behavior on device/browser.
- Review every flagged area, tool, task-family and role record in its actual screen context; decide edits from its source and task context rather than from the heuristic flag alone.
- Resolve the 19 role task families that lack a separate output field through evidence review; do not make up outputs to fill the display.
- Relationship-panel explanations are owned by another workstream; this report inventories their presence only and does not assess or edit their wording or route behavior.
- Human-review programme themes, recorded outcomes and student rewordings in their rendered sections for precision and plain-language flow; preserve the distinction between curriculum content and learner abilities.

## Copy revisions applied in this pass

These source-linked copy edits do not approve the whole D078 journey or clear the terminology ledger.
- **Sociology programme page:** four headed sections define Sociology and social institutions, explain a research question, evidence, survey, interview, observation and document research, compare what different sources show in a campus-service example, and define informed consent and ethics review with limits. Recorded curriculum themes and learning outcomes remain in their separate sections.
- **Social Sciences domain page:** the overview defines the field, evidence and methods. The orientation explains disciplinary viewpoints, administrative records, digital traces, participant consent and ethics review, then gives questions, outputs and a work sequence. The bridge states what the three shared foundations teach before method selection, defines a named combined design, and describes supported domain learning and downstream areas/roles; optionality and curriculum-link limits remain explicit.
- **Computational social research:** the definition explains algorithms, statistical models and simulations through their operation and distinguishes a research procedure from software. The context defines digital traces and gives social-research examples; its output names checks for missing or uneven information; limits cover representation, causality, simulation and privacy. Its requirement lane and destinations are unchanged.
- **JASP tool card:** the meaning names its menu-based statistical workflow, explains supported analysis examples and distinguishes frequentist from Bayesian result framing; researchers remain responsible for choosing a method that fits the question and data.
- **Seven area overviews:** summaries and structured introductions are source-linked, with explanations for scope, approaches, questions, outputs, work steps, limitations and ethical care. The Psychology and Social Behaviour summary removes the internal D064 label and distinguishes social research from clinical diagnosis or treatment without making a licensure claim. Economics output wording and the policy-brief and confidential-source explanations were clarified. Area ownership and routes remain unchanged.
- **First-use display:** the domain overview shares one explanation set across its visible overview and transfer sections; each area visit has a separate set across its summary and expanded orientation. Direct area and role entries show a field overview step first, then continue to their requested destination; their own first-use explanations remain available on those screens.
- **Nineteen role overviews:** descriptions are rewritten from linked task evidence and occupation sources; they retain existing role-to-area ownership and routes. The 19 role-task records without separate output evidence remain unfilled.
- **Technical terms:** the shared glossary defines research question, evidence, data, combined research design, social institutions, administrative records, informed consent and ethics review alongside existing method and statistics terms. The new core copy carries field-level source references; current candidate-term and occurrence counts are reported above. Subject-matter, screen-first-use and learner review remain open.
- **Evidence links:** new graph references support panel data structure and preparation, multilevel models, ARIMA variants, discourse analysis and conversation analysis. Sources are linked to the relevant method item rather than treated as proof that a method suits every question.
- **Projection and graph integrity:** the current graph was re-exported to the student journey payload. Copy updates preserve current node and edge identifiers and do not change requirement lanes, item ownership, routes or role fit.
- **Core copy sources:** [OpenStax What Is Sociology?](https://openstax.org/books/introduction-sociology-3e/pages/1-1-what-is-sociology), [OpenStax Sociological Research](https://openstax.org/books/introduction-sociology-3e/pages/2-2-research-methods), [NUC Social Sciences CCMAS](https://www.nuc.edu.ng/wp-content/uploads/2026/03/Social-Sciences-CCMAS-FINAL-2023-A.pdf), [UKRI ESRC informed consent guidance](https://www.ukri.org/councils/esrc/guidance-for-applicants/research-ethics-guidance/consent/), [ONS What Are Data?](https://www.ons.gov.uk/aboutus/usingpublicdatatoproducestatistics/learningaboutdata/learnmoreaboutwhoweareandwhatwedo/whataredata), [ONS administrative-data glossary](https://www.ons.gov.uk/census/censustransformationprogramme/administrativedatacensusproject/glossary), and [digital-trace data guidance](https://pmc.ncbi.nlm.nih.gov/articles/PMC11971172/).

## Exact flagged records

The JSON companion contains full copy text, owner context, source references, candidate technical terms and issue flags.
A copy unit is flagged as long only above 70 words; 146 audited units exceed that threshold across all audited surfaces. Shorter units are still subject to human accuracy and readability review.

| Record | Type | Area | Flags |
|---|---|---|---|
| area-task:d078-econ-computational-economic-scenarios | area_task_family | Economics and Applied Economic Analysis | missing_task_output |
| area-task:d078-econ-construct-and-analyze-data | area_task_family | Economics and Applied Economic Analysis | missing_task_output, short_task_label_needs_explanation |
| area-task:d078-econ-distribution-development-and-welfare | area_task_family | Economics and Applied Economic Analysis | missing_task_output |
| area-task:d078-econ-official-statistics-sector-and-policy-analysis | area_task_family | Economics and Applied Economic Analysis | missing_task_output |
| area-task:d078-econ-policy-and-program-evaluation | area_task_family | Economics and Applied Economic Analysis | missing_task_output, short_task_label_needs_explanation |
| area-task:d078-politics-governance-public-policy-ai-supported-policy-evidence-synthesis | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-citizen-participation-process | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-computational-policy-text-analysis | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-evaluate-ai-enabled-public-interventions | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-institution-and-policy-analysis | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-legislative-community-scorecard-oversight | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-monitoring-evaluation | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-regulatory-impact-assessment | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-politics-governance-public-policy-strategic-foresight-and-policy-scenarios | area_task_family | Politics, Governance and Public Policy | missing_task_output |
| area-task:d078-psychology-social-behaviour-behavioural-insights-intervention | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:d078-psychology-social-behaviour-conflict-context-analysis | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:d078-psychology-social-behaviour-qualitative-group-inquiry | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:d078-psychology-social-behaviour-quantitative-behavioural-analysis | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:d078-social-anthro-computational-social-inquiry | area_task_family | Sociology and Social Anthropology | missing_task_output |
| area-task:d078-social-anthro-fieldwork-and-community-evidence | area_task_family | Sociology and Social Anthropology | missing_task_output, short_task_label_needs_explanation |
| area-task:d078-social-anthro-qualitative-and-mixed-analysis | area_task_family | Sociology and Social Anthropology | missing_task_output, short_task_label_needs_explanation |
| area-task:d078-social-anthro-secondary-and-documentary-research | area_task_family | Sociology and Social Anthropology | missing_task_output |
| area-task:d078-social-anthro-survey-design-and-analysis | area_task_family | Sociology and Social Anthropology | missing_task_output |
| area-task:d078-social-behaviour-interaction-culturally-grounded-measure-adaptation | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:d078-social-behaviour-interaction-digital-trace-and-online-network-research | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:d078-social-behaviour-interaction-human-in-the-loop-ai-qualitative-analysis | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:d078-social-behaviour-interaction-study-ai-mediated-social-behaviour-and-simulation | area_task_family | Social Behaviour and Interaction | missing_task_output |
| area-task:econ-03 | area_task_family | Economics and Applied Economic Analysis | missing_task_output |
| area-task:econ-04 | area_task_family | Economics and Applied Economic Analysis | missing_task_output |
| area-task:soc-05 | area_task_family | Sociology and Social Anthropology | missing_task_output |
| area:d078-computational-digital-social-science | area_of_specialization | Computational and Digital Social Science | long_copy_unit_over_70_words |
| area:d078-economics-applied-analysis | area_of_specialization | Economics and Applied Economic Analysis | long_copy_unit_over_70_words |
| area:d078-human-geography-population | area_of_specialization | Human Geography and Population Studies | long_copy_unit_over_70_words |
| area:d078-politics-governance-public-policy | area_of_specialization | Politics, Governance and Public Policy | long_copy_unit_over_70_words |
| area:d078-psychology-social-behaviour | area_of_specialization | Social Behaviour and Interaction | long_copy_unit_over_70_words |
| area:d078-social-research-evaluation | area_of_specialization | Social Research and Evaluation | long_copy_unit_over_70_words |
| area:d078-sociology-social-anthropology | area_of_specialization | Sociology and Social Anthropology | long_copy_unit_over_70_words |
| area_enrichment_item:d078-a03-competency-evaluation-judgement | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a03-knowledge-institutions-policy | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a03-method-policy-evidence-review | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a03-method-programme-evaluation | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a03-method-survey-sampling | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a03-skill-policy-brief-writing | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a03-skill-stakeholder-mapping | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a03-tool-kobotoolbox-survey | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a04-competency-ethical-cultural-reflexivity | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-knowledge-behavioural-constructs | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-knowledge-identity-groups-context | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-method-behavioural-research-design | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-method-comparative-mixed-analysis | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-method-qualitative-group-inquiry | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-skill-group-pattern-interpretation | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-skill-measurement-analysis | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-tool-nvivo-tagging | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a04-tools-quantitative-alternatives | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-competency-inclusion-response-accountability | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-competency-options-impact-analysis | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-knowledge-regulatory-policy-cycle | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-method-community-scorecard | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-method-participation-design | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-method-ria | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-skill-public-evidence-tracking | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a03-tool-budget-imonitor | area_enrichment_item | Politics, Governance and Public Policy | missing_contextual_use |
| area_enrichment_item:d078-a34-a04-competency-conflict-sensitivity | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a34-a04-competency-contextual-intervention-evaluation | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a34-a04-method-behavioural-insights-cycle | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-a34-a04-method-conflict-analysis | area_enrichment_item | Social Behaviour and Interaction | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-agent-based-social-simulation | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-computational-question-formulation | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-content-analysis-and-text-classification | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-data-provenance-and-digital-ethics | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-digital-trace-construct-and-sampling | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-interpretable-statistical-modeling | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-jupyter-reproducible-environment | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-network-analysis-method | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-networkx-or-gephi | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-pandas-tabular-research-data | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-predictive-text-modeling | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-python-social-data-workflow | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-r-social-data-workflow | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-computational-digital-social-science-reproducible-data-cleaning | area_enrichment_item | Computational and Digital Social Science | missing_contextual_use |
| area_enrichment_item:d078-econ-agent-based-modeling | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-applied-econometrics | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-causal-evaluation | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-causal-ml | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-distributional-analysis | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-labour-statistics | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-llm-evidence-synthesis | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-national-accounts-measurement | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-nigeria-microdata | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-public-finance-statistics | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-r-python-analysis | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-reproducible-research | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-econ-time-series-analysis-and-forecasting | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:d078-human-geography-geographical-random-forest | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-census-survey-admin-appraisal | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-demographic-estimation-projection | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-migration-urbanisation-interpretation | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-population-measures | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-qgis-spatial-tool | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-spatial-analysis-method | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-spatial-concepts-and-place | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-spatial-data-provenance-scale | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-human-geography-population-spatial-pattern-communication | area_enrichment_item | Human Geography and Population Studies | missing_contextual_use |
| area_enrichment_item:d078-soc-ai-survey-question-drafting | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-caqdas-taguette-nvivo | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-digital-trace-ethics | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-document-analysis | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-ethnographic-fieldwork | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-interview-focusgroup | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-kobo-survey-field | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-llm-assisted-coding | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-llm-synthetic-pilot | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-quant-text-r | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-secondary-qual-analysis | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-social-network-analysis | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-survey-analysis-r | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-survey-design | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-soc-thematic-analysis | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-evaluation-design-and-evidence | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-field-and-document-method-choice | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-kobo-electronic-collection | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-programme-theory-and-logic | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-qualitative-coding-options | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-quantitative-analysis-choice | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-research-ethics-data-stewardship | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-spss-quantitative-tool | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-stakeholder-use-and-reporting | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:d078-social-research-evaluation-study-question-design | area_enrichment_item | Social Research and Evaluation | missing_contextual_use |
| area_enrichment_item:econ-a1 | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:econ-c1 | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:econ-c2 | area_enrichment_item | Economics and Applied Economic Analysis | missing_contextual_use |
| area_enrichment_item:soc-c2 | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_enrichment_item:soc-m3 | area_enrichment_item | Sociology and Social Anthropology | missing_contextual_use |
| area_tool_option:d078-a04-tool-limesurvey | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-nvivo | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-opensesame | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-psychopy | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-psytoolkit | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-python | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-r | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-spss | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-stata | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-a04-tool-taguette | area_tool_option | Social Behaviour and Interaction | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-hg-tool-arcgis-spatial-analyst | area_tool_option | Human Geography and Population Studies | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-hg-tool-geoda | area_tool_option | Human Geography and Population Studies | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-hg-tool-geopandas | area_tool_option | Human Geography and Population Studies | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| area_tool_option:d078-hg-tool-pysal-esda | area_tool_option | Human Geography and Population Studies | missing_tool_definition, missing_tool_output_or_result, missing_tool_use_in_area |
| domain-item:d078-computational-social-research | domain_learning_item | programme/domain/role | long_copy_unit_over_70_words |
| domain:D078 | domain_route | programme/domain/role | long_copy_unit_over_70_words |
| role-item:100:maintain-relations-with-local-representatives-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:101:liaise-with-local-authorities-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:102:genomics-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:104:genealogy-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:105:consult-information-sources-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:106:conduct-research-interview-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:107:write-work-related-reports-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:108:inspect-data-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:109:research-family-histories-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:10:project-management-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:110:conduct-qualitative-research-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:111:interpret-pedigree-charts-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:112:family-law-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:113:transcription-methods-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:114:copyright-legislation-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:115:suggest-revision-of-manuscripts-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:117:ethics-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:118:european-political-studies-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:119:excavation-techniques-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:11:religious-studies-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:120:execute-analytical-mathematical-calculations-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:121:experimental-psychology-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:122:family-law-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:123:financial-analysis-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:124:financial-forecasting-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:125:financial-markets-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:126:foreign-affairs-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:128:forensic-psychiatry-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:129:fraud-detection-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:12:statistics-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:130:fundamental-analysis-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:131:genealogy-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:132:genomics-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:133:geographic-information-systems-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:134:geographic-information-systems-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:135:geological-time-scale-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:136:geology-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:137:good-governance-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:138:government-policy-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:139:government-policy-implementation-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:13:analyse-market-financial-trends-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:140:history-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:141:history-of-literature-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:144:inspect-data-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:145:inspect-government-expenditures-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:146:international-business-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:147:international-commercial-transactions-rules-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:148:international-security-studies-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:149:international-tariffs-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:14:anthropology-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:150:international-trade-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:151:interpret-current-data-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:152:interpret-pedigree-charts-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:154:legal-requirements-in-the-social-sector-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:155:legal-research-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:156:legal-studies-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:157:liaise-with-local-authorities-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:158:liaise-with-local-authorities-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:159:literature-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:15:apply-statistical-analysis-techniques-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:161:maintain-relations-with-local-representatives-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:162:manage-database-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:163:manage-government-funded-programmes-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:164:management-consulting-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:165:market-analysis-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:166:market-analysis-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:167:market-research-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:168:marketing-analytics-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:169:mathematical-modelling-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:16:archaeology-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:170:mathematical-modelling-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:171:mathematics-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:172:meet-standards-of-practice-in-social-services-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:173:monitor-national-economy-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:17:business-analysis-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:18:business-management-principles-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:19:communication-studies-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:1:history-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:20:company-policies-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:21:consider-economic-criteria-in-decision-making-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:22:develop-economic-policies-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:23:develop-organisational-policies-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:24:environmental-economics-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:25:european-integration-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:26:gather-data-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:27:international-business-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:28:maintain-relations-with-local-representatives-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:29:maintain-relationships-with-government-agencies-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:2:financial-forecasting-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:30:mathematical-economics-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:31:media-law-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:32:media-studies-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:33:organisational-policies-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:34:osteology-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:35:paleography-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:36:policy-analysis-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:37:political-science-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:38:politics-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:39:public-finance-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:3:interview-techniques-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:40:quantitative-analysis-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:41:research-design-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:42:sanskrit-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:43:scientific-modelling-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:44:scientific-research-methodology-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:45:social-sciences-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:46:strategic-planning-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:47:surveying-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:48:tax-legislation-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:49:types-of-media-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:4:social-network-analysis-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:50:urban-planning-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:51:use-data-processing-techniques-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:52:write-research-proposals-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:53:accounting-techniques-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:54:action-research-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:56:advise-legislators-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:57:advise-on-legislative-acts-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:58:algorithms-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:59:analyse-legislation-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:5:sociology-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:60:analyse-market-financial-trends-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:61:analyse-recorded-sources-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:62:applied-zoology-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:63:apply-problem-solving-in-social-service-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:64:apply-quality-standards-in-social-services-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:65:apply-statistical-analysis-techniques-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:66:archaeology-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:67:art-history-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:68:assess-risk-factors-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:69:audit-techniques-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:6:spatial-planning-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:70:biology-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words, possible_internal_or_audit_language |
| role-item:71:biology-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words, possible_internal_or_audit_language |
| role-item:72:biometrics-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words, possible_internal_or_audit_language |
| role-item:73:bookkeeping-regulations-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:74:budgetary-principles-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:75:business-analytics-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:76:cadastral-taxation-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:77:carry-out-strategic-research-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:78:cartography-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:79:civil-law-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:7:journalism-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:80:commercial-law-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:82:computer-simulation-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:83:conduct-psychological-research-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:84:conduct-qualitative-research-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:85:conduct-research-interview-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:86:conservation-techniques-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:87:political-campaigning-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:88:good-governance-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:89:european-political-studies-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:8:multidisciplinary-research-optional | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-item:90:financial-forecasting-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:91:business-analysis-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:92:market-analysis-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:93:company-policies-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:94:develop-organisational-policies-essential | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:95:environmental-economics-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:96:government-policy-implementation-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:97:public-finance-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:98:civil-law-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:99:inspect-government-expenditures-optional | role_item_candidate | programme/domain/role | possible_internal_or_audit_language |
| role-item:9:politics-essential | role_item_candidate | programme/domain/role | long_copy_unit_over_70_words |
| role-task:d078:anthropologist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:archaeologist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:behavioural-scientist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:business-economics-researcher | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:criminologist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:demographer | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:economic-adviser | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:economic-development-coordinator | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:economic-policy-officer | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:economist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:genealogist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:geographer | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:media-scientist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:political-scientist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:social-work-researcher | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:sociologist | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:statistician | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:tax-policy-analyst | role_task_family | programme/domain/role | missing_task_output |
| role-task:d078:thanatology-researcher | role_task_family | programme/domain/role | missing_task_output |

### Copy units over 70 words

| Location | Type / field | Words | Text excerpt |
|---|---|---:|---|
| area:d078-computational-digital-social-science | area_of_specialization / description | 119 | This area uses computer-run steps to answer questions about people, groups and society, including how life is shaped by websites, apps and other digital services. Researchers can count words in public posts, represent do |
| area:d078-computational-digital-social-science | area_of_specialization / overview | 119 | This area uses computer-run steps to answer questions about people, groups and society, including how life is shaped by websites, apps and other digital services. Researchers can count words in public posts, represent do |
| area:d078-economics-applied-analysis | area_of_specialization / description | 121 | In this area, learners study how people, businesses and governments make choices when money, time and other resources are limited, and how those choices affect what is produced, what things cost, work and how income is s |
| area:d078-economics-applied-analysis | area_of_specialization / overview | 121 | In this area, learners study how people, businesses and governments make choices when money, time and other resources are limited, and how those choices affect what is produced, what things cost, work and how income is s |
| area:d078-human-geography-population | area_of_specialization / description | 87 | This area examines where people live and move, how the number and makeup of people in a place change, and how place affects access to services, work and resources. Researchers compare counts, rates—counts relative to a d |
| area:d078-human-geography-population | area_of_specialization / overview | 87 | This area examines where people live and move, how the number and makeup of people in a place change, and how place affects access to services, work and resources. Researchers compare counts, rates—counts relative to a d |
| area:d078-politics-governance-public-policy | area_of_specialization / description | 97 | This area studies who can make decisions for the public, how those decisions are made, and how governments put public plans into practice. A public policy is a government decision or action about an issue affecting the p |
| area:d078-politics-governance-public-policy | area_of_specialization / overview | 97 | This area studies who can make decisions for the public, how those decisions are made, and how governments put public plans into practice. A public policy is a government decision or action about an issue affecting the p |
| area:d078-psychology-social-behaviour | area_of_specialization / description | 114 | This area studies how people act with, respond to and influence one another in groups and everyday settings. It asks how a situation—such as a classroom rule, a family expectation or a group discussion—can affect what pe |
| area:d078-psychology-social-behaviour | area_of_specialization / overview | 114 | This area studies how people act with, respond to and influence one another in groups and everyday settings. It asks how a situation—such as a classroom rule, a family expectation or a group discussion—can affect what pe |
| area:d078-social-research-evaluation | area_of_specialization / description | 148 | This area plans and carries out studies that answer questions about people and society or examine a programme or government action. A qualitative study uses people's words or observations to understand experiences; a qua |
| area:d078-social-research-evaluation | area_of_specialization / overview | 148 | This area plans and carries out studies that answer questions about people and society or examine a programme or government action. A qualitative study uses people's words or observations to understand experiences; a qua |
| area:d078-sociology-social-anthropology | area_of_specialization / description | 130 | In this area, learners study how people live together in relationships, groups and communities. Sociology examines patterns across groups and institutions; social anthropology studies how people understand their world an |
| area:d078-sociology-social-anthropology | area_of_specialization / overview | 130 | In this area, learners study how people live together in relationships, groups and communities. Sociology examines patterns across groups and institutions; social anthropology studies how people understand their world an |
| domain-item:d078-computational-social-research | domain_learning_item / meaning | 118 | Computational social research uses computers to carry out defined steps on information about people and society. An algorithm gives step-by-step instructions to sort, count, match or classify records. A statistical model |
| domain-item:d078-computational-social-research | domain_learning_item / contextual_use | 107 | Digital traces are records of activity created when people use a digital service, such as posts, searches or transactions; they show only what that service records. For example, researchers might count topics in public p |
| domain:D078 | domain_route / overview | 83 | The social sciences are fields that study how people live together and how relationships, shared rules and organizations shape everyday life. Researchers use evidence—the information they gather or examine to answer a qu |
| domain:D078 | domain_route / student_orientation.whatItStudies | 77 | Sociology studies relationships, groups and institutions—lasting arrangements and organizations that shape shared life, such as families, schools and governments. Economics asks how people make choices when time, money a |
| domain:D078 | domain_route / student_orientation.whatPeopleDo | 107 | Researchers may ask people questions, watch and record what happens, or examine documents and records. Administrative records—information an organization creates while registering people, providing a service or keeping i |
| domain:D078 | domain_route / student_orientation.whereProgrammeFits | 84 | Your Sociology programme is one starting point in the wider social sciences. Its recorded course themes include relationships, culture—the shared ways people live and make meaning—family life, unequal access to resources |
| role-item:10:project-management-optional | role_item_candidate / learner_output | 441 | Task/output basis: Coordinate a temporary, bounded piece of work against agreed objectives, scope, resources, schedule and risks. Output is a project brief/plan, tracked deliverables, status and closeout/learning record  |
| role-item:10:project-management-optional | role_item_candidate / task_output | 441 | Task/output basis: Coordinate a temporary, bounded piece of work against agreed objectives, scope, resources, schedule and risks. Output is a project brief/plan, tracked deliverables, status and closeout/learning record  |
| role-item:11:religious-studies-optional | role_item_candidate / learner_output | 433 | Task/output basis: Compare religious traditions, institutions, texts or lived practices as a research subject; output is a source-attributed account that distinguishes participants' interpretations from the analyst's cat |
| role-item:11:religious-studies-optional | role_item_candidate / task_output | 433 | Task/output basis: Compare religious traditions, institutions, texts or lived practices as a research subject; output is a source-attributed account that distinguishes participants' interpretations from the analyst's cat |
| role-item:12:statistics-optional | role_item_candidate / learner_output | 436 | Task/output basis: Use mathematical methods to describe data and quantify uncertainty appropriate to a question. Output is a documented analysis with data definitions, assumptions, estimates and uncertainty/limits. The r |
| role-item:12:statistics-optional | role_item_candidate / task_output | 436 | Task/output basis: Use mathematical methods to describe data and quantify uncertainty appropriate to a question. Output is a documented analysis with data definitions, assumptions, estimates and uncertainty/limits. The r |
| role-item:13:analyse-market-financial-trends-essential | role_item_candidate / learner_output | 299 | Task/output basis: Compare specified financial/market indicators over a defined period and produce a sourced trend note with units, benchmark, data caveats and alternative explanations. The role evidence is used to test  |
| role-item:13:analyse-market-financial-trends-essential | role_item_candidate / task_output | 299 | Task/output basis: Compare specified financial/market indicators over a defined period and produce a sourced trend note with units, benchmark, data caveats and alternative explanations. The role evidence is used to test  |
| role-item:14:anthropology-optional | role_item_candidate / learner_output | 298 | Task/output basis: Study human social life and cultural meaning comparatively and contextually. Task output may be an ethnographic or comparative account that shows setting, method, participant perspectives and limits. T |
| role-item:14:anthropology-optional | role_item_candidate / task_output | 298 | Task/output basis: Study human social life and cultural meaning comparatively and contextually. Task output may be an ethnographic or comparative account that shows setting, method, participant perspectives and limits. T |
| role-item:15:apply-statistical-analysis-techniques-essential | role_item_candidate / learner_output | 300 | Task/output basis: Select and apply an analysis procedure justified by question, design, data and assumptions. Output includes reproducible method description, results, uncertainty/diagnostics and qualified interpretatio |
| role-item:15:apply-statistical-analysis-techniques-essential | role_item_candidate / task_output | 300 | Task/output basis: Select and apply an analysis procedure justified by question, design, data and assumptions. Output includes reproducible method description, results, uncertainty/diagnostics and qualified interpretatio |
| role-item:16:archaeology-optional | role_item_candidate / learner_output | 321 | Task/output basis: Study past human lives through material remains and their contexts. Output is a contextualized, documented interpretation of finds/sites with provenance, method and uncertainty; fieldwork requires rele |
| role-item:16:archaeology-optional | role_item_candidate / task_output | 321 | Task/output basis: Study past human lives through material remains and their contexts. Output is a contextualized, documented interpretation of finds/sites with provenance, method and uncertainty; fieldwork requires rele |
| role-item:17:business-analysis-essential | role_item_candidate / learner_output | 301 | Task/output basis: Clarify a decision-maker's problem, examine processes/evidence and compare requirements/options. Output is a traceable problem statement, stakeholder needs, process/evidence analysis and recommendation |
| role-item:17:business-analysis-essential | role_item_candidate / task_output | 301 | Task/output basis: Clarify a decision-maker's problem, examine processes/evidence and compare requirements/options. Output is a traceable problem statement, stakeholder needs, process/evidence analysis and recommendation |
| role-item:18:business-management-principles-essential | role_item_candidate / learner_output | 312 | Task/output basis: Understand how organisations coordinate people, resources, operations and decisions. A relevant task output is a bounded organisational/economic analysis that names the management principle used and it |
| role-item:18:business-management-principles-essential | role_item_candidate / task_output | 312 | Task/output basis: Understand how organisations coordinate people, resources, operations and decisions. A relevant task output is a bounded organisational/economic analysis that names the management principle used and it |
| role-item:19:communication-studies-essential | role_item_candidate / learner_output | 297 | Task/output basis: Study communication processes, messages, media, audiences and effects in context. Output could be a communication-process analysis identifying actors, channel, message, audience/evidence and interpreta |
| role-item:19:communication-studies-essential | role_item_candidate / task_output | 297 | Task/output basis: Study communication processes, messages, media, audiences and effects in context. Output could be a communication-process analysis identifying actors, channel, message, audience/evidence and interpreta |
| role-item:1:history-optional | role_item_candidate / learner_output | 707 | Task/output basis: Knowledge of past events and social contexts used only when a defined task needs historical framing or comparison. A defensible output is a dated, cited contextual note that distinguishes source eviden |
| role-item:1:history-optional | role_item_candidate / task_output | 707 | Task/output basis: Knowledge of past events and social contexts used only when a defined task needs historical framing or comparison. A defensible output is a dated, cited contextual note that distinguishes source eviden |
| role-item:20:company-policies-essential | role_item_candidate / learner_output | 311 | Task/output basis: If internal-policy knowledge is intended, identify and apply the named employer's current policy to a bounded work decision. If policy analysis is intended, compare policy text and effects. The present |
| role-item:20:company-policies-essential | role_item_candidate / task_output | 311 | Task/output basis: If internal-policy knowledge is intended, identify and apply the named employer's current policy to a bounded work decision. If policy analysis is intended, compare policy text and effects. The present |
| role-item:21:consider-economic-criteria-in-decision-making-essential | role_item_candidate / learner_output | 304 | Task/output basis: Compare feasible decisions using explicit economic consequences and trade-offs. Output: a decision note with options, costs/benefits, assumptions, distributional effects and sensitivity/uncertainty. Th |
| role-item:21:consider-economic-criteria-in-decision-making-essential | role_item_candidate / task_output | 304 | Task/output basis: Compare feasible decisions using explicit economic consequences and trade-offs. Output: a decision note with options, costs/benefits, assumptions, distributional effects and sensitivity/uncertainty. Th |
| role-item:22:develop-economic-policies-essential | role_item_candidate / learner_output | 310 | Task/output basis: Formulate a proposed economic policy from a defined problem, evidence and public objective. Output: options paper/draft with rationale, affected groups, costs, delivery authority, risks, consultation a |
| role-item:22:develop-economic-policies-essential | role_item_candidate / task_output | 310 | Task/output basis: Formulate a proposed economic policy from a defined problem, evidence and public objective. Output: options paper/draft with rationale, affected groups, costs, delivery authority, risks, consultation a |
| role-item:23:develop-organisational-policies-essential | role_item_candidate / learner_output | 305 | Task/output basis: Draft or revise an internal rule that translates an organizational objective and legal obligations into consistent decisions. Output: policy text with scope, owner, procedure, accountability, review da |
| role-item:23:develop-organisational-policies-essential | role_item_candidate / task_output | 305 | Task/output basis: Draft or revise an internal rule that translates an organizational objective and legal obligations into consistent decisions. Output: policy text with scope, owner, procedure, accountability, review da |
| role-item:24:environmental-economics-optional | role_item_candidate / learner_output | 300 | Task/output basis: Analyse incentives, costs, benefits and distributional effects of environmental choices. Output may compare policy instruments or estimate external costs while stating valuation assumptions and ecologi |
| role-item:24:environmental-economics-optional | role_item_candidate / task_output | 300 | Task/output basis: Analyse incentives, costs, benefits and distributional effects of environmental choices. Output may compare policy instruments or estimate external costs while stating valuation assumptions and ecologi |
| role-item:25:european-integration-optional | role_item_candidate / learner_output | 306 | Task/output basis: Explain or compare European institutions, integration processes and policy consequences for a defined question. Output: sourced institutional/process summary or comparison with period and jurisdiction  |
| role-item:25:european-integration-optional | role_item_candidate / task_output | 306 | Task/output basis: Explain or compare European institutions, integration processes and policy consequences for a defined question. Output: sourced institutional/process summary or comparison with period and jurisdiction  |
| role-item:26:gather-data-essential | role_item_candidate / learner_output | 313 | Task/output basis: Collect or obtain evidence using a method suited to a question and population. Output: documented dataset/materials with source, sampling, instrument/procedure, consent/permission and quality notes. Th |
| role-item:26:gather-data-essential | role_item_candidate / task_output | 313 | Task/output basis: Collect or obtain evidence using a method suited to a question and population. Output: documented dataset/materials with source, sampling, instrument/procedure, consent/permission and quality notes. Th |
| role-item:27:international-business-optional | role_item_candidate / learner_output | 310 | Task/output basis: Understand firms' cross-border markets, operations and institutional context. Output may compare markets or explain a cross-border business issue with country, sector, currency, trade and regulatory as |
| role-item:27:international-business-optional | role_item_candidate / task_output | 310 | Task/output basis: Understand firms' cross-border markets, operations and institutional context. Output may compare markets or explain a cross-border business issue with country, sector, currency, trade and regulatory as |
| role-item:28:maintain-relations-with-local-representatives-essential | role_item_candidate / learner_output | 310 | Task/output basis: Maintain accurate, professional two-way communication with named local representatives for a defined programme/policy task. Output: documented contacts/consultation, issues and agreed follow-up, with r |
| role-item:28:maintain-relations-with-local-representatives-essential | role_item_candidate / task_output | 310 | Task/output basis: Maintain accurate, professional two-way communication with named local representatives for a defined programme/policy task. Output: documented contacts/consultation, issues and agreed follow-up, with r |
| role-item:29:maintain-relationships-with-government-agencies-essential | role_item_candidate / learner_output | 306 | Task/output basis: Coordinate transparently with named agencies for a defined task, recording requests, decisions, responsibilities and follow-up. Output is a traceable liaison/action log or interagency brief. The role e |
| role-item:29:maintain-relationships-with-government-agencies-essential | role_item_candidate / task_output | 306 | Task/output basis: Coordinate transparently with named agencies for a defined task, recording requests, decisions, responsibilities and follow-up. Output is a traceable liaison/action log or interagency brief. The role e |
| role-item:2:financial-forecasting-optional | role_item_candidate / learner_output | 565 | Task/output basis: Estimate a future financial or economic quantity from stated data and assumptions. Output should identify target/horizon, baseline, method, scenario or interval, forecast error history where available, |
| role-item:2:financial-forecasting-optional | role_item_candidate / task_output | 565 | Task/output basis: Estimate a future financial or economic quantity from stated data and assumptions. Output should identify target/horizon, baseline, method, scenario or interval, forecast error history where available, |
| role-item:30:mathematical-economics-essential | role_item_candidate / learner_output | 305 | Task/output basis: Represent economic choices/relationships with mathematical structures and derive implications under stated assumptions. Output: transparent model/equilibrium or optimization result plus interpretation  |
| role-item:30:mathematical-economics-essential | role_item_candidate / task_output | 305 | Task/output basis: Represent economic choices/relationships with mathematical structures and derive implications under stated assumptions. Output: transparent model/equilibrium or optimization result plus interpretation  |
| role-item:31:media-law-optional | role_item_candidate / learner_output | 296 | Task/output basis: Identify legal constraints relevant to a particular media activity and jurisdiction; output is a cited issue note or referral, not legal advice unless authorized. The role evidence is used to test the  |
| role-item:31:media-law-optional | role_item_candidate / task_output | 296 | Task/output basis: Identify legal constraints relevant to a particular media activity and jurisdiction; output is a cited issue note or referral, not legal advice unless authorized. The role evidence is used to test the  |
| role-item:32:media-studies-essential | role_item_candidate / learner_output | 296 | Task/output basis: Examine media institutions, forms, texts, audiences and social effects in context. Output: a sourced media-content/institution/audience analysis with sample, framework and limits identified. The role e |
| role-item:32:media-studies-essential | role_item_candidate / task_output | 296 | Task/output basis: Examine media institutions, forms, texts, audiences and social effects in context. Output: a sourced media-content/institution/audience analysis with sample, framework and limits identified. The role e |
| role-item:33:organisational-policies-essential | role_item_candidate / learner_output | 305 | Task/output basis: Identify the relevant policy owner, scope, current version and how it affects a defined decision. Output: an evidence-linked compliance/context note or policy comparison; exact meaning must first be re |
| role-item:33:organisational-policies-essential | role_item_candidate / task_output | 305 | Task/output basis: Identify the relevant policy owner, scope, current version and how it affects a defined decision. Output: an evidence-linked compliance/context note or policy comparison; exact meaning must first be re |
| role-item:34:osteology-optional | role_item_candidate / learner_output | 309 | Task/output basis: Describe/analyse skeletal material within a qualified research context, producing a documented, provenance-aware observation or report with uncertainty and permissions noted. The role evidence is used  |
| role-item:34:osteology-optional | role_item_candidate / task_output | 309 | Task/output basis: Describe/analyse skeletal material within a qualified research context, producing a documented, provenance-aware observation or report with uncertainty and permissions noted. The role evidence is used  |
| role-item:35:paleography-optional | role_item_candidate / learner_output | 307 | Task/output basis: Read and contextualize historical handwriting to produce a justified transcription with uncertain characters, script/date clues and provenance noted. The role evidence is used to test the output contex |
| role-item:35:paleography-optional | role_item_candidate / task_output | 307 | Task/output basis: Read and contextualize historical handwriting to produce a justified transcription with uncertain characters, script/date clues and provenance noted. The role evidence is used to test the output contex |
| role-item:36:policy-analysis-optional | role_item_candidate / learner_output | 315 | Task/output basis: Assess a defined policy's problem framing, options, evidence, implementation and likely effects. Output: a policy brief or appraisal that states criteria, affected groups, alternatives, uncertainty and |
| role-item:36:policy-analysis-optional | role_item_candidate / task_output | 315 | Task/output basis: Assess a defined policy's problem framing, options, evidence, implementation and likely effects. Output: a policy brief or appraisal that states criteria, affected groups, alternatives, uncertainty and |
| role-item:37:political-science-optional | role_item_candidate / learner_output | 301 | Task/output basis: Use political concepts/theory to analyse a defined institution, behaviour or process. Output: sourced comparative/interpretive analysis with cases and limits stated. The role evidence is used to test t |
| role-item:37:political-science-optional | role_item_candidate / task_output | 301 | Task/output basis: Use political concepts/theory to analyse a defined institution, behaviour or process. Output: sourced comparative/interpretive analysis with cases and limits stated. The role evidence is used to test t |
| role-item:38:politics-optional | role_item_candidate / learner_output | 305 | Task/output basis: Contextualize political institutions, authority or collective decision-making in a bounded inquiry; output is a cited case explanation or analysis, not political action. The role evidence is used to te |
| role-item:38:politics-optional | role_item_candidate / task_output | 305 | Task/output basis: Contextualize political institutions, authority or collective decision-making in a bounded inquiry; output is a cited case explanation or analysis, not political action. The role evidence is used to te |
| role-item:39:public-finance-essential | role_item_candidate / learner_output | 301 | Task/output basis: Analyse how public revenue, spending, debt and budget institutions affect objectives/distribution. Output: fiscal note with budget data, accounting scope, assumptions, trade-offs and jurisdiction. The  |
| role-item:39:public-finance-essential | role_item_candidate / task_output | 301 | Task/output basis: Analyse how public revenue, spending, debt and budget institutions affect objectives/distribution. Output: fiscal note with budget data, accounting scope, assumptions, trade-offs and jurisdiction. The  |
| role-item:3:interview-techniques-optional | role_item_candidate / learner_output | 574 | Task/output basis: Prepare and conduct an ethical, question-led conversation to gather relevant accounts. Output includes a piloted guide, consent/recording plan, field notes or transcript, and documented analysis; the m |
| role-item:3:interview-techniques-optional | role_item_candidate / task_output | 574 | Task/output basis: Prepare and conduct an ethical, question-led conversation to gather relevant accounts. Output includes a piloted guide, consent/recording plan, field notes or transcript, and documented analysis; the m |
| role-item:40:quantitative-analysis-optional | role_item_candidate / learner_output | 296 | Task/output basis: Use numeric data and suitable quantitative procedures to answer a bounded question. Output: reproducible analysis, measures, results and interpretation limits. The role evidence is used to test the out |
| role-item:40:quantitative-analysis-optional | role_item_candidate / task_output | 296 | Task/output basis: Use numeric data and suitable quantitative procedures to answer a bounded question. Output: reproducible analysis, measures, results and interpretation limits. The role evidence is used to test the out |
| role-item:41:research-design-optional | role_item_candidate / learner_output | 319 | Task/output basis: Plan how a defined question can be answered, linking case/population, evidence, design, collection and analysis. Output: short protocol/design rationale with scope, ethics and inference limits. The rol |
| role-item:41:research-design-optional | role_item_candidate / task_output | 319 | Task/output basis: Plan how a defined question can be answered, linking case/population, evidence, design, collection and analysis. Output: short protocol/design rationale with scope, ethics and inference limits. The rol |
| role-item:42:sanskrit-optional | role_item_candidate / learner_output | 314 | Task/output basis: Read or interpret Sanskrit-language material only where a defined source/task requires it; output could be an accurately cited reading/translation checked by competent language specialists. The role ev |
| role-item:42:sanskrit-optional | role_item_candidate / task_output | 314 | Task/output basis: Read or interpret Sanskrit-language material only where a defined source/task requires it; output could be an accurately cited reading/translation checked by competent language specialists. The role ev |
| role-item:43:scientific-modelling-essential | role_item_candidate / learner_output | 311 | Task/output basis: Represent a defined scientific process or system with explicit variables, assumptions and relationships. Output: model specification, implementation/derivation, validation/sensitivity checks and interp |
| role-item:43:scientific-modelling-essential | role_item_candidate / task_output | 311 | Task/output basis: Represent a defined scientific process or system with explicit variables, assumptions and relationships. Output: model specification, implementation/derivation, validation/sensitivity checks and interp |
| role-item:44:scientific-research-methodology-optional | role_item_candidate / learner_output | 307 | Task/output basis: Explain the reasoning that connects a research question, assumptions, evidence and methods. Output: a concise methodology rationale including why alternatives were not chosen and what conclusions are l |
| role-item:44:scientific-research-methodology-optional | role_item_candidate / task_output | 307 | Task/output basis: Explain the reasoning that connects a research question, assumptions, evidence and methods. Output: a concise methodology rationale including why alternatives were not chosen and what conclusions are l |
| role-item:45:social-sciences-optional | role_item_candidate / learner_output | 327 | Task/output basis: Use concepts from a relevant social-science discipline to situate a bounded question about society. Output must name the discipline/concepts and evidence, rather than presenting 'social sciences' as an |
| role-item:45:social-sciences-optional | role_item_candidate / task_output | 327 | Task/output basis: Use concepts from a relevant social-science discipline to situate a bounded question about society. Output must name the discipline/concepts and evidence, rather than presenting 'social sciences' as an |
| role-item:46:strategic-planning-essential | role_item_candidate / learner_output | 299 | Task/output basis: Set a longer-term direction and translate goals into priorities, choices, measures and review. Output: strategy/plan with baseline, assumptions, trade-offs, responsibilities and measurable indicators.  |
| role-item:46:strategic-planning-essential | role_item_candidate / task_output | 299 | Task/output basis: Set a longer-term direction and translate goals into priorities, choices, measures and review. Output: strategy/plan with baseline, assumptions, trade-offs, responsibilities and measurable indicators.  |
| role-item:47:surveying-optional | role_item_candidate / learner_output | 311 | Task/output basis: Measure/record spatial positions or features using a defined procedure. Output: survey observations/map/coordinates with instrument, datum, accuracy, calibration and legal scope documented. The role ev |
| role-item:47:surveying-optional | role_item_candidate / task_output | 311 | Task/output basis: Measure/record spatial positions or features using a defined procedure. Output: survey observations/map/coordinates with instrument, datum, accuracy, calibration and legal scope documented. The role ev |
| role-item:48:tax-legislation-essential | role_item_candidate / learner_output | 308 | Task/output basis: Locate and interpret the applicable tax statute provision for a defined issue, date and taxpayer, escalating legal interpretation as required. Output: provision-cited research note with jurisdiction, e |
| role-item:48:tax-legislation-essential | role_item_candidate / task_output | 308 | Task/output basis: Locate and interpret the applicable tax statute provision for a defined issue, date and taxpayer, escalating legal interpretation as required. Output: provision-cited research note with jurisdiction, e |
| role-item:49:types-of-media-essential | role_item_candidate / learner_output | 298 | Task/output basis: Classify media forms relevant to a communication/research question and explain differences in affordances, audience, ownership and evidence. Output: a justified media-type taxonomy or comparative analy |
| role-item:49:types-of-media-essential | role_item_candidate / task_output | 298 | Task/output basis: Classify media forms relevant to a communication/research question and explain differences in affordances, audience, ownership and evidence. Output: a justified media-type taxonomy or comparative analy |
| role-item:4:social-network-analysis-optional | role_item_candidate / learner_output | 556 | Task/output basis: Study relationships among specified people, organisations or other social units. Output is a documented network boundary/data specification, graph or network measures, interpretation tied to theory, an |
| role-item:4:social-network-analysis-optional | role_item_candidate / task_output | 556 | Task/output basis: Study relationships among specified people, organisations or other social units. Output is a documented network boundary/data specification, graph or network measures, interpretation tied to theory, an |
| role-item:50:urban-planning-optional | role_item_candidate / learner_output | 311 | Task/output basis: Assess or shape land use, services, infrastructure and urban development in a specified place and planning authority. Research output might compare a plan with access/outcomes; making statutory plans r |
| role-item:50:urban-planning-optional | role_item_candidate / task_output | 311 | Task/output basis: Assess or shape land use, services, infrastructure and urban development in a specified place and planning authority. Research output might compare a plan with access/outcomes; making statutory plans r |
| role-item:51:use-data-processing-techniques-essential | role_item_candidate / learner_output | 310 | Task/output basis: For a defined research dataset, document its source and structure, preserve an untouched original, apply transparent coding/cleaning/transformations, and produce a quality-checked analysis-ready file p |
| role-item:51:use-data-processing-techniques-essential | role_item_candidate / task_output | 310 | Task/output basis: For a defined research dataset, document its source and structure, preserve an untouched original, apply transparent coding/cleaning/transformations, and produce a quality-checked analysis-ready file p |
| role-item:52:write-research-proposals-optional | role_item_candidate / learner_output | 314 | Task/output basis: Produce a proposal that explains the problem, research questions, evidence gap, methods, participants/data, ethics, analysis plan, schedule, resources, risks and intended outputs, calibrated to the rec |
| role-item:52:write-research-proposals-optional | role_item_candidate / task_output | 314 | Task/output basis: Produce a proposal that explains the problem, research questions, evidence gap, methods, participants/data, ethics, analysis plan, schedule, resources, risks and intended outputs, calibrated to the rec |
| role-item:53:accounting-techniques-optional | role_item_candidate / learner_output | 180 | Task/output basis: For a bounded policy question, read specified accounting records/financial statements and document what the reported figures measure, accounting period, assumptions and limits relevant to a tax-policy  |
| role-item:53:accounting-techniques-optional | role_item_candidate / task_output | 180 | Task/output basis: For a bounded policy question, read specified accounting records/financial statements and document what the reported figures measure, accounting period, assumptions and limits relevant to a tax-policy  |
| role-item:54:action-research-essential | role_item_candidate / learner_output | 191 | Task/output basis: With the affected participants/practitioners, define a local practice problem, agree a bounded change, plan ethically appropriate evidence collection, implement, observe, reflect with participants and  |
| role-item:54:action-research-essential | role_item_candidate / task_output | 191 | Task/output basis: With the affected participants/practitioners, define a local practice problem, agree a bounded change, plan ethically appropriate evidence collection, implement, observe, reflect with participants and  |
| role-item:56:advise-legislators-essential | role_item_candidate / learner_output | 189 | Task/output basis: Respond to a defined legislative question with a balanced, traceable brief: issue, evidence quality, options, likely distributional/fiscal effects, uncertainty and jurisdictional limits. Identify wheth |
| role-item:56:advise-legislators-essential | role_item_candidate / task_output | 189 | Task/output basis: Respond to a defined legislative question with a balanced, traceable brief: issue, evidence quality, options, likely distributional/fiscal effects, uncertainty and jurisdictional limits. Identify wheth |
| role-item:57:advise-on-legislative-acts-essential | role_item_candidate / learner_output | 182 | Task/output basis: A bounded non-legal implementation note: identify the applicable enacted instrument from authoritative text, summarize provisions relevant to a specified development activity, identify responsible agen |
| role-item:57:advise-on-legislative-acts-essential | role_item_candidate / task_output | 182 | Task/output basis: A bounded non-legal implementation note: identify the applicable enacted instrument from authoritative text, summarize provisions relevant to a specified development activity, identify responsible agen |
| role-item:58:algorithms-optional | role_item_candidate / learner_output | 174 | Task/output basis: Specify, test and document a computational procedure for a bounded statistical task; output includes code/pseudocode, test cases, reproducible result and method assumptions. The role evidence is used t |
| role-item:58:algorithms-optional | role_item_candidate / task_output | 174 | Task/output basis: Specify, test and document a computational procedure for a bounded statistical task; output includes code/pseudocode, test cases, reproducible result and method assumptions. The role evidence is used t |
| role-item:5:sociology-optional | role_item_candidate / learner_output | 563 | Task/output basis: Study social relations, institutions, groups, culture and social change. In a task, concepts guide a bounded analysis; output can be a contextual interpretation or research report with evidence, concep |
| role-item:5:sociology-optional | role_item_candidate / task_output | 563 | Task/output basis: Study social relations, institutions, groups, culture and social change. In a task, concepts guide a bounded analysis; output can be a contextual interpretation or research report with evidence, concep |
| role-item:6:spatial-planning-optional | role_item_candidate / learner_output | 567 | Task/output basis: Understand how public/private decisions allocate activities and infrastructure across places and scales. A research output may compare planned and observed land use/access or explain a spatial trade-of |
| role-item:6:spatial-planning-optional | role_item_candidate / task_output | 567 | Task/output basis: Understand how public/private decisions allocate activities and infrastructure across places and scales. A research output may compare planned and observed land use/access or explain a spatial trade-of |
| role-item:70:biology-essential | role_item_candidate / contextual_use | 78 | The D078 area boundary is social-science research/theory about behavior among groups, institutions and communities, not clinical/professional psychology. Biology may be a conditional interdisciplinary complement only whe |
| role-item:70:biology-essential | role_item_candidate / why_it_matters | 78 | The D078 area boundary is social-science research/theory about behavior among groups, institutions and communities, not clinical/professional psychology. Biology may be a conditional interdisciplinary complement only whe |
| role-item:71:biology-optional | role_item_candidate / contextual_use | 76 | The role is a social-science death-studies profile; the optional Biology label is not self-explanatory evidence that its task requires biology. Biological knowledge may be a narrow complement if the research question con |
| role-item:71:biology-optional | role_item_candidate / why_it_matters | 76 | The role is a social-science death-studies profile; the optional Biology label is not self-explanatory evidence that its task requires biology. Biological knowledge may be a narrow complement if the research question con |
| role-item:72:biometrics-optional | role_item_candidate / contextual_use | 72 | The optional label occurs in the Statistician record, making the statistical-biometry interpretation plausible; Nigeria's university course catalogs confirm that usage locally. But identity biometrics is also a common me |
| role-item:72:biometrics-optional | role_item_candidate / why_it_matters | 72 | The optional label occurs in the Statistician record, making the statistical-biometry interpretation plausible; Nigeria's university course catalogs confirm that usage locally. But identity biometrics is also a common me |
| role-item:7:journalism-optional | role_item_candidate / learner_output | 432 | Task/output basis: Gather, verify and communicate information for public understanding through a newsroom or other journalistic form. Output may be a sourced report or investigation that separates verified facts, attribu |
| role-item:7:journalism-optional | role_item_candidate / task_output | 432 | Task/output basis: Gather, verify and communicate information for public understanding through a newsroom or other journalistic form. Output may be a sourced report or investigation that separates verified facts, attribu |
| role-item:8:multidisciplinary-research-optional | role_item_candidate / learner_output | 441 | Task/output basis: Coordinate and integrate methods or concepts from more than one discipline to answer a question that one perspective cannot address adequately. Output is an integrated research design/report that state |
| role-item:8:multidisciplinary-research-optional | role_item_candidate / task_output | 441 | Task/output basis: Coordinate and integrate methods or concepts from more than one discipline to answer a question that one perspective cannot address adequately. Output is an integrated research design/report that state |
| role-item:9:politics-essential | role_item_candidate / learner_output | 444 | Task/output basis: Knowledge of political institutions, actors, ideas and collective decision processes. For a defined task, produce a sourced account of relevant actors/rules/claims or a comparison of political position |
| role-item:9:politics-essential | role_item_candidate / task_output | 444 | Task/output basis: Knowledge of political institutions, actors, ideas and collective decision processes. For a defined task, produce a sourced account of relevant actors/rules/claims or a comparison of political position |
| src/screens/careerIntelligence/D078MethodAwareJourney.tsx:2027 | jsx_text / None | 81 | These work contexts connect your selected method or design to the work done in this area. Choose one or more, unless an earlier domain choice has already brought a context into this area. The choice identifies which area |
| src/lib/programmePreview.ts:32 | source_copy_string / None | 82 | Sociology is part of the social sciences: fields that study people, groups and how societies work and change. It examines how people live together, form relationships and groups, organize shared life and shape one anothe |
| src/lib/programmePreview.ts:36 | source_copy_string / None | 81 | A research question is the focused issue a study aims to answer. Researchers choose evidence (information that can help answer the question) that fits it: a survey asks people a planned set of questions so answers can be |
| src/lib/programmePreview.ts:40 | source_copy_string / None | 76 | Imagine a university wants to understand why some students use a support service and others do not. Interviews can reveal the reasons students give; observing how students reach the service can show where the process is  |
| programme_transition | relationship_explanation / domain_overview | 83 | The social sciences are fields that study how people live together and how relationships, shared rules and organizations shape everyday life. Researchers use evidence—the information they gather or examine to answer a qu |
| programme_transition | relationship_explanation / transfer_summary | 122 | Your Sociology courses are a starting point for the wider Social Sciences & Behavioural Research field. Course links show recorded learning goals, not proof that you have mastered them. Begin with three shared, required  |

## Method and limits

This is a graph-backed inventory plus a copy repair pass. Static JSX text is collected from the listed D078-related screens; report generation and API-only programme text remain outside this audit. The terminology list is a candidate finder, not an exhaustive dictionary. Per-field glossary simulation does not model the actual grouping of copy or prove rendered output, even where a component shares first-use state. Final clearance still requires human review of every D078 student text unit, evidence review for the 19 missing role-task outputs, review of relationship-panel explanations by their owner, the domain-overview entry gate and inspection of rendered routes. No browser or rendered visual acceptance is claimed.

Machine-readable worklist: data/career-mapping/_audit/D078_STUDENT_FACING_COPY_SWEEP_2026_12_02.json
