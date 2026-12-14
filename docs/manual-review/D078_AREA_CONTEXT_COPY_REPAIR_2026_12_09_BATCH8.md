# D078 Area Context Copy Repair — Batch 8

**As of:** 2026-12-09  
**Status:** Applied copy-only repair; rendered acceptance remains open.

## Scope and changes

Rewrote four selectable Computational and Digital Social Science items: pandas, predictive text modeling, Python workflow and reproducible data cleaning. Their explanations now distinguish a Python language, pandas table library, Jupyter presentation environment and the data-cleaning decisions carried out by those tools. The predictive-text example accurately scopes AfriSenti's 14-language dataset, including four Nigerian languages, and states that labeled post sentiment is not public opinion or a person's underlying feeling.

Four task-item edge explanations and four nested graph contexts were rewritten to make each option's use distinct. No item IDs, ownership, requirement lanes, visibility, selectability, route links, edges or sequence changed.

## Sources checked

- [pandas Getting Started](https://pandas.pydata.org/pandas-docs/stable/getting_started/) — table data and DataFrame operations.
- [AfriSenti research benchmark](https://arxiv.org/abs/2302.08956) — annotated social-media sentiment data in 14 African languages, including Hausa, Igbo, Nigerian Pidgin and Yoruba; not population sentiment.
- [Python Tutorial](https://docs.python.org/3/tutorial/) — Python language concepts; it does not validate a research method.
- [World Bank DIME Analytics Data Handbook](https://worldbank.github.io/dime-data-handbook/processing) and [J-PAL data cleaning guidance](https://www.povertyactionlab.org/resource/data-cleaning-and-management) — documentation, repeatability and data checks; project-specific decisions remain necessary.

## Validation

- 4 item nodes, 4 task edges and 4 embedded task contexts updated.
- Protected-field hash matched before and after; IDs, ownership, lanes, visibility, selectability, route links and sequence were preserved.
- Canonical graph JSON and compressed graph round-trip matched.
- Runtime projection and rendered desktop/mobile review remain open.

Field-level before/after values are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH8.json`.
