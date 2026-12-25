# D078 Area Context Copy Repair - Batch 16

**As of:** 2026-12-12  
**Status:** Applied bounded Sociology copy and explanation repairs; the full D078 review remains open.

## Scope and changes

Rewrote five existing Sociology and Social Anthropology items: secondary analysis of qualitative records; social network analysis; survey design and question testing; survey analysis that accounts for the sample design; and reflexive interpretation of social accounts. Each explanation now connects the professional concept to a concrete operation, example, output, route condition and important limit. Technical terms such as sample, strata, clusters, survey weights, nodes, ties, centrality, reflexivity and codebook are explained where used.

Rewrote six exact task/item explanations and conditions, the existing survey-design-to-survey-analysis workflow explanation, and two existing item-level relationship explanations. The workflow text now says to inspect a survey's design before interpreting its results; it does not require the learner to have designed or collected the survey. Existing alternatives remain listed, including Gephi, R igraph, Python NetworkX, SPSS/Stata and non-survey approaches where appropriate.

No requirement lane, ownership, item selectability, route link, edge endpoint/type, alternative membership, or sequence topology changed. All five items remain in their existing optional or conditional lanes.

## Sources checked

- [UK Data Service: Getting started with qualitative secondary analysis](https://ukdataservice.ac.uk/learning-hub/qualitative-data/reusing-qualitative-data/getting-started/) - inspect the original project's purpose, sample and social context before reuse.
- [UK Data Service: Data-level documentation](https://ukdataservice.ac.uk/learning-hub/data-producer-support/preparing-data-for-sharing-and-reuse/documenting-and-describing-data/data-leveldocumentation/) - text records need context, setting, dates, speaker labels and documented transcription conventions.
- [HM Treasury: Quality in qualitative evaluation](https://www.gov.uk/government/publications/the-magenta-book/quality-in-qualitative-evaluation-qqe-html) - transparent design, analysis, interpretation, reflexivity and auditability; its framework aids judgment and is not a universal checklist.
- [Gephi Quickstart](https://gephi.org/quickstart/) and [Columbia University: Social Network Analysis](https://www.publichealth.columbia.edu/research/population-health-methods/social-network-analysis) - relationship tables, network representations and interpretation of network measures.
- [AAPOR: Best Practices for Survey Research](https://aapor.org/standards-and-ethics/best-practices/) - sample planning, question wording, survey fit and limits of samples.
- [U.S. Census Bureau: Questionnaire Testing and Evaluation Methods](https://www.census.gov/about/policies/quality/standards/appendixa2.html) - cognitive interviews, think-aloud questions and paraphrasing to test what respondents understand.
- [Nigeria General Household Survey, Panel 2023-2024](https://microdata.nigerianstat.gov.ng/index.php/catalog/82) - a Nigerian example of checking a survey's population, questions, sampling information and access terms.
- [CRAN survey package documentation](https://cran.r-project.org/web/packages/survey/refman/survey.html) - R procedures using supplied design information, including weights, strata, clusters and uncertainty calculations.

## Validation and remaining work

- Rewrote 5 items (54 item fields), 6 task/item links, 5 embedded task contexts, one existing sequence explanation, two existing item-level relationship explanations, and 3 new source registry records.
- The protected graph hash matched; canonical JSON and gzip round-trip matched.
- The guarded runtime projection completed for 5 items (54 copy fields), 6 task/item explanations and conditions, and 3 relationship annotations. Its protected runtime hash matched. The current runtime projection omits one canonical task/item edge: `task_has_area_learning_item:area-task:soc-02->area_enrichment_item:soc-c2`; this is recorded as a projection gap, not as a missing graph relationship.
- The census was refreshed after the subsequent Batch 17 repair, which resolved the four remaining contextual-use candidates. Task-family outputs and the full first-use/accuracy ledger remained open at that stage; Batch 18 later filled six Sociology task outputs. Non-expert and learner review remain open.
- No tests, browser-rendered review, desktop/mobile inspection or learner-comprehension check were performed.

Before/after copy and source records: `data\career-mapping\_audit\D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH16.json`.
