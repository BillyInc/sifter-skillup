# D078 Area Context Copy Repair — Batch 7

**As of:** 2026-12-09  
**Status:** Applied copy-only repair; rendered acceptance remains open.

## Scope and changes

Rewrote four selectable Computational and Digital Social Science items: digital-trace sampling, interpretable statistical modelling, Jupyter notebooks and network analysis. The revised copy defines digital traces, the measured social idea, network nodes and ties, model interpretation and the notebook format in context.

The four task explanations now state their actual conditions. In particular, network analysis is linked to digital-trace work only when the records contain relationships relevant to the question; text classification alone is not a network. Jupyter is an optional recording environment, not a method requirement. No edge membership, dependency, ownership, lane, route or sequence changed.

## Sources checked

- [Sen et al., Total Error Framework for Digital Traces](https://doi.org/10.1093/poq/nfab018) — platform selection and measurement/representation limits; not a dataset-specific diagnosis.
- [Project Jupyter, What is Jupyter?](https://docs.jupyter.org/en/latest/what_is_jupyter.html) — notebook contents and format; not a reproducibility guarantee.
- [NetworkX Introduction](https://networkx.org/documentation/stable/reference/introduction.html) — nodes, edges and graph representation; software docs do not define valid social ties.
- [statsmodels Linear Regression](https://www.statsmodels.org/stable/regression.html) — regression implementation and linked diagnostics; not design or causal validation.

## Validation

- 4 item nodes, 4 task edges and 4 embedded task contexts updated.
- Protected-field hash matched before and after; IDs, ownership, lanes, visibility, selectability, routes and sequence were preserved.
- Canonical graph JSON and compressed graph round-trip matched.
- Runtime projection and rendered desktop/mobile review remain open.

Field-level before/after values are in `data/career-mapping/_audit/D078_AREA_CONTEXT_COPY_REPAIR_2026_12_09_BATCH7.json`.
