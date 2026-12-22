# D078 Area Context Copy Repair — Batch 9

**As of:** 2026-12-10  
**Status:** Applied copy/explanation-only repair; rendered acceptance remains open.

## Scope and changes

Rewrote four selectable Economics area items: agent-based economic modelling, applied econometrics, impact evaluation and causal machine learning. Each explanation defines technical terms where first used and distinguishes simulation from empirical findings, association from causation, and prediction from a causal effect. The alternatives now explain how random assignment, difference-in-differences, regression discontinuity, instrumental variables and matching differ and what each comparison assumes.

Four task-item explanations, four embedded task contexts and two existing prerequisite explanations were made specific to their recorded route. The ABM-to-Casevo explanation limits claims to the Casevo preprint demonstration; the econometrics-to-causal-ML edge says why the foundation applies only to that route. IDs, ownership, route membership, lane, alternatives as nodes, edge membership and sequence were preserved.

## Sources checked

- [Mesa documentation](https://mesa.readthedocs.io/stable/) — software capabilities and collected model/agent outputs.
- [American Economic Association, Athey and Imbens (2017)](https://www.aeaweb.org/articles?id=10.1257/jep.31.2.3) — causal identification, regression interpretation, robustness and causal ML.
- [World Bank, Impact Evaluation in Practice, second edition](https://www.worldbank.org/en/programs/sief-trust-fund/publication/impact-evaluation-in-practice) — counterfactuals and distinct evaluation designs/assumptions.
- [Chernozhukov et al. (2018), Double/debiased machine learning](https://onlinelibrary.wiley.com/doi/10.1111/ectj.12097) — flexible models, overfitting and cross-fitting under stated conditions.
- [Casevo preprint (2024)](https://arxiv.org/abs/2412.19498) — language-model agents and the limits of its demonstrated scenario.

## Validation

- Four item nodes, four task links, four embedded contexts and two prerequisite explanations updated.
- Protected-field hash matched; graph JSON and gzip round-trip matched.
- Runtime projection and rendered desktop/mobile review remain open.

Before/after copy and edge values are recorded in `data\career-mapping\_audit\D078_AREA_CONTEXT_COPY_REPAIR_2026_12_10_BATCH9.json`.

## Copy tightening after the first census

The first post-application sweep flagged long explanations in the ABM, applied-econometrics, impact-evaluation and causal-ML items. Selected meaning/context fields were tightened, and two titles were recast in plain language, while retaining definitions, causal limits and route conditions. No sources, claims, items, links, ownership or sequence changed. The batch report records both the original post-application copy and the revised final copy.
