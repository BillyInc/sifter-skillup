# D078 Area Context Copy Repair - Batch 13

**As of:** 2026-12-12  
**Status:** Applied copy/explanation-only repair; rendered and learner review remain open.

## Scope and changes

Rewrote four existing, selectable, conditional Sociology and Social Anthropology items: AI-supported survey question drafting, online activity-data provenance and ethics, AI-assisted qualitative coding, and synthetic survey answers. The definitions introduce each technical idea in ordinary language, explain when it fits its named research task, state what a learner should produce, and put the main evidence limits beside the method.

The copy defines digital traces and an API at first use; explains a code as a short label for a passage and a large language model as text-generating AI; distinguishes generated test inputs from actual responses; and separates technical workflow checks from claims about people or populations. Alternative methods now say what each option does and when it provides different evidence.

Four existing task-link explanations and four embedded task contexts were rewritten for survey drafting, computational use of online activity records, qualitative-text interpretation, and generated test inputs. Item IDs, ownership, optional/conditional lanes, selectability, task membership, relationship types, route logic and order were preserved.

## Sources checked

- [AAPOR, Responsible AI Integration in Survey Research (2026)](https://aapor.org/wp-content/uploads/2026/05/Responsible-AI-Integration-In-Survey-Research.pdf) — question drafting, human review, cognitive testing, documentation, and simulated survey responses.
- [Association of Internet Researchers, Internet Research: Ethical Guidelines 3.0](https://aoir.org/reports/ethics3.pdf) — context, privacy expectations, consent, risks and data management for online research.
- [UK Data Service, Computational social science](https://ukdataservice.ac.uk/learning-hub/computational-social-science/) — social-data access and computational method examples; platform examples can change.
- [Dunivin (2025), EPJ Data Science](https://link.springer.com/article/10.1140/epjds/s13688-025-00548-8) — a researcher-led example of LLM-assisted qualitative coding.
- [Ashwin, Chhabra and Rao (2025), Sociological Methods & Research](https://journals.sagepub.com/doi/10.1177/00491241251338246) — one study showing coding errors can differ with participant characteristics.
- [PNAS (2026), Evaluating the statistical realism of LLM-generated social science data](https://doi.org/10.1073/pnas.2538145123) — benchmark evidence on limits in generated population patterns under sparse information.
- [Frontiers (2026), scoping review of synthetic survey respondents](https://doi.org/10.3389/frma.2026.1995393) — maps 58 studies, with no formal methodological-quality appraisal.

## Validation and limits

- 4 existing item nodes, 4 task-link explanations, 4 embedded contexts and 7 source records updated or added.
- Protected-field hash matched; canonical graph JSON and gzip round-trip matched.
- The guarded runtime projection, rendered desktop/mobile review, direct-entry first-use review and learner-comprehension check remain separate gates.
- No item, lane, route, relationship type, alternative topology or sequence was changed.

Before/after copy and relationship values are recorded in `data\career-mapping\_audit\D078_AREA_CONTEXT_COPY_REPAIR_2026_12_12_BATCH13.json`.
