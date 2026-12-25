# D078 Area Context Copy Repair — Batch 10

**As of:** 2026-12-10  
**Status:** Applied copy/explanation-only repair; rendered acceptance remains open.

## Scope and changes

Rewrote four selectable Economics area items about income and poverty distributions, labour-market measurement, national accounts, and government finance statistics. The copy now defines terms such as consumption, survey weights, GDP/value added, current versus constant prices, and cash versus accrual recording in place. Each item distinguishes the question it answers from nearby measures and explains limitations in plain language.

Rewrote four existing task-edge explanations and their four embedded contexts to explain why the item helps with that particular task. IDs, ownership, visibility, selection, requirement lane, alternatives topology, route membership and sequence were preserved.

## Sources checked

- [World Bank, Handbook on Poverty and Inequality](https://documents.worldbank.org/en/publication/documents-reports/documentdetail/488081468157174849) — foundational poverty and distribution measurement; its age is recorded as a limit.
- [ILO 21st ICLS resolution](https://www.ilo.org/resource/resolution-concerning-statistics-work-employment-and-labour) — 2023 amendments to international work and labour-statistics standards.
- [NBS Nigeria Labour Force Survey catalogue](https://microdata.nigerianstat.gov.ng/index.php/catalog/152/related-materials) — survey-specific questionnaire, scope, sample design and methodology documentation.
- [United Nations Statistics Division, 2025 SNA](https://unstats.un.org/unsd/econstats/national-accounts/sna2025) — international adoption and the role of integrated national accounts.
- [NBS Nigeria GDP Methodology](https://nigerianstat.gov.ng/page/gdp-methodology) — published Nigeria-series method states 2008 SNA and describes the GDP production approach and price series.
- [IMF Government Finance Statistics Manual](https://www.imf.org/en/data/statistics/government-finance-statistics-manual) and [GFSM manuals](https://www.imf.org/en/data/statistics/government-finance-statistics-manual/gfs) — GFSM 2014 and its update status; [IMF explanation of GFS](https://www.imf.org/external/pubs/ft/gfs/manual/aboutgfs.htm) — fiscal categories and cash/accrual recording.

## Validation

- Four item nodes, four task links, four embedded contexts and 6 source records updated or added.
- Protected-field hash matched; graph JSON and gzip round-trip matched.
- Runtime projection, rendered desktop/mobile review and learner comprehension remain open.

Before/after copy and edge values are recorded in `data\career-mapping\_audit\D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH10.json`.

## Copy tightening after the first census

The first copy census flagged GDP in the national-accounts title when that heading is entered without the body definition. The title was changed to plain-language wording, and the task explanation now expands gross domestic product and names the 2025 international framework in full. No source claim, route, relationship membership or sequence changed. The batch report records the prior and final copy.
