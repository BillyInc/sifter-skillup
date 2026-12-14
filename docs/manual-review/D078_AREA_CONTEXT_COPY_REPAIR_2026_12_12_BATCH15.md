# D078 Area Context Copy Repair - Batch 15

**As of:** 2026-12-12  
**Status:** Applied bounded copy and existing-relationship explanation repairs; the full D078 review remains open.

## Scope and changes

Rewrote five existing Human Geography and Population Studies items: population measures; comparing census, survey and service-record sources; population estimates and projections; migration and settlement change; and geographical random forest. The copy explains the methods in ordinary language, defines technical terms where they first appear, gives area-specific examples and learner outputs, and keeps uncertainty, data coverage and causal limits visible.

Replaced five generic task-link explanations and conditions with item-specific reasons to select or skip each option. Clarified the population-change task heading and expected output, two existing links from geographical random forest to spatial analysis and tree-ensemble prediction, plus the existing population-measures/migration sequence explanation and item-level relationship explanation. No routes, endpoints, relation types, lane assignments, ownership or sequence topology changed.

## Sources checked

- [UN Statistics Division, Principles and Recommendations for Population and Housing Censuses, Revision 4](https://unstats.un.org/unsd/demographic/sources/census/wphc/default.htm) - current census standards and metadata resources.
- [Nigeria General Household Survey, Panel 2023-2024 catalogue](https://microdata.nigerianstat.gov.ng/index.php/catalog/82) - a Nigerian example of checking survey topics, geographic identifiers and access conditions.
- [UN DESA, World Population Prospects 2024 methodology](https://population.un.org/wpp/assets/Files/WPP2024_Methodology.pdf) - sources, estimation, projection assumptions and uncertainty.
- [UN DESA, data and methods for national population estimates](https://www.un.org/development/desa/pd/news/technical-paper-data-and-methods-production-population-estimates) - initial counts, time adjustment and data quality.
- [UN Statistics Division, migration recommendations](https://unstats.un.org/unsd/demographic-social/sconcerns/migration/docs/Recommendations-on-Statistics-of-International-Migration-and-Temporary-Mobility_rev2.pdf) - migration flows over a period versus migrant stocks at a date.
- [UN DESA, World Urbanization Prospects 2025 methodology](https://population.un.org/wup/assets/Publications/undesa_pd_2025_wup2025_methodological_report.pdf) - changing national urban definitions and sources of settlement growth.
- [Geographical random forests (2019)](https://doi.org/10.1080/10106049.2019.1595177) - local random-forest models and population mapping application.
- [PyGRF method paper (2024)](https://arxiv.org/abs/2409.13947) - local sample, bandwidth and prediction-error limitations.

## What was already sound

- The five items were already owned by Human Geography and Population Studies and had evidence, intended outputs and non-blocking task routes.
- The GRF record already correctly described a predictive, optional spatial extension and warned against causal interpretation; this batch explains the model more fully and adds practical validation limits.
- Existing source appraisal and demographic projection records already separated population measures from source quality and conditional future scenarios; the copy now makes those distinctions understandable at first use.

## Validation and remaining work

- Updated 5 learning items (53 item-copy fields), 2 task-family copy fields, 5 task explanations/conditions, 4 embedded task contexts, 4 existing relationship explanations, and 8 source records.
- Protected graph fields matched before and after; compressed graph round-trip matched canonical JSON.
- A sequence audit remains needed for the existing area-sequence edge `area-sequence:direct-area-order:16`, whose endpoint direction should be reconciled with the migration node's `builds_on` target. This batch did not change its topology.
- No browser-rendered acceptance, desktop/mobile review, non-expert review or learner-comprehension check was performed.

Before/after copy and source records: `data\career-mapping\_audit\D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH15.json`.
